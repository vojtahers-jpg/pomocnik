import { EmptyState } from '../../components/business/shared'
import { IconPlay, IconPlus, IconStar } from '../../components/Icons'
import { EXERCISE_TYPES, EXERCISE_TYPE_LABEL, type Exercise, type ExerciseType, type Routine, type Workout } from './types'
import { sortRoutines } from './RoutinesList'
import { formatDuration, formatKg, nextWorkout, recoveryStatus, relativeDay, weekSummary } from './gymStats'
import { plural } from '../../lib/cs'

interface Props {
  routines: Routine[]
  workouts: Workout[]
  hasActive: boolean
  onStart: (r: Routine) => void
  onStartEmpty: () => void
  onOpenWorkout: (w: Workout) => void
  /** Doplní fáze progresu (souhrn týdne) */
  children?: React.ReactNode
  bodyWeight?: React.ReactNode
  calories?: React.ReactNode
  exerciseById: Map<string, Exercise>
  recoveryDays: Record<ExerciseType, number>
}

const dayFmt = new Intl.DateTimeFormat('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric' })

export function GymOverview({ routines, workouts, hasActive, onStart, onStartEmpty, onOpenWorkout, children, bodyWeight, calories, exerciseById, recoveryDays }: Props) {
  const quick = sortRoutines(routines).slice(0, 4)
  const week = weekSummary(workouts)
  const now = Date.now()
  const recovery = recoveryStatus(workouts, exerciseById, recoveryDays, now)
  const next = nextWorkout(sortRoutines(routines), recovery, exerciseById, now)
  const nextLabel = relativeDay(next.readyAt, now)
  const nextToday = nextLabel === 'Dnes'
  return (
    <div className="biz-scroll">
      <div className="biz-title-row"><h2 className="biz-title">Gym</h2></div>
      {children}

      <section className="gym-stat-grid gym-week">
        <div className="biz-card gym-stat">
          <span>Tento týden</span>
          <b>{week.count}</b>
          <small>{plural(week.count, 'trénink', 'tréninky', 'tréninků')}</small>
        </div>
        <div className="biz-card gym-stat">
          <span>Objem týdne</span>
          <b>{formatKg(week.volume)}</b>
          <small>celkem {formatKg(week.totalVolume)}</small>
        </div>
        <div className="biz-card gym-stat">
          <span>Poslední trénink</span>
          <b>{week.last ? relativeDay(week.last.startedAt, now) : '—'}</b>
          <small>{week.last ? `${week.last.name} · ${formatDuration(week.last.durationSec)}` : 'Zatím žádný'}</small>
        </div>
        <button
          type="button"
          className={`biz-card gym-stat gym-next${nextToday ? ' ready' : ''}`}
          onClick={() => next.routine && onStart(next.routine)}
          disabled={!next.routine || hasActive}
          aria-label={next.routine ? `Další trénink ${nextLabel}: ${next.routine.name}` : 'Další trénink'}
        >
          <span>Další trénink</span>
          <b>{nextLabel}</b>
          <small>{next.routine ? next.routine.name : 'Vytvoř si rutinu'}</small>
          {nextToday && next.routine && !hasActive && <i className="gym-next-play"><IconPlay size={12} /></i>}
        </button>
        <div className="biz-card gym-recovery">
          <span className="gym-recovery-title">Zotavení partií</span>
          <div className="gym-recovery-parts">
            {EXERCISE_TYPES.map((t) => {
              const r = recovery[t]
              const ready = r.readyAt <= now
              return (
                <div key={t} className={`gym-part${ready ? ' ready' : ''}`}>
                  <b>{EXERCISE_TYPE_LABEL[t]}</b>
                  <small>{ready ? 'Připraveno' : relativeDay(r.readyAt, now)}</small>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {calories}

      {bodyWeight}

      {!hasActive && (
        <section className="biz-card gym-start-card">
          <div className="biz-card-head"><span>Začít trénink</span></div>
          <div className="gym-quick">
            {quick.map((r) => (
              <button key={r.id} type="button" className="gym-quick-btn" onClick={() => onStart(r)} disabled={r.items.length === 0}>
                <span className="gym-quick-name">{r.favorite && <IconStar size={14} filled />} {r.name}</span>
                <span className="gym-quick-play"><IconPlay size={14} /></span>
              </button>
            ))}
            <button type="button" className="gym-quick-btn ghost" onClick={onStartEmpty}>
              <span className="gym-quick-name">Prázdný trénink</span>
              <span className="gym-quick-play"><IconPlus size={14} /></span>
            </button>
          </div>
        </section>
      )}

      <section className="gym-group">
        <h3 className="gym-group-title">Historie tréninků</h3>
        {workouts.length === 0 ? (
          <EmptyState title="Zatím žádný trénink" text="Spusť rutinu a po dokončení se tady objeví záznam s délkou a objemem." />
        ) : (
          <div className="biz-list">
            {workouts.slice(0, 30).map((w) => {
              const raise = w.exercises.filter((e) => e.raiseWeight).length
              return (
                <button key={w.id} type="button" className="biz-row gym-ex-row" onClick={() => onOpenWorkout(w)}>
                  <span className="biz-row-main">
                    <span className="biz-row-title">{w.name}</span>
                    <span className="biz-row-meta">{dayFmt.format(w.startedAt)} · {formatDuration(w.durationSec)} · {w.exercises.length} {plural(w.exercises.length, 'cvik', 'cviky', 'cviků')}</span>
                  </span>
                  <span className="biz-row-side">
                    <b>{formatKg(w.volume)}</b>
                    {raise > 0 && <span className="gym-raise small">↑ {raise}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
