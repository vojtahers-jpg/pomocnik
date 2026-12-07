import { describe, it, expect } from 'vitest'
import { computeBusinessStats, goalProgress, toCsv, monthlyCheckpoints, checkpointProgress } from './businessStats'
import type { Job, Expense, Goal } from '../types'
import { DEFAULT_BUSINESS_SETTINGS } from '../types'

const NOW = new Date(2026, 11, 15, 12, 0)
const d = (m: number, day: number) => new Date(2026, m, day, 12).getTime()

const job = (p: Partial<Job>): Job => ({
  id: Math.random().toString(36), client: 'Novák', title: 'Web', amount: 10000, status: 'paid',
  date: d(11, 1), paidAt: d(11, 2), createdAt: 0, updatedAt: 0, ...p,
})
const exp = (p: Partial<Expense>): Expense => ({
  id: Math.random().toString(36), title: 'Figma', amount: 1000, category: 'software', date: d(11, 3), createdAt: 0, updatedAt: 0, ...p,
})

describe('computeBusinessStats', () => {
  const jobs = [
    job({ amount: 20000 }),
    job({ amount: 10000, client: 'Svoboda' }),
    job({ amount: 15000, date: d(10, 3), paidAt: d(10, 20) }),
    job({ amount: 8000, status: 'invoiced', paidAt: null, dueAt: d(11, 10) }),
    job({ amount: 5000, status: 'agreed', paidAt: null }),
  ]
  const s = computeBusinessStats(jobs, [exp({}), exp({ amount: 4000 })], { ...DEFAULT_BUSINESS_SETTINGS, monthlyTarget: 60000 }, NOW)

  it('výdělek a srovnání', () => {
    expect(s.earnedMonth).toBe(30000)
    expect(s.earnedPrevMonth).toBe(15000)
    expect(s.changePct).toBe(100)
    expect(s.jobsThisMonth).toBe(4)
  })
  it('čekající platby a rozjednané', () => {
    expect(s.pending).toBe(8000)
    expect(s.overdueCount).toBe(1)
    expect(s.pipeline).toBe(5000)
  })
  it('zisk a daně', () => {
    expect(s.expensesMonth).toBe(5000)
    expect(s.profitMonth).toBe(25000)
    expect(s.taxReserve).toBe(3750)
    expect(s.afterTax).toBe(21250)
  })
  it('graf, klienti, cíl', () => {
    expect(s.months).toHaveLength(12)
    expect(s.months[11].income).toBe(30000)
    expect(s.months[10].income).toBe(15000)
    expect(s.topClients[0]).toMatchObject({ client: 'Novák', total: 35000, count: 2 })
    expect(s.targetPct).toBe(50)
    expect(s.avgJob).toBe(15000)
  })
})

describe('goalProgress', () => {
  const goal: Goal = {
    id: 'g', name: 'Auto', target: 300000, deadline: new Date(2027, 11, 1).getTime(), createdAt: 0, updatedAt: 0,
    deposits: [
      { id: '1', amount: 30000, at: d(9, 1) },
      { id: '2', amount: 30000, at: d(10, 1) },
      { id: '3', amount: 30000, at: d(11, 1) },
    ],
  }
  it('postup, tempo a odhad', () => {
    const p = goalProgress(goal, { now: NOW })
    expect(p.saved).toBe(90000)
    expect(p.pct).toBe(30)
    expect(p.monthlyRate).toBe(30000)
    expect(p.eta?.getFullYear()).toBe(2027)
    expect(p.eta?.getMonth()).toBe(6) // +7 měsíců → červenec 2027
    expect(p.neededPerMonth).toBe(17500) // 210 000 / 12
  })
  it('bez vkladů použije automatické spoření', () => {
    const p = goalProgress({ ...goal, deposits: [] }, { now: NOW, autoSaveRate: 10000 })
    expect(p.monthlyRate).toBe(10000)
  })
})

describe('toCsv', () => {
  it('středníky, BOM a výdaje záporně', () => {
    const csv = toCsv([job({})], [exp({})], d(11, 1) - 1, d(11, 31), { status: { paid: 'Zaplaceno' }, category: { software: 'Software' } })
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('Zakázka;2026-12-01;Novák;Web;10000;Zaplaceno;;2026-12-02')
    expect(csv).toContain('Výdaj;2026-12-03;Software;Figma;-1000')
  })
})

describe('checkpointy výdělku', () => {
  const cps = [
    { id: 'b', amount: 6000, label: '2k auto' },
    { id: 'a', amount: 4000, label: 'Osobní výdaje' },
    { id: 'c', amount: 10000, label: 'Rezerva' },
  ]
  it('řadí od nejmenšího a bere starý cíl jako jeden checkpoint', () => {
    expect(monthlyCheckpoints({ monthlyTarget: 0, checkpoints: cps }).map((c) => c.amount)).toEqual([4000, 6000, 10000])
    expect(monthlyCheckpoints({ monthlyTarget: 5000 })).toEqual([{ id: 'target', amount: 5000, label: '' }])
    expect(monthlyCheckpoints({ monthlyTarget: 0, checkpoints: [] })).toEqual([])
  })
  it('počítá splněné, další a zbývající částku', () => {
    const p = checkpointProgress(5000, monthlyCheckpoints({ monthlyTarget: 0, checkpoints: cps }))
    expect(p.reachedCount).toBe(1)
    expect(p.next?.label).toBe('2k auto')
    expect(p.remaining).toBe(1000)
    expect(p.pct).toBe(50)
    expect(p.states.map((s) => s.at)).toEqual([40, 60, 100])
  })
  it('targetPct vůči nejvyššímu checkpointu', () => {
    const s = computeBusinessStats([job({ amount: 5000 })], [], { ...DEFAULT_BUSINESS_SETTINGS, checkpoints: cps }, NOW)
    expect(s.targetPct).toBe(50)
  })
})
