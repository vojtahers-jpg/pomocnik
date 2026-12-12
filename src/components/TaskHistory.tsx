import { useMemo, useRef, useState } from 'react'
import { useSwipeDismiss } from '../hooks/useSwipeDismiss'
import { createPortal } from 'react-dom'
import type { Task } from '../types'
import { listLabel, plural } from '../lib/cs'
import { formatMinutes } from '../lib/parseCs'

interface Props {
  open: boolean
  tasks: Task[]
  onClose: () => void
  onEdit: (task: Task) => void
  onRestore: (task: Task) => void
}

const doneAt = (t: Task) => t.completedAt ?? t.updatedAt ?? t.createdAt

function dayLabel(ms: number, now = new Date()): string {
  const d = new Date(ms)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(now) - start(d)) / 86_400_000)
  if (diff === 0) return 'Dnes'
  if (diff === 1) return 'Včera'
  if (diff < 7) return d.toLocaleDateString('cs-CZ', { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase())
  return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' })
}

/**
 * Historie splněných úkolů po dnech. Klepnutím na úkol ho otevřeš a upravíš,
 * kroužkem ho vrátíš mezi nesplněné.
 */
export function TaskHistory({ open, tasks, onClose, onEdit, onRestore }: Props) {
  const [query, setQuery] = useState('')
  const panelRef = useRef<HTMLDivElement>(null)
  useSwipeDismiss(panelRef, { open, dir: 'right', onClose })

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const done = tasks
      .filter((t) => t.done && (!q || t.text.toLowerCase().includes(q) || (t.note ?? '').toLowerCase().includes(q)))
      .sort((a, b) => doneAt(b) - doneAt(a))
    const out: { label: string; items: Task[] }[] = []
    for (const t of done) {
      const label = dayLabel(doneAt(t))
      const g = out[out.length - 1]
      if (g && g.label === label) g.items.push(t)
      else out.push({ label, items: [t] })
    }
    return out
  }, [tasks, query])

  const total = tasks.filter((t) => t.done).length
  const minutes = tasks.reduce((sum, t) => sum + (t.done && t.durationMinutes ? t.durationMinutes : 0), 0)

  return createPortal(
    <div ref={panelRef} className={`history-overlay${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label="Historie úkolů" aria-hidden={!open}>
      <header className="history-header">
        <button className="note-editor-back" onClick={onClose} aria-label="Zpět">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M12.5 4L6.5 10l6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <div className="history-title">
          <h2>Historie</h2>
          <span>
            {total} {plural(total, 'hotový úkol', 'hotové úkoly', 'hotových úkolů')}
            {minutes > 0 && ` · ${formatMinutes(minutes)}`}
          </span>
        </div>
      </header>

      <div className="history-search">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Hledat v hotových…"
          aria-label="Hledat v hotových úkolech"
        />
      </div>

      <div className="history-scroll">
        {groups.length === 0 && (
          <div className="task-list-empty">
            <div className="empty-glyph">∅</div>
            <div className="empty-label">{query ? 'Nic takového jsi zatím nesplnil' : 'Zatím žádné hotové úkoly'}</div>
          </div>
        )}
        {groups.map((g) => (
          <section key={g.label} className="history-group">
            <div className="task-group-label">{g.label}</div>
            {g.items.map((t, i) => (
              <div
                key={t.id}
                className="history-row"
                style={{ '--index': Math.min(i, 10) } as React.CSSProperties}
                onClick={() => onEdit(t)}
                role="button"
                tabIndex={0}
              >
                <button
                  className="task-check checked"
                  onClick={(e) => { e.stopPropagation(); onRestore(t) }}
                  aria-label="Vrátit mezi nesplněné"
                  title="Vrátit mezi nesplněné"
                >
                  <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                    <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
                <div className="history-body">
                  <div className="history-text">{t.text}</div>
                  <div className="task-meta">
                    <span className="history-time">
                      {new Date(doneAt(t)).toLocaleTimeString('cs-CZ', { hour: 'numeric', minute: '2-digit' })}
                    </span>
                    {t.durationMinutes != null && <span className="task-duration-badge">⏱ {formatMinutes(t.durationMinutes)}</span>}
                    <span className="task-list-badge">{listLabel(t.listId)}</span>
                    {t.note && <span className="history-has-note" title="Má poznámku">≡</span>}
                  </div>
                </div>
                <span className="history-edit" aria-hidden="true">›</span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>,
    document.body,
  )
}
