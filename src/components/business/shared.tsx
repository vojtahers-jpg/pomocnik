import { formatCZK, formatShort } from '../../lib/money'

/** Částka, kterou jde jedním klepnutím rozmazat (režim „skrýt částky“). */
export function Money({ value, short = false, sign = false }: { value: number; short?: boolean; sign?: boolean }) {
  const prefix = sign && value > 0 ? '+' : ''
  if (short) {
    const s = formatShort(value)
    return (
      <span className="money">
        {prefix}{s.value}<small>{s.unit}</small>
      </span>
    )
  }
  return <span className="money">{prefix}{formatCZK(value)}</span>
}

const dayFmt = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric' })
const dayYearFmt = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' })
export const monthYearFmt = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric' })

export function shortDate(ms: number): string {
  const d = new Date(ms)
  return d.getFullYear() === new Date().getFullYear() ? dayFmt.format(d) : dayYearFmt.format(d)
}

/** ms → „2026-12-05“ pro <input type="date"> */
export function toDateInput(ms: number | null | undefined): string {
  if (!ms) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** „2026-12-05“ → ms (poledne, aby nevadily časové zóny) */
export function fromDateInput(s: string): number | null {
  if (!s) return null
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 12).getTime()
}

/** Kruhový ukazatel postupu */
export function Ring({ pct, size = 56 }: { pct: number; size?: number }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  return (
    <svg className="biz-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} className="biz-ring-track" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        className="biz-ring-fill"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(100, pct) / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle">{pct} %</text>
    </svg>
  )
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="biz-empty">
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  )
}
