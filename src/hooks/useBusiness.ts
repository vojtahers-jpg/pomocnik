import { useState, useEffect, useCallback } from 'react'
import type { Job, Expense, Goal, GoalDeposit, JobFavorite } from '../types'
import { subscribeBiz, createBiz, updateBiz, deleteBiz } from '../lib/businessStore'
import { errorMessage } from '../lib/cs'

type NewDoc<T> = Omit<T, 'id' | 'createdAt' | 'updatedAt'>

const byDateDesc = <T extends { date: number }>(a: T, b: T) => b.date - a.date

/** Zakázky, výdaje a cíle spoření jednoho uživatele (živě z Firestore / localStorage). */
export function useBusiness(uid: string | null, onError?: (msg: string) => void) {
  const [jobs, setJobs] = useState<Job[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [favorites, setFavorites] = useState<JobFavorite[]>([])

  useEffect(() => {
    if (!uid) return
    const fail = (e: unknown) => onError?.(`Chyba synchronizace: ${errorMessage(e as { message?: string })}`)
    const u1 = subscribeBiz<Job>(uid, 'jobs', (x) => setJobs([...x].sort(byDateDesc)), fail)
    const u2 = subscribeBiz<Expense>(uid, 'expenses', (x) => setExpenses([...x].sort(byDateDesc)), fail)
    const u3 = subscribeBiz<Goal>(uid, 'goals', (x) => setGoals([...x].sort((a, b) => a.createdAt - b.createdAt)), fail)
    const u4 = subscribeBiz<JobFavorite>(uid, 'favorites', (x) => setFavorites([...x].sort((a, b) => a.createdAt - b.createdAt)), fail)
    return () => { u1(); u2(); u3(); u4() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  const guard = useCallback(
    async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
      try { return await fn() } catch (e) {
        console.error(e)
        onError?.(`Uložení selhalo: ${errorMessage(e as { message?: string })}`)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const addJob = useCallback((j: NewDoc<Job>) => guard(() => createBiz<Job>(uid!, 'jobs', j)), [uid, guard])
  const patchJob = useCallback((id: string, p: Partial<Job>) => guard(() => updateBiz<Job>(uid!, 'jobs', id, p)), [uid, guard])
  const removeJob = useCallback((id: string) => guard(() => deleteBiz(uid!, 'jobs', id)), [uid, guard])

  const addExpense = useCallback((e: NewDoc<Expense>) => guard(() => createBiz<Expense>(uid!, 'expenses', e)), [uid, guard])
  const patchExpense = useCallback((id: string, p: Partial<Expense>) => guard(() => updateBiz<Expense>(uid!, 'expenses', id, p)), [uid, guard])
  const removeExpense = useCallback((id: string) => guard(() => deleteBiz(uid!, 'expenses', id)), [uid, guard])

  const addGoal = useCallback((g: NewDoc<Goal>) => guard(() => createBiz<Goal>(uid!, 'goals', g)), [uid, guard])
  const patchGoal = useCallback((id: string, p: Partial<Goal>) => guard(() => updateBiz<Goal>(uid!, 'goals', id, p)), [uid, guard])
  const removeGoal = useCallback((id: string) => guard(() => deleteBiz(uid!, 'goals', id)), [uid, guard])

  const addFavorite = useCallback((f: NewDoc<JobFavorite>) => guard(() => createBiz<JobFavorite>(uid!, 'favorites', f)), [uid, guard])
  const removeFavorite = useCallback((id: string) => guard(() => deleteBiz(uid!, 'favorites', id)), [uid, guard])

  const addDeposit = useCallback(
    (goalId: string, amount: number, note?: string) => {
      const goal = goals.find((g) => g.id === goalId)
      if (!goal) return Promise.resolve(undefined)
      const dep: GoalDeposit = { id: Date.now().toString(36), amount, at: Date.now(), ...(note ? { note } : {}) }
      return guard(() => updateBiz<Goal>(uid!, 'goals', goalId, { deposits: [...goal.deposits, dep] }))
    },
    [goals, uid, guard],
  )

  const removeDeposit = useCallback(
    (goalId: string, depositId: string) => {
      const goal = goals.find((g) => g.id === goalId)
      if (!goal) return Promise.resolve(undefined)
      return guard(() => updateBiz<Goal>(uid!, 'goals', goalId, { deposits: goal.deposits.filter((d) => d.id !== depositId) }))
    },
    [goals, uid, guard],
  )

  return {
    jobs, expenses, goals, favorites,
    addFavorite, removeFavorite,
    addJob, patchJob, removeJob,
    addExpense, patchExpense, removeExpense,
    addGoal, patchGoal, removeGoal, addDeposit, removeDeposit,
  }
}
