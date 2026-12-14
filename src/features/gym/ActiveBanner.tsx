import { IconChevronRight, IconTimer } from '../../components/Icons'
import type { ActiveWorkout } from './activeWorkout'
import { formatDuration } from './gymStats'

interface Props {
  active: ActiveWorkout
  now: number
  onOpen: () => void
}

/** Velký banner probíhajícího tréninku nahoře v Gymu: čas, aktuální a další cvik, odpočinek. */
export function ActiveBanner({ active, now, onOpen }: Props) {
  const pending = active.exercises.filter((e) => e.sets.some((s) => !s.done))
  const cur = pending[0]
  const next = pending[1]
  const done = cur ? cur.sets.filter((s) => s.done).length : 0
  const resting = active.restUntil != null && active.restUntil > now
  const restLeft = resting ? Math.ceil((active.restUntil! - now) / 1000) : 0
  const restPct = resting && active.restTotal > 0 ? Math.min(1, restLeft / active.restTotal) : 0

  return (
    <button type="button" className={`gym-live${resting ? ' resting' : ''}`} onClick={onOpen} aria-label="Otevřít probíhající trénink">
      <div className="gym-live-top">
        <span className="gym-active-dot" />
        <span className="gym-live-name">{active.name}</span>
        <span className="gym-live-time">{formatDuration((now - active.startedAt) / 1000)}</span>
        <IconChevronRight size={16} />
      </div>

      {cur ? (
        <div className="gym-live-now">
          <div className="gym-live-cur">
            <small>{resting ? 'Další série' : 'Teď'}</small>
            <b>{cur.name}</b>
            <span>Série {Math.min(done + 1, cur.sets.length)} z {cur.sets.length}</span>
          </div>
          {resting && (
            <div className="gym-live-rest" aria-label={`Odpočinek ${formatDuration(restLeft)}`}>
              <IconTimer size={14} />
              <b>{formatDuration(restLeft)}</b>
            </div>
          )}
        </div>
      ) : (
        <div className="gym-live-now">
          <div className="gym-live-cur">
            <small>{active.exercises.length ? 'Hotovo' : 'Prázdný trénink'}</small>
            <b>{active.exercises.length ? 'Všechny série hotové' : 'Přidej první cvik'}</b>
            <span>{active.exercises.length ? 'Otevři a dokonči trénink' : 'Otevři trénink'}</span>
          </div>
        </div>
      )}

      {resting && <div className="gym-live-bar"><i style={{ transform: `scaleX(${restPct})` }} /></div>}

      {next && (
        <div className="gym-live-next">
          <span>Potom</span>
          <b>{next.name}</b>
        </div>
      )}
    </button>
  )
}
