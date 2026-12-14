import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useAuth } from './hooks/useAuth'
import { useTasks } from './hooks/useTasks'
import { subscribeSettings, saveSettings } from './lib/firestore'
import { TaskList } from './components/TaskList'
import { AddTask } from './components/AddTask'
import { ListSwitcher } from './components/ListSwitcher'
import { FilterBar, FILTERS } from './components/FilterBar'
import { useSectionSwipe } from './hooks/useSectionSwipe'
import { Settings } from './components/Settings'
import { CalendarView } from './components/CalendarView'
import { Stats } from './components/Stats'
import type { FilterView, AppSettings, Task } from './types'
import { BUILTIN_LIST_IDS, ALL_LISTS_ID } from './types'
import { isOverdue, isToday } from './lib/parseCs'
import { TOAST, plural } from './lib/cs'
import {
  scheduleTaskNotification,
  cancelTaskNotification,
  resetNotifiedStatus,
} from './lib/scheduler'
import { useNotifications } from './hooks/useNotifications'
import { PushBanner } from './components/PushBanner'
import { IconCalendar, IconSettings, IconHistory } from './components/Icons'
import { ModeMenu } from './components/ModeMenu'
import { GymMode } from './features/gym/GymMode'
import { DEFAULT_GYM_SETTINGS } from './features/gym/types'
import { nextWeighIn, matchesWeighIn } from './features/gym/gymStats'
import { TaskHistory } from './components/TaskHistory'
import { TaskEditSheet } from './components/TaskEditSheet'
import { WeeklyView } from './components/WeeklyView'
import { useWeekly } from './hooks/useWeekly'
import { useBusiness } from './hooks/useBusiness'
import { computeBusinessStats } from './lib/businessStats'
import { BusinessMode } from './components/business/BusinessMode'
import { Money } from './components/business/shared'
import type { AppMode } from './types'
import { DEFAULT_BUSINESS_SETTINGS } from './types'

const MODE_KEY = 'folio_mode'

const DEFAULT_SETTINGS: AppSettings = { theme: 'system', reminderLeadTime: 15 }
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

  // Čip seznamu: výchozí „Všechny“; jediné „Dnes“ je spodní záložka (filter)
  const [list, setList]               = useState<string>(ALL_LISTS_ID)
  const [filter, setFilter]           = useState<FilterView>('today')
  const [addOpen, setAddOpen]         = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [calendarMode, setCalendarMode] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [settings, setSettings]       = useState<AppSettings>(DEFAULT_SETTINGS)
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [toasts, setToasts]           = useState<{ id: number; msg: string }[]>([])
  const [mode, setMode]               = useState<AppMode>(() => (localStorage.getItem(MODE_KEY) as AppMode) || 'tasks')
  const business = mode === 'business'
  const gym = mode === 'gym'
  const tasksMode = mode === 'tasks'

  const lastTapRef = useRef<number>(0)

  const activeLists = settings.activeLists ?? DEFAULT_ACTIVE_LISTS
  const activeListId = list === ALL_LISTS_ID ? activeLists[0] ?? 'personal' : list

  const { tasks, allTasks, loading, addTask, toggleDone, removeTask, toggleStar, snoozeTask, patchTask } =
    useTasks(user?.uid ?? null, list, filter, (msg) => {
      const id = Date.now()
      setToasts((t) => [...t, { id, msg: `⚠️ ${msg}` }])
    })

  // Subscribe to settings
  useEffect(() => {
    if (!user) return
    const unsub = subscribeSettings(user.uid, (s) => { setSettings(s); setSettingsLoaded(true) })
    return unsub
  }, [user?.uid])

  // Režim: úkoly ↔ podnikání (podnikání má vlastní barvy „grafit a limetka“, viz business.css)
  useEffect(() => {
    localStorage.setItem(MODE_KEY, mode)
    document.documentElement.dataset.mode = mode
  }, [mode])

  const switchMode = (next: AppMode) => {
    setAddOpen(false)
    setCalendarMode(false)
    setMode(next)
  }

  // ── Podnikání ─────────────────────────────────────────────────────────────
  const biz = useBusiness(user?.uid ?? null, (msg) => {
    const id = Date.now()
    setToasts((t) => [...t, { id, msg: `⚠️ ${msg}` }])
  })
  const bizSettings = { ...DEFAULT_BUSINESS_SETTINGS, ...settings.business }
  const gymSettings = { ...DEFAULT_GYM_SETTINGS, ...settings.gym }
  // Týdenní cíle (záložka Týden) – bez času, jen na odškrtnutí
  const weekly = useWeekly(user?.uid ?? null, (msg) => {
    const id = Date.now()
    setToasts((t) => [...t, { id, msg: `⚠️ ${msg}` }])
  })
  const bizStats = useMemo(
    () => computeBusinessStats(biz.jobs, biz.expenses, bizSettings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [biz.jobs, biz.expenses, settings.business],
  )

  // ── Gym: týdenní připomínka vážení = opakovaný úkol (notifikace jako u ostatních úkolů) ──
  const weighTask = allTasks.find((t) => t.kind === 'weighIn' && !t.done) ?? null
  const weighSync = useRef('')
  useEffect(() => {
    if (!user || !settingsLoaded || loading) return
    const { weighDay, weighTime } = gymSettings
    const open = allTasks.filter((t) => t.kind === 'weighIn' && !t.done)
    // Právě odškrtnuté opakování zakládá další výskyt samo – nepřidávat duplicitní
    if (!open.length && weighDay != null && allTasks.some((t) => t.kind === 'weighIn' && t.done && Date.now() - (t.completedAt ?? 0) < 15_000)) return
    const key = `${weighDay}|${weighTime}|${open.map((t) => `${t.id}:${t.dueDate}`).join(',')}`
    if (weighSync.current === key) return
    weighSync.current = key
    if (weighDay == null) { open.forEach((t) => removeTask(t.id)); return }
    open.slice(1).forEach((t) => removeTask(t.id)) // nikdy víc než jedna
    const first = open[0]
    if (!first) {
      const now = Date.now()
      addTask({
        text: 'Zvážit se ⚖️',
        listId: activeLists[0] ?? 'personal',
        done: false,
        starred: false,
        dueDate: nextWeighIn(weighDay, weighTime),
        reminderLeadTime: 0,
        recurring: 'weekly',
        kind: 'weighIn',
        createdAt: now,
        updatedAt: now,
      })
    } else if (!first.dueDate || !matchesWeighIn(first.dueDate, weighDay, weighTime)) {
      patchTask(first.id, { dueDate: nextWeighIn(weighDay, weighTime), reminderLeadTime: 0, recurring: 'weekly' })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, settingsLoaded, loading, allTasks, gymSettings.weighDay, gymSettings.weighTime])

  // Theme
  useEffect(() => {
    // 'system' = bez atributu → řídí se prefers-color-scheme (viz index.css)
    const theme = settings.theme ?? 'system'
    if (theme === 'system') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', theme)
  }, [settings.theme])

  // ── Push notifikace (FCM token + Cloudflare Worker) ──────────────────────
  const push = useNotifications(user?.uid ?? null)

  // ── Plánování připomínek ──────────────────────────────────────────────────
  // Každá připomínka se plánuje dvakrát: lokálně (setTimeout, když je appka
  // otevřená) a na Cloudflare Worker (doručí push i při zavřené appce — na
  // iOS je to jediná spolehlivá cesta, protože iOS appku na pozadí uspí).
  // Oprávnění se zde NIKDY nežádá automaticky: iOS vyžaduje klepnutí.
  const scheduleAll = useCallback(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const leadMs = (settings.reminderLeadTime ?? 15) * 60_000
    for (const task of allTasks) {
      if (task.done) {
        cancelTaskNotification(task.id)
        continue
      }
      let notifyAt: number | undefined
      if (task.reminderAt) notifyAt = task.reminderAt
      else if (task.dueDate != null && task.reminderLeadTime != null) notifyAt = task.dueDate - task.reminderLeadTime * 60_000
      else if (task.dueDate != null) notifyAt = task.dueDate - leadMs
      if (notifyAt != null) scheduleTaskNotification(task.id, task.text, notifyAt)
    }
  }, [allTasks, settings.reminderLeadTime])

  // Přeplánovat při změně úkolů a jakmile je k dispozici FCM token
  useEffect(() => { scheduleAll() }, [scheduleAll, push.fcmToken, push.permission])

  // Po návratu do popředí znovu zkontrolovat (iOS mohl zmrazit časovače)
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') scheduleAll() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [scheduleAll])

  const hasReminderTasks = allTasks.some((t) => !t.done && (t.reminderAt || t.dueDate))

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

  // Vrátit hotový úkol mezi nesplněné (z historie). Opakovaný úkol už má další výskyt,
  // takže vrácený kus už neopakujeme.
  const handleRestore = useCallback(
    async (t: Task) => {
      await patchTask(t.id, { done: false, completedAt: null, ...(t.recurring ? { recurring: null } : {}) })
      toast('Vráceno mezi úkoly')
    },
    [patchTask, toast]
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
    if (tag || addOpen || settingsOpen || !tasksMode) return
    const now = Date.now()
    if (now - lastTapRef.current < 350) {
      e.preventDefault() // prevent double-tap zoom / text selection
      setAddOpen(true)
      lastTapRef.current = 0
    } else {
      lastTapRef.current = now
    }
  }, [addOpen, settingsOpen, tasksMode])

  const handleThemeChange = async (next: AppSettings['theme']) => {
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
  // Swipe mezi spodními záložkami (Vše / Dnes / Brzy / Po termínu)
  const paneRef = useRef<HTMLDivElement>(null)
  const [swipeDir, mainRef] = useSectionSwipe(paneRef, FILTERS, filter, setFilter, tasksMode && !calendarMode)

  // Úkoly bez termínu v aktuálním seznamu (pro prázdné „Dnes“)
  const undatedCount = allTasks.filter((t) => !t.done && !t.dueDate && (list === ALL_LISTS_ID || t.listId === list)).length
  const starredCount = allTasks.filter((t) => !t.done && t.starred).length

  if (authLoading) {
    return (
      <div className="loading-screen">
        <div className="loading-title app-logo">VH<span className="logo-dot">.</span></div>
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
          <div className="desktop-kicker app-logo">VH<span className="logo-dot">.</span></div>
          <div className="desktop-date">
            {new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}
          </div>
        </div>

        {business ? (
        <div className="desktop-metrics">
          <div className="desktop-metric">
            <span>Vyděláno tento měsíc</span>
            <strong><Money value={bizStats.earnedMonth} short /></strong>
          </div>
          <div className="desktop-metric">
            <span>Čeká na platbu</span>
            <strong><Money value={bizStats.pending} short /></strong>
          </div>
          <div className="desktop-metric">
            <span>Zisk</span>
            <strong><Money value={bizStats.profitMonth} short /></strong>
          </div>
          <div className="desktop-metric urgent">
            <span>Po splatnosti</span>
            <strong>{bizStats.overdueCount}</strong>
          </div>
        </div>
        ) : gym ? null : (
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
        )}
      </aside>

      <main className="app-main" ref={mainRef}>
        {/* Header */}
        <header className="app-header">
          <h1 className="app-logo" aria-label="Pomocník">
            VH<span className="logo-dot" aria-hidden="true">.</span>
          </h1>
          <div className="header-actions">
            <ModeMenu mode={mode} onChange={switchMode} />
            {tasksMode && <button
              className={`icon-btn${historyOpen ? ' active' : ''}`}
              onClick={() => setHistoryOpen(true)}
              aria-label="Historie hotových úkolů"
              title="Historie"
            >
              <IconHistory />
            </button>}
            {tasksMode && <button
              className={`icon-btn${calendarMode ? ' active' : ''}`}
              onClick={() => setCalendarMode((m) => !m)}
              aria-label="Kalendář"
              aria-pressed={calendarMode}
            >
              <IconCalendar />
            </button>}
            <button
              className={`icon-btn${settingsOpen ? ' active' : ''}`}
              onClick={() => setSettingsOpen(true)}
              aria-label="Nastavení"
            >
              <IconSettings />
            </button>
          </div>
        </header>

        {business ? (
          <BusinessMode
            biz={biz}
            stats={bizStats}
            settings={bizSettings}
            tasks={{ all: allTasks, add: addTask, toggleDone, remove: removeTask, patch: patchTask }}
            reminderListId={activeLists.includes('work') ? 'work' : activeListId}
            toast={toast}
          />
        ) : gym ? (
          <GymMode
            uid={user?.uid ?? null}
            settingsLoaded={settingsLoaded}
            settings={gymSettings}
            toast={toast}
            weighTask={weighTask}
            onWeighed={() => {
              // zapsaná váha splní připomínku tohoto týdne (opakování založí příští)
              if (weighTask?.dueDate && weighTask.dueDate - Date.now() < 3 * 86_400_000) toggleDone(weighTask.id)
            }}
          />
        ) : (<>
        {/* Statistiky */}
        {!calendarMode && <Stats tasks={allTasks} onOpenHistory={() => setHistoryOpen(true)} />}

        {/* Výzva k zapnutí připomínek */}
        {hasReminderTasks && !calendarMode && <PushBanner push={push} />}

        {/* Overdue banner */}
        {overdueCount > 0 && filter !== 'overdue' && !calendarMode && (
          <div className="overdue-banner" onClick={() => setFilter('overdue')} style={{ cursor: 'pointer' }}>
            {overdueCount} {plural(overdueCount, 'úkol', 'úkoly', 'úkolů')} po termínu → klepni pro zobrazení
          </div>
        )}

        {/* List tabs + calendar toggle (na záložce Týden seznamy nemají smysl) */}
        {filter !== 'week' && <ListSwitcher
          active={list}
          tasks={allTasks}
          activeLists={activeLists}
          onChange={setList}
          calendarMode={calendarMode}
          onCalendarToggle={() => setCalendarMode((m) => !m)}
        />}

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
            {/* Task list — double-tap empty area opens AddTask; key = nová sekce přijede ze strany */}
            <div key={filter} ref={paneRef} className={`section-pane${swipeDir ? ` enter-${swipeDir}` : ''}`}>
            {filter === 'week' ? (
              <WeeklyView
                goals={weekly.goals}
                onAdd={(g) => { weekly.add(g); toast('Přidáno do týdne') }}
                onSetCount={weekly.setCount}
                onPatch={weekly.patch}
                onRemove={(id) => { weekly.remove(id); toast('Smazáno') }}
              />
            ) : (
            <TaskList
              tasks={tasks}
              filter={filter}
              loading={loading}
              showList={list === ALL_LISTS_ID}
              undatedCount={undatedCount}
              onShowAll={() => setFilter('all')}
              onToggleDone={handleToggleDone}
              onDelete={handleDelete}
              onStar={toggleStar}
              onSnooze={handleSnooze}
              onPatchNote={handlePatchNote}
              onPatch={patchTask}
              onEdit={(t) => setEditId(t.id)}
            />
            )}
            </div>
          </>
        )}

        {/* Tab bar (telefon dole, desktop nahoře) — vždy viditelný, z kalendáře vrací do seznamu */}
        <FilterBar
          active={filter}
          tasks={allTasks}
          onChange={(f) => { setCalendarMode(false); setFilter(f) }}
        />
        </>)}
      </main>

      {/* FAB — hidden when panel open */}
      {tasksMode && <>
      <button
        className={`add-task-fab${addOpen || (filter === 'week' && !calendarMode) ? ' open' : ''}`}
        onClick={() => setAddOpen(true)}
        aria-label="Přidat úkol"
      >
        +
      </button>

      {/* Backdrop */}
      <div
        className={`sheet-backdrop${addOpen ? ' open' : ''}`}
        onClick={() => setAddOpen(false)}
        aria-hidden="true"
      />

      {/* Historie hotových úkolů + úprava úkolu (i hotového) */}
      <TaskHistory
        open={historyOpen}
        tasks={allTasks}
        onClose={() => setHistoryOpen(false)}
        onEdit={(t) => setEditId(t.id)}
        onRestore={handleRestore}
      />
      <TaskEditSheet
        task={allTasks.find((t) => t.id === editId) ?? null}
        activeLists={activeLists}
        onClose={() => setEditId(null)}
        onSave={(id, patch) => { patchTask(id, patch); toast('Uloženo') }}
        onDelete={(id) => { handleDelete(id) }}
      />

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
      </>}

      {/* Settings */}
      <Settings
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={user}
        settings={settings}
        onSignInWithGoogle={signInWithGoogle}
        onSignOut={signOut}
        onThemeChange={handleThemeChange}
        push={push}
        biz={biz}
        bizSettings={bizSettings}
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
