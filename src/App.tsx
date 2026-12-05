import { useState, useEffect, useCallback, useRef } from 'react'
import { useAuth } from './hooks/useAuth'
import { useTasks } from './hooks/useTasks'
import { subscribeSettings, saveSettings } from './lib/firestore'
import { TaskList } from './components/TaskList'
import { AddTask } from './components/AddTask'
import { ListSwitcher } from './components/ListSwitcher'
import { FilterBar } from './components/FilterBar'
import { Settings } from './components/Settings'
import { CalendarView } from './components/CalendarView'
import { Stats } from './components/Stats'
import type { FilterView, AppSettings, Task } from './types'
import { BUILTIN_LIST_IDS } from './types'
import { isOverdue, isToday } from './lib/parseCs'
import { TOAST, plural } from './lib/cs'
import {
  scheduleTaskNotification,
  cancelTaskNotification,
  resetNotifiedStatus,
  setWorkerConfig,
} from './lib/scheduler'
import { getMessagingInstance } from './lib/firebase'
import { getToken } from 'firebase/messaging'

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY
const WORKER_URL = import.meta.env.VITE_WORKER_URL ?? ''
const WORKER_API_KEY = import.meta.env.VITE_WORKER_API_KEY ?? ''

const DEFAULT_SETTINGS: AppSettings = { theme: 'dark', reminderLeadTime: 15 }
const DEFAULT_ACTIVE_LISTS = [...BUILTIN_LIST_IDS]

function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2500)
    return () => clearTimeout(t)
  }, [onDone])
  return <div className="toast">{message}</div>
}

export default function App() {
  const { user, loading: authLoading, signInWithGoogle, signOut } = useAuth()

  const [list, setList]               = useState<string>('today')
  // When the default tab is 'today', default filter should also be 'today'
  const [filter, setFilter]           = useState<FilterView>('today')
  const [addOpen, setAddOpen]         = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [calendarMode, setCalendarMode] = useState(false)
  const [settings, setSettings]       = useState<AppSettings>(DEFAULT_SETTINGS)
  const [toasts, setToasts]           = useState<{ id: number; msg: string }[]>([])

  const lastTapRef = useRef<number>(0)

  const activeLists = settings.activeLists ?? DEFAULT_ACTIVE_LISTS
  const activeListId = list === 'today' ? activeLists[0] ?? 'personal' : list

  const { tasks, allTasks, loading, addTask, toggleDone, removeTask, toggleStar, snoozeTask, patchTask } =
    useTasks(user?.uid ?? null, list, filter, (msg) => {
      const id = Date.now()
      setToasts((t) => [...t, { id, msg: `⚠️ ${msg}` }])
    })

  // Subscribe to settings
  useEffect(() => {
    if (!user) return
    const unsub = subscribeSettings(user.uid, (s) => setSettings(s))
    return unsub
  }, [user?.uid])

  // Theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme)
  }, [settings.theme])

  // ── FCM token + Cloudflare Worker config ──────────────────────────────────
  // Get FCM token when notification permission is granted, then tell the
  // scheduler about the Worker so it can schedule server-side reminders.
  const [fcmToken, setFcmToken] = useState<string>('')
  useEffect(() => {
    if (typeof Notification === 'undefined') return
    if (Notification.permission !== 'granted') return

    getMessagingInstance().then(async (messaging) => {
      if (!messaging) return
      try {
        const swReg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
        const opts = swReg
          ? { vapidKey: VAPID_KEY, serviceWorkerRegistration: swReg }
          : { vapidKey: VAPID_KEY }
        const token = await getToken(messaging, opts)
        setFcmToken(token)
        setWorkerConfig(WORKER_URL, WORKER_API_KEY, token)
        if (user?.uid) saveSettings(user.uid, { fcmToken: token })
      } catch (e) {
        console.warn('FCM token error', e)
      }
    })
  // Re-run if permission changes (user grants in Settings) or user logs in
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid])

  // ── Local notification scheduler ──────────────────────────────────────────
  // No backend needed — schedule directly in the browser.
  // ServiceWorkerRegistration.showNotification() works even when the tab is
  // backgrounded (unlike `new Notification()`).
  useEffect(() => {
    if (typeof Notification === 'undefined') return

    // Auto-request permission the first time there are tasks with reminders
    const needsPermission = allTasks.some(
      (t) => !t.done && (t.reminderAt || t.dueDate)
    )
    if (needsPermission && Notification.permission === 'default') {
      Notification.requestPermission()
      return
    }

    if (Notification.permission !== 'granted') return

    const leadMs = (settings.reminderLeadTime ?? 15) * 60_000

    for (const task of allTasks) {
      if (task.done) {
        cancelTaskNotification(task.id)
        continue
      }

      // Determine notification timestamp
      let notifyAt: number | undefined
      if (task.reminderAt) {
        notifyAt = task.reminderAt
      } else if (task.dueDate != null && task.reminderLeadTime != null) {
        notifyAt = task.dueDate - task.reminderLeadTime * 60_000
      } else if (task.dueDate != null) {
        notifyAt = task.dueDate - leadMs
      }

      if (notifyAt != null) {
        scheduleTaskNotification(task.id, task.text, notifyAt)
      }
    }
  }, [allTasks, settings.reminderLeadTime])

  // Re-check for missed notifications when app comes back to foreground
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const leadMs = (settings.reminderLeadTime ?? 15) * 60_000
        for (const task of allTasks) {
          if (task.done) continue
          let notifyAt: number | undefined
          if (task.reminderAt) notifyAt = task.reminderAt
          else if (task.dueDate != null && task.reminderLeadTime != null) notifyAt = task.dueDate - task.reminderLeadTime * 60_000
          else if (task.dueDate != null) notifyAt = task.dueDate - leadMs
          if (notifyAt != null) scheduleTaskNotification(task.id, task.text, notifyAt)
        }
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [allTasks, settings.reminderLeadTime])

  // Global visual viewport tracker — sets --keyboard-height CSS variable
  // baseHeight is captured at mount (no keyboard yet) as the stable reference.
  // iOS: window.innerHeight shrinks with keyboard, but we only care about vv.height
  // Android: window.innerHeight stays fixed
  // Both: vv.height is the visible area above the keyboard. baseHeight - vv.height = keyboard height.
  useEffect(() => {
    const root = document.documentElement
    const vv = window.visualViewport
    // snapshot before any keyboard opens; use screen.availHeight as most stable value
    const baseHeight = vv?.height ?? window.innerHeight
    const update = () => {
      if (!vv) return
      const kbHeight = Math.max(0, baseHeight - vv.height)
      root.style.setProperty('--keyboard-height', `${kbHeight}px`)
      root.style.setProperty('--vvh', `${vv.height}px`)
    }
    vv?.addEventListener('resize', update)
    vv?.addEventListener('scroll', update)
    update()
    return () => {
      vv?.removeEventListener('resize', update)
      vv?.removeEventListener('scroll', update)
    }
  }, [])

  // URL shortcut ?action=add
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('action') === 'add') {
      setAddOpen(true)
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  const toast = useCallback((msg: string) => {
    const id = Date.now()
    setToasts((t) => [...t, { id, msg }])
  }, [])

  const handleToggleDone = useCallback(
    async (id: string) => { await toggleDone(id); cancelTaskNotification(id); toast(TOAST.done) },
    [toggleDone, toast]
  )

  const handleDelete = useCallback(
    async (id: string) => { await removeTask(id); cancelTaskNotification(id); toast(TOAST.deleted) },
    [removeTask, toast]
  )

  const handleSnooze = useCallback(
    async (id: string) => { await snoozeTask(id); resetNotifiedStatus(id); toast(TOAST.snoozed) },
    [snoozeTask, toast]
  )

  const handlePatchNote = useCallback(
    async (id: string, note: string) => { await patchTask(id, { note }) },
    [patchTask]
  )

  // Double-tap anywhere on page (except interactive elements) → add task
  const handleDoubleTap = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    const tag = (e.target as HTMLElement).closest(
      'button, a, input, textarea, select, [role=button], .task-item, .settings-drawer, .add-task-panel'
    )
    if (tag || addOpen || settingsOpen) return
    const now = Date.now()
    if (now - lastTapRef.current < 350) {
      e.preventDefault() // prevent double-tap zoom / text selection
      setAddOpen(true)
      lastTapRef.current = 0
    } else {
      lastTapRef.current = now
    }
  }, [addOpen, settingsOpen])

  const handleThemeToggle = async () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark'
    setSettings((s) => ({ ...s, theme: next }))
    if (user) await saveSettings(user.uid, { theme: next })
  }

  const handleAddTask = (task: Omit<Task, 'id'>) => {
    addTask(task)
    toast(TOAST.added)
  }

  const overdueCount = allTasks.filter((t) => !t.done && t.dueDate && isOverdue(t.dueDate)).length
  const openCount = allTasks.filter((t) => !t.done).length
  const todayCount = allTasks.filter((t) => !t.done && t.dueDate && isToday(t.dueDate)).length
  const starredCount = allTasks.filter((t) => !t.done && t.starred).length

  if (authLoading) {
    return (
      <div className="loading-screen">
        <div className="loading-title">folio</div>
        <div className="loading-sub">načítám</div>
      </div>
    )
  }

  return (
    <div
      className="app-shell"
      onTouchStart={handleDoubleTap}
      onDoubleClick={handleDoubleTap}
    >
      <aside className="desktop-rail" aria-label="Přehled">
        <div>
          <div className="desktop-kicker">folio.</div>
          <div className="desktop-date">
            {new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}
          </div>
        </div>

        <div className="desktop-metrics">
          <div className="desktop-metric">
            <span>Otevřené</span>
            <strong>{openCount}</strong>
          </div>
          <div className="desktop-metric">
            <span>Dnes</span>
            <strong>{todayCount}</strong>
          </div>
          <div className="desktop-metric">
            <span>S hvězdičkou</span>
            <strong>{starredCount}</strong>
          </div>
          <div className="desktop-metric urgent">
            <span>Po termínu</span>
            <strong>{overdueCount}</strong>
          </div>
        </div>
      </aside>

      <main className="app-main">
        {/* Header */}
        <header className="app-header">
          <h1 className="app-title font-serif">
            folio<span>.</span>
          </h1>
          <div className="header-actions">
            <div
              className={`auth-chip${user && !user.isAnonymous ? ' signed-in' : ''}`}
              onClick={() => setSettingsOpen(true)}
              role="button"
              tabIndex={0}
            >
              <span className="dot" />
              {user && !user.isAnonymous
                ? 'synchronizováno'
                : `host·${user?.uid?.slice(-4) ?? '…'}`}
            </div>
            <button
              className={`icon-btn${settingsOpen ? ' active' : ''}`}
              onClick={() => setSettingsOpen(true)}
              aria-label="Nastavení"
            >
              {/* Cog / settings icon */}
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.3"/>
                <path d="M8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.06 1.06M11.54 11.54l1.06 1.06M3.4 12.6l1.06-1.06M11.54 4.46l1.06-1.06" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M6.2 1.9A6.5 6.5 0 0 1 9.8 1.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                <path d="M6.2 14.1A6.5 6.5 0 0 0 9.8 14.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                <path d="M1.9 6.2A6.5 6.5 0 0 0 1.9 9.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                <path d="M14.1 6.2A6.5 6.5 0 0 1 14.1 9.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
              </svg>
            </button>
          </div>
        </header>

        {/* Statistiky */}
        {!calendarMode && <Stats tasks={allTasks} />}

        {/* Overdue banner */}
        {overdueCount > 0 && filter !== 'overdue' && !calendarMode && (
          <div className="overdue-banner" onClick={() => setFilter('overdue')} style={{ cursor: 'pointer' }}>
            {overdueCount} {plural(overdueCount, 'úkol', 'úkoly', 'úkolů')} po termínu → klepni pro zobrazení
          </div>
        )}

        {/* List tabs + calendar toggle */}
        <ListSwitcher
          active={list}
          tasks={allTasks}
          activeLists={activeLists}
          onChange={(l) => { setList(l); setFilter(l === 'today' ? 'today' : 'all') }}
          calendarMode={calendarMode}
          onCalendarToggle={() => setCalendarMode((m) => !m)}
        />

        {calendarMode ? (
          /* Calendar view */
          <CalendarView
            tasks={allTasks}
            onToggleDone={handleToggleDone}
            onDelete={handleDelete}
            onSnooze={handleSnooze}
          />
        ) : (
          <>
            {/* Filter bar — swipe on it to change filter */}
            <FilterBar active={filter} tasks={allTasks} onChange={setFilter} />

            {/* Task list — double-tap empty area opens AddTask */}
            <TaskList
              tasks={tasks}
              filter={filter}
              loading={loading}
              showList={list === 'today'}
              onToggleDone={handleToggleDone}
              onDelete={handleDelete}
              onStar={toggleStar}
              onSnooze={handleSnooze}
              onPatchNote={handlePatchNote}
              onPatch={patchTask}
            />
          </>
        )}
      </main>

      {/* FAB — hidden when panel open */}
      <button
        className={`add-task-fab${addOpen ? ' open' : ''}`}
        onClick={() => setAddOpen(true)}
        aria-label="Přidat úkol"
      >
        +
      </button>

      {/* Backdrop */}
      {addOpen && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 98 }}
          onClick={() => setAddOpen(false)}
        />
      )}

      {/* Add task panel */}
      <AddTask
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={handleAddTask}
        activeList={activeListId}
        uid={user?.uid ?? ''}
        defaultReminderLeadTime={settings.reminderLeadTime ?? 15}
        activeLists={activeLists}
      />

      {/* Settings */}
      <Settings
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={user}
        settings={settings}
        onSignInWithGoogle={signInWithGoogle}
        onSignOut={signOut}
        onThemeToggle={handleThemeToggle}
      />

      {/* Toasts */}
      <div className="toast-container">
        {toasts.map(({ id, msg }) => (
          <Toast
            key={id}
            message={msg}
            onDone={() => setToasts((t) => t.filter((x) => x.id !== id))}
          />
        ))}
      </div>
    </div>
  )
}
