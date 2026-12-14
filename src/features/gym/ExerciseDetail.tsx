import { useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { IconArrowUp, IconChevronLeft, IconPlay } from '../../components/Icons'
import { EmptyState } from '../../components/business/shared'
import { LineChart } from './Chart'
import { EXERCISE_TYPE_LABEL, type Exercise, type Workout } from './types'
import { exerciseHistory, formatKg, lastPerformance, personalRecord } from './gymStats'

const dateFmt = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' })

interface Props {
  exercise: Exercise | null
  open: boolean
  workouts: Workout[]
  onClose: () => void
  onTrain: (e: Exercise) => void
  onEdit: (e: Exercise) => void
}

/** Detail cviku: graf váhy a objemu, poslední výkon, osobní rekord. */
export function ExerciseDetail({ exercise, open, workouts, onClose, onTrain, onEdit }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useSwipeDismiss(ref, { open, dir: 'right', onClose })
  const history = useMemo(() => (exercise ? exerciseHistory(exercise.id, workouts) : []), [exercise, workouts])
  const pr = personalRecord(history)
  const last = exercise ? lastPerformance(exercise.id, workouts) : null

  return createPortal(
    <div ref={ref} className={`gym-overlay${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label={exercise?.name ?? 'Cvik'} aria-hidden={!open}>
      <header className="gym-overlay-head">
        <button className="note-editor-back" onClick={onClose} aria-label="Zpět"><IconChevronLeft /></button>
        <h2>{exercise?.name}</h2>
        {exercise?.custom && <button className="gym-ghost-btn" onClick={() => onEdit(exercise)}>Upravit</button>}
      </header>
      {exercise && (
        <div className="gym-overlay-scroll">
          <p className="gym-detail-sub">{exercise.muscle} · {EXERCISE_TYPE_LABEL[exercise.type]}{exercise.custom ? ' · vlastní' : ''}</p>

          {pr ? <>
            <div className="gym-stat-grid">
              <div className="biz-card gym-stat">
                <span>Osobní rekord</span>
                <b>{formatKg(pr.weight.bestSet.weight)} × {pr.weight.bestSet.reps}</b>
                <small>{dateFmt.format(pr.weight.at)}</small>
              </div>
              <div className="biz-card gym-stat">
                <span>Největší objem</span>
                <b>{formatKg(pr.volume.volume)}</b>
                <small>{dateFmt.format(pr.volume.at)}</small>
              </div>
            </div>

            {last && (
              <section className="biz-card">
                <div className="biz-card-head">
                  <span>Poslední výkon</span>
                  <span className="biz-muted biz-small">{dateFmt.format(last.workout.startedAt)}</span>
                </div>
                <div className="gym-last-sets">
                  {last.entry.sets.filter((s) => s.done).map((s, i) => (
                    <span key={i} className="gym-last-set">{formatKg(s.weight)} × {s.reps}</span>
                  ))}
                </div>
                {last.entry.raiseWeight && <span className="gym-raise"><IconArrowUp size={14} /> zvedni váhu</span>}
              </section>
            )}

            <section className="biz-card"><LineChart label="Nejtěžší série" points={history.map((p) => ({ at: p.at, value: p.maxWeight }))} format={formatKg} /></section>
            <section className="biz-card"><LineChart label="Objem v tréninku" points={history.map((p) => ({ at: p.at, value: p.volume }))} format={formatKg} /></section>
          </> : (
            <EmptyState title="Zatím bez záznamu" text="Po prvním tréninku s tímhle cvikem tady uvidíš graf váhy, objemu a osobní rekord." />
          )}

          <button type="button" className="biz-btn gym-train-btn" onClick={() => onTrain(exercise)}><IconPlay size={16} /> Trénovat jen tento cvik</button>
        </div>
      )}
    </div>,
    document.body,
  )
}
