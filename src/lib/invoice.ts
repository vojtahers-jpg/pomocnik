/**
 * Načtení zakázky z faktury (PDF z fakturačního programu – Fakturoid, iDoklad, Money…).
 *
 * Vše běží v telefonu: PDF se nikam neposílá. pdf.js se načte až při prvním použití.
 * Z textu faktury vybereme: odběratele (klient), IČO, číslo faktury, částku
 * (přednostně bez DPH, jinak celkem k úhradě), datum vystavení a splatnost.
 */

/** Kousek textu z PDF s polohou (y roste směrem dolů, napříč stránkami). */
export interface TextItem { str: string; x: number; y: number; w: number }

export interface ParsedInvoice {
  number: string | null
  client: string | null
  clientIco: string | null
  title: string | null
  /** částka do zakázky – bez DPH, pokud je na faktuře uvedená, jinak celkem k úhradě */
  amount: number | null
  total: number | null
  vatIncluded: boolean
  issuedAt: number | null
  dueAt: number | null
}

// ─── Čtení PDF ────────────────────────────────────────────────────────────

export async function readPdfItems(file: File, maxPages = 3): Promise<TextItem[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const workerUrl = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise
  const items: TextItem[] = []
  let offset = 0
  for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
    const page = await doc.getPage(p)
    const { height } = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue
      items.push({ str: it.str, x: it.transform[4], y: offset + height - it.transform[5], w: it.width })
    }
    offset += height + 50
  }
  await doc.destroy()
  return items
}

// ─── Rozbor textu ─────────────────────────────────────────────────────────

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

interface Line { y: number; items: TextItem[]; text: string }

/** Složí kousky do řádků; velká mezera mezi kousky = sloupec (3 mezery). */
export function toLines(items: TextItem[]): Line[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const lines: Line[] = []
  for (const it of sorted) {
    const last = lines[lines.length - 1]
    if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it)
    else lines.push({ y: it.y, items: [it], text: '' })
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x)
    l.text = toSegments(l.items).map((g) => g.str).join('   ')
  }
  return lines
}

/**
 * Kousky jednoho řádku slepí do souvislých úseků (sloupců). pdf.js často
 * dělí slova i uprostřed – např. na diakritice („Odb“ + „ěratel“).
 */
function toSegments(lineItems: TextItem[]): TextItem[] {
  const out: TextItem[] = []
  for (const it of lineItems) {
    const last = out[out.length - 1]
    const gap = last ? it.x - (last.x + last.w) : Infinity
    if (last && gap <= 12) {
      last.str += (gap > 1 ? ' ' : '') + it.str.trim()
      last.w = it.x + it.w - last.x
    } else {
      out.push({ ...it, str: it.str.trim() })
    }
  }
  return out
}

/** Všechny úseky dokumentu (kvůli sloupcům v hlavičce faktury). */
function allSegments(lines: Line[]): TextItem[] {
  return lines.flatMap((l) => toSegments(l.items).map((g) => ({ ...g, y: l.y })))
}

/** „25 000,00 Kč“, „25.000,50“, „25000“ → číslo. Bere poslední částku v textu. */
export function lastMoney(text: string): number | null {
  const re = /(\d{1,3}(?:[  .]\d{3})+|\d+)(?:[,.](\d{1,2}))?(?!\d)(?!\s*%)/g
  let best: number | null = null
  // datum („15. 12. 2026“) není částka
  const clean = text.replace(/\d{1,2}\.\s*\d{1,2}\.\s*\d{4}/g, ' ')
  for (const m of clean.matchAll(re)) {
    const int = Number(m[1].replace(/[  .]/g, ''))
    if (!Number.isFinite(int)) continue
    best = m[2] ? Number(`${int}.${m[2].padEnd(2, '0')}`) : int
  }
  return best
}

const DATE_RE = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/

function dateIn(text: string): number | null {
  const m = DATE_RE.exec(text)
  if (!m) return null
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12)
  return Number.isNaN(d.getTime()) ? null : d.getTime()
}

/** Hodnota u popisku: na stejném řádku za popiskem, jinak na dalším řádku. */
function valueAfter(lines: Line[], label: RegExp, pick: (s: string) => unknown): { line: number; value: unknown } | null {
  for (let i = 0; i < lines.length; i++) {
    const t = strip(lines[i].text)
    const m = label.exec(t)
    if (!m) continue
    const rest = lines[i].text.slice(m.index + m[0].length)
    const v = pick(rest)
    if (v != null) return { line: i, value: v }
    const next = lines[i + 1]
    if (next) {
      const v2 = pick(next.text)
      if (v2 != null) return { line: i + 1, value: v2 }
    }
  }
  return null
}

const CLIENT_LABEL = /^(odberatel|prijemce|zakaznik|objednatel|customer|bill to)\b/
const STOP_LABEL = /^(dodavatel|ico|dic|ic:|ic |datum|splatnost|zpusob|banka|cislo uctu|variabilni|konstantni|iban|swift|tel|e-?mail|www|faktura)/

/**
 * Odběratel: najdeme popisek a pod ním první řádek ve stejném sloupci
 * (dvousloupcová hlavička Dodavatel | Odběratel je na fakturách běžná).
 */
function findClient(items: TextItem[]): { name: string | null; ico: string | null } {
  const label = items.find((it) => CLIENT_LABEL.test(strip(it.str.trim())))
  if (!label) return { name: null, ico: null }

  const inline = label.str.replace(/^[^:]*:\s*/, '').trim()
  const colX = label.x
  // Celé řádky ve sloupci (kousky na stejném y a blízko u sebe)
  const colLines = toLines(items.filter((it) => it.y > label.y + 2 && it.y < label.y + 160 && it.x >= colX - 40 && it.x < colX + 260))
    .map((l) => l.text.split(/\s{3,}/)[0])

  let name: string | null = inline && !CLIENT_LABEL.test(strip(inline)) && inline.includes(' ') ? inline : null
  if (!name) name = colLines.find((t) => t.length > 1 && !STOP_LABEL.test(strip(t)) && !/^\d/.test(t)) ?? null

  let ico: string | null = null
  for (const t of colLines) {
    const m = /I[ČC]O?\s*:?\s*(\d{6,8})/i.exec(t)
    if (m) { ico = m[1]; break }
  }
  return { name: name?.replace(/[,;]\s*$/, '').trim() || null, ico }
}

const NUMBER_RES: RegExp[] = [
  /cislo\s+faktury\s*:?\s*([a-z0-9][a-z0-9/-]{2,})/,
  /faktura(?:\s*[-–]\s*danovy\s+doklad)?\s*(?:c\.|cislo|no\.?)?\s*[:#]?\s*([a-z0-9]*\d[a-z0-9/-]{2,})/,
  /variabilni\s+symbol\s*:?\s*(\d{3,10})/,
]

const BASE_LABEL = /(celkem\s+bez\s+dph|zaklad(\s+dane)?(\s+celkem)?|bez\s+dph\s+celkem|mezisoucet)/
const TOTAL_LABEL = /(celkem\s+k\s+(uhrade|zaplaceni)|k\s+(uhrade|zaplaceni)|celkova\s+castka|castka\s+k\s+uhrade|celkem\s+vcetne\s+dph|celkem\s+s\s+dph)/
const ITEM_HEADER = /^(popis|oznaceni|polozka|polozky|nazev|text|predmet|fakturujeme)/

export function parseInvoice(items: TextItem[]): ParsedInvoice {
  const lines = toLines(items)

  // Číslo faktury
  let number: string | null = null
  for (const l of lines) {
    const t = strip(l.text)
    for (const re of NUMBER_RES) {
      const m = re.exec(t)
      if (m) {
        // vrátíme původní tvar (velká písmena), délka se diakritikou nemění
        const start = t.indexOf(m[1], m.index)
        number = l.text.slice(start, start + m[1].length).toUpperCase()
        break
      }
    }
    if (number) break
  }

  // Částky – poslední výskyt popisku bývá rekapitulace na konci
  const money = (s: string) => lastMoney(s)
  const findLast = (label: RegExp) => {
    let found: number | null = null
    for (let i = 0; i < lines.length; i++) {
      const t = strip(lines[i].text)
      const m = label.exec(t)
      if (!m) continue
      const v = money(lines[i].text.slice(m.index + m[0].length)) ?? (lines[i + 1] ? money(lines[i + 1].text) : null)
      if (v != null && v > 0) found = v
    }
    return found
  }
  const base = findLast(BASE_LABEL)
  let total = findLast(TOTAL_LABEL)
  if (total == null) total = findLast(/^celkem\b/)
  const vatPayer = lines.some((l) => /\bdph\b/.test(strip(l.text)) && !/neplatce\s+dph|nejsem\s+platce|neni\s+platce/.test(strip(l.text)))
  const amount = base ?? total
  const vatIncluded = base == null && total != null && vatPayer

  // Data
  const issued = valueAfter(lines, /(datum\s+vystaveni|vystaveno|datum\s+vyhotoveni)/, dateIn)
  const due = valueAfter(lines, /(datum\s+splatnosti|splatnost|splatno\s+do|splatna\s+dne)/, dateIn)

  // Odběratel
  const client = findClient(allSegments(lines))

  // Co: první položka pod hlavičkou tabulky
  let title: string | null = null
  const head = lines.findIndex((l) => ITEM_HEADER.test(strip(l.text)))
  if (head >= 0) {
    for (const l of lines.slice(head + 1, head + 4)) {
      const first = l.text.split(/\s{3,}/)[0].trim()
      if (first.length > 2 && !/^[\d\s.,]+$/.test(first) && !/^(celkem|zaklad|dph)/.test(strip(first))) {
        title = first.replace(/^\d+[.)]\s*/, '')
        break
      }
    }
  }

  return {
    number,
    client: client.name,
    clientIco: client.ico,
    title,
    amount,
    total,
    vatIncluded,
    issuedAt: (issued?.value as number) ?? null,
    dueAt: (due?.value as number) ?? null,
  }
}
