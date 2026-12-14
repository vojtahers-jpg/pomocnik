import { IconChart, IconListChecks, IconDumbbell } from '../../components/Icons'

export type GymTab = 'overview' | 'routines' | 'exercises'
export const GYM_TAB_ORDER: GymTab[] = ['overview', 'routines', 'exercises']

const TABS: { id: GymTab; label: string; icon: () => JSX.Element }[] = [
  { id: 'overview', label: 'Přehled', icon: () => <IconChart /> },
  { id: 'routines', label: 'Rutiny', icon: () => <IconListChecks /> },
  { id: 'exercises', label: 'Cviky', icon: () => <IconDumbbell size={24} /> },
]

/** Spodní lišta Gymu – stejné třídy jako u úkolů a podnikání. */
export function GymTabBar({ active, onChange }: { active: GymTab; onChange: (t: GymTab) => void }) {
  return (
    <nav className="filter-bar gym-tabbar" role="tablist" aria-label="Gym">
      {TABS.map(({ id, label, icon }) => (
        <button
          key={id}
          className={`filter-btn${active === id ? ' active' : ''}`}
          role="tab"
          aria-selected={active === id}
          onClick={() => onChange(id)}
        >
          <span className="filter-icon">{icon()}</span>
          <span className="filter-label">{label}</span>
        </button>
      ))}
    </nav>
  )
}
