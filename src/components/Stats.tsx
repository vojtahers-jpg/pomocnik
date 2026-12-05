import { useMemo } from 'react'
import type { Task } from '../types'
import { computeStats } from '../lib/stats'
import { formatMinutes } from '../lib/parseCs'
import { plural } from '../lib/cs'

interface Props {
  tasks: Task[]
}

/** Přehled na domovské obrazovce: splněné úkoly a zbývající čas na dnešek. */
export function Stats({ tasks }: Props) {
  const s = useMemo(() => computeStats(tasks), [tasks])

  return (
    <section className="stats" aria-label="Statistiky">
      <div className="stats-done">
        <div className="stat">
          <strong>{s.doneToday}</strong>
          <span>dnes</span>
        </div>
        <div className="stat">
          <strong>{s.doneWeek}</strong>
          <span>7 dní</span>
        </div>
        <div className="stat">
          <strong>{s.doneMonth}</strong>
          <span>30 dní</span>
        </div>
        <div className="stats-caption">splněno</div>
      </div>
      <div className="stat stat-remaining">
        <strong>{s.remainingCount === 0 ? '0 min' : formatMinutes(s.remainingMinutes)}</strong>
        <span>
          zbývá na dnešek
          {s.withoutEstimate > 0 && (
            <em> · {s.withoutEstimate} {plural(s.withoutEstimate, 'úkol', 'úkoly', 'úkolů')} bez odhadu</em>
          )}
        </span>
      </div>
    </section>
  )
}
