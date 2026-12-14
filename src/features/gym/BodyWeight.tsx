import { useEffect, useRef, useState } from 'react'
import { useSheetKeyboard, useLockedSheetHeight } from '../../hooks/useSheetKeyboard'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { IconPlus, IconTrash } from '../../components/Icons'
import { LineChart } from './Chart'
import { Stepper } from './Stepper'
import type { BodyWeight } from './types'

export const WEEKDAY_NAMES = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota']
const WEEKDAY_ACC = ['neděli', 'pondělí', 'úterý', 'středu', 'čtvrtek', 'pátek', 'sobotu']

const kg = (v: number) => `${v.toLocaleString('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`
const dayFmt = new Intl.DateTimeFormat('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric' })
const dueFmt = new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', hour: '2-digit', minute: '2-digit' })

interface CardProps {
  entries: BodyWeight[] // seřazené od nejstaršího
  weighDay: number | null
  weighTime: string
  nextDue: number | null
  onAdd: () => void
}

/** Karta „Tělesná váha“ v Přehledu: poslední hodnota, změna, graf a připomínka. */
export function BodyWeightCard({ entries, weighDay, weighTime, nextDue, onAdd }: CardProps) {
  const last = entries[entries.length - 1]
  const prev = entries[entries.length - 2]
  const first = entries[0]
  const delta = (a?: BodyWeight, b?: BodyWeight) => (a && b ? Math.round((a.weight - b.weight) * 10) / 10 : null)
  const sign = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${kg(Math.abs(d))}`
  const dPrev = delta(last, prev)
  const dAll = delta(last, first)
  const due = nextDue && nextDue - Date.now() < 36 * 3_600_000 // připomínka do 1,5 dne → zvýraznit

  return (
    <section className="biz-card gym-bw-card">
      <div className="biz-card-head">
        <span>Tělesná váha</span>
        <button type="button" className="gym-bw-add" onClick={onAdd} aria-label="Zapsat váhu"><IconPlus size={14} /> Zapsat</button>
      </div>
      {last ? (
        <>
          <div className="gym-bw-now">
            <b>{kg(last.weight)}</b>
            <span>{dayFmt.format(last.at)}</span>
          </div>
          <div className="gym-bw-deltas">
            {dPrev != null && <span>Od minula <b>{sign(dPrev)}</b></span>}
            {dAll != null && entries.length > 2 && <span>Od začátku <b>{sign(dAll)}</b></span>}
          </div>
          {entries.length > 1 && <LineChart points={entries.slice(-16).map((e) => ({ at: e.at, value: e.weight }))} format={kg} label="Vývoj" />}
        </>
      ) : (
        <p className="gym-bw-empty">Zapiš první vážení a uvidíš tu vývoj v čase.</p>
      )}
      <p className={`gym-bw-remind${due ? ' due' : ''}`}>
        {weighDay == null
          ? 'Týdenní připomínka je vypnutá – zapneš ji v Nastavení.'
          : nextDue
            ? `Další vážení: ${dueFmt.format(nextDue)}`
            : `Připomínka každou ${WEEKDAY_ACC[weighDay]} v ${weighTime}`}
      </p>
    </section>
  )
}

interface SheetProps {
  open: boolean
  entries: BodyWeight[]
  onClose: () => void
  onSave: (weight: number) => void
  onDelete: (id: string) => void
}

/** Zápis váhy: velké −/+ po 0,1 kg, předvyplněno posledním vážením. */
export function BodyWeightSheet({ open, entries, onClose, onSave, onDelete }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  useSheetKeyboard(open)
  useLockedSheetHeight(panelRef, open)
  useSwipeDismiss(panelRef, { open, dir: 'down', onClose })
  const [value, setValue] = useState(75)
  useEffect(() => {
    if (open) setValue(entries[entries.length - 1]?.weight ?? 75)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const recent = entries.slice(-5).reverse()

  return (
    <div ref={panelRef} className={`add-task-panel biz-sheet${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label="Zapsat váhu" aria-hidden={!open}>
      <div className="panel-handle" />
      <h2 className="biz-sheet-title">Zapsat váhu</h2>
      <div className="sheet-body biz-form">
        <div className="gym-bw-stepper">
          <Stepper value={value} onChange={setValue} min={30} max={250} step={0.1} label="Váha" unit="kg" size="lg"
            format={(v) => v.toLocaleString('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} />
          <div className="gym-bw-quick">
            {[-1, -0.5, 0.5, 1].map((d) => (
              <button key={d} type="button" className="duration-chip" onClick={() => setValue((v) => Math.round((v + d) * 10) / 10)}>
                {d > 0 ? '+' : '−'}{Math.abs(d).toLocaleString('cs-CZ')}
              </button>
            ))}
          </div>
        </div>
        {recent.length > 0 && (
          <div className="biz-field">
            <span>Poslední záznamy</span>
            <div className="biz-list">
              {recent.map((e) => (
                <div key={e.id} className="biz-row gym-bw-row">
                  <span className="biz-row-main"><span className="biz-row-title">{kg(e.weight)}</span><span className="biz-row-meta">{dayFmt.format(e.at)}</span></span>
                  <button type="button" className="gym-icon-btn danger" aria-label={`Smazat záznam ${kg(e.weight)}`} onClick={() => onDelete(e.id)}><IconTrash size={16} /></button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="add-task-actions biz-actions">
        <button className="add-task-cancel" onClick={onClose}>Zrušit</button>
        <button className="add-task-submit" onClick={() => { onSave(value); onClose() }}>Uložit</button>
      </div>
    </div>
  )
}
