import { useEffect, useRef, useState } from 'react'
import { useSheetKeyboard, useLockedSheetHeight } from '../../hooks/useSheetKeyboard'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { IconCopy, IconPlus } from '../../components/Icons'
import { Stepper } from './Stepper'
import { ExercisePicker } from './ExercisePicker'
import type { Exercise, Routine, RoutineItem } from './types'

interface Props {
  open: boolean
  routine: Routine | null // null = nová
  routines: Routine[]
  exercises: Exercise[]
  exerciseById: Map<string, Exercise>
  onClose: () => void
  onSave: (d: { name: string; items: RoutineItem[] }, id?: string) => void
  onDuplicate: (r: Routine) => void
  onDelete: (id: string) => void
}

/** Úprava rutiny: název, cviky, série × rozsah opakování, pořadí. */
export function RoutineSheet({ open, routine, routines, exercises, exerciseById, onClose, onSave, onDuplicate, onDelete }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [name, setName] = useState('')
  const [items, setItems] = useState<RoutineItem[]>([])
  const [picker, setPicker] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [filled, setFilled] = useState(0)
  useSheetKeyboard(open)
  useLockedSheetHeight(panelRef, open, filled)
  useSwipeDismiss(panelRef, { open: open && !picker, dir: 'down', onClose })

  useEffect(() => {
    if (!open) { setPicker(false); return }
    setName(routine?.name ?? '')
    setItems(routine?.items.map((i) => ({ ...i })) ?? [])
    setConfirm(false)
    setFilled((f) => f + 1)
  }, [open, routine])

  const patch = (i: number, p: Partial<RoutineItem>) =>
    setItems((xs) => xs.map((x, j) => {
      if (j !== i) return x
      const n = { ...x, ...p }
      if (p.repMin !== undefined && n.repMax < n.repMin) n.repMax = n.repMin
      if (p.repMax !== undefined && n.repMin > n.repMax) n.repMin = n.repMax
      return n
    }))
  const move = (i: number, d: -1 | 1) =>
    setItems((xs) => {
      const j = i + d
      if (j < 0 || j >= xs.length) return xs
      const c = [...xs]; [c[i], c[j]] = [c[j], c[i]]; return c
    })
  const removeItem = (i: number) => setItems((xs) => xs.filter((_, j) => j !== i))
  const addExercise = (e: Exercise) => setItems((xs) => [...xs, { exerciseId: e.id, sets: 3, repMin: 8, repMax: 12 }])
  const startFrom = (r: Routine) => { setItems(r.items.map((i) => ({ ...i }))); if (!name.trim()) setName(`${r.name} (vlastní)`) }

  const valid = name.trim().length > 0
  const submit = () => {
    if (!valid) return
    onSave({ name: name.trim(), items }, routine?.id)
    onClose()
  }
  const remove = () => {
    if (!routine) return
    if (!confirm) { setConfirm(true); return }
    onDelete(routine.id)
    onClose()
  }

  return (
    <>
      <div ref={panelRef} className={`add-task-panel biz-sheet gym-routine-sheet${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label="Rutina" aria-hidden={!open}>
        <div className="panel-handle" />
        <div className="gym-sheet-titlebar">
          <h2 className="biz-sheet-title">{routine ? 'Upravit rutinu' : 'Nová rutina'}</h2>
          {routine && (
            <button type="button" className="gym-ghost-btn" onClick={() => { onDuplicate(routine); onClose() }}>
              <IconCopy size={16} /> Duplikovat
            </button>
          )}
        </div>
        <div className="sheet-body biz-form">
          <label><span>Název</span><input className="biz-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Např. Push day" /></label>

          {!routine && items.length === 0 && routines.length > 0 && (
            <div className="biz-field">
              <span>Začít z existující</span>
              <div className="biz-chips">
                {routines.map((r) => (
                  <button key={r.id} type="button" className="duration-chip" onClick={() => startFrom(r)}>{r.name}</button>
                ))}
              </div>
            </div>
          )}

          <div className="gym-items">
            {items.map((it, i) => (
              <div key={`${it.exerciseId}-${i}`} className="gym-item">
                <div className="gym-item-head">
                  <span className="gym-item-name">{exerciseById.get(it.exerciseId)?.name ?? 'Smazaný cvik'}</span>
                  <button type="button" className="gym-icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Posunout nahoru">↑</button>
                  <button type="button" className="gym-icon-btn" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Posunout dolů">↓</button>
                  <button type="button" className="gym-icon-btn danger" onClick={() => removeItem(i)} aria-label="Odebrat cvik">×</button>
                </div>
                <div className="gym-item-steps">
                  <div><small>Série</small><Stepper label="Série" value={it.sets} min={1} max={10} onChange={(v) => patch(i, { sets: v })} /></div>
                  <div><small>Opak. od</small><Stepper label="Opakování od" value={it.repMin} min={1} max={100} onChange={(v) => patch(i, { repMin: v })} /></div>
                  <div><small>do</small><Stepper label="Opakování do" value={it.repMax} min={1} max={100} onChange={(v) => patch(i, { repMax: v })} /></div>
                </div>
              </div>
            ))}
            <button type="button" className="gym-add-ex" onClick={() => setPicker(true)}><IconPlus size={18} /> Přidat cvik</button>
          </div>
        </div>
        <div className="add-task-actions biz-actions">
          {routine ? (
            <button className={`biz-delete${confirm ? ' confirm' : ''}`} onClick={remove}>{confirm ? 'Opravdu smazat?' : 'Smazat'}</button>
          ) : (
            <button className="add-task-cancel" onClick={onClose}>Zrušit</button>
          )}
          <button className="add-task-submit" disabled={!valid} onClick={submit}>{routine ? 'Uložit' : 'Vytvořit'}</button>
        </div>
      </div>
      <ExercisePicker open={picker} exercises={exercises} onPick={addExercise} onClose={() => setPicker(false)} />
    </>
  )
}
