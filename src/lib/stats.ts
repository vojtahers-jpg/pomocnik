import type { Task } from '../types'

export interface TaskStats {
  doneToday: number
  doneWeek: number // posledních 7 dní včetně dneška
  doneMonth: number // posledních 30 dní včetně dneška
  remainingMinutes: number // součet odhadů nesplněných úkolů na dnešek (včetně zpožděných)
  remainingCount: number // počet nesplněných úkolů na dnešek
  withoutEstimate: number // z nich bez odhadu
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function computeStats(tasks: Task[], now: Date = new Date()): TaskStats {
  const today = startOfDay(now)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const weekStart = new Date(today)
  weekStart.setDate(weekStart.getDate() - 6)
  const monthStart = new Date(today)
  monthStart.setDate(monthStart.getDate() - 29)

  const s: TaskStats = {
    doneToday: 0, doneWeek: 0, doneMonth: 0,
    remainingMinutes: 0, remainingCount: 0, withoutEstimate: 0,
  }

  for (const t of tasks) {
    if (t.done) {
      const c = t.completedAt
      if (c == null) continue // splněno před zavedením statistik
      if (c >= today && c < tomorrow.getTime()) s.doneToday++
      if (c >= weekStart.getTime()) s.doneWeek++
      if (c >= monthStart.getTime()) s.doneMonth++
      continue
    }
    if (t.dueDate != null && t.dueDate < tomorrow.getTime()) {
      s.remainingCount++
      if (t.durationMinutes != null && t.durationMinutes > 0) s.remainingMinutes += t.durationMinutes
      else s.withoutEstimate++
    }
  }
  return s
}
