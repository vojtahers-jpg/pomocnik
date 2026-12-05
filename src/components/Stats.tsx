import { useMemo } from 'react'
import type { Task } from '../types'
import { computeStats } from '../lib/stats'
import { plural } from '../lib/cs'
import { formatMinutes } from '../lib/parseCs'

interface Props {
  tasks: Task[]
  /** klepnutí na splněné → historie hotových úkolů */
  onOpenHistory?: () => void
}

/** „90“ → { value: '1:30', unit: 'h' } — krátký tvar, aby se vešel do jedné řady */
function shortMinutes(total: number): { value: string; unit: string } {
  if (total < 60) return { value: String(total), unit: 'min' }
  const h = Math.floor(total / 60)
  const m = total % 60
  return { value: m === 0 ? String(h) : `${h}:${String(m).padStart(2, '0')}`, unit: 'h' }
}

/** Přehled na domovské obrazovce: splněné úkoly a zbývající čas na úkoly s dnešním termínem — v jedné řadě. */
export function Stats({ tasks, onOpenHistory }: Props) {
  const s = useMemo(() => computeStats(tasks), [tasks])
  const remaining = shortMinutes(s.remainingMinutes)

  return (
    <section className="stats" aria-label="Statistiky">
      <div className="stats-row">
        <button type="button" className="stat stat-link" onClick={onOpenHistory} aria-label="splněno dnes – otevřít historii">
          <strong key={s.doneToday} className="bump">{s.doneToday}</strong>
          <span>splněno dnes</span>
        </button>
        <button type="button" className="stat stat-link" onClick={onOpenHistory} aria-label="za 7 dní – otevřít historii">
          <strong key={s.doneWeek} className="bump">{s.doneWeek}</strong>
          <span>za 7 dní</span>
        </button>
        <button type="button" className="stat stat-link" onClick={onOpenHistory} aria-label="za 30 dní – otevřít historii">
          <strong key={s.doneMonth} className="bump">{s.doneMonth}</strong>
          <span>za 30 dní</span>
        </button>
        <div className="stat stat-remaining">
          <strong key={s.remainingMinutes} className="bump">
            {remaining.value}
            <small>{remaining.unit}</small>
          </strong>
          <span>zbývá dnes</span>
        </div>
      </div>
      {(s.withoutEstimate > 0 || s.undated > 0) && (
        <p className="stats-note">
          {s.withoutEstimate > 0 && (
            <span>
              {s.withoutEstimate} {plural(s.withoutEstimate, 'dnešní úkol je', 'dnešní úkoly jsou', 'dnešních úkolů je')} bez odhadu
            </span>
          )}
          {s.undated > 0 && (
            <span>
              {s.undated} {plural(s.undated, 'úkol bez termínu se nepočítá', 'úkoly bez termínu se nepočítají', 'úkolů bez termínu se nepočítá')}
              {s.undatedMinutes > 0 && <> ({formatMinutes(s.undatedMinutes)})</>}
            </span>
          )}
        </p>
      )}
    </section>
  )
}
