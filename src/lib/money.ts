import { normalize, parseTaskInput } from './parseCs'
import type { ExpenseCategory, JobStatus } from '../types'

// ── Formátování ───────────────────────────────────────────────────────────

const czk = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 })

/** 25000 → „25 000 Kč“ */
export function formatCZK(n: number): string {
  return `${czk.format(Math.round(n))} Kč`
}

/** Krátký tvar do úzkých buněk: 1250 → „1 250“, 125000 → „125 tis.“, 1 500 000 → „1,5 mil.“ */
export function formatShort(n: number): { value: string; unit: string } {
  const abs = Math.abs(n)
  if (abs >= 1_000_000) {
    return { value: (n / 1_000_000).toLocaleString('cs-CZ', { maximumFractionDigits: 1 }), unit: 'mil.' }
  }
  if (abs >= 100_000) return { value: czk.format(Math.round(n / 1000)), unit: 'tis.' }
  return { value: czk.format(Math.round(n)), unit: 'Kč' }
}

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  agreed: 'Domluveno',
  inProgress: 'Rozpracováno',
  invoiced: 'Vyfakturováno',
  paid: 'Zaplaceno',
}

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  software: 'Software',
  hardware: 'Hardware',
  transport: 'Doprava',
  marketing: 'Marketing',
  other: 'Ostatní',
}

// ── Částky ────────────────────────────────────────────────────────────────

interface AmountMatch {
  amount: number
  start: number
  end: number
}

// 25 000 | 25.000 | 25000 | 12,5 — volitelně „k“/„tis.“ a „Kč“/„CZK“/„,-“
const AMOUNT_RE =
  /(?<![\d,.])(\d{1,3}(?:[  .]\d{3})+|\d+)(?:,(\d{1,2})|\.(\d{1,2})(?!\d))?(?:\s*(k|tis\.?|tisic|tisice))?(?:\s*(kc|czk|,-))?(?![a-z\d])/g

/** Najde částku v textu. Přednost má číslo s „Kč“ nebo „k“, jinak největší číslo. */
export function findAmount(raw: string): AmountMatch | null {
  const norm = normalize(raw)
  const found: (AmountMatch & { strong: boolean })[] = []
  for (const m of norm.matchAll(AMOUNT_RE)) {
    const int = Number(m[1].replace(/[  .]/g, ''))
    const dec = m[2] ?? m[3]
    let amount = dec ? Number(`${int}.${dec}`) : int
    if (m[4]) amount *= 1000
    let end = m.index! + m[0].length
    // mezery na konci shody nepatří k částce
    while (end > m.index! && /\s/.test(norm[end - 1])) end--
    found.push({ amount, start: m.index!, end, strong: Boolean(m[4] || m[5]) })
  }
  if (found.length === 0) return null
  const strong = found.filter((f) => f.strong)
  const pool = strong.length ? strong : found
  const best = pool.reduce((a, b) => (b.amount > a.amount ? b : a))
  return { amount: Math.round(best.amount * 100) / 100, start: best.start, end: best.end }
}

const tidy = (s: string) => s.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').replace(/^[\s,.-]+|[\s,.-]+$/g, '').trim()

function cut(raw: string, start: number, end: number) {
  return tidy(raw.slice(0, start) + ' ' + raw.slice(end))
}

// ── Zakázka: „web pro Nováka 25 000 Kč splatnost za 14 dní“ ───────────────

export interface ParsedJob {
  title: string
  client: string
  amount: number | null
  dueAt: number | null
}

export function parseJobInput(raw: string, now: Date = new Date()): ParsedJob {
  let text = raw
  let dueAt: number | null = null

  const due = normalize(text).search(/\bsplatn(ost|e|a|y)\b/)
  if (due >= 0) {
    const duePart = text.slice(due).replace(/^\S+\s*/, '')
    const parsed = parseTaskInput(duePart, now)
    if (parsed.dueDate) dueAt = parsed.dueDate.getTime()
    text = text.slice(0, due)
  }

  const amt = findAmount(text)
  if (amt) text = cut(text, amt.start, amt.end)

  let title = tidy(text)
  let client = ''
  const m = /^(.*?)\s*\bpro\s+(.+)$/i.exec(title)
  if (m) {
    title = tidy(m[1])
    client = tidy(m[2])
  }
  if (title) title = title[0].toUpperCase() + title.slice(1)
  return { title, client, amount: amt?.amount ?? null, dueAt }
}

// ── Výdaj: „benzín 1 200 včera“ ───────────────────────────────────────────

const CATEGORY_WORDS: [ExpenseCategory, RegExp][] = [
  ['software', /\b(figma|adobe|notion|google|icloud|github|hosting|domen[auy]?|licenc[ei]|predplatne|chatgpt|claude|openai|vercel|webflow|framer|spotify|apple one|canva|wordpress|aplikace)\b/],
  ['hardware', /\b(macbook|iphone|ipad|monitor|klavesnic[ei]|mys|disk|ssd|kabel|notebook|pocitac|tiskarn[ae]|sluchatka|mikrofon|kamera|objektiv)\b/],
  ['transport', /\b(benzin|nafta|natankovani|tankovani|parkovani|parkovne|jizdenk[ay]|vlak|bus|autobus|uber|bolt|taxi|dalnicni|znamk[ay]|myto|mhd|letenk[ay])\b/],
  ['marketing', /\b(reklam[ay]|ads|facebook|instagram|meta|tisk|vizitk[ya]|letak[y]?|propagace|kampan)\b/],
]

export function guessCategory(text: string): ExpenseCategory {
  const n = normalize(text)
  for (const [cat, re] of CATEGORY_WORDS) if (re.test(n)) return cat
  return 'other'
}

export interface ParsedExpense {
  title: string
  amount: number | null
  date: number
  category: ExpenseCategory
}

export function parseExpenseInput(raw: string, now: Date = new Date()): ParsedExpense {
  let text = raw
  const amt = findAmount(text)
  if (amt) text = cut(text, amt.start, amt.end)

  const day = new Date(now)
  day.setHours(12, 0, 0, 0)
  let date = day.getTime()

  const n = normalize(text)
  const rel = /\b(predevcirem|vcera|dnes)\b/.exec(n)
  if (rel) {
    const back = rel[1] === 'predevcirem' ? 2 : rel[1] === 'vcera' ? 1 : 0
    date = day.getTime() - back * 86_400_000
    text = cut(text, rel.index, rel.index + rel[0].length)
  } else {
    const parsed = parseTaskInput(text, now)
    if (parsed.dueDate) {
      let d = parsed.dueDate.getTime()
      // Výdaj je v minulosti: „v pondělí“ = minulé pondělí
      while (d > now.getTime() + 60_000) d -= 7 * 86_400_000
      date = d
      text = parsed.text
    }
  }

  let title = tidy(text)
  if (title) title = title[0].toUpperCase() + title.slice(1)
  return { title, amount: amt?.amount ?? null, date, category: guessCategory(title) }
}
