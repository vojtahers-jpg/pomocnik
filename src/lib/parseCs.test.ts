import { describe, it, expect } from 'vitest'
import { parseTaskInput, formatMinutes } from './parseCs'

// Středa 2. 12. 2026, 10:00 místního času
const NOW = new Date(2026, 11, 2, 10, 0)

function at(y: number, mo: number, d: number, h = 9, mi = 0) {
  return new Date(y, mo - 1, d, h, mi).getTime()
}
function p(s: string, now = NOW) {
  const r = parseTaskInput(s, now)
  return { ...r, due: r.dueDate?.getTime() ?? null }
}

describe('parseTaskInput – zadání ze zadání', () => {
  it('zavolat zubaři ve čtvrtek v 9 a připomenout 15 minut předem', () => {
    const r = p('zavolat zubaři ve čtvrtek v 9 a připomenout 15 minut předem')
    expect(r.text).toBe('zavolat zubaři')
    expect(r.due).toBe(at(2026, 12, 3, 9))
    expect(r.reminderLeadTime).toBe(15)
  })
})

describe('dny', () => {
  it('zítra', () => expect(p('koupit mléko zítra').due).toBe(at(2026, 12, 3, 9)))
  it('dnes večer', () => expect(p('uklidit dnes večer').due).toBe(at(2026, 12, 2, 19)))
  it('pozítří', () => expect(p('pozítří vynést koš').due).toBe(at(2026, 12, 4, 9)))
  it('v pondělí', () => {
    const r = p('poslat fakturu v pondělí')
    expect(r.text).toBe('poslat fakturu')
    expect(r.due).toBe(at(2026, 12, 7, 9))
  })
  it('za tři dny', () => expect(p('za tři dny zaplatit nájem').due).toBe(at(2026, 12, 5, 9)))
  it('za 3 dny', () => expect(p('zaplatit nájem za 3 dny').due).toBe(at(2026, 12, 5, 9)))
  it('za týden', () => expect(p('za týden kontrola').due).toBe(at(2026, 12, 9, 9)))
  it('příští středu', () => expect(p('porada příští středu').due).toBe(at(2026, 12, 9, 9)))
  it('příští pátek je v příštím týdnu', () => expect(p('příští pátek pivo').due).toBe(at(2026, 12, 11, 9)))
  it('ve středu (dnes) po uplynutí času → za týden', () =>
    expect(p('ve středu v 8').due).toBe(at(2026, 12, 9, 8)))
  it('ve středu (dnes) později → dnes', () =>
    expect(p('ve středu v 18').due).toBe(at(2026, 12, 2, 18)))
  it('datum 24. 12.', () => expect(p('dárky 24. 12.').due).toBe(at(2026, 12, 24, 9)))
  it('datum 15. ledna → příští rok', () => expect(p('STK 15. ledna').due).toBe(at(2027, 1, 15, 9)))
  it('bez diakritiky', () => expect(p('zavolat mamce ve ctvrtek v 18:30').due).toBe(at(2026, 12, 3, 18, 30)))
  it('za 2 hodiny', () => expect(p('vytáhnout prádlo za 2 hodiny').due).toBe(at(2026, 12, 2, 12)))
  it('za půl hodiny', () => expect(p('za půl hodiny čaj').due).toBe(at(2026, 12, 2, 10, 30)))
})

describe('časy', () => {
  it('v 9 ráno', () => expect(p('zítra v 9 ráno běhat').due).toBe(at(2026, 12, 3, 9)))
  it('v 18:30', () => {
    const r = p('trénink v 18:30')
    expect(r.text).toBe('trénink')
    expect(r.due).toBe(at(2026, 12, 2, 18, 30))
  })
  it('v 9 (už bylo) → zítra', () => expect(p('kafe v 9').due).toBe(at(2026, 12, 3, 9)))
  it('ve 3 odpoledne', () => expect(p('ve 3 odpoledne schůzka').due).toBe(at(2026, 12, 2, 15)))
  it('v 6 večer', () => expect(p('zítra v 6 večer kino').due).toBe(at(2026, 12, 3, 18)))
  it('v 9.30', () => expect(p('zítra v 9.30 doktor').due).toBe(at(2026, 12, 3, 9, 30)))
  it('v půl 3', () => expect(p('zítra v půl 3 vyzvednout děti').due).toBe(at(2026, 12, 3, 14, 30)))
  it('v poledne', () => expect(p('oběd zítra v poledne').due).toBe(at(2026, 12, 3, 12)))
  it('v 4 → odpoledne', () => expect(p('zítra v 4 kadeřník').due).toBe(at(2026, 12, 3, 16)))
  it('ve 4 ráno zůstane ráno', () => expect(p('zítra ve 4 ráno letiště').due).toBe(at(2026, 12, 3, 4)))
  it('17h',() => expect(p('zítra 17h fotbal').due).toBe(at(2026, 12, 3, 17)))
})

describe('připomínky', () => {
  it('připomeň mi hodinu předem', () =>
    expect(p('zítra v 10 vlak připomeň mi hodinu předem').reminderLeadTime).toBe(60))
  it('30 min předem', () => expect(p('v 18 hovor 30 min předem').reminderLeadTime).toBe(30))
  it('den předem', () => expect(p('narozeniny 20. 12. připomenout den předem').reminderLeadTime).toBe(1440))
  it('půl hodiny předem', () => expect(p('zítra v 8 bus půl hodiny předem').reminderLeadTime).toBe(30))
  it('dvě hodiny předem', () => {
    const r = p('let v pátek v 14 a připomenout dvě hodiny předem')
    expect(r.reminderLeadTime).toBe(120)
    expect(r.text).toBe('let')
    expect(r.due).toBe(at(2026, 12, 4, 14))
  })
  it('bez připomínky', () => expect(p('koupit chleba').reminderLeadTime).toBeNull())
})

describe('odhad trvání', () => {
  it('na 30 minut', () => {
    const r = p('uklidit kuchyň zítra na 30 minut')
    expect(r.durationMinutes).toBe(30)
    expect(r.text).toBe('uklidit kuchyň')
  })
  it('na hodinu', () => expect(p('psát report na hodinu').durationMinutes).toBe(60))
  it('zabere půl hodiny', () => expect(p('žehlení zabere půl hodiny').durationMinutes).toBe(30))
  it('trvání nekoliduje s časem', () => {
    const r = p('cvičit zítra v 7 na 45 min a připomenout 10 minut předem')
    expect(r.durationMinutes).toBe(45)
    expect(r.reminderLeadTime).toBe(10)
    expect(r.due).toBe(at(2026, 12, 3, 7))
    expect(r.text).toBe('cvičit')
  })
})

describe('text bez termínu', () => {
  it('nechá text beze změny', () => {
    const r = p('přečíst knihu o Praze')
    expect(r.text).toBe('přečíst knihu o Praze')
    expect(r.dueDate).toBeNull()
  })
  it('nesplete si slova obsahující dny', () => {
    const r = p('koupit dárek pro Patrika')
    expect(r.dueDate).toBeNull()
    expect(r.text).toBe('koupit dárek pro Patrika')
  })
  it('zachová velká písmena', () => expect(p('Zavolat Petrovi zítra').text).toBe('Zavolat Petrovi'))
})

describe('formatMinutes', () => {
  it('formáty', () => {
    expect(formatMinutes(45)).toBe('45 min')
    expect(formatMinutes(60)).toBe('1 h')
    expect(formatMinutes(95)).toBe('1 h 35 min')
  })
})
