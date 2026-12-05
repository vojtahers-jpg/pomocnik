/**
 * Local + remote notification scheduler.
 *
 * - Local path: setTimeout → ServiceWorkerRegistration.showNotification()
 *   Works when the app tab is open or recently backgrounded.
 *
 * - Remote path: POST to Cloudflare Worker which fires FCM at the right time.
 *   Works even when the app is completely closed.
 *
 * Call `setWorkerConfig()` once after the user has a valid FCM token.
 */

interface Timer {
  timeoutId: ReturnType<typeof setTimeout>
}

// Active timers keyed by taskId
const timers = new Map<string, Timer>()

// taskId → last notifyAt timestamp we already fired locally, prevents duplicates
const notifiedMap = new Map<string, number>()

// taskId → notifyAt we've already sent to the Worker, persisted to localStorage.
// A plain Map resets on every page load, causing 1 KV write per task per app open.
// localStorage survives reloads, so re-registrations only happen when notifyAt changes.
const LS_KEY = 'folio_worker_reg'

function loadWorkerRegistered(): Map<string, number> {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return new Map()
    return new Map(JSON.parse(raw) as [string, number][])
  } catch {
    return new Map()
  }
}

function saveWorkerRegistered(map: Map<string, number>) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify([...map.entries()]))
  } catch { /* quota exceeded — non-fatal */ }
}

const workerRegistered = loadWorkerRegistered()

// Cloudflare Worker config — set once from App.tsx
let workerUrl = ''
let workerApiKey = ''
let fcmToken = ''

export function setWorkerConfig(url: string, apiKey: string, token: string) {
  workerUrl = url
  workerApiKey = apiKey
  fcmToken = token
}

// ── Remote (Worker) scheduling ─────────────────────────────────────────────

// Všechny budoucí připomínky se registrují hned (dřív jen ty do 24 h). Na iOS
// appka v pozadí nic neplánuje, takže vzdálenější připomínka by se jinak
// ztratila, pokud bys appku mezitím neotevřel.

async function workerSchedule(taskId: string, title: string, notifyAtMs: number) {
  if (!workerUrl || !workerApiKey || !fcmToken) return
  // Dočasné ID (optimistické přidání) ještě nemá stálé ID z Firestore
  if (taskId.startsWith('temp_')) return
  // Skip KV write if we've already registered this exact notifyAt (survives page reloads)
  if (workerRegistered.get(taskId) === notifyAtMs) return
  try {
    const res = await fetch(`${workerUrl}/api/schedule`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${workerApiKey}`,
      },
      body: JSON.stringify({ taskId, title, notifyAt: notifyAtMs, fcmToken }),
    })
    if (!res.ok) {
      console.warn('Worker odmítl naplánování připomínky:', res.status)
      return
    }
    workerRegistered.set(taskId, notifyAtMs)
    saveWorkerRegistered(workerRegistered)
  } catch {
    // Network failure — local fallback still covers the case
  }
}

async function workerCancel(taskId: string) {
  if (!workerUrl || !workerApiKey) return
  // Rušit jen to, co jsme opravdu zaregistrovali (jinak by každý splněný úkol
  // při každém překreslení poslal DELETE na Worker)
  if (!workerRegistered.has(taskId)) return
  workerRegistered.delete(taskId)
  saveWorkerRegistered(workerRegistered)
  try {
    await fetch(`${workerUrl}/api/schedule/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${workerApiKey}` },
    })
  } catch { /* ignore */ }
}

// ── Local (setTimeout) scheduling ─────────────────────────────────────────

async function showLocalNotification(taskId: string, title: string, body: string) {
  const base = `${location.origin}${import.meta.env.BASE_URL}`
  const icon = `${base}pwa-192x192.png`
  const badge = `${base}badge-96x96.png` // monochrome for Android status bar
  const opts: NotificationOptions = {
    body,
    icon,
    badge,
    tag: `folio-${taskId}`,
    // @ts-ignore — `renotify` is valid but missing from older TS lib types
    renotify: true,
    data: { url: base },
  }

  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready
      await reg.showNotification(`⏰ ${title}`, opts)
      return
    } catch { /* fall through */ }
  }

  if (Notification.permission === 'granted') {
    new Notification(`⏰ ${title}`, opts)
  }
}

// ── Public API ─────────────────────────────────────────────────────────────

export function scheduleTaskNotification(
  taskId: string,
  taskTitle: string,
  notifyAtMs: number
) {
  if (notifiedMap.get(taskId) === notifyAtMs) return

  cancelTaskNotification(taskId)

  const delay = notifyAtMs - Date.now()
  if (delay < -60_000) return // already missed by more than 1 minute

  const actualDelay = Math.max(0, delay)

  // Local timeout — fires if tab is still open
  const timeoutId = setTimeout(async () => {
    timers.delete(taskId)
    notifiedMap.set(taskId, notifyAtMs)
    // Časovač se opozdil (iOS uspal appku) → push z Workeru už nejspíš dorazil
    if (Date.now() - notifyAtMs > 90_000 && workerRegistered.has(taskId)) {
      workerRegistered.delete(taskId)
      saveWorkerRegistered(workerRegistered)
      return
    }
    await showLocalNotification(taskId, taskTitle, 'Připomínka úkolu')
    // Once fired locally, cancel from Worker to avoid duplicate
    workerCancel(taskId)
  }, actualDelay)

  timers.set(taskId, { timeoutId })

  // Remote Worker — fires even if app is closed
  workerSchedule(taskId, taskTitle, notifyAtMs)
}

export function cancelTaskNotification(taskId: string) {
  const t = timers.get(taskId)
  if (t) {
    clearTimeout(t.timeoutId)
    timers.delete(taskId)
  }
  workerCancel(taskId)
}

/** Call when a task is updated so the next scheduleTaskNotification re-fires */
export function resetNotifiedStatus(taskId: string) {
  notifiedMap.delete(taskId)
}

export function clearAllScheduled() {
  for (const { timeoutId } of timers.values()) clearTimeout(timeoutId)
  timers.clear()
}
