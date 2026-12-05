import { useState } from 'react'
import type { BusinessStats, GoalProgress } from '../../lib/businessStats'
import type { BusinessSettings, Goal } from '../../types'
import { Money, Ring, monthYearFmt } from './shared'
import { IconEye, IconEyeOff } from '../Icons'
import { plural } from '../../lib/cs'

interface Props {
  stats: BusinessStats
  settings: BusinessSettings
  goals: { goal: Goal; progress: GoalProgress }[]
  hidden: boolean
  onToggleHidden: () => void
  onOpenJobs: () => void
  onOpenGoals: () => void
}

const etaFmt = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric' })
// „oproti“ + 3. pád
const MONTHS_DATIVE = ["lednu", "únoru", "březnu", "dubnu", "květnu", "červnu", "červenci", "srpnu", "září", "říjnu", "listopadu", "prosinci"]
const prevMonthName = () => MONTHS_DATIVE[(new Date().getMonth() + 11) % 12]

export function Overview({ stats: s, settings, goals, hidden, onToggleHidden, onOpenJobs, onOpenGoals }: Props) {
  const [sel, setSel] = useState(11)
  const max = Math.max(1, ...s.months.map((m) => Math.max(m.income, m.expense)))
  const bar = s.months[sel]

  return (
    <div className="biz-scroll">
      <div className="biz-title-row">
        <h2 className="biz-title">{monthYearFmt.format(new Date())}</h2>
        <button className="biz-eye" onClick={onToggleHidden} aria-pressed={hidden} aria-label={hidden ? 'Ukázat částky' : 'Skrýt částky'}>
          {hidden ? <IconEyeOff /> : <IconEye />}
        </button>
      </div>

      {/* Hlavní čísla — jedna řada jako u úkolů */}
      <section className="stats" aria-label="Měsíc v číslech">
        <div className="stats-row">
          <div className="stat">
            <strong>{s.jobsThisMonth}</strong>
            <span>{plural(s.jobsThisMonth, 'zakázka', 'zakázky', 'zakázek')}</span>
          </div>
          <div className="stat stat-remaining">
            <strong><Money value={s.earnedMonth} short /></strong>
            <span>vyděláno</span>
          </div>
          <div className="stat">
            <strong><Money value={s.pending} short /></strong>
            <span>čeká na platbu</span>
          </div>
          <div className="stat">
            <strong><Money value={s.profitMonth} short /></strong>
            <span>zisk</span>
          </div>
        </div>
        <p className="stats-note biz-note">
          {s.changePct != null && (
            <span className={s.changePct >= 0 ? 'up' : 'down'}>
              {s.changePct >= 0 ? '↑' : '↓'} {Math.abs(s.changePct)} % oproti {prevMonthName()}
            </span>
          )}
          {settings.taxPercent > 0 && s.profitMonth > 0 && (
            <span>
              Po odložení {settings.taxPercent} % na daně: <b><Money value={s.afterTax} /></b>
            </span>
          )}
        </p>
      </section>

      {s.overdueCount > 0 && (
        <button className="biz-alert" onClick={onOpenJobs}>
          {s.overdueCount} {plural(s.overdueCount, 'faktura je', 'faktury jsou', 'faktur je')} po splatnosti →
        </button>
      )}

      {/* Měsíční cíl výdělku */}
      {s.targetPct != null && (
        <div className="biz-card">
          <div className="biz-card-head">
            <span>Cíl na tento měsíc</span>
            <span className="biz-muted"><Money value={s.earnedMonth} /> z <Money value={settings.monthlyTarget} /></span>
          </div>
          <div className="biz-progress" role="progressbar" aria-valuenow={s.targetPct} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${Math.min(100, s.targetPct)}%` }} />
          </div>
          <div className="biz-muted biz-small">
            {s.targetPct >= 100 ? 'Splněno' : <>Zbývá <Money value={settings.monthlyTarget - s.earnedMonth} /></>}
          </div>
        </div>
      )}

      {/* Graf 12 měsíců */}
      <div className="biz-card">
        <div className="biz-card-head">
          <span>Posledních 12 měsíců</span>
          <span className="biz-legend"><i className="in" />příjmy <i className="out" />výdaje</span>
        </div>
        <div className="biz-chart-sel">
          <b>{bar.name}</b> <Money value={bar.income} /> <span className="biz-muted">· výdaje <Money value={bar.expense} /></span>
        </div>
        <div className="biz-chart" role="list">
          {s.months.map((m, i) => (
            <button
              key={m.key}
              role="listitem"
              className={`biz-bar${i === sel ? ' active' : ''}`}
              onClick={() => setSel(i)}
              aria-label={`${m.label}: příjmy ${Math.round(m.income)} Kč, výdaje ${Math.round(m.expense)} Kč`}
            >
              <span className="biz-bar-cols">
                <span className="in" style={{ height: `${(m.income / max) * 100}%` }} />
                <span className="out" style={{ height: `${(m.expense / max) * 100}%` }} />
              </span>
              <span className="biz-bar-label">{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Doplňková čísla */}
      <div className="biz-card biz-facts">
        <div><span>Letos vyděláno</span><b><Money value={s.earnedYear} /></b></div>
        <div><span>Průměrná zakázka</span><b><Money value={s.avgJob} /></b></div>
        <div><span>Rozjednáno</span><b><Money value={s.pipeline} /></b></div>
        <div><span>Výdaje tento měsíc</span><b><Money value={s.expensesMonth} /></b></div>
      </div>

      {/* Nejlepší klienti */}
      {s.topClients.length > 0 && (
        <div className="biz-card">
          <div className="biz-card-head"><span>Nejlepší klienti za rok</span></div>
          {s.topClients.map((c, i) => (
            <div key={c.client} className="biz-client">
              <span className="biz-rank">{i + 1}</span>
              <span className="biz-client-name">{c.client}</span>
              <span className="biz-muted biz-small">{c.count}×</span>
              <b><Money value={c.total} /></b>
            </div>
          ))}
        </div>
      )}

      {/* Cíle spoření */}
      {goals.length > 0 && (
        <button className="biz-card biz-goal-mini" onClick={onOpenGoals}>
          {goals.slice(0, 2).map(({ goal, progress }) => (
            <div key={goal.id} className="biz-goal-mini-row">
              <Ring pct={progress.pct} size={48} />
              <div>
                <b>{goal.name}</b>
                <span className="biz-muted biz-small">
                  <Money value={progress.saved} /> z <Money value={goal.target} />
                  {progress.eta && !progress.done && <> · cca {etaFmt.format(progress.eta)}</>}
                </span>
              </div>
            </div>
          ))}
        </button>
      )}
    </div>
  )
}
