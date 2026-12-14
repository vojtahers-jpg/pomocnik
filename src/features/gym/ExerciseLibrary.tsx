import { useMemo, useState } from 'react'
import { EmptyState } from '../../components/business/shared'
import { IconChevronRight } from '../../components/Icons'
import { EXERCISE_TYPES, EXERCISE_TYPE_LABEL, type Exercise, type ExerciseType } from './types'

interface Props {
  exercises: Exercise[]
  onOpen: (e: Exercise) => void
  /** Pravý sloupec řádku (např. poslední výkon) */
  side?: (e: Exercise) => React.ReactNode
}

/** Hledání + filtr podle typu, cviky seskupené podle typu. Sdílí knihovna i výběr cviku do rutiny. */
export function ExerciseBrowser({ exercises, onOpen, side }: Props) {
  const [q, setQ] = useState('')
  const [type, setType] = useState<ExerciseType | 'all'>('all')

  const groups = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('cs')
    const list = exercises.filter((e) =>
      (type === 'all' || e.type === type) &&
      (!needle || e.name.toLocaleLowerCase('cs').includes(needle) || e.muscle.toLocaleLowerCase('cs').includes(needle)))
    return EXERCISE_TYPES
      .map((t) => ({ type: t, items: list.filter((e) => e.type === t).sort((a, b) => a.name.localeCompare(b.name, 'cs')) }))
      .filter((g) => g.items.length > 0)
  }, [exercises, q, type])

  return (
    <>
      <input
        className="biz-input gym-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Hledat cvik nebo partii"
        aria-label="Hledat cvik"
      />
      <div className="gym-type-chips" data-no-swipe>
        {(['all', ...EXERCISE_TYPES] as const).map((t) => (
          <button key={t} type="button" className={`duration-chip${type === t ? ' active' : ''}`} onClick={() => setType(t)}>
            {t === 'all' ? 'Vše' : EXERCISE_TYPE_LABEL[t]}
          </button>
        ))}
      </div>
      {groups.length === 0 && <EmptyState title="Nic nenalezeno" text="Zkus jiný název, nebo si přidej vlastní cvik přes +." />}
      {groups.map((g) => (
        <section key={g.type} className="gym-group">
          <h3 className="gym-group-title">{EXERCISE_TYPE_LABEL[g.type]}</h3>
          <div className="biz-list">
            {g.items.map((e) => (
              <div key={e.id} role="button" tabIndex={0} className="biz-row gym-ex-row" onClick={() => onOpen(e)} onKeyDown={(ev) => { if (ev.key === 'Enter') onOpen(e) }}>
                <span className="biz-row-main">
                  <span className="biz-row-title">{e.name}</span>
                  <span className="biz-row-meta">{e.muscle}{e.custom ? ' · vlastní' : ''}</span>
                </span>
                {side?.(e)}
                <span className="gym-row-chevron"><IconChevronRight /></span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

export function ExerciseLibrary(props: Props) {
  return (
    <div className="biz-scroll">
      <div className="biz-title-row"><h2 className="biz-title">Cviky</h2></div>
      <ExerciseBrowser {...props} />
    </div>
  )
}
