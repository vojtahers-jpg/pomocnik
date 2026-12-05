import { useCallback, useMemo, useRef, useState } from 'react'
import type { Job, Expense, Goal, Task, BusinessSettings, JobStatus } from '../../types'
import { JOB_STATUSES } from '../../types'
import type { useBusiness } from '../../hooks/useBusiness'
import type { BusinessStats } from '../../lib/businessStats'
import { goalProgress, avgMonthlyEarned } from '../../lib/businessStats'
import { formatCZK } from '../../lib/money'
import { Overview } from './Overview'
import { JobsList } from './JobsList'
import { ExpensesList } from './ExpensesList'
import { GoalsList } from './GoalsList'
import { BusinessTabBar, BIZ_TAB_ORDER, type BizTab } from './BusinessTabBar'
import { useSectionSwipe } from '../../hooks/useSectionSwipe'
import { BusinessSheet, type SheetKind, type JobDraft } from './BusinessSheet'

const HIDE_KEY = 'folio_hide_amounts'
const TAB_KEY = 'folio_biz_tab'

interface Props {
  biz: ReturnType<typeof useBusiness>
  stats: BusinessStats
  settings: BusinessSettings
  tasks: {
    all: Task[]
    add: (t: Omit<Task, 'id'>) => void
    toggleDone: (id: string) => void
    remove: (id: string) => void
    patch: (id: string, p: Partial<Task>) => void
  }
  reminderListId: string
  toast: (msg: string) => void
}

/** Úkol „Zkontrolovat platbu“ v den splatnosti v 9:00 */
const dueReminderTime = (dueAt: number) => {
  const d = new Date(dueAt)
  d.setHours(9, 0, 0, 0)
  return d.getTime()
}

export function BusinessMode({ biz, stats, settings, tasks, reminderListId, toast }: Props) {
  const [tab, setTabState] = useState<BizTab>(() => (localStorage.getItem(TAB_KEY) as BizTab) || 'overview')
  const setTab = (t: BizTab) => { setTabState(t); localStorage.setItem(TAB_KEY, t) }
  const paneRef = useRef<HTMLDivElement>(null)
  const [swipeDir, viewRef] = useSectionSwipe(paneRef, BIZ_TAB_ORDER, tab, setTab)

  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1')
  const toggleHidden = () => setHidden((h) => { localStorage.setItem(HIDE_KEY, h ? '0' : '1'); return !h })

  const [sheet, setSheet] = useState<{ open: boolean; kind: SheetKind; job?: Job | null; expense?: Expense | null; goal?: Goal | null }>({
    open: false, kind: 'job',
  })
  const closeSheet = () => setSheet((s) => ({ ...s, open: false }))

  const autoSaveRate = useMemo(
    () => (settings.autoSavePercent > 0 ? (avgMonthlyEarned(biz.jobs) * settings.autoSavePercent) / 100 : 0),
    [biz.jobs, settings.autoSavePercent],
  )
  const autoGoalId = settings.autoSaveGoalId && biz.goals.some((g) => g.id === settings.autoSaveGoalId)
    ? settings.autoSaveGoalId
    : biz.goals[0]?.id ?? null

  const goalsWithProgress = useMemo(
    () => biz.goals.map((goal) => ({
      goal,
      progress: goalProgress(goal, { autoSaveRate: goal.id === autoGoalId ? autoSaveRate : 0 }),
    })),
    [biz.goals, autoGoalId, autoSaveRate],
  )

  // ── Propojení zakázek s úkoly a spořením ────────────────────────────────

  const linkedTask = useCallback((jobId: string) => tasks.all.find((t) => t.jobId === jobId && !t.done), [tasks.all])

  const createPaymentTask = (jobId: string, j: { client: string; title: string; dueAt?: number | null }) => {
    if (!j.dueAt) return
    const now = Date.now()
    tasks.add({
      text: `Zkontrolovat platbu – ${j.client || j.title}`,
      listId: reminderListId,
      done: false,
      starred: false,
      dueDate: dueReminderTime(j.dueAt),
      jobId,
      createdAt: now,
      updatedAt: now,
    })
  }

  const autoSave = (j: { amount: number; title: string; client: string }) => {
    const goal = biz.goals.find((g) => g.id === autoGoalId)
    if (!goal || settings.autoSavePercent <= 0) return
    const amount = Math.round((j.amount * settings.autoSavePercent) / 100)
    if (amount <= 0) return
    biz.addDeposit(goal.id, amount, `${settings.autoSavePercent} % z ${j.title || j.client}`)
    toast(`Odloženo ${formatCZK(amount)} na ${goal.name}`)
  }

  const onPaid = (job: { id: string; amount: number; title: string; client: string }) => {
    const t = linkedTask(job.id)
    if (t) tasks.toggleDone(t.id)
    autoSave(job)
  }

  const saveJob = async (draft: JobDraft, prev: Job | null) => {
    if (!prev) {
      const id = await biz.addJob(draft)
      if (!id) return
      if (draft.status === 'paid') autoSave(draft)
      else createPaymentTask(id, draft)
      toast('Zakázka přidána')
      return
    }
    await biz.patchJob(prev.id, draft)
    const t = linkedTask(prev.id)
    if (draft.status === 'paid') {
      if (prev.status !== 'paid') onPaid({ ...draft, id: prev.id })
    } else if (draft.dueAt && t && draft.dueAt !== prev.dueAt) {
      tasks.patch(t.id, { dueDate: dueReminderTime(draft.dueAt), notifiedAt: undefined })
    } else if (draft.dueAt && !t) {
      createPaymentTask(prev.id, draft)
    } else if (!draft.dueAt && t) {
      tasks.remove(t.id)
    }
    toast('Uloženo')
  }

  const advance = (job: Job) => {
    const next = JOB_STATUSES[JOB_STATUSES.indexOf(job.status) + 1] as JobStatus | undefined
    if (!next) return
    const patch: Partial<Job> = { status: next }
    if (next === 'invoiced' && !job.dueAt) {
      // Výchozí splatnost 14 dní
      const d = new Date()
      d.setDate(d.getDate() + 14)
      d.setHours(12, 0, 0, 0)
      patch.dueAt = d.getTime()
      createPaymentTask(job.id, { ...job, dueAt: patch.dueAt })
      toast('Vyfakturováno, splatnost za 14 dní')
    }
    if (next === 'paid') {
      patch.paidAt = Date.now()
      onPaid(job)
      if (settings.autoSavePercent <= 0 || !autoGoalId) toast(`Zaplaceno ${formatCZK(job.amount)}`)
    }
    biz.patchJob(job.id, patch)
  }

  const deleteJob = (job: Job) => {
    const t = linkedTask(job.id)
    if (t) tasks.remove(t.id)
    biz.removeJob(job.id)
    toast('Zakázka smazána')
  }

  // ── „+“ podle záložky ───────────────────────────────────────────────────
  const openAdd = () => {
    const kind: SheetKind = tab === 'expenses' ? 'expense' : tab === 'goals' ? 'goal' : 'job'
    setSheet({ open: true, kind })
  }
  const fabLabel = tab === 'expenses' ? 'Přidat výdaj' : tab === 'goals' ? 'Přidat cíl' : 'Přidat zakázku'

  return (
    <>
      <div ref={viewRef} className={`biz-view${hidden ? ' amounts-hidden' : ''}`}>
        <div key={tab} ref={paneRef} className={`section-pane${swipeDir ? ` enter-${swipeDir}` : ''}`}>
        {tab === 'overview' && (
          <Overview
            stats={stats}
            settings={settings}
            goals={goalsWithProgress}
            hidden={hidden}
            onToggleHidden={toggleHidden}
            onOpenJobs={() => setTab('jobs')}
            onOpenGoals={() => setTab('goals')}
          />
        )}
        {tab === 'jobs' && (
          <JobsList jobs={biz.jobs} onEdit={(job) => setSheet({ open: true, kind: 'job', job })} onAdvance={advance} />
        )}
        {tab === 'expenses' && (
          <ExpensesList expenses={biz.expenses} onEdit={(expense) => setSheet({ open: true, kind: 'expense', expense })} />
        )}
        {tab === 'goals' && (
          <GoalsList
            goals={goalsWithProgress}
            autoSave={{ percent: settings.autoSavePercent, goalId: autoGoalId }}
            onEdit={(goal) => setSheet({ open: true, kind: 'goal', goal })}
            onDeposit={(goal) => setSheet({ open: true, kind: 'deposit', goal })}
            onRemoveDeposit={(gid, did) => { biz.removeDeposit(gid, did); toast('Vklad smazán') }}
          />
        )}
        </div>
      </div>

      <BusinessTabBar active={tab} badge={stats.overdueCount} onChange={setTab} />

      <button className={`add-task-fab${sheet.open ? ' open' : ''}`} onClick={openAdd} aria-label={fabLabel}>+</button>

      <div className={`sheet-backdrop${sheet.open ? ' open' : ''}`} onClick={closeSheet} aria-hidden="true" />

      <BusinessSheet
        open={sheet.open}
        kind={sheet.kind}
        job={sheet.job}
        expense={sheet.expense}
        goal={sheet.goal}
        onClose={closeSheet}
        onSaveJob={saveJob}
        onDeleteJob={deleteJob}
        favorites={biz.favorites}
        onSaveFavorite={(f) => { biz.addFavorite(f); toast('Uloženo do oblíbených') }}
        onDeleteFavorite={(f) => { biz.removeFavorite(f.id); toast('Odebráno z oblíbených') }}
        onSaveExpense={(d, prev) => {
          if (prev) { biz.patchExpense(prev.id, d); toast('Uloženo') }
          else { biz.addExpense(d); toast('Výdaj přidán') }
        }}
        onDeleteExpense={(e) => { biz.removeExpense(e.id); toast('Výdaj smazán') }}
        onSaveGoal={(d, prev) => {
          if (prev) { biz.patchGoal(prev.id, d); toast('Uloženo') }
          else { biz.addGoal(d); toast('Cíl vytvořen') }
        }}
        onDeleteGoal={(g) => { biz.removeGoal(g.id); toast('Cíl smazán') }}
        onDeposit={(g, amount, note) => { biz.addDeposit(g.id, amount, note || undefined); toast(`Vloženo ${formatCZK(amount)} na ${g.name}`) }}
      />
    </>
  )
}
