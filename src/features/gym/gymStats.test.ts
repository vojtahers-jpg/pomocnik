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

describe('gym – zotavení a další trénink', () => {
  it('partie je připravená po N dnech volna; doporučí rutinu s odpočatými partiemi', async () => {
    const { recoveryStatus, nextWorkout, relativeDay, dayStart } = await import('./gymStats')
    const byId = new Map([
      ['a', { id: 'a', name: 'A', muscle: '', type: 'push' as const }],
      ['b', { id: 'b', name: 'B', muscle: '', type: 'pull' as const }],
    ])
    const mon = new Date(2026, 11, 14, 18).getTime()
    const tue = new Date(2026, 11, 15, 9).getTime()
    const w = [{ id: 'w', name: 'Push', routineId: null, startedAt: mon, endedAt: mon, durationSec: 0, volume: 0,
      exercises: [{ exerciseId: 'a', name: 'A', repMin: 8, repMax: 12, raiseWeight: false, sets: [{ weight: 50, reps: 8, done: true }] }] }]
    const st = recoveryStatus(w as never, byId, { push: 2, pull: 2, legs: 2, core: 2 }, tue)
    expect(new Date(st.push.readyAt)).toEqual(new Date(2026, 11, 17)) // po + 2 dny volna → čtvrtek
    expect(st.pull.readyAt).toBe(dayStart(tue))
    const r = (id: string, ex: string) => ({ id, name: id, favorite: false, items: [{ exerciseId: ex, sets: 3, repMin: 8, repMax: 12 }], createdAt: 0, updatedAt: 0 })
    const n = nextWorkout([r('push', 'a'), r('pull', 'b')] as never, st, byId, tue)
    expect(n.routine?.id).toBe('pull')
    expect(relativeDay(n.readyAt, tue)).toBe('Dnes')
    expect(relativeDay(st.push.readyAt, tue)).toBe('Za 2 dny')
  })
})
