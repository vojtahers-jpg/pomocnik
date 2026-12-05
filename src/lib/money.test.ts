import { describe, it, expect } from 'vitest'
import { findAmount, parseJobInput, parseExpenseInput, formatCZK, formatShort, guessCategory } from './money'

const NOW = new Date(2026, 11, 5, 10, 0) // so 5. 12. 2026

describe('findAmount', () => {
  it.each([
    ['25 000 Kč', 25000],
    ['25000', 25000],
    ['25.000,-', 25000],
    ['25k', 25000],
    ['12,5 tis.', 12500],
    ['380', 380],
    ['1 200 czk', 1200],
  ])('%s → %d', (input, expected) => {
    expect(findAmount(input)?.amount).toBe(expected)
  })

  it('dává přednost číslu s měnou', () => {
    expect(findAmount('logo 3 varianty 8000 kč')?.amount).toBe(8000)
  })

  it('bez čísla vrací null', () => {
    expect(findAmount('konzultace')).toBeNull()
  })
})

describe('parseJobInput', () => {
  it('rozpozná název, klienta, částku a splatnost', () => {
    const r = parseJobInput('web pro Nováka 25 000 Kč splatnost za 14 dní', NOW)
    expect(r.title).toBe('Web')
    expect(r.client).toBe('Nováka')
    expect(r.amount).toBe(25000)
    expect(new Date(r.dueAt!).getDate()).toBe(19)
  })

  it('bez klienta a splatnosti', () => {
    const r = parseJobInput('fotky produktů 12k', NOW)
    expect(r).toMatchObject({ title: 'Fotky produktů', client: '', amount: 12000, dueAt: null })
  })
})

describe('parseExpenseInput', () => {
  it('včerejší benzín', () => {
    const r = parseExpenseInput('benzín 1 200 včera', NOW)
    expect(r.title).toBe('Benzín')
    expect(r.amount).toBe(1200)
    expect(r.category).toBe('transport')
    expect(new Date(r.date).getDate()).toBe(4)
  })

  it('software dnes', () => {
    const r = parseExpenseInput('Figma 380', NOW)
    expect(r).toMatchObject({ title: 'Figma', amount: 380, category: 'software' })
    expect(new Date(r.date).getDate()).toBe(5)
  })

  it('den v týdnu míří do minulosti', () => {
    const r = parseExpenseInput('vizitky 900 v pondělí', NOW)
    expect(new Date(r.date).getDate()).toBe(30) // po 30. 11.
    expect(r.category).toBe('marketing')
  })
})

describe('formátování', () => {
  it('formatCZK', () => {
    expect(formatCZK(25000).replace(/\s/g, ' ')).toBe('25 000 Kč')
  })
  it('formatShort', () => {
    expect(formatShort(125000).unit).toBe('tis.')
    expect(formatShort(1500000)).toMatchObject({ value: '1,5', unit: 'mil.' })
  })
  it('guessCategory', () => {
    expect(guessCategory('nový monitor')).toBe('hardware')
    expect(guessCategory('oběd s klientem')).toBe('other')
  })
})
