import { describe, expect, it } from 'vitest'
import type { WeeklyGoal } from '../types'
import { weekKey, weekLabel, prevWeekKey, parseGoalInput, goalsForWeek, summarize, summarizePrev, countFor } from './weekly'

const goal = (p: Partial<WeeklyGoal>): WeeklyGoal => ({
  id: Math.random().toString(36), text: 'x', target: 1, repeat: true, week: '2026-12-07', progress: {}, createdAt: 1, updatedAt: 1, ...p,
})

describe('týden', () => {
  it('klíč je pondělí, i v neděli a přes přelom roku', () => {
    expect(weekKey(new Date(2026, 11, 7))).toBe('2026-12-07')   // pondělí
    expect(weekKey(new Date(2026, 11, 13, 23))).toBe('2026-12-07') // neděle večer
    expect(weekKey(new Date(2027, 0, 1))).toBe('2026-12-28')
    expect(prevWeekKey('2027-01-04')).toBe('2026-12-28')
  })
  it('popisek týdne', () => {
    expect(weekLabel('2026-12-07')).toBe('7.–13. prosince')
    expect(weekLabel('2026-12-28')).toBe('28. prosince – 3. ledna')
  })
})

describe('parseGoalInput', () => {
  it('čte počet', () => {
    expect(parseGoalInput('cvičit 3×')).toEqual({ text: 'Cvičit', target: 3 })
    expect(parseGoalInput('3x posilovna')).toEqual({ text: 'Posilovna', target: 3 })
    expect(parseGoalInput('číst 5 krát')).toEqual({ text: 'Číst', target: 5 })
    expect(parseGoalInput('zavolat mámě')).toEqual({ text: 'Zavolat mámě', target: 1 })
    expect(parseGoalInput('koupit 2 rohlíky')).toEqual({ text: 'Koupit 2 rohlíky', target: 1 })
  })
})

describe('cíle v týdnu', () => {
  const week = '2026-12-14'
  it('opakovaný se každý týden počítá od nuly', () => {
    const g = goal({ target: 3, progress: { '2026-12-07': 3, [week]: 1 } })
    expect(countFor(g, week)).toBe(1)
    expect(countFor(g, '2026-12-07')).toBe(3)
  })
  it('jednorázový: jen ve svém týdnu, nesplněný se přenese', () => {
    const doneOld = goal({ repeat: false, week: '2026-12-07', progress: { '2026-12-07': 1 } })
    const openOld = goal({ repeat: false, week: '2026-12-07' })
    const future = goal({ repeat: true, week: '2026-12-21' })
    const list = goalsForWeek([doneOld, openOld, future], week)
    expect(list).toEqual([openOld])
  })
  it('souhrn a minulý týden', () => {
    const goals = [
      goal({ target: 3, progress: { [week]: 2, '2026-12-07': 3 } }),
      goal({ target: 1, progress: { [week]: 1 } }),
      goal({ repeat: false, week, target: 1 }),
    ]
    expect(summarize(goals, week)).toEqual({ done: 3, total: 5, goalsDone: 1, goals: 3 })
    expect(summarizePrev(goals, week)).toEqual({ done: 3, total: 4, goalsDone: 1, goals: 2 })
  })
})
