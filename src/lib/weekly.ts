import type { WeeklyGoal } from '../types'
import { MONTHS_GENITIVE } from './cs'

/**
 * Týdenní cíle: položky bez času, jen na odkliknutí.
 * - cíl s počtem („Cvičit 3×“) má pruh 1/3, 2/3, 3/3
 * - „každý týden“ se v pondělí sám vynuluje (počty se ukládají po týdnech)
 * - „jen tento týden“ je jednorázový; nesplněný se přesune do dalšího týdne
 */

const pad = (n: number) => String(n).padStart(2, '0')

/** Pondělí týdne, ve kterém je datum (místní čas). */
export function weekStart(d: Date = new Date()): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = (x.getDay() + 6) % 7 // po = 0 … ne = 6
  x.setDate(x.getDate() - day)
  return x
}

/** Klíč týdne = datum jeho pondělí, např. „2026-12-07“. */
export function weekKey(d: Date = new Date()): string {
  const m = weekStart(d)
  return `${m.getFullYear()}-${pad(m.getMonth() + 1)}-${pad(m.getDate())}`
}

export function prevWeekKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return weekKey(new Date(y, m - 1, d - 7))
}

/** „7.–13. prosince“ / „29. prosince – 4. ledna“ */
export function weekLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const from = new Date(y, m - 1, d)
  const to = new Date(y, m - 1, d + 6)
  if (from.getMonth() === to.getMonth()) return `${from.getDate()}.–${to.getDate()}. ${MONTHS_GENITIVE[to.getMonth()]}`
  return `${from.getDate()}. ${MONTHS_GENITIVE[from.getMonth()]} – ${to.getDate()}. ${MONTHS_GENITIVE[to.getMonth()]}`
}

/** „Cvičit 3×“, „běhat 2x“, „3x posilovna“, „číst 5 krát“ → text + počet (1–20). */
export function parseGoalInput(raw: string): { text: string; target: number } {
  let text = raw.trim()
  let target = 1
  const re = /(^|\s)(\d{1,2})\s*(?:×|x|krát|krat)(?=\s|$|[,.!])/i
  const m = re.exec(text)
  if (m) {
    const n = Number(m[2])
    if (n >= 1 && n <= 20) {
      target = n
      text = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s{2,}/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '').trim()
    }
  }
  if (text) text = text[0].toUpperCase() + text.slice(1)
  return { text, target }
}

/** Kolik je v daném týdnu odškrtnuto. Jednorázový cíl má počet vždy u svého týdne. */
export function countFor(goal: WeeklyGoal, week: string): number {
  const key = goal.repeat ? week : goal.week
  return Math.min(goal.progress?.[key] ?? 0, goal.target)
}

/** Klíč, pod který se ukládá postup v daném týdnu. */
export function progressKey(goal: WeeklyGoal, week: string): string {
  return goal.repeat ? week : goal.week
}

export const isDone = (goal: WeeklyGoal, week: string) => countFor(goal, week) >= goal.target

/**
 * Co patří do týdne: opakované od týdne vzniku dál, jednorázové ve svém týdnu
 * a nesplněné jednorázové ze starších týdnů (aby nezmizely).
 */
export function goalsForWeek(goals: WeeklyGoal[], week: string): WeeklyGoal[] {
  return goals
    .filter((g) => (g.repeat ? g.week <= week : g.week === week || (g.week < week && !isDone(g, week))))
    .sort((a, b) => a.createdAt - b.createdAt)
}

export interface WeekSummary {
  /** odškrtnuté kousky (u „3×“ se počítá každý) */
  done: number
  total: number
  /** celé splněné cíle */
  goalsDone: number
  goals: number
}

export function summarize(goals: WeeklyGoal[], week: string): WeekSummary {
  const list = goalsForWeek(goals, week)
  return list.reduce<WeekSummary>(
    (s, g) => ({
      done: s.done + countFor(g, week),
      total: s.total + g.target,
      goalsDone: s.goalsDone + (isDone(g, week) ? 1 : 0),
      goals: s.goals + 1,
    }),
    { done: 0, total: 0, goalsDone: 0, goals: 0 },
  )
}

/** Shrnutí minulého týdne – jen opakované cíle, které tehdy už existovaly. */
export function summarizePrev(goals: WeeklyGoal[], week: string): WeekSummary | null {
  const prev = prevWeekKey(week)
  const repeating = goals.filter((g) => g.repeat && g.week <= prev)
  if (repeating.length === 0) return null
  return summarize(repeating, prev)
}
