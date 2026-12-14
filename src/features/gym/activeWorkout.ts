import { useCallback, useEffect, useState } from 'react'
import type { WorkoutExercise } from './types'

/** Rozběhnutý trénink – drží se v telefonu, aby přežil zavření appky. */
export interface ActiveWorkout {
  name: string
  routineId: string | null
  startedAt: number
  exercises: WorkoutExercise[]
  /** Kdy skončí odpočinek (ms), null = neběží */
  restUntil: number | null
  restTotal: number
}

const key = (uid: string) => `folio_gym_active_${uid}`

function read(uid: string | null): ActiveWorkout | null {
  if (!uid) return null
  try { return JSON.parse(localStorage.getItem(key(uid)) || 'null') } catch { return null }
}

export function useActiveWorkout(uid: string | null) {
  const [active, setActive] = useState<ActiveWorkout | null>(() => read(uid))
  useEffect(() => { setActive(read(uid)) }, [uid])

  const update = useCallback((next: ActiveWorkout | null | ((a: ActiveWorkout | null) => ActiveWorkout | null)) => {
    setActive((prev) => {
      const v = typeof next === 'function' ? next(prev) : next
      if (uid) {
        if (v) localStorage.setItem(key(uid), JSON.stringify(v))
        else localStorage.removeItem(key(uid))
      }
      return v
    })
  }, [uid])

  return [active, update] as const
}

/** Tik každou sekundu (jen když je potřeba) */
export function useNow(enabled: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [enabled])
  return now
}

/** Vibrace jen po interakci uživatele (jinak Chrome hlásí chybu do konzole); iOS ji nepodporuje vůbec. */
export function buzz(pattern: number | number[]) {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  if (ua && !ua.hasBeenActive) return
  navigator.vibrate?.(pattern)
}
