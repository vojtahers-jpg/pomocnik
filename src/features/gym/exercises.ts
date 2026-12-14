import type { Exercise, ExerciseType } from './types'

const ex = (id: string, name: string, muscle: string, type: ExerciseType): Exercise => ({ id, name, muscle, type })

/** Vestavěná knihovna cviků (v kódu, ne v databázi). Id se nesmí měnit – odkazují na ně rutiny i historie. */
export const EXERCISE_LIBRARY: Exercise[] = [
  // Push – hrudník, ramena, triceps
  ex('bench-press', 'Tlak na lavičce', 'Hrudník', 'push'),
  ex('incline-bench', 'Tlak na šikmé lavičce', 'Horní hrudník', 'push'),
  ex('db-bench', 'Tlak s jednoručkami', 'Hrudník', 'push'),
  ex('chest-fly', 'Rozpažování', 'Hrudník', 'push'),
  ex('dips', 'Kliky na bradlech', 'Hrudník, triceps', 'push'),
  ex('push-ups', 'Kliky', 'Hrudník', 'push'),
  ex('ohp', 'Tlak nad hlavu', 'Ramena', 'push'),
  ex('db-shoulder-press', 'Tlak s jednoručkami nad hlavu', 'Ramena', 'push'),
  ex('lateral-raise', 'Upažování', 'Boční ramena', 'push'),
  ex('triceps-pushdown', 'Tricepsová kladka', 'Triceps', 'push'),
  ex('skull-crusher', 'Francouzský tlak', 'Triceps', 'push'),
  ex('overhead-triceps', 'Tricepsový tlak za hlavou', 'Triceps', 'push'),
  // Pull – záda, biceps, zadní ramena
  ex('pull-ups', 'Shyby', 'Záda', 'pull'),
  ex('chin-ups', 'Shyby podhmatem', 'Záda, biceps', 'pull'),
  ex('lat-pulldown', 'Stahování kladky', 'Široký sval zádový', 'pull'),
  ex('barbell-row', 'Přítahy v předklonu', 'Záda', 'pull'),
  ex('db-row', 'Přítah jednoručky', 'Záda', 'pull'),
  ex('cable-row', 'Přítahy na kladce vsedě', 'Střed zad', 'pull'),
  ex('face-pull', 'Face pull', 'Zadní ramena', 'pull'),
  ex('shrugs', 'Krčení ramen', 'Trapézy', 'pull'),
  ex('biceps-curl', 'Bicepsový zdvih', 'Biceps', 'pull'),
  ex('hammer-curl', 'Kladivový zdvih', 'Biceps, předloktí', 'pull'),
  ex('deadlift', 'Mrtvý tah', 'Záda, hamstringy', 'pull'),
  // Legs
  ex('squat', 'Dřep', 'Stehna, hýždě', 'legs'),
  ex('front-squat', 'Přední dřep', 'Stehna', 'legs'),
  ex('goblet-squat', 'Goblet dřep', 'Stehna, hýždě', 'legs'),
  ex('leg-press', 'Leg press', 'Stehna', 'legs'),
  ex('rdl', 'Rumunský mrtvý tah', 'Hamstringy', 'legs'),
  ex('lunges', 'Výpady', 'Stehna, hýždě', 'legs'),
  ex('bulgarian-split', 'Bulharský dřep', 'Stehna, hýždě', 'legs'),
  ex('leg-extension', 'Předkopávání', 'Kvadricepsy', 'legs'),
  ex('leg-curl', 'Zakopávání', 'Hamstringy', 'legs'),
  ex('hip-thrust', 'Hip thrust', 'Hýždě', 'legs'),
  ex('calf-raise', 'Výpony na lýtka', 'Lýtka', 'legs'),
  // Core
  ex('plank', 'Prkno', 'Střed těla', 'core'),
  ex('crunches', 'Sklapovačky', 'Břicho', 'core'),
  ex('hanging-leg-raise', 'Zvedání nohou ve visu', 'Břicho', 'core'),
  ex('russian-twist', 'Ruský twist', 'Šikmé svaly', 'core'),
  ex('ab-wheel', 'Kolečko na břicho', 'Břicho', 'core'),
  ex('cable-crunch', 'Zkracovačky na kladce', 'Břicho', 'core'),
]

export const LIBRARY_BY_ID = new Map(EXERCISE_LIBRARY.map((e) => [e.id, e]))
