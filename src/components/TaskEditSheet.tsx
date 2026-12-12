import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Task } from '../types'
import { listLabel } from '../lib/cs'
import { DurationPicker } from './DurationPicker'
import { DateTimePicker } from './DateTimePicker'
import { NoteEditor } from './NoteEditor'
import { useSheetKeyboard, useLockedSheetHeight } from '../hooks/useSheetKeyboard'
import { useSwipeDismiss } from '../hooks/useSwipeDismiss'

interface Props {
  task: Task | null
  activeLists: string[]
  onClose: () => void
  onSave: (id: string, patch: Partial<Task>) => void
  onDelete: (id: string) => void
}

const fmtDue = (d: Date) =>
  `${d.toLocaleDateString('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric' })} ${d.toLocaleTimeString('cs-CZ', { hour: 'numeric', minute: '2-digit' })}`

const fmtDone = (ms: number) =>
  new Date(ms).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' })

/**
 * Úprava úkolu – i hotového (z historie). Spodní panel ve stejném stylu jako
 * „Nový úkol“; ukládá se až tlačítkem Uložit.
 */
export function TaskEditSheet({ task, activeLists, onClose, onSave, onDelete }: Props) {
  const open = !!task
  const panelRef = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [due, setDue] = useState<Date | null>(null)
  const [duration, setDuration] = useState<number | null>(null)
  const [list, setList] = useState('')
  const [recurring, setRecurring] = useState<'daily' | 'weekly' | null>(null)
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)
  const [showPicker, setShowPicker] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [filled, setFilled] = useState(0)

  useSheetKeyboard(open)
  useLockedSheetHeight(panelRef, open, filled)
  useSwipeDismiss(panelRef, { open, dir: 'down', onClose })

  // Naplnit formulář při otevření (jen při změně úkolu, ne při každé synchronizaci)
  const taskId = task?.id
  useEffect(() => {
    if (!task) return
    setText(task.text)
    setDue(task.dueDate ? new Date(task.dueDate) : null)
    setDuration(task.durationMinutes ?? null)
    setList(task.listId)
    setRecurring(task.recurring ?? null)
    setNote(task.note ?? '')
    setDone(task.done)
    setShowPicker(false)
    setNoteOpen(false)
    setConfirmDelete(false)
    setFilled((n) => n + 1)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId])

  // Při zavírání (task = null) dál ukazujeme poslední úkol, ať panel neodjede prázdný
  const last = useRef<Task | null>(null)
  if (task) last.current = task
  const t = task ?? last.current
  if (!t) return createPortal(<Shell open={false} panelRef={panelRef} />, document.body)

  const lists = activeLists.includes(list) ? activeLists : [...activeLists, list]

  const save = () => {
    if (!text.trim()) return
    const patch: Partial<Task> = {}
    if (text.trim() !== t.text) patch.text = text.trim()
    const dueMs = due ? due.getTime() : null
    if (dueMs !== (t.dueDate ?? null)) {
      patch.dueDate = dueMs as number // null smaže termín
      patch.notifiedAt = null as unknown as number // nový termín = připomenout znovu
    }
    if (duration !== (t.durationMinutes ?? null)) patch.durationMinutes = duration
    if (list !== t.listId) patch.listId = list
    if (recurring !== (t.recurring ?? null)) patch.recurring = recurring
    if (note !== (t.note ?? '')) patch.note = note
    if (done !== t.done) {
      patch.done = done
      patch.completedAt = done ? Date.now() : null
      // Opakovaný úkol už po splnění vytvořil další výskyt – vrácený kus už opakovat nechceme
      if (!done && t.recurring) patch.recurring = null
    }
    if (Object.keys(patch).length) onSave(t.id, patch)
    onClose()
  }

  const remove = () => {
    if (!confirmDelete) { setConfirmDelete(true); return }
    onDelete(t.id)
    onClose()
  }

  return createPortal(
    <Shell open={open} panelRef={panelRef} onBackdrop={onClose}>
      <div className="panel-handle" />
      <h2 className="edit-sheet-title">{t.done ? 'Hotový úkol' : 'Upravit úkol'}</h2>
      <input
        className="add-task-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save() } }}
        placeholder="Název úkolu"
        aria-label="Název úkolu"
        enterKeyHint="done"
      />

      <div className="sheet-body edit-sheet-body">
        <button
          type="button"
          className={`edit-done-toggle${done ? ' on' : ''}`}
          onClick={() => setDone((d) => !d)}
          aria-pressed={done}
        >
          <span className={`task-check${done ? ' checked' : ''}`}>
            <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
              <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <span>
            {done ? 'Splněno' : 'Nesplněno'}
            <small>
              {done
                ? (t.done && t.completedAt ? `splněno ${fmtDone(t.completedAt)} · klepnutím vrátíš mezi úkoly` : 'po uložení se přesune do historie')
                : (t.done ? 'po uložení se vrátí mezi úkoly' : 'klepnutím označíš jako hotové')}
            </small>
          </span>
        </button>

        <div className="edit-row">
          <span className="reminder-label">Termín</span>
          <div className="add-task-parsed">
            <button
              type="button"
              className={due ? 'parsed-date edit-date-btn' : 'datetime-toggle'}
              onClick={() => setShowPicker(true)}
            >
              {due ? <>{fmtDue(due)} <span className="edit-caret">▾</span></> : 'Bez termínu – nastavit'}
            </button>
            {due && (
              <button type="button" className="datetime-clear" onClick={() => setDue(null)} title="Smazat termín">✕</button>
            )}
          </div>
        </div>

        <div className="edit-row edit-row-col">
          <span className="reminder-label">Odhad trvání</span>
          <DurationPicker value={duration} onChange={setDuration} />
        </div>

        <div className="edit-row edit-two">
          <label>
            <span className="reminder-label">Seznam</span>
            <select className="add-task-list-select" value={list} onChange={(e) => setList(e.target.value)}>
              {lists.map((id) => <option key={id} value={id}>{listLabel(id)}</option>)}
            </select>
          </label>
          <label>
            <span className="reminder-label">Opakování</span>
            <select
              className="reminder-select"
              value={recurring ?? 'none'}
              onChange={(e) => setRecurring(e.target.value === 'none' ? null : (e.target.value as 'daily' | 'weekly'))}
            >
              <option value="none">Jednou</option>
              <option value="daily">↻ Denně</option>
              <option value="weekly">↻ Týdně</option>
            </select>
          </label>
        </div>

        <button type="button" className="note-open-btn edit-note-btn" onClick={() => setNoteOpen(true)}>
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none"><path d="M2 3h10M2 6.5h7M2 10h5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
          {note ? <span className="note-preview-snippet">{note.slice(0, 80)}{note.length > 80 ? '…' : ''}</span> : <span>Přidat poznámku</span>}
          <span className="note-open-arrow">↗</span>
        </button>
      </div>

      <div className="add-task-actions edit-actions">
        <button type="button" className={`biz-delete${confirmDelete ? ' confirm' : ''}`} onClick={remove}>
          {confirmDelete ? 'Opravdu smazat?' : 'Smazat'}
        </button>
        <button type="button" className="add-task-cancel" onClick={onClose}>Zrušit</button>
        <button type="button" className="add-task-submit" disabled={!text.trim()} onClick={save}>Uložit</button>
      </div>

      {showPicker && (
        <DateTimePicker
          value={due}
          onChange={(d) => { setDue(d); setShowPicker(false) }}
          onClose={() => setShowPicker(false)}
        />
      )}
      <NoteEditor isOpen={noteOpen} value={note} onChange={setNote} onClose={() => setNoteOpen(false)} taskTitle={text} />
    </Shell>,
    document.body,
  )
}

/** Vlastní vrstva nad historií: pozadí + panel (stejné třídy jako ostatní panely). */
function Shell({ open, panelRef, onBackdrop, children }: {
  open: boolean
  panelRef: React.RefObject<HTMLDivElement>
  onBackdrop?: () => void
  children?: React.ReactNode
}) {
  return (
    <div className={`edit-layer${open ? ' open' : ''}`}>
      <div className={`sheet-backdrop${open ? ' open' : ''}`} onClick={onBackdrop} aria-hidden="true" />
      <div
        ref={panelRef}
        className={`add-task-panel edit-sheet${open ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Upravit úkol"
        aria-hidden={!open}
      >
        {children}
      </div>
    </div>
  )
}
