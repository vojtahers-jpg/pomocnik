import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { IconArrowUp, IconCheck, IconChevronLeft, IconPlus, IconTimer } from '../../components/Icons'
import { Stepper } from './Stepper'
import { plural } from '../../lib/cs'
import { ExercisePicker } from './ExercisePicker'
import type { ActiveWorkout } from './activeWorkout'
import { useNow, buzz } from './activeWorkout'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from './types'
import { exerciseRaises, formatDuration, formatKg, newExerciseEntry, setRaises, workoutVolume } from './gymStats'

interface Props {
  open: boolean
  active: ActiveWorkout
  update: (fn: (a: ActiveWorkout | null) => ActiveWorkout | null) => void
  threshold: number
  restSec: number
  exercises: Exercise[]
  workouts: Workout[]
  onMinimize: () => void
  onFinish: () => void
  onDiscard: () => void
}

type Focus = { ex: number; set: number } | null

const firstOpen = (exs: WorkoutExercise[]): Focus => {
  for (let i = 0; i < exs.length; i++) {
    const j = exs[i].sets.findIndex((s) => !s.done)
    if (j >= 0) return { ex: i, set: j }
  }
  return null
}

/** Trénink přes celou obrazovku: série s velkými −/+, odpočinek, „zvedni váhu“. */
export function WorkoutSession({ open, active, update, threshold, restSec, exercises, workouts, onMinimize, onFinish, onDiscard }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [picker, setPicker] = useState(false)
  const [confirm, setConfirm] = useState<'finish' | 'discard' | null>(null)
  const [focus, setFocus] = useState<Focus>(() => firstOpen(active.exercises))
  useSwipeDismiss(ref, { open: open && !picker && !confirm, dir: 'right', onClose: onMinimize })
  const tick = useNow(open)
  // tik může být až o vteřinu starý – po dokončení série by ukázal 1:31 místo 1:30
  const now = Math.max(tick, Date.now())

  useEffect(() => { if (open) setConfirm(null) }, [open])

  const setExercises = (fn: (exs: WorkoutExercise[]) => WorkoutExercise[]) =>
    update((a) => (a ? { ...a, exercises: fn(a.exercises) } : a))

  const patchSet = (ei: number, si: number, p: Partial<WorkoutSet>) =>
    setExercises((exs) => exs.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, ...p } : s)) })))

  const completeSet = (ei: number, si: number) => {
    const exs = active.exercises.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, done: true } : s)) }))
    // následující série stejného cviku převezme hodnoty, pokud ještě nebyla hotová
    const done = exs[ei].sets[si]
    const next = exs[ei].sets[si + 1]
    if (next && !next.done) exs[ei].sets[si + 1] = { ...next, weight: done.weight, reps: next.reps || done.reps }
    update((a) => (a ? { ...a, exercises: exs, restUntil: Date.now() + restSec * 1000, restTotal: restSec } : a))
    buzz(10)
    setFocus(firstOpen(exs))
  }

  const addSet = (ei: number) => {
    setExercises((exs) => exs.map((e, i) => {
      if (i !== ei) return e
      const last = e.sets[e.sets.length - 1]
      return { ...e, sets: [...e.sets, { weight: last?.weight ?? 0, reps: last?.reps ?? e.repMin, done: false }] }
    }))
    setFocus({ ex: ei, set: active.exercises[ei].sets.length })
  }
  const removeSet = (ei: number, si: number) => {
    setExercises((exs) => exs.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.filter((_, j) => j !== si) })))
    setFocus(null)
  }
  const removeExercise = (ei: number) => {
    setExercises((exs) => exs.filter((_, i) => i !== ei))
    setFocus(null)
  }
  const addExercise = (e: Exercise) => {
    const idx = active.exercises.length
    setExercises((exs) => [...exs, newExerciseEntry(e, workouts)])
    setFocus({ ex: idx, set: 0 })
  }

  const doneSets = active.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)
  const volume = useMemo(() => workoutVolume(active.exercises), [active.exercises])
  const elapsed = (now - active.startedAt) / 1000

  // Odpočinek
  const restLeft = active.restUntil ? (active.restUntil - now) / 1000 : null
  const restState = restLeft === null ? 'off' : restLeft > 0 ? 'running' : restLeft > -3 ? 'over' : 'off'
  const prevRest = useRef(restState)
  useEffect(() => {
    if (prevRest.current === 'running' && restState === 'over') buzz([80, 60, 80])
    prevRest.current = restState
  }, [restState])
  const skipRest = () => update((a) => (a ? { ...a, restUntil: null } : a))
  const addRest = (s: number) => update((a) => (a && a.restUntil ? { ...a, restUntil: Math.max(Date.now(), a.restUntil) + s * 1000, restTotal: a.restTotal + s } : a))

  return createPortal(
    <div ref={ref} className={`gym-overlay gym-session${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label="Trénink" aria-hidden={!open}>
      <header className="gym-overlay-head">
        <button className="note-editor-back" onClick={onMinimize} aria-label="Skrýt trénink"><IconChevronLeft /></button>
        <div className="gym-session-title">
          <h2>{active.name}</h2>
          <span>{formatDuration(elapsed)} · {doneSets} {plural(doneSets, 'série', 'série', 'sérií')} · {formatKg(volume)}</span>
        </div>
        <button className="gym-finish-pill" onClick={() => setConfirm(doneSets > 0 ? 'finish' : 'discard')}>Dokončit</button>
      </header>

      <div className="gym-overlay-scroll gym-session-scroll">
        {active.exercises.map((e, ei) => {
          const raises = exerciseRaises(e, threshold)
          return (
            <section key={`${e.exerciseId}-${ei}`} className="biz-card gym-wex">
              <div className="gym-wex-head">
                <div className="gym-wex-title">
                  <b>{e.name}</b>
                  <span>{e.sets.length} × {e.repMin === e.repMax ? e.repMin : `${e.repMin}–${e.repMax}`}</span>
                </div>
                {raises && <span className="gym-raise" title="Některá série překročila práh opakování"><IconArrowUp size={14} /> zvedni váhu</span>}
                <button type="button" className="gym-icon-btn danger" onClick={() => removeExercise(ei)} aria-label={`Odebrat ${e.name}`}>×</button>
              </div>

              <div className="gym-sets">
                {e.sets.map((s, si) => {
                  const isFocus = focus?.ex === ei && focus.set === si
                  const up = setRaises(s, threshold)
                  return (
                    <div key={si} className={`gym-set${s.done ? ' done' : ''}${isFocus ? ' focus' : ''}`}>
                      <button type="button" className="gym-set-row" onClick={() => setFocus(isFocus ? null : { ex: ei, set: si })} aria-expanded={isFocus}>
                        <span className="gym-set-no">{si + 1}</span>
                        <span className="gym-set-val"><b>{formatKg(s.weight)}</b> × <b>{s.reps}</b></span>
                        {up && <span className="gym-set-up" aria-label="zvedni váhu"><IconArrowUp size={14} /></span>}
                        <span className={`gym-set-check${s.done ? ' on' : ''}`}><IconCheck size={16} /></span>
                      </button>
                      {isFocus && (
                        <div className="gym-set-editor">
                          <div className="gym-set-field"><small>Váha</small>
                            <Stepper size="lg" label="Váha" unit="kg" step={2.5} max={500} value={s.weight} onChange={(v) => patchSet(ei, si, { weight: v })} />
                          </div>
                          <div className="gym-set-field"><small>Opakování{e.repMin ? ` · cíl ${e.repMin === e.repMax ? e.repMin : `${e.repMin}–${e.repMax}`}` : ''}</small>
                            <Stepper size="lg" label="Opakování" max={200} value={s.reps} onChange={(v) => patchSet(ei, si, { reps: v })} />
                          </div>
                          {s.reps > threshold && (
                            <p className="gym-raise-hint"><IconArrowUp size={14} /> Víc než {threshold} opakování – příště zvedni váhu</p>
                          )}
                          <div className="gym-set-actions">
                            <button type="button" className="gym-text-btn danger" onClick={() => removeSet(ei, si)}>Odebrat sérii</button>
                            {s.done ? (
                              <button type="button" className="gym-text-btn" onClick={() => patchSet(ei, si, { done: false })}>Vrátit</button>
                            ) : (
                              <button type="button" className="biz-btn gym-done-btn" onClick={() => completeSet(ei, si)}><IconCheck size={18} /> Série hotová</button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <button type="button" className="gym-text-btn gym-add-set" onClick={() => addSet(ei)}><IconPlus size={16} /> Přidat sérii</button>
            </section>
          )
        })}

        <button type="button" className="gym-add-ex" onClick={() => setPicker(true)}><IconPlus size={18} /> Přidat cvik</button>
        <button type="button" className="gym-text-btn danger gym-discard" onClick={() => setConfirm('discard')}>Zahodit trénink</button>
      </div>

      {restState !== 'off' && (
        <div className={`gym-rest${restState === 'over' ? ' over' : ''}`} role="timer" aria-live="polite">
          <div className="gym-rest-bar" style={{ transform: `scaleX(${restState === 'running' && active.restTotal ? Math.max(0, restLeft! / active.restTotal) : 0})` }} />
          <span className="gym-rest-icon"><IconTimer size={20} /></span>
          <span className="gym-rest-time">{restState === 'running' ? formatDuration(Math.ceil(restLeft!)) : 'Další série!'}</span>
          {restState === 'running' && <>
            <button type="button" className="gym-rest-btn" onClick={() => addRest(15)}>+15 s</button>
            <button type="button" className="gym-rest-btn primary" onClick={skipRest}>Přeskočit</button>
          </>}
        </div>
      )}

      {confirm && (
        <div className="gym-confirm-layer" onClick={(ev) => ev.target === ev.currentTarget && setConfirm(null)}>
          <div className="gym-confirm">
            {confirm === 'finish' ? <>
              <h3>Dokončit trénink?</h3>
              <div className="gym-summary">
                <div><b>{formatDuration(elapsed)}</b><span>délka</span></div>
                <div><b>{doneSets}</b><span>sérií</span></div>
                <div><b>{formatKg(volume)}</b><span>objem</span></div>
              </div>
              <button type="button" className="biz-btn" onClick={onFinish}>Uložit trénink</button>
            </> : <>
              <h3>Zahodit trénink?</h3>
              <p>{doneSets > 0 ? 'Hotové série se neuloží.' : 'Zatím nemáš žádnou hotovou sérii, takže není co uložit.'}</p>
              <button type="button" className="biz-btn gym-danger-btn" onClick={onDiscard}>Zahodit</button>
            </>}
            <button type="button" className="gym-text-btn" onClick={() => setConfirm(null)}>Pokračovat v tréninku</button>
          </div>
        </div>
      )}

      <ExercisePicker open={picker} exercises={exercises} onPick={addExercise} onClose={() => setPicker(false)} />
    </div>,
    document.body,
  )
}
