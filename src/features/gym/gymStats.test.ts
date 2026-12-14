import { describe, it, expect } from 'vitest'
import type { Workout, WorkoutExercise } from './types'
import {
  exerciseHistory, exerciseRaises, finalizeExercises, personalRecord, prefillSets, weekStart, weekSummary, workoutVolume,
} from './gymStats'

const ex = (id: string, sets: [number, number, boolean][]): WorkoutExercise => ({
  exerciseId: id, name: id, repMin: 8, repMax: 12, raiseWeight: false,
  sets: sets.map(([weight, reps, done]) => ({ weight, reps, done })),
})
const wo = (id: string, at: number, exercises: WorkoutExercise[]): Workout => ({
  id, name: id, routineId: null, startedAt: at, endedAt: at + 3600e3, durationSec: 3600,
  volume: workoutVolume(exercises), exercises, createdAt: at, updatedAt: at,
})

describe('gym – objem a „zvedni váhu“', () => {
  it('objem počítá jen hotové série', () => {
    expect(workoutVolume([ex('a', [[60, 10, true], [60, 8, false]]), ex('b', [[20, 12, true]])])).toBe(840)
  })
  it('zvedni váhu jen pro hotovou sérii nad prahem', () => {
    expect(exerciseRaises(ex('a', [[60, 8, true]]), 8)).toBe(false)
    expect(exerciseRaises(ex('a', [[60, 9, true]]), 8)).toBe(true)
    expect(exerciseRaises(ex('a', [[60, 12, false]]), 8)).toBe(false)
  })
  it('uložení vyhodí nehotové série a prázdné cviky, příznak zafixuje', () => {
    const out = finalizeExercises([ex('a', [[60, 10, true], [60, 8, false]]), ex('b', [[20, 5, false]])], 8)
    expect(out).toHaveLength(1)
    expect(out[0].sets).toHaveLength(1)
    expect(out[0].raiseWeight).toBe(true)
  })
})

describe('gym – historie a rekordy', () => {
  const ws = [
    wo('w2', 2000, [ex('bench', [[70, 6, true], [65, 8, true]])]),
    wo('w1', 1000, [ex('bench', [[60, 10, true], [60, 9, true]])]),
  ]
  it('předvyplnění z posledního výkonu', () => {
    expect(prefillSets('bench', 3, 8, ws)).toEqual([
      { weight: 70, reps: 6, done: false }, { weight: 65, reps: 8, done: false }, { weight: 65, reps: 8, done: false },
    ])
    expect(prefillSets('squat', 2, 8, ws)).toEqual([{ weight: 0, reps: 8, done: false }, { weight: 0, reps: 8, done: false }])
  })
  it('historie od nejstaršího a osobní rekord', () => {
    const h = exerciseHistory('bench', ws)
    expect(h.map((p) => p.maxWeight)).toEqual([60, 70])
    const pr = personalRecord(h)!
    expect(pr.weight.bestSet).toEqual({ weight: 70, reps: 6, done: true })
    expect(pr.volume.volume).toBe(1140)
  })
  it('týden začíná pondělím', () => {
    const wed = new Date(2026, 11, 16, 15).getTime() // středa 16. 12. 2026
    expect(new Date(weekStart(wed)).getDate()).toBe(14)
    const s = weekSummary([wo('a', new Date(2026, 11, 15).getTime(), []), wo('b', new Date(2026, 11, 10).getTime(), [])], wed)
    expect(s.count).toBe(1)
    expect(s.last?.id).toBe('a')
  })
})

describe('gym – týdenní vážení', () => {
  it('nejbližší termín: dnes, pokud čas ještě nenastal, jinak za týden', async () => {
    const { nextWeighIn, matchesWeighIn } = await import('./gymStats')
    const mon8 = new Date(2026, 11, 14, 6).getTime() // pondělí 6:00
    expect(new Date(nextWeighIn(1, '07:30', mon8))).toEqual(new Date(2026, 11, 14, 7, 30))
    const mon9 = new Date(2026, 11, 14, 9).getTime()
    expect(new Date(nextWeighIn(1, '07:30', mon9))).toEqual(new Date(2026, 11, 21, 7, 30))
    expect(new Date(nextWeighIn(0, '20:00', mon9))).toEqual(new Date(2026, 11, 20, 20, 0))
    expect(matchesWeighIn(new Date(2026, 11, 21, 7, 30).getTime(), 1, '07:30')).toBe(true)
    expect(matchesWeighIn(new Date(2026, 11, 21, 8, 0).getTime(), 1, '07:30')).toBe(false)
  })
})
