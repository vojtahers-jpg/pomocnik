import { useCallback, useEffect, useState } from 'react'
import type { WeeklyGoal } from '../types'
import { subscribeBiz, createBiz, updateBiz, deleteBiz } from '../lib/businessStore'
import { progressKey } from '../lib/weekly'
import { errorMessage } from '../lib/cs'

/** Týdenní cíle uživatele: users/{uid}/weekly (bez Firebase v localStorage). */
export function useWeekly(uid: string | null, onError?: (msg: string) => void) {
  const [goals, setGoals] = useState<WeeklyGoal[]>([])

  useEffect(() => {
    if (!uid) return
    return subscribeBiz<WeeklyGoal>(uid, 'weekly', setGoals, (e) =>
      onError?.(`Chyba synchronizace: ${errorMessage(e as { message?: string })}`))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  const guard = useCallback(async (fn: () => Promise<unknown>) => {
    try { await fn() } catch (e) {
      console.error(e)
      onError?.(`Uložení selhalo: ${errorMessage(e as { message?: string })}`)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const add = useCallback(
    (g: Pick<WeeklyGoal, 'text' | 'target' | 'repeat' | 'week'>) =>
      guard(() => createBiz<WeeklyGoal>(uid!, 'weekly', { ...g, progress: {} })),
    [uid, guard],
  )

  /** Nastaví počet odškrtnutí v týdnu (0 … target). Optimisticky, ať je klepnutí hned vidět. */
  const setCount = useCallback(
    (goal: WeeklyGoal, week: string, count: number) => {
      const key = progressKey(goal, week)
      const progress = { ...goal.progress, [key]: Math.max(0, Math.min(goal.target, count)) }
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, progress } : g)))
      return guard(() => updateBiz<WeeklyGoal>(uid!, 'weekly', goal.id, { progress }))
    },
    [uid, guard],
  )

  const patch = useCallback(
    (id: string, p: Partial<WeeklyGoal>) => {
      setGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...p } : g)))
      return guard(() => updateBiz<WeeklyGoal>(uid!, 'weekly', id, p))
    },
    [uid, guard],
  )

  const remove = useCallback(
    (id: string) => {
      setGoals((prev) => prev.filter((g) => g.id !== id))
      return guard(() => deleteBiz(uid!, 'weekly', id))
    },
    [uid, guard],
  )

  return { goals, add, setCount, patch, remove }
}
