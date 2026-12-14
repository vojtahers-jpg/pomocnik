import type { Exercise, Routine, Workout, WorkoutExercise, WorkoutSet } from './types'

/** Objem série / cviku / tréninku = kg × opakování (jen hotové série). */
export const setVolume = (s: WorkoutSet) => (s.done ? s.weight * s.reps : 0)
export const exerciseVolume = (e: WorkoutExercise) => e.sets.reduce((v, s) => v + setVolume(s), 0)
export const workoutVolume = (exs: WorkoutExercise[]) => exs.reduce((v, e) => v + exerciseVolume(e), 0)

/** Pravidlo „zvedni váhu“: hotová série s více opakováními, než je práh. */
export const setRaises = (s: WorkoutSet, threshold: number) => s.done && s.reps > threshold
export const exerciseRaises = (e: WorkoutExercise, threshold: number) => e.sets.some((s) => setRaises(s, threshold))

/** Poslední záznam cviku z historie (tréninky jsou seřazené od nejnovějšího). */
export function lastPerformance(exerciseId: string, workouts: Workout[]): { workout: Workout; entry: WorkoutExercise } | null {
  for (const w of workouts) {
    const entry = w.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done))
    if (entry) return { workout: w, entry }
  }
  return null
}

/** Série pro nový trénink: váha a opakování podle posledního výkonu, jinak 0 kg a spodní hranice rozsahu. */
export function prefillSets(exerciseId: string, count: number, repMin: number, workouts: Workout[]): WorkoutSet[] {
  const last = lastPerformance(exerciseId, workouts)?.entry.sets.filter((s) => s.done) ?? []
  return Array.from({ length: count }, (_, i) => {
    const prev = last[Math.min(i, last.length - 1)]
    return { weight: prev?.weight ?? 0, reps: prev?.reps ?? repMin, done: false }
  })
}

export function exercisesFromRoutine(r: Routine, byId: Map<string, Exercise>, workouts: Workout[]): WorkoutExercise[] {
  return r.items
    .filter((i) => byId.has(i.exerciseId))
    .map((i) => ({
      exerciseId: i.exerciseId,
      name: byId.get(i.exerciseId)!.name,
      repMin: i.repMin,
      repMax: i.repMax,
      sets: prefillSets(i.exerciseId, i.sets, i.repMin, workouts),
      raiseWeight: false,
    }))
}

export function newExerciseEntry(e: Exercise, workouts: Workout[]): WorkoutExercise {
  return { exerciseId: e.id, name: e.name, repMin: 8, repMax: 12, sets: prefillSets(e.id, 3, 8, workouts), raiseWeight: false }
}

/** Uložitelná podoba: jen cviky s hotovými sériemi, jen hotové série, příznak „zvedni váhu“ zafixovaný. */
export function finalizeExercises(exs: WorkoutExercise[], threshold: number): WorkoutExercise[] {
  return exs
    .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done), raiseWeight: exerciseRaises(e, threshold) }))
    .filter((e) => e.sets.length > 0)
}

export const formatKg = (v: number) => `${v.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} kg`

export const formatDuration = (sec: number) => {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}
