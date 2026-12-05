/**
 * Parser přirozeného jazyka pro české zadávání úkolů.
 *
 * Z textu typu „zavolat zubaři ve čtvrtek v 9 a připomenout 15 minut předem“
 * vytáhne termín, předstih připomínky a odhad trvání; zbytek je název úkolu.
 *
 * Funguje s diakritikou i bez ní a nezávisle na velikosti písmen: hledá se
 * v normalizované kopii textu (bez diakritiky, malými písmeny), která má
 * stejnou délku jako originál, takže nalezené úseky lze vymazat z obou.
 */

export interface ParsedTask {
  text: string
  dueDate: Date | null
  reminderLeadTime: number | null // minut před termínem
  durationMinutes: number | null // odhad trvání
}

// ── Normalizace ───────────────────────────────────────────────────────────

const DIACRITICS: Record<string, string> = {
  á: 'a', č: 'c', ď: 'd', é: 'e', ě: 'e', í: 'i', ň: 'n', ó: 'o', ř: 'r',
  š: 's', ť: 't', ú: 'u', ů: 'u', ý: 'y', ž: 'z', ä: 'a', ö: 'o', ü: 'u',
}

/** Odstraní diakritiku a převede na malá písmena; délka zůstává stejná. */
export function normalize(s: string): string {
  let out = ''
  for (const ch of s) {
    const lower = ch.toLowerCase()
    const mapped = DIACRITICS[lower] ?? lower
    // Zachovat délku v UTF-16 jednotkách (kvůli indexům)
    out += mapped.length === ch.length ? mapped : ch
  }
  return out
}

// ── Číslovky ──────────────────────────────────────────────────────────────

const NUMBER_WORDS: Record<string, number> = {
  jeden: 1, jedna: 1, jednu: 1, jedno: 1,
  dva: 2, dve: 2, tri: 3, ctyri: 4, pet: 5, sest: 6, sedm: 7, osm: 8,
  devet: 9, deset: 10, jedenact: 11, dvanact: 12, trinact: 13, ctrnact: 14,
  patnact: 15, sestnact: 16, sedmnact: 17, osmnact: 18, devatenact: 19,
  dvacet: 20, tricet: 30, ctyricet: 40, padesat: 50, sedesat: 60, devadesat: 90,
}

const NUM = `(\\d+|${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')})`

function toNumber(s: string): number {
  return /^\d+$/.test(s) ? parseInt(s, 10) : NUMBER_WORDS[s] ?? NaN
}

// Množství času: „15 minut“, „hodinu“, „půl hodiny“, „2 h“, „den“, „týden“
const MIN_UNIT = 'min(?:ut[ay]?|uty|\\.)?'
const HOUR_UNIT = 'h(?:od(?:in[auy]?|\\.)?)?'
const DAY_UNIT = 'd(?:en|ny|ni|nu)'
const WEEK_UNIT = 'tyd(?:en|ny|nu|ne)'
const AMOUNT = `(?:pul\\s+hodiny|ctvrt\\s+hodiny|tri\\s+ctvrte\\s+hodiny|hodinu|hodinku|den|tyden|${NUM}\\s*(?:${MIN_UNIT}|${HOUR_UNIT}|${DAY_UNIT}|${WEEK_UNIT}))`

/** Převede množství času (normalizovaný text) na minuty. */
function amountToMinutes(a: string): number | null {
  a = a.trim()
  if (/^pul\s+hodiny$/.test(a)) return 30
  if (/^ctvrt\s+hodiny$/.test(a)) return 15
  if (/^tri\s+ctvrte\s+hodiny$/.test(a)) return 45
  if (a === 'hodinu' || a === 'hodinku') return 60
  if (a === 'den') return 1440
  if (a === 'tyden') return 10080
  const m = a.match(new RegExp(`^${NUM}\\s*(.+)$`))
  if (!m) return null
  const n = toNumber(m[1])
  if (Number.isNaN(n)) return null
  const unit = m[2]
  if (new RegExp(`^${MIN_UNIT}$`).test(unit)) return n
  if (new RegExp(`^${HOUR_UNIT}$`).test(unit)) return n * 60
  if (new RegExp(`^${DAY_UNIT}$`).test(unit)) return n * 1440
  if (new RegExp(`^${WEEK_UNIT}$`).test(unit)) return n * 10080
  return null
}

// ── Pracovní struktura ────────────────────────────────────────────────────

class Work {
  orig: string
  norm: string
  constructor(raw: string) {
    this.orig = raw
    this.norm = normalize(raw)
  }
  /** Najde první shodu a vymaže ji z originálu i normalizované kopie. */
  take(re: RegExp): RegExpMatchArray | null {
    const m = this.norm.match(re)
    if (!m || m.index == null) return null
    const start = m.index
    const end = start + m[0].length
    const blank = ' '.repeat(end - start)
    this.orig = this.orig.slice(0, start) + blank + this.orig.slice(end)
    this.norm = this.norm.slice(0, start) + blank + this.norm.slice(end)
    return m
  }
  cleaned(): string {
    let t = this.orig.replace(/\s{2,}/g, ' ').trim()
    // Odstranit osamocené spojky a interpunkci na krajích („… a“, „, …“)
    for (let i = 0; i < 3; i++) {
      t = t
        .replace(/(?:\s+(?:a|i|,|-|–))+\s*$/i, '')
        .replace(/^\s*(?:a|,|-|–)\s+/i, '')
        .replace(/[\s,;]+$/, '')
        .trim()
    }
    return t
  }
}

// Hranice slova v normalizovaném (ASCII) textu
const B = '(?<![a-z0-9])'
const E = '(?![a-z0-9])'

// ── Připomínka ────────────────────────────────────────────────────────────

const REMIND_VERB = '(?:pripomen(?:out|te|uti)?|pripomin(?:at|ka|kou)|upozorn(?:it|i|ete|eni)?)(?:\\s+(?:me|mi|mne))?'

function extractReminder(w: Work): number | null {
  // „(a) připomenout (mi) 15 minut předem“ / „15 min předem“
  let m = w.take(new RegExp(`${B}(?:(?:a|s)\\s+)?(?:${REMIND_VERB}\\s+)?(${AMOUNT})\\s+(?:predem|pred\\s+tim|pred\\s+terminem|drive)${E}`))
  if (m) return amountToMinutes(m[1])
  // „připomenout 15 minut“ (bez „předem“)
  m = w.take(new RegExp(`${B}(?:a\\s+)?${REMIND_VERB}\\s+(${AMOUNT})${E}`))
  if (m) return amountToMinutes(m[1])
  return null
}

// ── Odhad trvání ──────────────────────────────────────────────────────────

const DURATION_AMOUNT = `(?:pul\\s+hodiny|ctvrt\\s+hodiny|tri\\s+ctvrte\\s+hodiny|hodinu|hodinku|${NUM}\\s*(?:${MIN_UNIT}|${HOUR_UNIT}))`

function extractDuration(w: Work): number | null {
  // „na 30 minut“, „na hodinu“, „trvá 20 min“, „zabere půl hodiny“, „odhad 45 min“, „~30 min“
  const m = w.take(new RegExp(`(?:${B}(?:na|trva|zabere|odhad(?:em)?|cca)\\s+|~\\s*)(${DURATION_AMOUNT})${E}`))
  if (m) return amountToMinutes(m[1])
  return null
}

// ── Datum ─────────────────────────────────────────────────────────────────

const WEEKDAYS: Array<[RegExp, number]> = [
  [/^pondel[ik]/, 1],
  [/^uter[yk]/, 2],
  [/^stred/, 3],
  [/^ctvrt(?:ek|ka)/, 4],
  [/^pat(?:ek|ku)/, 5],
  [/^sobot/, 6],
  [/^nedel/, 0],
]
const WEEKDAY_RE = '(pondeli|pondelek|utery|uterek|streda|stredu|stredy|ctvrtek|ctvrtka|patek|patku|sobota|sobotu|soboty|nedele|nedeli)'

const MONTHS: Array<[string, number]> = [
  ['ledna', 0], ['unora', 1], ['brezna', 2], ['dubna', 3], ['kvetna', 4],
  ['cervence', 6], ['cervna', 5], ['srpna', 7], ['zari', 8], ['rijna', 9],
  ['listopadu', 10], ['prosince', 11],
]
const MONTH_RE = `(${MONTHS.map(([n]) => n).join('|')})`

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

interface DatePart {
  day: Date | null // půlnoc daného dne
  exact: Date | null // přesný okamžik („za 2 hodiny“)
  weekdayOnly: boolean // jen den v týdnu bez „příští“ (kvůli dnešku)
}

function extractDate(w: Work, now: Date): DatePart {
  const today = startOfDay(now)
  let m: RegExpMatchArray | null

  // Relativně v minutách / hodinách: „za 2 hodiny“, „za půl hodiny“, „za 20 minut“
  m = w.take(new RegExp(`${B}za\\s+(${DURATION_AMOUNT})${E}`))
  if (m) {
    const mins = amountToMinutes(m[1])
    if (mins != null) return { day: null, exact: new Date(now.getTime() + mins * 60_000), weekdayOnly: false }
  }

  // „za 3 dny“, „za tři dny“, „za den“, „za týden“, „za 2 týdny“
  m = w.take(new RegExp(`${B}za\\s+(den|tyden|${NUM}\\s*(?:${DAY_UNIT}|${WEEK_UNIT}))${E}`))
  if (m) {
    const mins = amountToMinutes(m[1])
    if (mins != null) return { day: addDays(today, Math.round(mins / 1440)), exact: null, weekdayOnly: false }
  }

  // dnes / zítra / pozítří
  m = w.take(new RegExp(`${B}(dnes(?:ka)?|zitra|pozitri)${E}`))
  if (m) {
    const off = m[1].startsWith('dnes') ? 0 : m[1] === 'zitra' ? 1 : 2
    return { day: addDays(today, off), exact: null, weekdayOnly: false }
  }

  // „příští týden“ → pondělí příštího týdne
  m = w.take(new RegExp(`${B}(?:pristi|tento|tenhle)\\s+tyden${E}`))
  if (m) {
    const isNext = m[0].startsWith('pristi')
    const dow = (today.getDay() + 6) % 7 // pondělí = 0
    return { day: isNext ? addDays(today, 7 - dow) : today, exact: null, weekdayOnly: false }
  }

  // „o víkendu“ → sobota
  m = w.take(new RegExp(`${B}(?:o|na|tento|pristi)\\s+vikend(?:u)?${E}`))
  if (m) {
    const diff = (6 - today.getDay() + 7) % 7
    let day = addDays(today, diff)
    if (m[0].startsWith('pristi') && diff < 7) day = addDays(day, 7)
    return { day, exact: null, weekdayOnly: false }
  }

  // Den v týdnu: „ve čtvrtek“, „v pondělí“, „příští středu“, „do pátku“
  m = w.take(new RegExp(`${B}(?:(v|ve|do|na|tento|tuto|toto|tenhle|tuhle|pristi|pristiho)\\s+)?${WEEKDAY_RE}${E}`))
  if (m) {
    const prefix = m[1] ?? ''
    const target = WEEKDAYS.find(([re]) => re.test(m![2]))![1]
    let diff = (target - today.getDay() + 7) % 7
    const isNext = prefix.startsWith('pristi')
    if (isNext) {
      if (diff === 0) diff = 7
      // „příští“ = v příštím týdnu (týden začíná pondělím)
      const dowToday = (today.getDay() + 6) % 7
      const dowTarget = (target + 6) % 7
      if (dowTarget > dowToday && diff < 7) diff += 7
    }
    return { day: addDays(today, diff), exact: null, weekdayOnly: !isNext && diff === 0 }
  }

  // „15. 12.“, „15.12.2027“, „15. prosince“, „1. ledna 2027“
  m = w.take(new RegExp(`${B}(\\d{1,2})\\.\\s*(?:(\\d{1,2})\\.|${MONTH_RE})(?:\\s*(\\d{4}))?${E}`))
  if (m) {
    const dayNum = parseInt(m[1], 10)
    const month = m[2] ? parseInt(m[2], 10) - 1 : MONTHS.find(([n]) => n === m![3])![1]
    let year = m[4] ? parseInt(m[4], 10) : today.getFullYear()
    let d = new Date(year, month, dayNum)
    if (!m[4] && d < today) d = new Date(++year, month, dayNum)
    if (d.getMonth() === month && d.getDate() === dayNum) return { day: d, exact: null, weekdayOnly: false }
  }

  return { day: null, exact: null, weekdayOnly: false }
}

// ── Čas ───────────────────────────────────────────────────────────────────

const PART_OF_DAY = '(rano|dopoledne|odpoledne|vecer|v\\s+noci|v\\s+poledne|hodin|hod\\.?|h)'
const PART_DEFAULT_HOUR: Record<string, number> = { rano: 8, dopoledne: 10, odpoledne: 15, vecer: 19 }

function applyPart(hour: number, part: string | undefined): number {
  // „v 3“ / „v půl 3“ bez upřesnění = odpoledne (úkoly ve 3 ráno nedávají smysl)
  if (!part || /^h/.test(part)) return hour >= 1 && hour <= 5 ? hour + 12 : hour
  if ((part === 'odpoledne' || part === 'vecer') && hour < 12) return hour + 12
  if (/noci/.test(part) && hour >= 6 && hour < 12) return hour + 12
  if (part === 'rano' && hour === 12) return 0
  return hour
}

function extractTime(w: Work): { h: number; m: number } | null {
  let m: RegExpMatchArray | null

  // „v poledne“, „o půlnoci“
  if (w.take(new RegExp(`${B}(?:v|ve|o|kolem)\\s+poledne${E}`))) return { h: 12, m: 0 }
  if (w.take(new RegExp(`${B}(?:v|o|kolem)\\s+pulnoci${E}`))) return { h: 23, m: 59 }

  // „v půl 3“ = 2:30 (česky „půl třetí“)
  m = w.take(new RegExp(`${B}(?:v|ve|o|kolem)\\s+pul\\s+(\\d{1,2})(?:\\s+${PART_OF_DAY})?${E}`))
  if (m) {
    const h = parseInt(m[1], 10) - 1
    if (h >= 0 && h <= 23) return { h: applyPart(h, m[2]), m: 30 }
  }

  // „v 9“, „v 9 ráno“, „ve 3 odpoledne“, „v 18:30“, „v 9.30“, „o 7 večer“, „kolem 10 h“
  m = w.take(new RegExp(`${B}(?:v|ve|o|kolem|na|od)\\s+(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*${PART_OF_DAY})?${E}`))
  if (m) {
    const h = parseInt(m[1], 10)
    const min = m[2] ? parseInt(m[2], 10) : 0
    if (h <= 23 && min <= 59) return { h: applyPart(h, m[3]), m: min }
  }

  // Samostatné „18:30“ nebo „9h“
  m = w.take(new RegExp(`${B}(\\d{1,2}):(\\d{2})(?:\\s*${PART_OF_DAY})?${E}`))
  if (m) {
    const h = parseInt(m[1], 10)
    const min = parseInt(m[2], 10)
    if (h <= 23 && min <= 59) return { h: applyPart(h, m[3]), m: min }
  }
  m = w.take(new RegExp(`${B}(\\d{1,2})\\s*h${E}`))
  if (m) {
    const h = parseInt(m[1], 10)
    if (h <= 23) return { h, m: 0 }
  }

  // Jen část dne: „ráno“, „večer“, „odpoledne“
  m = w.take(new RegExp(`${B}(rano|dopoledne|odpoledne|vecer)${E}`))
  if (m) return { h: PART_DEFAULT_HOUR[m[1]], m: 0 }

  return null
}

// ── Veřejné API ───────────────────────────────────────────────────────────

/** Výchozí hodina pro termín zadaný jen dnem („zítra“). */
export const DEFAULT_HOUR = 9

export function parseTaskInput(raw: string, now: Date = new Date()): ParsedTask {
  const w = new Work(raw)

  // Pořadí je důležité: nejdřív připomínka a trvání („15 minut předem“,
  // „na 30 minut“), aby je čas/datum nepovažovaly za své.
  const reminderLeadTime = extractReminder(w)
  const durationMinutes = extractDuration(w)
  const date = extractDate(w, now)
  const time = date.exact ? null : extractTime(w)

  let dueDate: Date | null = null
  if (date.exact) {
    dueDate = date.exact
  } else if (date.day) {
    dueDate = new Date(date.day)
    dueDate.setHours(time?.h ?? DEFAULT_HOUR, time?.m ?? 0, 0, 0)
    // „ve čtvrtek v 9“ řečeno ve čtvrtek v 10 → příští čtvrtek
    if (date.weekdayOnly && dueDate.getTime() <= now.getTime()) {
      dueDate.setDate(dueDate.getDate() + 7)
    }
  } else if (time) {
    dueDate = startOfDay(now)
    dueDate.setHours(time.h, time.m, 0, 0)
    if (dueDate.getTime() <= now.getTime()) dueDate.setDate(dueDate.getDate() + 1)
  }

  const text = w.cleaned()
  return {
    text: text || raw.trim(),
    dueDate,
    reminderLeadTime,
    durationMinutes,
  }
}

// ── Formátování a pomocné funkce ──────────────────────────────────────────

const timeFmt = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' })
const weekdayFmt = new Intl.DateTimeFormat('cs-CZ', { weekday: 'short' })
const dateFmt = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric' })

export function formatDue(ms: number): string {
  const d = new Date(ms)
  const today = startOfDay(new Date())
  const diff = Math.round((startOfDay(d).getTime() - today.getTime()) / 86_400_000)
  const time = timeFmt.format(d)

  if (diff === 0) return `Dnes ${time}`
  if (diff === 1) return `Zítra ${time}`
  if (diff === -1) return `Včera ${time}`
  if (diff > 1 && diff < 7) return `${weekdayFmt.format(d)} ${time}`
  return `${dateFmt.format(d)} ${time}`
}

/** „90“ → „1 h 30 min“ */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = Math.round(total % 60)
  if (h === 0) return `${m} min`
  if (m === 0) return `${h} h`
  return `${h} h ${m} min`
}

export function isOverdue(ms: number): boolean {
  return ms < Date.now()
}

export function isToday(ms: number): boolean {
  const d = new Date(ms)
  const now = new Date()
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  )
}

export function isUpcoming(ms: number): boolean {
  return ms > Date.now() && !isToday(ms)
}
