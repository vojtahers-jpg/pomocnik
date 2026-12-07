import { useDrag } from '@use-gesture/react'
import type { FilterView, Task } from '../types'
import { isOverdue } from '../lib/parseCs'
import { IconTray, IconToday, IconUpcoming, IconOverdue, IconChecklist } from './Icons'

interface Props {
  active: FilterView
  tasks: Task[]
  onChange: (f: FilterView) => void
}

export const FILTERS: FilterView[] = ['all', 'today', 'week', 'upcoming', 'overdue']
const FILTER_LABELS: Record<FilterView, string> = { all: 'Vše', today: 'Dnes', week: 'Týden', upcoming: 'Brzy', overdue: 'Po termínu' }
const FILTER_ICONS: Record<FilterView, () => JSX.Element> = {
  all: () => <IconTray />,
  today: () => <IconToday />,
  week: () => <IconChecklist />,
  upcoming: () => <IconUpcoming />,
  overdue: () => <IconOverdue />,
}

/** Spodní tab bar (na telefonu), na desktopu segmenty nad seznamem. */
export function FilterBar({ active, tasks, onChange }: Props) {
  const overdueCount = tasks.filter((t) => !t.done && t.dueDate && isOverdue(t.dueDate)).length

  const bind = useDrag(
    ({ movement: [mx], last, velocity: [vx] }) => {
      if (!last) return
      const dist = Math.abs(mx)
      const fast = Math.abs(vx) > 0.25
      if (dist > 40 || (dist > 15 && fast)) {
        const idx = FILTERS.indexOf(active)
        const dir = mx < 0 ? 1 : -1 // swipe left → next filter, swipe right → prev
        const next = Math.max(0, Math.min(FILTERS.length - 1, idx + dir))
        if (next !== idx) onChange(FILTERS[next])
      }
    },
    { axis: 'x', filterTaps: true }
  )

  return (
    <nav className="filter-bar" role="tablist" aria-label="Zobrazení" {...bind()}>
      {FILTERS.map((id) => (
        <button
          key={id}
          className={`filter-btn${active === id ? ' active' : ''}`}
          role="tab"
          aria-selected={active === id}
          onClick={() => onChange(id)}
        >
          <span className="filter-icon">
            {FILTER_ICONS[id]()}
            {id === 'overdue' && overdueCount > 0 && (
              <span className="filter-badge" aria-label={`${overdueCount} po termínu`}>{overdueCount}</span>
            )}
          </span>
          <span className="filter-label">{FILTER_LABELS[id]}</span>
        </button>
      ))}
    </nav>
  )
}
