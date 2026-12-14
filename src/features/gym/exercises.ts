import type { Exercise, ExerciseType } from './types'

const ex = (id: string, name: string, muscle: string, type: ExerciseType): Exercise => ({ id, name, muscle, type })

/** Vestavěná knihovna cviků (v kódu, ne v databázi). Názvy anglicky, partie česky. Id se nesmí měnit – odkazují na ně rutiny i historie. */
export const EXERCISE_LIBRARY: Exercise[] = [
  // Push – hrudník, ramena, triceps
  ex('bench-press', 'Bench Press', 'Hrudník', 'push'),
  ex('incline-bench', 'Incline Bench Press', 'Horní hrudník', 'push'),
  ex('db-bench', 'Dumbbell Bench Press', 'Hrudník', 'push'),
  ex('chest-fly', 'Chest Fly', 'Hrudník', 'push'),
  ex('dips', 'Dips', 'Hrudník, triceps', 'push'),
  ex('push-ups', 'Push-ups', 'Hrudník', 'push'),
  ex('ohp', 'Overhead Press', 'Ramena', 'push'),
  ex('db-shoulder-press', 'Dumbbell Shoulder Press', 'Ramena', 'push'),
  ex('lateral-raise', 'Lateral Raise', 'Boční ramena', 'push'),
  ex('triceps-pushdown', 'Triceps Pushdown', 'Triceps', 'push'),
  ex('skull-crusher', 'Skull Crusher', 'Triceps', 'push'),
  ex('overhead-triceps', 'Overhead Triceps Extension', 'Triceps', 'push'),
  // Pull – záda, biceps, zadní ramena
  ex('pull-ups', 'Pull-ups', 'Záda', 'pull'),
  ex('chin-ups', 'Chin-ups', 'Záda, biceps', 'pull'),
  ex('lat-pulldown', 'Lat Pulldown', 'Široký sval zádový', 'pull'),
  ex('barbell-row', 'Barbell Row', 'Záda', 'pull'),
  ex('db-row', 'Dumbbell Row', 'Záda', 'pull'),
  ex('cable-row', 'Seated Cable Row', 'Střed zad', 'pull'),
  ex('face-pull', 'Face Pull', 'Zadní ramena', 'pull'),
  ex('shrugs', 'Shrugs', 'Trapézy', 'pull'),
  ex('biceps-curl', 'Biceps Curl', 'Biceps', 'pull'),
  ex('hammer-curl', 'Hammer Curl', 'Biceps, předloktí', 'pull'),
  ex('deadlift', 'Deadlift', 'Záda, hamstringy', 'pull'),
  // Legs
  ex('squat', 'Squat', 'Stehna, hýždě', 'legs'),
  ex('front-squat', 'Front Squat', 'Stehna', 'legs'),
  ex('goblet-squat', 'Goblet Squat', 'Stehna, hýždě', 'legs'),
  ex('leg-press', 'Leg Press', 'Stehna', 'legs'),
  ex('rdl', 'Romanian Deadlift', 'Hamstringy', 'legs'),
  ex('lunges', 'Lunges', 'Stehna, hýždě', 'legs'),
  ex('bulgarian-split', 'Bulgarian Split Squat', 'Stehna, hýždě', 'legs'),
  ex('leg-extension', 'Leg Extension', 'Kvadricepsy', 'legs'),
  ex('leg-curl', 'Leg Curl', 'Hamstringy', 'legs'),
  ex('hip-thrust', 'Hip Thrust', 'Hýždě', 'legs'),
  ex('calf-raise', 'Calf Raise', 'Lýtka', 'legs'),
  // Core
  ex('plank', 'Plank', 'Střed těla', 'core'),
  ex('crunches', 'Crunches', 'Břicho', 'core'),
  ex('hanging-leg-raise', 'Hanging Leg Raise', 'Břicho', 'core'),
  ex('russian-twist', 'Russian Twist', 'Šikmé svaly', 'core'),
  ex('ab-wheel', 'Ab Wheel Rollout', 'Břicho', 'core'),
  ex('cable-crunch', 'Cable Crunch', 'Břicho', 'core'),
]

export const LIBRARY_BY_ID = new Map(EXERCISE_LIBRARY.map((e) => [e.id, e]))
