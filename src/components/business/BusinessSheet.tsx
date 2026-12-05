import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Job, Expense, Goal, JobStatus, ExpenseCategory } from '../../types'
import { JOB_STATUSES, EXPENSE_CATEGORIES } from '../../types'
import { parseJobInput, parseExpenseInput, findAmount, JOB_STATUS_LABEL, EXPENSE_CATEGORY_LABEL, formatCZK } from '../../lib/money'
import { toDateInput, fromDateInput } from './shared'
import { useSheetKeyboard } from '../../hooks/useSheetKeyboard'

export type SheetKind = 'job' | 'expense' | 'goal' | 'deposit'

export type JobDraft = Omit<Job, 'id' | 'createdAt' | 'updatedAt'>
export type ExpenseDraft = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>
export type GoalDraft = Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>

interface Props {
  open: boolean
  kind: SheetKind
  job?: Job | null
  expense?: Expense | null
  goal?: Goal | null
  onClose: () => void
  onSaveJob: (draft: JobDraft, existing: Job | null) => void
  onDeleteJob: (job: Job) => void
  onSaveExpense: (draft: ExpenseDraft, existing: Expense | null) => void
  onDeleteExpense: (e: Expense) => void
  onSaveGoal: (draft: GoalDraft, existing: Goal | null) => void
  onDeleteGoal: (g: Goal) => void
  onDeposit: (goal: Goal, amount: number, note: string) => void
}

/** „25 000“ / „25k“ v poli částky → číslo */
const readAmount = (s: string) => findAmount(s)?.amount ?? NaN
const showAmount = (n: number | null | undefined) => (n ? String(n) : '')

const TITLES: Record<SheetKind, [string, string]> = {
  job: ['Nová zakázka', 'Upravit zakázku'],
  expense: ['Nový výdaj', 'Upravit výdaj'],
  goal: ['Nový cíl spoření', 'Upravit cíl'],
  deposit: ['Vložit na cíl', 'Vložit na cíl'],
}

export function BusinessSheet(p: Props) {
  const { open, kind, onClose } = p
  const editing = (kind === 'job' && p.job) || (kind === 'expense' && p.expense) || (kind === 'goal' && p.goal) || null
  const quickRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  useSheetKeyboard(open)

  const [quick, setQuick] = useState('')
  const [title, setTitle] = useState('')
  const [client, setClient] = useState('')
  const [amount, setAmount] = useState('')
  const [status, setStatus] = useState<JobStatus>('agreed')
  const [date, setDate] = useState('')
  const [due, setDue] = useState('')
  const [note, setNote] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('other')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [filled, setFilled] = useState(0) // zvýší se po naplnění formuláře

  // Po otevření zamknout výšku panelu: delší poznámka pak roluje uvnitř (.sheet-body)
  // a horní okraj panelu ani seznam pod ním se neposunou. Strop dává max-height v CSS.
  useLayoutEffect(() => {
    const el = panelRef.current
    if (!el) return
    el.style.height = ''
    if (open) el.style.height = `${el.offsetHeight}px`
  }, [open, filled])

  // Naplnit formulář při otevření
  useEffect(() => {
    if (!open) return
    setQuick('')
    setConfirmDelete(false)
    const today = toDateInput(Date.now())
    if (kind === 'job') {
      const j = p.job
      setTitle(j?.title ?? ''); setClient(j?.client ?? ''); setAmount(showAmount(j?.amount))
      setStatus(j?.status ?? 'agreed'); setDate(toDateInput(j?.date) || today); setDue(toDateInput(j?.dueAt)); setNote(j?.note ?? '')
    } else if (kind === 'expense') {
      const e = p.expense
      setTitle(e?.title ?? ''); setAmount(showAmount(e?.amount)); setCategory(e?.category ?? 'other'); setDate(toDateInput(e?.date) || today)
    } else if (kind === 'goal') {
      const g = p.goal
      setTitle(g?.name ?? ''); setAmount(showAmount(g?.target)); setDue(toDateInput(g?.deadline))
    } else {
      setAmount(''); setNote('')
    }
    setFilled((n) => n + 1)
    // Rychlé zadání má fokus jen u nového záznamu
    const t = setTimeout(() => (editing || kind === 'deposit' || kind === 'goal' ? null : quickRef.current?.focus()), 300)
    return () => clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind, p.job, p.expense, p.goal])

  // Rychlé zadání česky → vyplní pole pod ním
  const onQuick = (v: string) => {
    setQuick(v)
    if (kind === 'job') {
      const r = parseJobInput(v)
      setTitle(r.title); setClient(r.client); setAmount(showAmount(r.amount)); setDue(toDateInput(r.dueAt))
    } else if (kind === 'expense') {
      const r = parseExpenseInput(v)
      setTitle(r.title); setAmount(showAmount(r.amount)); setCategory(r.category); setDate(toDateInput(r.date))
    }
  }

  const value = readAmount(amount)
  const valid = Number.isFinite(value) && value > 0 && (kind === 'deposit' || title.trim().length > 0 || (kind === 'job' && client.trim().length > 0))

  const submit = () => {
    if (!valid) return
    const now = Date.now()
    if (kind === 'job') {
      const prev = p.job ?? null
      const paidAt = status === 'paid' ? prev?.paidAt ?? now : null
      p.onSaveJob({
        title: title.trim(), client: client.trim(), amount: value, status,
        date: fromDateInput(date) ?? now, dueAt: fromDateInput(due), paidAt, note: note.trim(),
      }, prev)
    } else if (kind === 'expense') {
      p.onSaveExpense({ title: title.trim(), amount: value, category, date: fromDateInput(date) ?? now }, p.expense ?? null)
    } else if (kind === 'goal') {
      p.onSaveGoal({ name: title.trim(), target: value, deadline: fromDateInput(due), deposits: p.goal?.deposits ?? [] }, p.goal ?? null)
    } else if (p.goal) {
      p.onDeposit(p.goal, value, note.trim())
    }
    onClose()
  }

  const remove = () => {
    if (!confirmDelete) { setConfirmDelete(true); return }
    if (kind === 'job' && p.job) p.onDeleteJob(p.job)
    if (kind === 'expense' && p.expense) p.onDeleteExpense(p.expense)
    if (kind === 'goal' && p.goal) p.onDeleteGoal(p.goal)
    onClose()
  }

  const onEnter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); submit() } }

  return (
    <div ref={panelRef} className={`add-task-panel biz-sheet${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label={TITLES[kind][editing ? 1 : 0]} aria-hidden={!open}>
      <div className="panel-handle" />
      <h2 className="biz-sheet-title">
        {kind === 'deposit' && p.goal ? `Vložit na ${p.goal.name}` : TITLES[kind][editing ? 1 : 0]}
      </h2>

      {!editing && (kind === 'job' || kind === 'expense') && (
        <>
          <input
            ref={quickRef}
            className="add-task-input"
            value={quick}
            onChange={(e) => onQuick(e.target.value)}
            onKeyDown={onEnter}
            placeholder={kind === 'job' ? 'web pro Nováka 25 000 Kč splatnost za 14 dní' : 'benzín 1 200 včera'}
            aria-label="Rychlé zadání"
            enterKeyHint="done"
          />
          <p className="biz-hint">Napiš to jednou větou, pole níže se vyplní sama.</p>
        </>
      )}

      <div className="sheet-body biz-form">
        {kind === 'job' && (
          <>
            <label><span>Klient</span><input className="biz-input" value={client} onChange={(e) => setClient(e.target.value)} placeholder="Novák s.r.o." /></label>
            <label><span>Co</span><input className="biz-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Web, logo, focení…" /></label>
          </>
        )}
        {(kind === 'expense' || kind === 'goal') && (
          <label>
            <span>{kind === 'goal' ? 'Název' : 'Za co'}</span>
            <input className="biz-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'goal' ? 'Auto' : 'Figma'} />
          </label>
        )}

        <label>
          <span>{kind === 'goal' ? 'Cílová částka' : 'Částka'}</span>
          <div className="biz-amount">
            <input
              className="biz-input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onKeyDown={onEnter}
              inputMode="decimal"
              placeholder={kind === 'goal' ? '300 000' : '0'}
            />
            <em>Kč{kind === 'job' ? ' bez DPH' : ''}</em>
          </div>
          {Number.isFinite(value) && value >= 1000 && <small className="biz-hint">{formatCZK(value)}</small>}
        </label>

        {kind === 'job' && (
          <>
            <div className="biz-field">
              <span>Stav</span>
              <div className="biz-chips">
                {JOB_STATUSES.map((s) => (
                  <button key={s} type="button" className={`duration-chip${status === s ? ' active' : ''}`} onClick={() => setStatus(s)}>
                    {JOB_STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            <div className="biz-two">
              <label><span>Datum</span><input type="date" className="biz-input" value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <label><span>Splatnost</span><input type="date" className="biz-input" value={due} onChange={(e) => setDue(e.target.value)} /></label>
            </div>
            {due && status !== 'paid' && <p className="biz-hint">Ve splatnosti ti v úkolech připomenu, ať zkontroluješ platbu.</p>}
            <label><span>Poznámka</span><GrowingNote value={note} onChange={setNote} placeholder="Číslo faktury, kontakt…" /></label>
          </>
        )}

        {kind === 'expense' && (
          <>
            <div className="biz-field">
              <span>Kategorie</span>
              <div className="biz-chips">
                {EXPENSE_CATEGORIES.map((c) => (
                  <button key={c} type="button" className={`duration-chip${category === c ? ' active' : ''}`} onClick={() => setCategory(c)}>
                    {EXPENSE_CATEGORY_LABEL[c]}
                  </button>
                ))}
              </div>
            </div>
            <label><span>Datum</span><input type="date" className="biz-input" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          </>
        )}

        {kind === 'goal' && (
          <label><span>Termín (nepovinné)</span><input type="date" className="biz-input" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        )}

        {kind === 'deposit' && (
          <label><span>Poznámka (nepovinné)</span><input className="biz-input" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={onEnter} placeholder="Výplata za listopad" /></label>
        )}
      </div>

      <div className="add-task-actions biz-actions">
        {editing ? (
          <button className={`biz-delete${confirmDelete ? ' confirm' : ''}`} onClick={remove}>
            {confirmDelete ? 'Opravdu smazat?' : 'Smazat'}
          </button>
        ) : (
          <button className="add-task-cancel" onClick={onClose}>Zrušit</button>
        )}
        <button className="add-task-submit" disabled={!valid} onClick={submit}>
          {editing ? 'Uložit' : kind === 'deposit' ? 'Vložit' : 'Přidat'}
        </button>
      </div>
    </div>
  )
}

/**
 * Víceřádková poznámka, která roste podle textu – ale jen uvnitř panelu:
 * hlavička i tlačítka panelu stojí, roluje se obsah (.sheet-body), seznam pod panelem se nehýbe.
 */
function GrowingNote({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      className="biz-input biz-note"
      rows={2}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  )
}
