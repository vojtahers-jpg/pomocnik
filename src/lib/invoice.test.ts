import { describe, expect, it } from 'vitest'
import { parseInvoice, lastMoney, type TextItem } from './invoice'

/** Řádky „sloupec1 | sloupec2“ → kousky s polohou (6 pt na znak, 12 pt na řádek). */
function page(rows: (string | [string, string])[]): TextItem[] {
  const items: TextItem[] = []
  rows.forEach((row, i) => {
    const y = 40 + i * 12
    const cols = typeof row === 'string' ? [row] : row
    cols.forEach((text, c) => {
      if (!text) return
      const x = c === 0 ? 20 : 300
      items.push({ str: text, x, y, w: text.length * 6 })
    })
  })
  return items
}

const day = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('cs-CZ') : null)

describe('parseInvoice', () => {
  it('plátce DPH, dvousloupcová hlavička', () => {
    const r = parseInvoice(page([
      'FAKTURA - DAŇOVÝ DOKLAD č. 2026-0042',
      ['Dodavatel', 'Odběratel'],
      ['VH. design', 'Novák a syn s.r.o.'],
      ['Ulice 1, Praha', 'Dlouhá 15, Brno'],
      ['IČO: 12345678', 'IČO: 87654321'],
      'Datum vystavení: 1. 12. 2026',
      'Datum splatnosti: 15. 12. 2026',
      'Označení dodávky',
      'Redesign webu a loga',
      'Celkem bez DPH: 28 000,00 Kč',
      'DPH 21 %: 5 880,00 Kč',
      'Celkem k úhradě: 33 880,00 Kč',
    ]))
    expect(r.number).toBe('2026-0042')
    expect(r.client).toBe('Novák a syn s.r.o.')
    expect(r.clientIco).toBe('87654321')
    expect(r.title).toBe('Redesign webu a loga')
    expect(r.amount).toBe(28000)
    expect(r.total).toBe(33880)
    expect(day(r.issuedAt)).toBe(day(new Date(2026, 11, 1).getTime()))
    expect(day(r.dueAt)).toBe(day(new Date(2026, 11, 15).getTime()))
  })

  it('neplátce, popisky nad hodnotou, slovo rozdělené na diakritice', () => {
    const items = page([
      'Faktura 2026005',
      'Kavárna U Mostu',
      'IČ: 11223344',
      'Nejsem plátce DPH.',
      'Vystaveno: 3.12.2026',
      'Splatnost:',
      '17.12.2026',
      'Celkem k úhradě',
      '8 500,00 CZK',
    ])
    // „Odběratel:“ rozdělené jako v pdf.js: „Odb“ + „ěratel:“ těsně za sebou, řádek nad klientem
    items.forEach((it) => { if (it.y > 40) it.y += 12 })
    items.push({ str: 'Odb', x: 20, y: 52, w: 18 }, { str: 'ěratel:', x: 38, y: 52, w: 40 })
    const r = parseInvoice(items)
    expect(r.number).toBe('2026005')
    expect(r.client).toBe('Kavárna U Mostu')
    expect(r.clientIco).toBe('11223344')
    expect(r.amount).toBe(8500)
    expect(r.vatIncluded).toBe(false)
    expect(day(r.dueAt)).toBe(day(new Date(2026, 11, 17).getTime()))
  })

  it('bez rozpoznatelných údajů vrátí prázdné hodnoty', () => {
    const r = parseInvoice(page(['Dobrý den,', 'posílám fotky.']))
    expect(r).toMatchObject({ number: null, client: null, amount: null, dueAt: null })
  })
})

describe('lastMoney', () => {
  it('čte české zápisy a ignoruje data a procenta', () => {
    expect(lastMoney('Celkem: 25 000,00 Kč')).toBe(25000)
    expect(lastMoney('1.250,50')).toBe(1250.5)
    expect(lastMoney('DPH 21 %')).toBe(null)
    expect(lastMoney('splatnost 15. 12. 2026')).toBe(null)
  })
})
