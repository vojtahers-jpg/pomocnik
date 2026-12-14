import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { IconChevronLeft } from '../../components/Icons'
import { ExerciseBrowser } from './ExerciseLibrary'
import type { Exercise } from './types'

/** Výběr cviku přes celou obrazovku (do rutiny nebo do tréninku). Zavírá se tahem doprava. */
export function ExercisePicker({ open, exercises, onPick, onClose, title = 'Přidat cvik' }: {
  open: boolean
  exercises: Exercise[]
  onPick: (e: Exercise) => void
  onClose: () => void
  title?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useSwipeDismiss(ref, { open, dir: 'right', onClose })
  return createPortal(
    <div ref={ref} className={`gym-overlay gym-picker${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label={title} aria-hidden={!open}>
      <header className="gym-overlay-head">
        <button className="note-editor-back" onClick={onClose} aria-label="Zpět"><IconChevronLeft /></button>
        <h2>{title}</h2>
      </header>
      <div className="gym-overlay-scroll">
        {open && <ExerciseBrowser exercises={exercises} onOpen={(e) => { onPick(e); onClose() }} />}
      </div>
    </div>,
    document.body,
  )
}
