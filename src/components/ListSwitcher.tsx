import type { Task } from '../types'
import { TODAY_LIST_ID } from '../types'
import { listLabel } from '../lib/cs'

interface Props {
  active: string
  tasks: Task[]
  activeLists: string[]
  onChange: (list: string) => void
  calendarMode: boolean
  onCalendarToggle: () => void // ikona kalendáře je teď v záhlaví
}

export function ListSwitcher({ active, tasks, activeLists, onChange, calendarMode, onCalendarToggle }: Props) {
  const countForList = (id: string) => {
    if (id === TODAY_LIST_ID) {
      const now = new Date()
      return tasks.filter(
        (t) => !t.done && t.dueDate && new Date(t.dueDate).toDateString() === now.toDateString()
      ).length
    }
    return tasks.filter((t) => t.listId === id && !t.done).length
  }

  const allLists = [TODAY_LIST_ID, ...activeLists]

  return (
    <nav className="list-switcher" aria-label="Seznamy úkolů">
      {/* Scrollable tabs area */}
      <div className="list-tabs-scroll">
        {allLists.map((id) => {
          const count = countForList(id)
          return (
            <button
              key={id}
              className={`list-tab${active === id && !calendarMode ? ' active' : ''}`}
              onClick={() => { if (calendarMode) onCalendarToggle(); onChange(id) }}
              aria-current={active === id && !calendarMode ? 'page' : undefined}
            >
              {listLabel(id)}
              {count > 0 && <span className="count">{count}</span>}
            </button>
          )
        })}
      </div>

    </nav>
  )
}
