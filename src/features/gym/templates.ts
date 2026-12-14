import type { RoutineItem } from './types'

const it = (exerciseId: string, sets = 3, repMin = 8, repMax = 12): RoutineItem => ({ exerciseId, sets, repMin, repMax })

/** Výchozí šablony – při prvním otevření Gymu se zkopírují do rutin (pevná id → žádné duplikáty). */
export const ROUTINE_TEMPLATES: { id: string; name: string; items: RoutineItem[] }[] = [
  {
    id: 'tpl-push',
    name: 'Push day',
    items: [it('bench-press', 4, 6, 10), it('ohp', 3, 6, 10), it('incline-bench'), it('lateral-raise', 3, 10, 15), it('triceps-pushdown', 3, 10, 15)],
  },
  {
    id: 'tpl-pull',
    name: 'Pull day',
    items: [it('deadlift', 3, 5, 8), it('pull-ups', 3, 6, 10), it('barbell-row'), it('face-pull', 3, 12, 15), it('biceps-curl', 3, 10, 12)],
  },
  {
    id: 'tpl-legs',
    name: 'Legs day',
    items: [it('squat', 4, 6, 10), it('rdl'), it('leg-press', 3, 10, 12), it('leg-curl', 3, 10, 15), it('calf-raise', 4, 10, 15)],
  },
  {
    id: 'tpl-full',
    name: 'Full body day',
    items: [it('squat', 3, 6, 10), it('bench-press', 3, 6, 10), it('barbell-row'), it('ohp', 3, 8, 10), it('plank', 3, 30, 60)],
  },
]
