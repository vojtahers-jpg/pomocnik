import { EmptyState } from '../../components/business/shared'
import { IconPlay, IconStar } from '../../components/Icons'
import type { Exercise, Routine } from './types'
import { plural } from '../../lib/cs'

interface Props {
  routines: Routine[]
  exerciseById: Map<string, Exercise>
  onEdit: (r: Routine) => void
  onStart: (r: Routine) => void
  onToggleFavorite: (r: Routine) => void
}

/** Oblíbené nahoře, pak podle vytvoření. */
export const sortRoutines = (rs: Routine[]) =>
  [...rs].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.createdAt - b.createdAt)

export function RoutinesList({ routines, exerciseById, onEdit, onStart, onToggleFavorite }: Props) {
  if (routines.length === 0) {
    return (
      <div className="biz-scroll">
        <EmptyState title="Žádné rutiny" text="Klepni na + a sestav si první rutinu z cviků v knihovně." />
      </div>
    )
  }
  return (
    <div className="biz-scroll">
      <div className="biz-title-row"><h2 className="biz-title">Rutiny</h2></div>
      <div className="biz-list">
        {sortRoutines(routines).map((r) => {
          const names = r.items.map((i) => exerciseById.get(i.exerciseId)?.name).filter(Boolean)
          const sets = r.items.reduce((s, i) => s + i.sets, 0)
          return (
            <div key={r.id} className="biz-card gym-routine" onClick={() => onEdit(r)} role="button" tabIndex={0}>
              <div className="gym-routine-head">
                <span className="gym-routine-name">{r.name}</span>
                <button
                  type="button"
                  className={`gym-star${r.favorite ? ' on' : ''}`}
                  onClick={(e) => { e.stopPropagation(); onToggleFavorite(r) }}
                  aria-label={r.favorite ? 'Odebrat z oblíbených' : 'Přidat do oblíbených'}
                  aria-pressed={r.favorite}
                >
                  <IconStar filled={r.favorite} />
                </button>
              </div>
              <span className="biz-row-meta gym-routine-meta">
                {r.items.length} {plural(r.items.length, 'cvik', 'cviky', 'cviků')} · {sets} {plural(sets, 'série', 'série', 'sérií')}
              </span>
              {names.length > 0 && <span className="gym-routine-names">{names.join(' · ')}</span>}
              <button
                type="button"
                className="biz-btn gym-start-btn"
                onClick={(e) => { e.stopPropagation(); onStart(r) }}
                disabled={r.items.length === 0}
              >
                <IconPlay size={16} /> Spustit
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
