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

export interface ExercisePoint {
  at: number
  workoutId: string
  maxWeight: number
  volume: number
  bestSet: WorkoutSet
}

/** Historie cviku od nejstaršího: nejtěžší série a objem v každém tréninku. */
export function exerciseHistory(exerciseId: string, workouts: Workout[]): ExercisePoint[] {
  const out: ExercisePoint[] = []
  for (const w of workouts) {
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId) continue
      const done = e.sets.filter((s) => s.done)
      if (done.length === 0) continue
      const bestSet = done.reduce((b, s) => (s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps) ? s : b))
      out.push({ at: w.startedAt, workoutId: w.id, maxWeight: bestSet.weight, volume: exerciseVolume(e), bestSet })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** Osobní rekord: nejvyšší váha (při shodě víc opakování) a nejvyšší objem v jednom tréninku. */
export function personalRecord(history: ExercisePoint[]) {
  if (history.length === 0) return null
  const weight = history.reduce((b, p) =>
    p.bestSet.weight > b.bestSet.weight || (p.bestSet.weight === b.bestSet.weight && p.bestSet.reps > b.bestSet.reps) ? p : b)
  const volume = history.reduce((b, p) => (p.volume > b.volume ? p : b))
  return { weight, volume }
}

/** Začátek týdne (pondělí 0:00) */
export function weekStart(now: number) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

export function weekSummary(workouts: Workout[], now = Date.now()) {
  const from = weekStart(now)
  const week = workouts.filter((w) => w.startedAt >= from)
  return {
    count: week.length,
    volume: week.reduce((v, w) => v + w.volume, 0),
    totalVolume: workouts.reduce((v, w) => v + w.volume, 0),
    last: workouts.reduce<Workout | null>((l, w) => (!l || w.startedAt > l.startedAt ? w : l), null),
  }
}

/** Nejbližší termín vážení (den v týdnu + čas) od `now`; dnešek se počítá, jen pokud čas ještě nenastal. */
export function nextWeighIn(day: number, time: string, now = Date.now()): number {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(now)
  d.setHours(h || 0, m || 0, 0, 0)
  d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7))
  if (d.getTime() <= now) d.setDate(d.getDate() + 7)
  return d.getTime()
}

/** Sedí termín úkolu na nastavený den a čas? */
export function matchesWeighIn(due: number, day: number, time: string) {
  const d = new Date(due)
  const [h, m] = time.split(':').map(Number)
  return d.getDay() === day && d.getHours() === h && d.getMinutes() === m
}
