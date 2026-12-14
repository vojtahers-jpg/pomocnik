import { useEffect, useRef, useState } from 'react'
import { useSheetKeyboard, useLockedSheetHeight } from '../../hooks/useSheetKeyboard'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { EXERCISE_TYPES, EXERCISE_TYPE_LABEL, type Exercise, type ExerciseType } from './types'

interface Props {
  open: boolean
  exercise: Exercise | null // null = nový
  onClose: () => void
  onSave: (d: { name: string; muscle: string; type: ExerciseType }, id?: string) => void
  onDelete: (id: string) => void
}

/** Přidání / úprava vlastního cviku. */
export function ExerciseSheet({ open, exercise, onClose, onSave, onDelete }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  useSheetKeyboard(open)
  useLockedSheetHeight(panelRef, open)
  useSwipeDismiss(panelRef, { open, dir: 'down', onClose })

  const [name, setName] = useState('')
  const [muscle, setMuscle] = useState('')
  const [type, setType] = useState<ExerciseType>('push')
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(exercise?.name ?? '')
    setMuscle(exercise?.muscle ?? '')
    setType(exercise?.type ?? 'push')
    setConfirm(false)
  }, [open, exercise])

  const valid = name.trim().length > 0
  const submit = () => {
    if (!valid) return
    onSave({ name: name.trim(), muscle: muscle.trim() || EXERCISE_TYPE_LABEL[type], type }, exercise?.id)
    onClose()
  }
  const remove = () => {
    if (!exercise) return
    if (!confirm) { setConfirm(true); return }
    onDelete(exercise.id)
    onClose()
  }

  return (
    <div ref={panelRef} className={`add-task-panel biz-sheet${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label="Vlastní cvik" aria-hidden={!open}>
      <div className="panel-handle" />
      <h2 className="biz-sheet-title">{exercise ? 'Upravit cvik' : 'Nový cvik'}</h2>
      <div className="sheet-body biz-form">
        <label><span>Název</span><input className="biz-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Např. Machine Chest Press" /></label>
        <label><span>Partie</span><input className="biz-input" value={muscle} onChange={(e) => setMuscle(e.target.value)} placeholder="Např. Hrudník" /></label>
        <div className="biz-field">
          <span>Typ</span>
          <div className="biz-chips">
            {EXERCISE_TYPES.map((t) => (
              <button key={t} type="button" className={`duration-chip${type === t ? ' active' : ''}`} onClick={() => setType(t)}>{EXERCISE_TYPE_LABEL[t]}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="add-task-actions biz-actions">
        {exercise ? (
          <button className={`biz-delete${confirm ? ' confirm' : ''}`} onClick={remove}>{confirm ? 'Opravdu smazat?' : 'Smazat'}</button>
        ) : (
          <button className="add-task-cancel" onClick={onClose}>Zrušit</button>
        )}
        <button className="add-task-submit" disabled={!valid} onClick={submit}>{exercise ? 'Uložit' : 'Přidat'}</button>
      </div>
    </div>
  )
}
