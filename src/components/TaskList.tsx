import type { Task, FilterView } from '../types'
import { TaskItem } from './TaskItem'
import { isOverdue, isToday } from '../lib/parseCs'
import { plural, tasksCount } from '../lib/cs'

interface Props {
  tasks: Task[]
  filter: FilterView
  loading: boolean
  showList?: boolean
  onToggleDone: (id: string) => void
  onDelete: (id: string) => void
  onStar: (id: string) => void
  onSnooze: (id: string) => void
  onPatchNote: (id: string, note: string) => void
  onPatch?: (id: string, patch: Partial<Task>) => void
  onEdit?: (task: Task) => void
  onDoubleClick?: () => void
  /** Kolik úkolů nemá termín – prázdné „Dnes“ na ně upozorní */
  undatedCount?: number
  onShowAll?: () => void
}

const EMPTY_LABELS: Record<FilterView, string> = {
  all: 'Žádné úkoly. Přidej první tlačítkem +',
  today: 'Na dnešek nemáš nic naplánováno',
  week: '',
  upcoming: 'Nic dalšího na obzoru',
  overdue: 'Nic po termínu, skvělé'
}

export function TaskList({ tasks, filter, loading, showList, onToggleDone, onDelete, onStar, onSnooze, onPatchNote, onPatch, onEdit, onDoubleClick, undatedCount = 0, onShowAll }: Props) {
  if (loading) {
    return (
      <div className="task-list-empty">
        <div className="empty-label" style={{ animationDuration: '1.5s' }}>—</div>
      </div>
    )
  }

  if (tasks.length === 0) {
    return (
      <div className="task-list-empty" onDoubleClick={onDoubleClick}>
        <div className="empty-glyph">∅</div>
        <div className="empty-label">{EMPTY_LABELS[filter]}</div>
        {filter === 'today' && undatedCount > 0 && onShowAll && (
          <div className="empty-undated">
            <span>{tasksCount(undatedCount)} {plural(undatedCount, 'nemá', 'nemají', 'nemá')} termín</span>
            <button type="button" className="empty-undated-btn" onClick={onShowAll}>Ukázat</button>
          </div>
        )}
      </div>
    )
  }

  const starred = tasks.filter((t) => t.starred && !t.done)
  const overdue = tasks.filter((t) => !t.starred && t.dueDate && isOverdue(t.dueDate) && !t.done)
  const today   = tasks.filter((t) => !t.starred && t.dueDate && isToday(t.dueDate) && !isOverdue(t.dueDate) && !t.done)
  const rest    = tasks.filter((t) => !t.starred && !(t.dueDate && isOverdue(t.dueDate)) && !(t.dueDate && isToday(t.dueDate)) && !t.done)
  const done    = tasks.filter((t) => t.done)

  let idx = 0
  const renderGroup = (label: string | null, items: Task[]) => {
    if (items.length === 0) return null
    return (
      <>
        {label && <div className="task-group-label">{label}</div>}
        {items.map((t) => (
          <TaskItem
            key={t.id}
            task={t}
            showList={showList}
            onToggleDone={onToggleDone}
            onDelete={onDelete}
            onStar={onStar}
            onSnooze={onSnooze}
            onPatchNote={onPatchNote}
            onPatch={onPatch}
            onEdit={onEdit}
            index={idx++}
          />
        ))}
      </>
    )
  }

  return (
    <div className="task-list-scroll" onDoubleClick={onDoubleClick}>
      {renderGroup(starred.length > 0 ? 'S hvězdičkou' : null, starred)}
      {renderGroup(overdue.length > 0 ? 'Po termínu' : null, overdue)}
      {renderGroup(today.length > 0 ? 'Dnes' : null, today)}
      {renderGroup(null, rest)}
      {done.length > 0 && renderGroup('Splněno', done)}
    </div>
  )
}
