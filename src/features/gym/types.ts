/** Gym: cviky, rutiny, tréninky. Ukládá se do users/{uid}/gym* (viz lib/businessStore.ts). */

export type ExerciseType = 'push' | 'pull' | 'legs' | 'core'
export const EXERCISE_TYPES: ExerciseType[] = ['push', 'pull', 'legs', 'core']
export const EXERCISE_TYPE_LABEL: Record<ExerciseType, string> = {
  push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core',
}

export interface Exercise {
  id: string
  name: string
  muscle: string // partie, např. „Hrudník“
  type: ExerciseType
  custom?: boolean
}

/** Vlastní cvik uložený v databázi */
export interface CustomExercise extends Exercise {
  createdAt: number
  updatedAt: number
}

export interface RoutineItem {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
}

export interface Routine {
  id: string
  name: string
  items: RoutineItem[]
  favorite: boolean
  createdAt: number
  updatedAt: number
}

export interface WorkoutSet {
  weight: number // kg
  reps: number
  done: boolean
}

export interface WorkoutExercise {
  exerciseId: string
  name: string
  repMin: number
  repMax: number
  sets: WorkoutSet[]
  /** Některá série překročila práh opakování → příště zvednout váhu (uloží se natrvalo) */
  raiseWeight: boolean
}

export interface Workout {
  id: string
  name: string
  routineId: string | null
  startedAt: number
  endedAt: number
  durationSec: number
  volume: number // součet kg × opakování hotových sérií
  exercises: WorkoutExercise[]
  createdAt: number
  updatedAt: number
}

export interface GymSettings {
  unit: 'kg'
  restSec: number
  raiseThreshold: number
  /** Výchozí šablony už byly jednou vytvořeny (smazané se znovu neobjeví) */
  seeded: boolean
  /** Týdenní vážení: den v týdnu (0 = neděle … 6 = sobota, jako Date.getDay), null = vypnuto */
  weighDay: number | null
  weighTime: string // „HH:MM“
  /** Dny volna pro partii po tréninku (0 = může hned další den) */
  recoveryDays: Record<ExerciseType, number>
  /** Denní kalorický cíl (kcal), jen pro zobrazení; null = nezadán */
  calorieGoal: number | null
}

/** Splnění kalorického cíle za den; id = „YYYY-MM-DD“ */
export interface CalorieDay {
  id: string
  met: boolean
  createdAt: number
  updatedAt: number
}

/** Záznam tělesné váhy */
export interface BodyWeight {
  id: string
  weight: number // kg
  at: number
  createdAt: number
  updatedAt: number
}

export const DEFAULT_GYM_SETTINGS: GymSettings = { unit: 'kg', restSec: 90, raiseThreshold: 8, seeded: false, weighDay: null, weighTime: '08:00',
  recoveryDays: { push: 2, pull: 2, legs: 2, core: 2 },
  calorieGoal: null,
}
