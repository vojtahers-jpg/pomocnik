import { describe, it, expect } from 'vitest'
import { computeStats } from './stats'
import type { Task } from '../types'

const NOW = new Date(2026, 11, 2, 15, 0) // st 2. 12. 2026 15:00
const day = (d: number, h = 10) => new Date(2026, 11, d, h).getTime()

let n = 0
function task(p: Partial<Task>): Task {
  return { id: String(n++), text: 't', listId: 'personal', done: false, starred: false, createdAt: 0, updatedAt: 0, ...p }
}

describe('computeStats', () => {
  it('počítá splněné dnes, za 7 a 30 dní', () => {
    const s = computeStats([
      task({ done: true, completedAt: day(2, 9) }),           // dnes
      task({ done: true, completedAt: day(2, 0) }),           // dnes o půlnoci
      task({ done: true, completedAt: day(26 - 30, 10) }),    // 26. 11. → týden ano (posledních 7 dní od 26. 11.)
      task({ done: true, completedAt: new Date(2026, 10, 10).getTime() }), // 10. 11. → jen měsíc
      task({ done: true, completedAt: new Date(2026, 9, 1).getTime() }),   // 1. 10. → nic
      task({ done: true }),                                    // bez completedAt → nic
    ], NOW)
    expect(s.doneToday).toBe(2)
    expect(s.doneWeek).toBe(3)
    expect(s.doneMonth).toBe(4)
  })

  it('sčítá minuty nesplněných úkolů s dnešním termínem', () => {
    const s = computeStats([
      task({ dueDate: day(2, 18), durationMinutes: 30 }),  // dnes v 18:00
      task({ dueDate: day(2, 9), durationMinutes: 60 }),   // dnes v 9:00, čas už uplynul → pořád dnešní
      task({ dueDate: day(1, 9), durationMinutes: 45 }),   // včera → nepočítá se
      task({ dueDate: day(2, 20) }),                        // dnes bez odhadu
      task({ dueDate: day(3, 9), durationMinutes: 60 }),   // zítra → nepočítá se
      task({ durationMinutes: 15 }),                        // bez termínu → nepočítá se
      task({ durationMinutes: 30 }),                        // bez termínu → nepočítá se
      task({ dueDate: day(2, 8), durationMinutes: 20, done: true, completedAt: day(2, 8) }), // splněný
    ], NOW)
    expect(s.remainingMinutes).toBe(90)
    expect(s.remainingCount).toBe(3)
    expect(s.withoutEstimate).toBe(1)
    expect(s.undated).toBe(2)
    expect(s.undatedMinutes).toBe(45)
  })

  it('přepočítá se po změně úkolu (nový odhad, splnění, smazání)', () => {
    const a = task({ dueDate: day(2, 18) })
    const b = task({ dueDate: day(2, 19), durationMinutes: 60 })
    expect(computeStats([a, b], NOW).remainingMinutes).toBe(60)
    const a2 = { ...a, durationMinutes: 30 }                       // přidán odhad
    expect(computeStats([a2, b], NOW).remainingMinutes).toBe(90)
    const b2 = { ...b, done: true, completedAt: day(2, 15) }       // splněno
    expect(computeStats([a2, b2], NOW).remainingMinutes).toBe(30)
    expect(computeStats([b2], NOW).remainingMinutes).toBe(0)       // a2 smazán
  })
})
