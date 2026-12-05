import { IconChart, IconBriefcase, IconReceipt, IconTarget } from '../Icons'

export type BizTab = 'overview' | 'jobs' | 'expenses' | 'goals'

export const BIZ_TAB_ORDER: BizTab[] = ['overview', 'jobs', 'expenses', 'goals']

const TABS: { id: BizTab; label: string; icon: () => JSX.Element }[] = [
  { id: 'overview', label: 'Přehled', icon: () => <IconChart /> },
  { id: 'jobs', label: 'Zakázky', icon: () => <IconBriefcase /> },
  { id: 'expenses', label: 'Výdaje', icon: () => <IconReceipt /> },
  { id: 'goals', label: 'Cíle', icon: () => <IconTarget /> },
]

/** Spodní lišta podnikatelského režimu — stejné třídy jako u úkolů, takže stejný vzhled i chování. */
export function BusinessTabBar({ active, badge, onChange }: { active: BizTab; badge: number; onChange: (t: BizTab) => void }) {
  return (
    <nav className="filter-bar biz-tabbar" role="tablist" aria-label="Podnikání">
      {TABS.map(({ id, label, icon }) => (
        <button
          key={id}
          className={`filter-btn${active === id ? ' active' : ''}`}
          role="tab"
          aria-selected={active === id}
          onClick={() => onChange(id)}
        >
          <span className="filter-icon">
            {icon()}
            {id === 'jobs' && badge > 0 && (
              <span className="filter-badge" aria-label={`${badge} po splatnosti`}>{badge}</span>
            )}
          </span>
          <span className="filter-label">{label}</span>
        </button>
      ))}
    </nav>
  )
}
