import { useId } from 'react'

interface Props {
  points: { at: number; value: number }[]
  format: (v: number) => string
  label: string
}

const dayFmt = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric' })

/** Jednoduchý čárový graf (SVG) s plochou pod čárou; čára se při zobrazení „vykreslí“. */
export function LineChart({ points, format, label }: Props) {
  const gid = useId().replace(/:/g, '')
  const W = 320, H = 120, PX = 6, PY = 12
  if (points.length === 0) return null
  const vals = points.map((p) => p.value)
  let lo = Math.min(...vals), hi = Math.max(...vals)
  if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1) }
  const x = (i: number) => (points.length === 1 ? W / 2 : PX + (i * (W - 2 * PX)) / (points.length - 1))
  const y = (v: number) => PY + (1 - (v - lo) / (hi - lo)) * (H - 2 * PY)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`
  const last = points[points.length - 1]

  return (
    <figure className="gym-chart" aria-label={`${label}: poslední ${format(last.value)}`}>
      <figcaption>
        <span>{label}</span>
        <b>{format(last.value)}</b>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path className="gym-chart-area" d={area} fill={`url(#${gid})`} />
        <path className="gym-chart-line" d={line} pathLength={1} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="gym-chart-axis">
        <span>{dayFmt.format(points[0].at)}</span>
        <span>max {format(Math.max(...vals))}</span>
        <span>{dayFmt.format(last.at)}</span>
      </div>
    </figure>
  )
}
