import { EXERCISE_TYPES, type Exercise, type ExerciseType, type Routine, type Workout, type WorkoutExercise, type WorkoutSet } from './types'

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

// ── Zotavení partií a další trénink ─────────────────────────────────────────

const DAY = 86_400_000
/** Začátek kalendářního dne */
export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
/** Rozdíl v kalendářních dnech (b − a), odolný vůči změně času */
export const dayDiff = (a: number, b: number) => Math.round((dayStart(b) - dayStart(a)) / DAY)
const addDays = (t: number, n: number) => { const d = new Date(dayStart(t)); d.setDate(d.getDate() + n); return d.getTime() }

/** „dnes“, „zítra“, „za 3 dny“ / „včera“, „před 3 dny“ */
export function relativeDay(t: number, now = Date.now()) {
  const n = dayDiff(now, t)
  if (n === 0) return 'Dnes'
  if (n === 1) return 'Zítra'
  if (n === -1) return 'Včera'
  if (n > 1) return n < 5 ? `Za ${n} dny` : `Za ${n} dní`
  return `Před ${-n} dny`
}

export interface PartRecovery {
  last: number | null // kdy naposledy trénováno
  readyAt: number // začátek dne, kdy je partie připravená
}

/** Pro každou partii: kdy byla naposledy trénovaná a od kdy je zase připravená. */
export function recoveryStatus(
  workouts: Workout[],
  byId: Map<string, Exercise>,
  days: Record<ExerciseType, number>,
  now = Date.now(),
): Record<ExerciseType, PartRecovery> {
  const out = {} as Record<ExerciseType, PartRecovery>
  for (const t of EXERCISE_TYPES) out[t] = { last: null, readyAt: dayStart(now) }
  for (const w of workouts) {
    for (const e of w.exercises) {
      const t = byId.get(e.exerciseId)?.type
      if (!t || !e.sets.some((s) => s.done)) continue
      if (out[t].last == null || w.startedAt > out[t].last!) out[t].last = w.startedAt
    }
  }
  for (const t of EXERCISE_TYPES) {
    const last = out[t].last
    if (last != null) out[t].readyAt = Math.max(dayStart(now), addDays(last, (days[t] ?? 2) + 1))
  }
  return out
}

/** Partie, které rutina procvičuje */
export const routineTypes = (r: Routine, byId: Map<string, Exercise>) =>
  [...new Set(r.items.map((i) => byId.get(i.exerciseId)?.type).filter(Boolean))] as ExerciseType[]

/**
 * Doporučený další trénink: rutina, jejíž partie budou připravené nejdřív;
 * při shodě ta, jejíž partie odpočívají nejdéle (pak pořadí – oblíbené první).
 */
export function nextWorkout(
  routines: Routine[],
  status: Record<ExerciseType, PartRecovery>,
  byId: Map<string, Exercise>,
  now = Date.now(),
): { routine: Routine | null; readyAt: number } {
  let best: { routine: Routine; readyAt: number; rested: number } | null = null
  for (const r of routines) {
    const types = routineTypes(r, byId)
    if (!types.length) continue
    const readyAt = Math.max(dayStart(now), ...types.map((t) => status[t].readyAt))
    const rested = Math.max(...types.map((t) => status[t].last ?? 0)) // menší = déle odpočívá
    if (!best || readyAt < best.readyAt || (readyAt === best.readyAt && rested < best.rested)) best = { routine: r, readyAt, rested }
  }
  if (best) return { routine: best.routine, readyAt: best.readyAt }
  const any = Math.min(...EXERCISE_TYPES.map((t) => status[t].readyAt))
  return { routine: null, readyAt: any }
}
