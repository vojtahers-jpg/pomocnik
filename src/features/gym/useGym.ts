import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { subscribeBiz, createBiz, updateBiz, deleteBiz, setBiz } from '../../lib/businessStore'
import { saveSettings } from '../../lib/firestore'
import { errorMessage } from '../../lib/cs'
import type { BodyWeight, CalorieDay, CustomExercise, Exercise, GymSettings, Routine, Workout } from './types'
import { EXERCISE_LIBRARY } from './exercises'
import { ROUTINE_TEMPLATES } from './templates'

type NewDoc<T> = Omit<T, 'id' | 'createdAt' | 'updatedAt'>

/** Data Gymu jednoho uživatele: vlastní cviky, rutiny, tréninky (Firestore s offline cache). */
export function useGym(uid: string | null, settings: GymSettings, settingsLoaded: boolean, onError?: (msg: string) => void) {
  const [custom, setCustom] = useState<CustomExercise[]>([])
  const [routines, setRoutines] = useState<Routine[]>([])
  const [workouts, setWorkouts] = useState<Workout[]>([])
  const [bodyWeights, setBodyWeights] = useState<BodyWeight[]>([])
  const [calories, setCalories] = useState<Record<string, boolean>>({})
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!uid) return
    const fail = (e: unknown) => onError?.(`Chyba synchronizace: ${errorMessage(e as { message?: string })}`)
    const u1 = subscribeBiz<CustomExercise>(uid, 'gymExercises', (x) => setCustom([...x].sort((a, b) => a.name.localeCompare(b.name, 'cs'))), fail)
    const u2 = subscribeBiz<Routine>(uid, 'gymRoutines', (x) => { setRoutines([...x].sort((a, b) => a.createdAt - b.createdAt)); setLoaded(true) }, fail)
    const u3 = subscribeBiz<Workout>(uid, 'gymWorkouts', (x) => setWorkouts([...x].sort((a, b) => b.startedAt - a.startedAt)), fail)
    const u4 = subscribeBiz<BodyWeight>(uid, 'gymBodyWeights', (x) => setBodyWeights([...x].sort((a, b) => a.at - b.at)), fail)
    const u5 = subscribeBiz<CalorieDay>(uid, 'gymCalories', (x) => setCalories(Object.fromEntries(x.map((d) => [d.id, d.met]))), fail)
    return () => { u1(); u2(); u3(); u4(); u5() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  // Výchozí šablony jen jednou; pevná id, takže ani souběh dvou zařízení nevytvoří duplikáty
  const seeding = useRef(false)
  useEffect(() => {
    if (!uid || !loaded || !settingsLoaded || settings.seeded || seeding.current) return
    seeding.current = true
    const now = Date.now()
    ROUTINE_TEMPLATES.forEach((t, i) => {
      if (routines.some((r) => r.id === t.id)) return
      // createdAt po milisekundách → šablony drží pořadí Push, Pull, Legs, Full body
      setBiz<Routine>(uid, 'gymRoutines', t.id, { name: t.name, items: t.items, favorite: false }, now + i)
    })
    saveSettings(uid, { gym: { ...settings, seeded: true } }).catch((e) => console.error(e))
  }, [uid, loaded, settingsLoaded, settings, routines])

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

  const exercises = useMemo<Exercise[]>(
    () => [...EXERCISE_LIBRARY, ...custom.map((c) => ({ id: c.id, name: c.name, muscle: c.muscle, type: c.type, custom: true }))],
    [custom],
  )
  const exerciseById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])

  const addExercise = useCallback((e: NewDoc<CustomExercise>) => guard(() => createBiz<CustomExercise>(uid!, 'gymExercises', e)), [uid, guard])
  const patchExercise = useCallback((id: string, p: Partial<CustomExercise>) => guard(() => updateBiz<CustomExercise>(uid!, 'gymExercises', id, p)), [uid, guard])
  const removeExercise = useCallback((id: string) => guard(() => deleteBiz(uid!, 'gymExercises', id)), [uid, guard])

  const addRoutine = useCallback((r: NewDoc<Routine>) => guard(() => createBiz<Routine>(uid!, 'gymRoutines', r)), [uid, guard])
  const patchRoutine = useCallback((id: string, p: Partial<Routine>) => guard(() => updateBiz<Routine>(uid!, 'gymRoutines', id, p)), [uid, guard])
  const removeRoutine = useCallback((id: string) => guard(() => deleteBiz(uid!, 'gymRoutines', id)), [uid, guard])

  const addWorkout = useCallback((w: NewDoc<Workout>) => guard(() => createBiz<Workout>(uid!, 'gymWorkouts', w)), [uid, guard])
  const removeWorkout = useCallback((id: string) => guard(() => deleteBiz(uid!, 'gymWorkouts', id)), [uid, guard])

  const addBodyWeight = useCallback((weight: number, at = Date.now()) => guard(() => createBiz<BodyWeight>(uid!, 'gymBodyWeights', { weight, at })), [uid, guard])
  const removeBodyWeight = useCallback((id: string) => guard(() => deleteBiz(uid!, 'gymBodyWeights', id)), [uid, guard])

  /** met: true/false = splněno/nesplněno, null = smazat záznam dne */
  const setCalorieDay = useCallback((day: string, met: boolean | null) => {
    setCalories((c) => { const n = { ...c }; if (met == null) delete n[day]; else n[day] = met; return n })
    return guard(() => (met == null ? deleteBiz(uid!, 'gymCalories', day) : setBiz<CalorieDay>(uid!, 'gymCalories', day, { met })))
  }, [uid, guard])

  return {
    exercises, exerciseById, custom, routines, workouts, loaded, bodyWeights, calories, setCalorieDay,
    addBodyWeight, removeBodyWeight,
    addExercise, patchExercise, removeExercise,
    addRoutine, patchRoutine, removeRoutine,
    addWorkout, removeWorkout,
  }
}

export type GymApi = ReturnType<typeof useGym>
