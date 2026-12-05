import { useMemo } from 'react'
import type { Task } from '../types'
import { computeStats } from '../lib/stats'
import { plural } from '../lib/cs'

interface Props {
  tasks: Task[]
}

/** „90“ → { value: '1:30', unit: 'h' } — krátký tvar, aby se vešel do jedné řady */
function shortMinutes(total: number): { value: string; unit: string } {
  if (total < 60) return { value: String(total), unit: 'min' }
  const h = Math.floor(total / 60)
  const m = total % 60
  return { value: m === 0 ? String(h) : `${h}:${String(m).padStart(2, '0')}`, unit: 'h' }
}

/** Přehled na domovské obrazovce: splněné úkoly a zbývající čas na dnešek — v jedné řadě. */
export function Stats({ tasks }: Props) {
  const s = useMemo(() => computeStats(tasks), [tasks])
  const remaining = shortMinutes(s.remainingMinutes)

  return (
    <section className="stats" aria-label="Statistiky">
      <div className="stats-row">
        <div className="stat">
          <strong>{s.doneToday}</strong>
          <span>splněno dnes</span>
        </div>
        <div className="stat">
          <strong>{s.doneWeek}</strong>
          <span>za 7 dní</span>
        </div>
        <div className="stat">
          <strong>{s.doneMonth}</strong>
          <span>za 30 dní</span>
        </div>
        <div className="stat stat-remaining">
          <strong>
            {remaining.value}
            <small>{remaining.unit}</small>
          </strong>
          <span>zbývá dnes</span>
        </div>
      </div>
      {s.withoutEstimate > 0 && (
        <p className="stats-note">
          {s.withoutEstimate} {plural(s.withoutEstimate, 'dnešní úkol je', 'dnešní úkoly jsou', 'dnešních úkolů je')} bez odhadu
        </p>
      )}
    </section>
  )
}
