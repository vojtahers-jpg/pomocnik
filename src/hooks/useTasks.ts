import { useState, useEffect, useCallback } from 'react'
import type { Task, FilterView } from '../types'
import { ALL_LISTS_ID } from '../types'
import {
  subscribeTasks,
  createTask,
  updateTask,
  deleteTask,
} from '../lib/firestore'
import { isToday, isOverdue, isUpcoming } from '../lib/parseCs'
import { TOAST, errorMessage } from '../lib/cs'

const QUEUE_KEY = 'folio_offline_queue'

/**
 * Odebírá VŠECHNY úkoly uživatele (osobní appka = malý objem dat) a seznam
 * filtruje až na klientovi. Díky tomu mají plánovač připomínek i statistiky
 * vždy kompletní data bez ohledu na otevřený seznam.
 */
export function useTasks(uid: string | null, listId: string, filter: FilterView, onError?: (msg: string) => void) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!uid) { setLoading(false); return }
    setLoading(true)

    const unsub = subscribeTasks(
      uid,
      (t) => { setTasks(t); setLoading(false) },
      (err) => {
        console.error('Firestore subscription error:', err)
        onError?.(TOAST.syncError(errorMessage(err)))
        setLoading(false)
      }
    )
    // Fallback: if Firestore never responds (offline, error), stop loading after 5s
    const timeout = setTimeout(() => setLoading(false), 5000)
    return () => { unsub(); clearTimeout(timeout) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  const filteredTasks = tasks.filter((t) => {
    if (t.done) return false
    if (listId !== ALL_LISTS_ID && t.listId !== listId) return false
    if (filter === 'today')    return !!(t.dueDate && isToday(t.dueDate))
    if (filter === 'overdue')  return !!(t.dueDate && isOverdue(t.dueDate))
    if (filter === 'upcoming') return !!(t.dueDate && isUpcoming(t.dueDate))
    return true
  })

  const addTask = useCallback(
    async (task: Omit<Task, 'id'>) => {
      if (!uid) return
      const tempId = `temp_${Date.now()}`
      setTasks((prev) => [{ ...task, id: tempId }, ...prev])
      try {
        const id = await createTask(uid, task)
        setTasks((prev) => prev.map((t) => (t.id === tempId ? { ...t, id } : t)))
      } catch (e: any) {
        console.error('Failed to save task:', e)
        onError?.(TOAST.saveError(errorMessage(e)))
        const queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]')
        queue.push({ task })
        localStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid]
  )

  const toggleDone = useCallback(
    async (taskId: string) => {
      if (!uid) return
      const task = tasks.find((t) => t.id === taskId)
      if (!task) return
      const nextDone = !task.done
      const completedAt = nextDone ? Date.now() : null
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, done: nextDone, completedAt } : t)))
      await updateTask(uid, taskId, { done: nextDone, completedAt })

      // If completing a recurring task, auto-create the next occurrence
      if (nextDone && task.recurring && task.dueDate) {
        const nextDue = new Date(task.dueDate)
        if (task.recurring === 'daily')  nextDue.setDate(nextDue.getDate() + 1)
        if (task.recurring === 'weekly') nextDue.setDate(nextDue.getDate() + 7)
        const { id: _id, ...rest } = task
        void createTask(uid, {
          ...rest,
          done: false,
          completedAt: null,
          dueDate: nextDue.getTime(),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
      }
    },
    [uid, tasks]
  )

  const removeTask = useCallback(
    async (taskId: string) => {
      if (!uid) return
      setTasks((prev) => prev.filter((t) => t.id !== taskId))
      await deleteTask(uid, taskId)
    },
    [uid]
  )

  const toggleStar = useCallback(
    async (taskId: string) => {
      if (!uid) return
      const task = tasks.find((t) => t.id === taskId)
      if (!task) return
      const starred = !task.starred
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, starred } : t)))
      await updateTask(uid, taskId, { starred })
    },
    [uid, tasks]
  )

  const snoozeTask = useCallback(
    async (taskId: string) => {
      if (!uid) return
      const snoozeUntil = Date.now() + 60 * 60 * 1000 // +1 hour
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, dueDate: snoozeUntil } : t))
      )
      await updateTask(uid, taskId, { dueDate: snoozeUntil, snoozedUntil: snoozeUntil })
    },
    [uid]
  )

  const patchTask = useCallback(
    async (taskId: string, patch: Partial<Task>) => {
      if (!uid) return
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)))
      await updateTask(uid, taskId, patch)
    },
    [uid]
  )

  return {
    tasks: filteredTasks,
    allTasks: tasks,
    loading,
    addTask,
    toggleDone,
    removeTask,
    toggleStar,
    snoozeTask,
    patchTask,
  }
}
