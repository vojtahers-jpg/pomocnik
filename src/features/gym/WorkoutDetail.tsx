import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { IconArrowUp, IconChevronLeft } from '../../components/Icons'
import type { Workout } from './types'
import { exerciseVolume, formatDuration, formatKg } from './gymStats'

const dateFmt = new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Záznam tréninku: délka, objem, cviky a série včetně „zvedni váhu“. */
export function WorkoutDetail({ workout, open, threshold, onClose, onDelete }: {
  workout: Workout | null
  open: boolean
  threshold: number
  onClose: () => void
  onDelete: (id: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [confirm, setConfirm] = useState(false)
  useSwipeDismiss(ref, { open, dir: 'right', onClose: () => { setConfirm(false); onClose() } })
  const sets = workout?.exercises.reduce((n, e) => n + e.sets.length, 0) ?? 0

  return createPortal(
    <div ref={ref} className={`gym-overlay${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label={workout?.name ?? 'Trénink'} aria-hidden={!open}>
      <header className="gym-overlay-head">
        <button className="note-editor-back" onClick={() => { setConfirm(false); onClose() }} aria-label="Zpět"><IconChevronLeft /></button>
        <h2>{workout?.name}</h2>
      </header>
      {workout && (
        <div className="gym-overlay-scroll">
          <p className="gym-detail-sub">{dateFmt.format(workout.startedAt)}</p>
          <div className="gym-summary">
            <div><b>{formatDuration(workout.durationSec)}</b><span>délka</span></div>
            <div><b>{sets}</b><span>sérií</span></div>
            <div><b>{formatKg(workout.volume)}</b><span>objem</span></div>
          </div>
          {workout.exercises.map((e, i) => (
            <section key={i} className="biz-card">
              <div className="biz-card-head">
                <span>{e.name}</span>
                {e.raiseWeight
                  ? <span className="gym-raise"><IconArrowUp size={14} /> zvedni váhu</span>
                  : <span className="biz-muted biz-small">{formatKg(exerciseVolume(e))}</span>}
              </div>
              <div className="gym-last-sets">
                {e.sets.map((s, j) => (
                  <span key={j} className={`gym-last-set${e.raiseWeight && s.reps > threshold ? ' up' : ''}`}>
                    {formatKg(s.weight)} × {s.reps}
                  </span>
                ))}
              </div>
            </section>
          ))}
          <button
            type="button"
            className={`gym-text-btn danger gym-discard${confirm ? ' confirm' : ''}`}
            onClick={() => { if (!confirm) { setConfirm(true); return } onDelete(workout.id); setConfirm(false); onClose() }}
          >
            {confirm ? 'Opravdu smazat záznam?' : 'Smazat záznam'}
          </button>
        </div>
      )}
    </div>,
    document.body,
  )
}
