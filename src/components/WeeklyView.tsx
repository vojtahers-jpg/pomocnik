import { useState } from 'react'
import type { WeeklyGoal } from '../types'
import { plural } from '../lib/cs'
import { weekKey, weekLabel, parseGoalInput, goalsForWeek, countFor, isDone, summarize, summarizePrev } from '../lib/weekly'

interface Props {
  goals: WeeklyGoal[]
  onAdd: (g: Pick<WeeklyGoal, 'text' | 'target' | 'repeat' | 'week'>) => void
  onSetCount: (goal: WeeklyGoal, week: string, count: number) => void
  onPatch: (id: string, p: Partial<WeeklyGoal>) => void
  onRemove: (id: string) => void
}

const CHECK = (
  <svg width="12" height="10" viewBox="0 0 10 8" fill="none">
    <path d="M1 4L3.5 6.5L9 1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/** Záložka „Týden“: cíle a úkoly bez času na tento týden, jen na odškrtnutí. */
export function WeeklyView({ goals, onAdd, onSetCount, onPatch, onRemove }: Props) {
  const week = weekKey()
  const [input, setInput] = useState('')
  const [repeat, setRepeat] = useState(true)
  const [menu, setMenu] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)

  const list = goalsForWeek(goals, week)
  const sum = summarize(goals, week)
  const prev = summarizePrev(goals, week)
  const pct = sum.total ? Math.round((sum.done / sum.total) * 100) : 0
  const allDone = sum.goals > 0 && sum.goalsDone === sum.goals
  const parsed = parseGoalInput(input)

  const add = () => {
    if (!parsed.text) return
    onAdd({ text: parsed.text, target: parsed.target, repeat, week })
    setInput('')
  }

  const bump = (g: WeeklyGoal, delta: number) => {
    const next = countFor(g, week) + delta
    if (next < 0 || next > g.target) return
    onSetCount(g, week, next)
    if (delta > 0) navigator.vibrate?.(next === g.target ? [10, 40, 10] : 8)
  }

  const repeating = list.filter((g) => g.repeat)
  const oneOff = list.filter((g) => !g.repeat)

  const row = (g: WeeklyGoal) => {
    const count = countFor(g, week)
    const done = isDone(g, week)
    const carried = !g.repeat && g.week < week
    const open = menu === g.id
    return (
      <div key={g.id} className={`weekly-row${done ? ' done' : ''}${open ? ' open' : ''}`}>
        <div className="weekly-main">
          {g.target === 1 ? (
            <button
              type="button"
              className={`weekly-check${done ? ' checked' : ''}`}
              onClick={() => bump(g, done ? -1 : 1)}
              aria-label={done ? 'Zrušit odškrtnutí' : 'Odškrtnout'}
              aria-pressed={done}
            >
              {CHECK}
            </button>
          ) : (
            <button
              type="button"
              className={`weekly-count${done ? ' checked' : ''}`}
              onClick={() => bump(g, done ? -1 : 1)}
              aria-label={done ? 'Ubrat jedno' : `Přidat (${count} z ${g.target})`}
            >
              {done ? CHECK : <><b key={count}>{count}</b><small>/{g.target}</small></>}
            </button>
          )}

          <div className="weekly-body" onClick={() => (g.target === 1 ? bump(g, done ? -1 : 1) : bump(g, 1))}>
            <div className="weekly-text">{g.text}</div>
            {g.target > 1 && (
              <div className="weekly-segments" aria-hidden="true">
                {Array.from({ length: g.target }, (_, i) => (
                  <span key={i} className={i < count ? 'on' : ''} />
                ))}
              </div>
            )}
            {(carried || g.target > 1) && (
              <div className="weekly-meta">
                {g.target > 1 && <span>{count} z {g.target}{done ? ' · splněno' : ''}</span>}
                {carried && <span className="weekly-carried">z minulého týdne</span>}
              </div>
            )}
          </div>

          {g.target > 1 && count > 0 && !done && (
            <button type="button" className="weekly-minus" onClick={() => bump(g, -1)} aria-label="Ubrat jedno">−</button>
          )}
          <button
            type="button"
            className="weekly-more"
            onClick={() => { setMenu(open ? null : g.id); setConfirmDel(null) }}
            aria-label="Možnosti"
            aria-expanded={open}
          >
            ⋯
          </button>
        </div>

        {open && (
          <div className="weekly-menu">
            <div className="weekly-stepper" aria-label="Kolikrát za týden">
              <span>Kolikrát</span>
              <button type="button" onClick={() => g.target > 1 && onPatch(g.id, { target: g.target - 1 })} disabled={g.target <= 1}>−</button>
              <b>{g.target}×</b>
              <button type="button" onClick={() => g.target < 20 && onPatch(g.id, { target: g.target + 1 })} disabled={g.target >= 20}>+</button>
            </div>
            <button
              type="button"
              className="weekly-menu-btn"
              onClick={() => onPatch(g.id, g.repeat ? { repeat: false, week } : { repeat: true })}
            >
              {g.repeat ? 'Jen tento týden' : '↻ Každý týden'}
            </button>
            <button
              type="button"
              className={`weekly-menu-btn danger${confirmDel === g.id ? ' confirm' : ''}`}
              onClick={() => {
                if (confirmDel !== g.id) { setConfirmDel(g.id); return }
                onRemove(g.id); setMenu(null); setConfirmDel(null)
              }}
            >
              {confirmDel === g.id ? 'Opravdu smazat?' : 'Smazat'}
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="task-list-scroll weekly">
      <section className={`weekly-summary${allDone ? ' all-done' : ''}`}>
        <div className="weekly-summary-head">
          <div>
            <h2>Tento týden</h2>
            <span>{weekLabel(week)}</span>
          </div>
          {sum.total > 0 && (
            <div className="weekly-summary-num">
              <b key={sum.done}>{sum.done}</b><small> / {sum.total}</small>
            </div>
          )}
        </div>
        <div className="weekly-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${pct}%` }} />
        </div>
        <p className="weekly-summary-note">
          {sum.goals === 0
            ? 'Zatím žádné cíle na tento týden.'
            : allDone
              ? 'Všechno na tento týden splněno!'
              : `${sum.goalsDone} z ${sum.goals} ${plural(sum.goals, 'cíle', 'cílů', 'cílů')} splněno`}
          {prev && prev.total > 0 && <span> · minulý týden {prev.done}/{prev.total}</span>}
        </p>
      </section>

      <form className="weekly-add" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Přidat, např. Cvičit 3× nebo Zavolat mámě"
          aria-label="Nový týdenní cíl"
          enterKeyHint="done"
        />
        <button type="submit" className="weekly-add-btn" disabled={!parsed.text} aria-label="Přidat">+</button>
      </form>
      <div className="weekly-add-opts">
        <div className="reminder-mode-toggle">
          <button type="button" className={`reminder-mode-btn${repeat ? ' active' : ''}`} onClick={() => setRepeat(true)}>↻ Každý týden</button>
          <button type="button" className={`reminder-mode-btn${!repeat ? ' active' : ''}`} onClick={() => setRepeat(false)}>Jen tento týden</button>
        </div>
        {input.trim() && parsed.text && (
          <span className="weekly-preview">{parsed.target > 1 ? `${parsed.target}× za týden` : 'jen odškrtnout'}</span>
        )}
      </div>

      {list.length === 0 && (
        <p className="weekly-empty">
          Úkoly bez času, jen na odškrtnutí. Napiš „Cvičit 3×“ a dostaneš pruh 1/3, 2/3, 3/3.
          Cíle „každý týden“ se v pondělí samy vynulují.
        </p>
      )}

      {repeating.length > 0 && (
        <section className="weekly-group">
          <div className="task-group-label">Každý týden</div>
          {repeating.map(row)}
        </section>
      )}
      {oneOff.length > 0 && (
        <section className="weekly-group">
          <div className="task-group-label">Jen tento týden</div>
          {oneOff.map(row)}
        </section>
      )}
    </div>
  )
}
