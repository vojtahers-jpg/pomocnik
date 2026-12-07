import type { Job, Expense, Goal, BusinessSettings, EarningsCheckpoint } from '../types'

const monthStart = (y: number, m: number) => new Date(y, m, 1).getTime()
const monthShort = new Intl.DateTimeFormat('cs-CZ', { month: 'short' })
const monthLong = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric' })

/** Kdy zakázka „vydělala“: datum platby, u starších záznamů datum zakázky. */
export const paidTime = (j: Job) => j.paidAt ?? j.date

export interface MonthBar {
  key: string
  label: string
  name: string // „prosinec 2026“
  income: number
  expense: number
}

export interface BusinessStats {
  jobsThisMonth: number
  earnedMonth: number
  earnedPrevMonth: number
  changePct: number | null
  pending: number // vyfakturováno, nezaplaceno
  pendingCount: number
  overdueCount: number // po splatnosti
  pipeline: number // domluveno + rozpracováno
  expensesMonth: number
  profitMonth: number
  taxReserve: number
  afterTax: number
  avgJob: number
  earnedYear: number
  months: MonthBar[]
  topClients: { client: string; total: number; count: number }[]
  targetPct: number | null
}

export function computeBusinessStats(
  jobs: Job[],
  expenses: Expense[],
  settings: BusinessSettings,
  now: Date = new Date(),
): BusinessStats {
  const y = now.getFullYear()
  const m = now.getMonth()
  const thisStart = monthStart(y, m)
  const nextStart = monthStart(y, m + 1)
  const prevStart = monthStart(y, m - 1)
  const yearAgo = monthStart(y, m - 11)
  const inRange = (t: number, a: number, b: number) => t >= a && t < b

  const paid = jobs.filter((j) => j.status === 'paid')
  const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + (x.amount || 0), 0)

  const earnedMonth = sum(paid.filter((j) => inRange(paidTime(j), thisStart, nextStart)))
  const earnedPrevMonth = sum(paid.filter((j) => inRange(paidTime(j), prevStart, thisStart)))
  const invoiced = jobs.filter((j) => j.status === 'invoiced')
  const expensesMonth = sum(expenses.filter((e) => inRange(e.date, thisStart, nextStart)))
  const profitMonth = earnedMonth - expensesMonth
  const taxReserve = Math.max(0, profitMonth) * (settings.taxPercent || 0) / 100

  const paidYear = paid.filter((j) => inRange(paidTime(j), yearAgo, nextStart))

  const months: MonthBar[] = []
  for (let i = 11; i >= 0; i--) {
    const a = monthStart(y, m - i)
    const b = monthStart(y, m - i + 1)
    const d = new Date(a)
    months.push({
      key: `${d.getFullYear()}-${d.getMonth() + 1}`,
      label: monthShort.format(d).replace('.', ''),
      name: monthLong.format(d),
      income: sum(paid.filter((j) => inRange(paidTime(j), a, b))),
      expense: sum(expenses.filter((e) => inRange(e.date, a, b))),
    })
  }

  const byClient = new Map<string, { client: string; total: number; count: number }>()
  for (const j of paidYear) {
    const name = j.client?.trim() || 'Bez klienta'
    const key = name.toLocaleLowerCase('cs')
    const c = byClient.get(key) ?? { client: name, total: 0, count: 0 }
    c.total += j.amount || 0
    c.count += 1
    byClient.set(key, c)
  }

  return {
    jobsThisMonth: jobs.filter((j) => inRange(j.date, thisStart, nextStart)).length,
    earnedMonth,
    earnedPrevMonth,
    changePct: earnedPrevMonth > 0 ? Math.round(((earnedMonth - earnedPrevMonth) / earnedPrevMonth) * 100) : null,
    pending: sum(invoiced),
    pendingCount: invoiced.length,
    overdueCount: invoiced.filter((j) => j.dueAt != null && j.dueAt < now.getTime()).length,
    pipeline: sum(jobs.filter((j) => j.status === 'agreed' || j.status === 'inProgress')),
    expensesMonth,
    profitMonth,
    taxReserve,
    afterTax: profitMonth - taxReserve,
    avgJob: paidYear.length ? sum(paidYear) / paidYear.length : 0,
    earnedYear: sum(paid.filter((j) => new Date(paidTime(j)).getFullYear() === y)),
    months,
    topClients: [...byClient.values()].sort((a, b) => b.total - a.total).slice(0, 3),
    targetPct: (() => {
      const top = monthlyCheckpoints(settings).slice(-1)[0]?.amount ?? 0
      return top > 0 ? Math.round((earnedMonth / top) * 100) : null
    })(),
  }
}

// ── Checkpointy měsíčního výdělku ─────────────────────────────────────────

/** Checkpointy seřazené od nejmenšího; starý jediný „měsíční cíl“ se bere jako jeden checkpoint. */
export function monthlyCheckpoints(settings: Pick<BusinessSettings, 'monthlyTarget' | 'checkpoints'>): EarningsCheckpoint[] {
  const list = (settings.checkpoints ?? []).filter((c) => c.amount > 0)
  if (list.length) return [...list].sort((a, b) => a.amount - b.amount)
  return settings.monthlyTarget > 0 ? [{ id: 'target', amount: settings.monthlyTarget, label: '' }] : []
}

export interface CheckpointState {
  checkpoint: EarningsCheckpoint
  reached: boolean
  /** poloha na pruhu 0–100 (vůči nejvyššímu checkpointu) */
  at: number
}

export function checkpointProgress(earned: number, checkpoints: EarningsCheckpoint[]) {
  const top = checkpoints[checkpoints.length - 1]?.amount ?? 0
  const states: CheckpointState[] = checkpoints.map((c) => ({
    checkpoint: c,
    reached: earned >= c.amount,
    at: top > 0 ? (c.amount / top) * 100 : 0,
  }))
  const next = states.find((s) => !s.reached)?.checkpoint ?? null
  return {
    states,
    pct: top > 0 ? Math.min(100, (earned / top) * 100) : 0,
    reachedCount: states.filter((s) => s.reached).length,
    next,
    remaining: next ? next.amount - earned : 0,
  }
}

// ── Cíle spoření ──────────────────────────────────────────────────────────

export interface GoalProgress {
  saved: number
  remaining: number
  pct: number
  monthlyRate: number // průměrné tempo spoření (Kč/měsíc)
  eta: Date | null // kdy bude cíl splněný při současném tempu
  neededPerMonth: number | null // kolik měsíčně je potřeba do termínu
  done: boolean
}

export function goalProgress(
  goal: Goal,
  opts: { now?: Date; autoSaveRate?: number } = {},
): GoalProgress {
  const now = opts.now ?? new Date()
  const saved = goal.deposits.reduce((s, d) => s + d.amount, 0)
  const remaining = Math.max(0, goal.target - saved)
  const done = remaining <= 0

  // Tempo: vklady za poslední 3 měsíce / 3; když žádné nejsou, odhad z automatického spoření
  const since = now.getTime() - 90 * 86_400_000
  const recent = goal.deposits.filter((d) => d.at >= since).reduce((s, d) => s + d.amount, 0)
  const monthlyRate = recent > 0 ? recent / 3 : opts.autoSaveRate ?? 0

  let eta: Date | null = null
  if (done) eta = now
  else if (monthlyRate > 0) {
    const months = Math.ceil(remaining / monthlyRate)
    eta = new Date(now.getFullYear(), now.getMonth() + months, 1)
  }

  let neededPerMonth: number | null = null
  if (!done && goal.deadline && goal.deadline > now.getTime()) {
    const d = new Date(goal.deadline)
    const monthsLeft = Math.max(1, (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth())
    neededPerMonth = remaining / monthsLeft
  }

  return {
    saved,
    remaining,
    pct: goal.target > 0 ? Math.min(100, Math.round((saved / goal.target) * 100)) : 0,
    monthlyRate,
    eta,
    neededPerMonth,
    done,
  }
}

/** Průměrný měsíční výdělek za poslední 3 celé měsíce (pro odhad automatického spoření). */
export function avgMonthlyEarned(jobs: Job[], now: Date = new Date()): number {
  const a = monthStart(now.getFullYear(), now.getMonth() - 3)
  const b = monthStart(now.getFullYear(), now.getMonth())
  return jobs
    .filter((j) => j.status === 'paid' && paidTime(j) >= a && paidTime(j) < b)
    .reduce((s, j) => s + j.amount, 0) / 3
}

// ── Export ────────────────────────────────────────────────────────────────

const csvCell = (v: string | number) => {
  const s = String(v)
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const isoDate = (ms: number | null | undefined) => {
  if (!ms) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** CSV se středníky (český Excel), období [from, to). */
export function toCsv(jobs: Job[], expenses: Expense[], from: number, to: number, labels: { status: Record<string, string>; category: Record<string, string> }): string {
  const rows: (string | number)[][] = [['Typ', 'Datum', 'Klient / kategorie', 'Popis', 'Částka (Kč)', 'Stav', 'Splatnost', 'Zaplaceno']]
  for (const j of jobs) {
    if (j.date < from || j.date >= to) continue
    rows.push(['Zakázka', isoDate(j.date), j.client, j.title, j.amount, labels.status[j.status], isoDate(j.dueAt), isoDate(j.paidAt)])
  }
  for (const e of expenses) {
    if (e.date < from || e.date >= to) continue
    rows.push(['Výdaj', isoDate(e.date), labels.category[e.category], e.title, -e.amount, '', '', ''])
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n')
}
