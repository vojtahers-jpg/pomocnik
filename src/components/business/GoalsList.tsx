import type { Goal } from '../../types'
import type { GoalProgress } from '../../lib/businessStats'
import { Money, Ring, shortDate, EmptyState } from './shared'
import { IconPlus } from '../Icons'
import { MONTHS_GENITIVE } from '../../lib/cs'

/** „do prosince 2027“ */
const untilLabel = (ms: number) => { const d = new Date(ms); return `${MONTHS_GENITIVE[d.getMonth()]} ${d.getFullYear()}` }

interface Props {
  goals: { goal: Goal; progress: GoalProgress }[]
  autoSave: { percent: number; goalId: string | null }
  onEdit: (g: Goal) => void
  onDeposit: (g: Goal) => void
  onRemoveDeposit: (goalId: string, depositId: string) => void
}

const etaFmt = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric' })

export function GoalsList({ goals, autoSave, onEdit, onDeposit, onRemoveDeposit }: Props) {
  if (goals.length === 0) {
    return (
      <div className="biz-scroll">
        <EmptyState title="Na co spoříš?" text="Klepni na + a nastav cíl, třeba auto za 300 000 Kč. Ukážu ti, kdy na něj při současném tempu dosáhneš." />
      </div>
    )
  }

  return (
    <div className="biz-scroll">
      {goals.map(({ goal, progress: p }) => {
        const isAuto = autoSave.percent > 0 && autoSave.goalId === goal.id
        const recent = [...goal.deposits].sort((a, b) => b.at - a.at).slice(0, 3)
        return (
          <article key={goal.id} className="biz-card biz-goal">
            <button className="biz-goal-head" onClick={() => onEdit(goal)}>
              <Ring pct={p.pct} size={64} />
              <div>
                <h3>{goal.name}</h3>
                <span className="biz-goal-amount"><Money value={p.saved} /> <span className="biz-muted">z <Money value={goal.target} /></span></span>
              </div>
            </button>

            <div className="biz-progress"><div style={{ width: `${p.pct}%` }} /></div>

            <ul className="biz-goal-facts">
              {p.done ? (
                <li>Cíl je splněný. Gratuluju!</li>
              ) : (
                <>
                  <li>Zbývá <b><Money value={p.remaining} /></b></li>
                  {p.eta ? (
                    <li>Při tempu <Money value={p.monthlyRate} />/měs. to bude zhruba <b>{etaFmt.format(p.eta)}</b></li>
                  ) : (
                    <li className="biz-muted">Přidej první vklad a odhadnu, kdy cíl splníš.</li>
                  )}
                  {p.neededPerMonth != null && (
                    <li>Do {untilLabel(goal.deadline!)} je potřeba <b><Money value={p.neededPerMonth} />/měs.</b></li>
                  )}
                </>
              )}
              {isAuto && <li className="biz-accent-text">Automaticky sem jde {autoSave.percent} % z každé zaplacené zakázky.</li>}
            </ul>

            {recent.length > 0 && (
              <div className="biz-deposits">
                {recent.map((d) => (
                  <div key={d.id} className="biz-deposit">
                    <span>{shortDate(d.at)}{d.note && <span className="biz-muted"> · {d.note}</span>}</span>
                    <b><Money value={d.amount} sign /></b>
                    <button className="biz-x" onClick={() => onRemoveDeposit(goal.id, d.id)} aria-label="Smazat vklad">×</button>
                  </div>
                ))}
              </div>
            )}

            <button className="biz-btn" onClick={() => onDeposit(goal)}>
              <IconPlus /> Vložit
            </button>
          </article>
        )
      })}
    </div>
  )
}
