import { useState } from 'react'
import { IconCheck } from '../../components/Icons'

/** Klíč dne „YYYY-MM-DD“ v místním čase */
export const dayKey = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const DAYS = 14
const wd = new Intl.DateTimeFormat('cs-CZ', { weekday: 'narrow' })
const full = new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', day: 'numeric', month: 'numeric' })

interface Props {
  calories: Record<string, boolean>
  goal: number | null
  onSet: (day: string, met: boolean | null) => void
}

/** Puntíky posledních 14 dní: zelená = kalorický cíl splněn, červená = nesplněn, šedá = nezapsáno. */
export function CalorieDots({ calories, goal, onSet }: Props) {
  const [backfill, setBackfill] = useState(false)
  const now = Date.now()
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(now)
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - (DAYS - 1 - i))
    return d.getTime()
  })
  const todayKey = dayKey(now)
  const today = calories[todayKey]
  // série splněných dní (dnešek se nepočítá, dokud není zapsaný)
  let streak = 0
  for (let i = days.length - 1; i >= 0; i--) {
    const v = calories[dayKey(days[i])]
    if (v === true) streak++
    else if (i === days.length - 1 && v === undefined) continue
    else break
  }
  const metCount = days.filter((t) => calories[dayKey(t)] === true).length
  const logged = days.filter((t) => calories[dayKey(t)] !== undefined).length
  // po doplnění zpětných dní odkaz zmizí; opravy pak klepnutím na puntík
  const pastLogged = days.slice(0, -1).some((t) => calories[dayKey(t)] !== undefined)

  // klepnutí: nezapsáno → splněno → nesplněno → nezapsáno
  const cycle = (k: string) => onSet(k, calories[k] === undefined ? true : calories[k] ? false : null)

  return (
    <section className="biz-card gym-cal">
      <div className="biz-card-head">
        <span>Kalorický cíl{goal ? ` · ${goal.toLocaleString('cs-CZ')} kcal` : ''}</span>
        {streak > 1 && <span className="gym-cal-streak">🔥 {streak} dní v řadě</span>}
      </div>

      <div className="gym-cal-dots" data-no-swipe>
        {days.map((t) => {
          const k = dayKey(t)
          const v = calories[k]
          const isToday = k === todayKey
          return (
            <button
              key={k}
              type="button"
              className={`gym-cal-dot${v === true ? ' met' : v === false ? ' miss' : ''}${isToday ? ' today' : ''}`}
              onClick={() => cycle(k)}
              aria-label={`${full.format(t)}: ${v === true ? 'splněno' : v === false ? 'nesplněno' : 'nezapsáno'}`}
            >
              <i />
              <small>{isToday ? 'Dnes' : wd.format(t)}</small>
            </button>
          )
        })}
      </div>

      {backfill && (
        <div className="gym-cal-backfill">
          <div className="gym-cal-bf-head">
            <span>Doplň předchozí dny</span>
            <button type="button" className="gym-cal-btn met" onClick={() => days.slice(0, -1).forEach((t) => { const k = dayKey(t); if (calories[k] === undefined) onSet(k, true) })}>
              Zbytek splněno
            </button>
          </div>
          {days.slice(0, -1).reverse().map((t) => {
            const k = dayKey(t)
            const v = calories[k]
            return (
              <div key={k} className="gym-cal-bf-row">
                <span>{full.format(t)}</span>
                <div className="gym-cal-seg" role="group" aria-label={full.format(t)}>
                  <button type="button" className={v === true ? 'on met' : ''} onClick={() => onSet(k, v === true ? null : true)} aria-label="Splněno">✓</button>
                  <button type="button" className={v === false ? 'on miss' : ''} onClick={() => onSet(k, v === false ? null : false)} aria-label="Nesplněno">✕</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="gym-cal-foot">
        {today === undefined ? (
          <>
            <span>Dnes:</span>
            <button type="button" className="gym-cal-btn met" onClick={() => onSet(todayKey, true)}><IconCheck size={14} /> Splněno</button>
            <button type="button" className="gym-cal-btn miss" onClick={() => onSet(todayKey, false)}>Nesplněno</button>
          </>
        ) : (
          <span className="gym-cal-sum">Splněno {metCount} z {logged} zapsaných dní</span>
        )}
      </div>
      {(backfill || !pastLogged) && (
        <button type="button" className="gym-cal-more" onClick={() => setBackfill((b) => !b)} aria-expanded={backfill}>
          {backfill ? 'Hotovo' : 'Doplnit zpětně předchozí dny'}
        </button>
      )}
    </section>
  )
}
