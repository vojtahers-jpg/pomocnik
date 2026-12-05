import { useDrag } from '@use-gesture/react'
import { useRef, useState } from 'react'
import type { Task } from '../types'
import { formatDue, formatMinutes, isOverdue, isToday } from '../lib/parseCs'
import { DurationPicker } from './DurationPicker'
import { listLabel } from '../lib/cs'
import { renderMarkdown } from '../lib/markdown'
import { NoteEditor } from './NoteEditor'

interface Props {
  task: Task
  showList?: boolean
  onToggleDone: (id: string) => void
  onDelete: (id: string) => void
  onStar: (id: string) => void
  onSnooze?: (id: string) => void
  onPatchNote?: (id: string, note: string) => void
  onPatch?: (id: string, patch: Partial<Task>) => void
  onEdit?: (task: Task) => void
  index?: number
}

const SWIPE_THRESHOLD = 80
const TRAY_WIDTH = 160 // enough for two action buttons

export function TaskItem({ task, showList, onToggleDone, onDelete, onStar, onSnooze, onPatchNote, onPatch, onEdit, index = 0 }: Props) {
  const [x, setX] = useState(0)
  const [removing, setRemoving] = useState<'done' | 'delete' | null>(null)
  const [showTray, setShowTray] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [noteEditorOpen, setNoteEditorOpen] = useState(false)

  const taskOverdue = !!(task.dueDate && isOverdue(task.dueDate) && !task.done)

  const resetTray = () => { setShowTray(false); setX(0) }

  // Odškrtnutí s animací: fajfka „pípne“, řádek odjede doprava, pak se úkol opravdu splní.
  // Vrácení hotového úkolu zpět jde hned (bez animace).
  const complete = () => {
    if (removing) return
    if (task.done) { onToggleDone(task.id); return }
    setRemoving('done')
    navigator.vibrate?.(10)
    setTimeout(() => onToggleDone(task.id), 420)
  }

  const bind = useDrag(
    ({ movement: [mx], last, cancel, velocity: [vx] }) => {
      if (removing) { cancel(); return }

      // If tray is open, only allow right swipe to dismiss
      if (showTray) {
        if (last && mx > 30) resetTray()
        return
      }

      const clamped = Math.max(-TRAY_WIDTH, Math.min(150, mx))
      setX(clamped)

      if (last) {
        const shouldComplete = mx > SWIPE_THRESHOLD || (mx > 40 && vx > 0.5)
        const shouldAction   = mx < -SWIPE_THRESHOLD || (mx < -40 && vx > 0.5)

        if (shouldComplete) {
          complete()
        } else if (shouldAction) {
          if (taskOverdue) {
            // Reveal tray with Delete + Snooze options
            setShowTray(true)
            setX(-TRAY_WIDTH)
          } else {
            // Not overdue — just delete immediately
            setRemoving('delete')
            setTimeout(() => onDelete(task.id), 280)
          }
        } else {
          setX(0)
        }
      }
    },
    { axis: 'x', filterTaps: true }
  )

  const handleDelete = () => {
    setRemoving('delete')
    setTimeout(() => onDelete(task.id), 280)
  }

  const handleSnooze = () => {
    resetTray()
    onSnooze?.(task.id)
  }

  const dueClass = task.dueDate
    ? isOverdue(task.dueDate) && !task.done ? 'overdue'
    : isToday(task.dueDate) ? 'today'
    : ''
    : ''

  return (
    <div
      className={`task-item-wrapper animate-in`}
      style={{ '--index': index } as React.CSSProperties}
      ref={wrapRef}
    >
      {/* Left swipe bg: complete */}
      <div className={`task-action-bg left${x > 40 ? ' reveal' : ''}`}>
        <span className="task-action-icon">✓</span>
      </div>

      {/* Right swipe bg: action tray */}
      <div className={`task-action-bg right${(x < -40 || showTray) ? ' reveal' : ''}${showTray ? ' tray-open' : ''}`}>
        {showTray ? (
          <div className="task-tray-btns">
            {taskOverdue && onSnooze && (
              <button className="tray-btn snooze" onClick={handleSnooze}>
                <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                  <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.2"/>
                  <path d="M7 4v3.5l2 1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                </svg>
                +1 h
              </button>
            )}
            <button className="tray-btn del" onClick={handleDelete}>
              <svg width="11" height="13" viewBox="0 0 12 14" fill="none">
                <path d="M1 3h10M4 3V2h4v1M2 3l1 9h6l1-9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
              </svg>
              Smazat
            </button>
          </div>
        ) : (
          <span className="task-action-icon">✕</span>
        )}
      </div>

      {/* Task row */}
      <div
        {...bind()}
        className={`task-item${removing === 'done' ? ' done-anim' : removing === 'delete' ? ' delete-anim' : ''}`}
        style={{ transform: `translateX(${x}px)`, transition: x === 0 && !showTray ? 'transform 0.25s' : showTray ? 'transform 0.2s' : undefined }}
        onDoubleClick={(e) => { e.stopPropagation(); complete() }}
        onClick={() => { if (showTray) { resetTray(); return }; if (x === 0) setExpanded((e) => !e) }}
      >
        {/* Checkbox */}
        <div
          className={`task-check${task.done || removing === 'done' ? ' checked' : ''}`}
          onClick={(e) => { e.stopPropagation(); complete() }}
        >
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
            <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>

        {/* Content */}
        <div className="task-body">
          <div className={`task-text${task.done ? ' done' : ''}`}>{task.text}</div>
          <div className="task-meta">
            {task.dueDate && (
              <span className={`task-due ${dueClass}`}>
                {formatDue(task.dueDate)}
              </span>
            )}
            {task.durationMinutes != null && (
              <span className="task-duration-badge" title="Odhad trvání">
                ⏱ {formatMinutes(task.durationMinutes)}
              </span>
            )}
            {task.recurring && (
              <span className="task-recurring-badge">
                {task.recurring === 'daily' ? '↻ denně' : '↻ týdně'}
              </span>
            )}
            {showList && (
              <span className="task-list-badge">{listLabel(task.listId)}</span>
            )}
          </div>
        </div>

        {/* Star */}
        <button
          className={`task-star${task.starred ? ' starred' : ''}`}
          onClick={(e) => { e.stopPropagation(); onStar(task.id) }}
          aria-label="Označit hvězdičkou"
        >
          {task.starred ? '★' : '☆'}
        </button>
      </div>

      {/* Subtasks */}
      {expanded && task.subtasks && task.subtasks.length > 0 && (
        <div className="task-subtasks">
          {task.subtasks.map((st) => (
            <div key={st.id} className="subtask-row">
              <div className={`subtask-check${st.done ? ' checked' : ''}`} />
              <span style={{ textDecoration: st.done ? 'line-through' : undefined }}>{st.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Odhad trvání — úprava v rozbaleném úkolu */}
      {expanded && onPatch && !task.done && (
        <div className="task-duration-edit" onClick={(e) => e.stopPropagation()}>
          <span className="reminder-label">Odhad trvání</span>
          <DurationPicker
            value={task.durationMinutes ?? null}
            onChange={(m) => onPatch(task.id, { durationMinutes: m })}
          />
        </div>
      )}

      {/* Note — rendered as markdown with edit button */}
      {expanded && task.note && (
        <div className="task-note-wrap">
          <div className="task-note md-content">{renderMarkdown(task.note, onPatchNote
            ? (lineIdx, checked) => {
                const lines = task.note!.split('\n')
                lines[lineIdx] = lines[lineIdx].replace(/- \[[ xX]\]/, checked ? '- [x]' : '- [ ]')
                onPatchNote(task.id, lines.join('\n'))
              }
            : undefined
          )}</div>
          {onPatchNote && (
            <button
              className="task-note-edit-btn"
              onClick={(e) => { e.stopPropagation(); setNoteEditorOpen(true) }}
            >
              <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
                <path d="M9 2l3 3L4 13H1v-3L9 2z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
              </svg>
              Upravit poznámku
            </button>
          )}
        </div>
      )}
      {expanded && !task.note && onPatchNote && (
        <button
          className="task-note-add-btn"
          onClick={(e) => { e.stopPropagation(); setNoteEditorOpen(true) }}
        >
          + Přidat poznámku
        </button>
      )}

      {/* Úprava celého úkolu (název, termín, seznam, opakování…) */}
      {expanded && onEdit && (
        <button
          className="task-edit-btn"
          onClick={(e) => { e.stopPropagation(); onEdit(task) }}
        >
          <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
            <path d="M9 2l3 3L4 13H1v-3L9 2z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
          </svg>
          Upravit úkol
        </button>
      )}

      {/* Full-screen note editor */}
      <NoteEditor
        isOpen={noteEditorOpen}
        value={task.note ?? ''}
        onChange={(v) => onPatchNote?.(task.id, v)}
        onClose={() => setNoteEditorOpen(false)}
        taskTitle={task.text}
      />
    </div>
  )
}
