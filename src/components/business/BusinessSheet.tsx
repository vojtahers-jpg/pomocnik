import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Job, Expense, Goal, JobStatus, ExpenseCategory, JobFavorite } from '../../types'
import { JOB_STATUSES, EXPENSE_CATEGORIES } from '../../types'
import { parseJobInput, parseExpenseInput, findAmount, JOB_STATUS_LABEL, EXPENSE_CATEGORY_LABEL, formatCZK } from '../../lib/money'
import { toDateInput, fromDateInput } from './shared'
import { useSheetKeyboard, useLockedSheetHeight } from '../../hooks/useSheetKeyboard'
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss'
import { IconReceipt } from '../Icons'
import type { ParsedInvoice } from '../../lib/invoice'

export type SheetKind = 'job' | 'expense' | 'goal' | 'deposit'

export type JobDraft = Omit<Job, 'id' | 'createdAt' | 'updatedAt'>
export type ExpenseDraft = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>
export type GoalDraft = Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>
export type FavoriteDraft = Omit<JobFavorite, 'id' | 'createdAt' | 'updatedAt'>

interface Props {
  open: boolean
  kind: SheetKind
  job?: Job | null
  expense?: Expense | null
  goal?: Goal | null
  onClose: () => void
  onSaveJob: (draft: JobDraft, existing: Job | null) => void
  onDeleteJob: (job: Job) => void
  favorites: JobFavorite[]
  onSaveFavorite: (f: FavoriteDraft) => void
  onDeleteFavorite: (f: JobFavorite) => void
  onSaveExpense: (draft: ExpenseDraft, existing: Expense | null) => void
  onDeleteExpense: (e: Expense) => void
  onSaveGoal: (draft: GoalDraft, existing: Goal | null) => void
  onDeleteGoal: (g: Goal) => void
  onDeposit: (goal: Goal, amount: number, note: string) => void
}

/** „25 000“ / „25k“ v poli částky → číslo */
const readAmount = (s: string) => findAmount(s)?.amount ?? NaN
const showAmount = (n: number | null | undefined) => (n ? String(n) : '')

/** Klíč oblíbené zakázky: stejný klient + stejná práce = stejná oblíbená */
const favKey = (client: string, title: string) => `${client.trim().toLowerCase()}|${title.trim().toLowerCase()}`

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
  const [invoice, setInvoice] = useState<{ state: 'idle' | 'reading' | 'done' | 'error'; msg: string }>({ state: 'idle', msg: '' })
  const fileRef = useRef<HTMLInputElement>(null)
  const [favOn, setFavOn] = useState(false)       // hvězdička ve formuláři
  const [favUsed, setFavUsed] = useState<string | null>(null) // id oblíbené, ze které je formulář vyplněný
  const [favRemove, setFavRemove] = useState<string | null>(null) // čip čekající na potvrzení odebrání

  useLockedSheetHeight(panelRef, open, filled)
  useSwipeDismiss(panelRef, { open, dir: 'down', onClose })

  // Naplnit formulář při otevření
  useEffect(() => {
    if (!open) return
    setQuick('')
    setConfirmDelete(false)
    setInvoice({ state: 'idle', msg: '' })
    setFavUsed(null)
    setFavRemove(null)
    setFavOn(!!(kind === 'job' && p.job && p.favorites.some((f) => favKey(f.client, f.title) === favKey(p.job!.client, p.job!.title))))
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

  // Zakázka z faktury: PDF se přečte v telefonu (pdf.js), nic se neodesílá
  const onInvoice = async (file: File | undefined) => {
    if (!file) return
    setInvoice({ state: 'reading', msg: 'Čtu fakturu…' })
    try {
      const { readPdfItems, parseInvoice } = await import('../../lib/invoice')
      const items = await readPdfItems(file)
      if (items.length < 5) {
        setInvoice({ state: 'error', msg: 'V PDF není text (asi sken nebo fotka). Zkus PDF přímo z fakturačního programu.' })
        return
      }
      applyInvoice(parseInvoice(items))
    } catch (e) {
      console.error('Faktura:', e)
      setInvoice({ state: 'error', msg: 'Tohle PDF se nepodařilo přečíst.' })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const applyInvoice = (inv: ParsedInvoice) => {
    const found: string[] = []
    const missing: string[] = []
    if (inv.client) { setClient(inv.client); found.push('klient') } else missing.push('klient')
    if (inv.title) setTitle(inv.title)
    else if (inv.number) setTitle(`Faktura ${inv.number}`)
    if (inv.amount) { setAmount(String(inv.amount)); found.push('částka') } else missing.push('částka')
    if (inv.issuedAt) setDate(toDateInput(inv.issuedAt))
    if (inv.dueAt) { setDue(toDateInput(inv.dueAt)); found.push('splatnost') } else missing.push('splatnost')
    if (inv.number) found.push('číslo faktury')
    setStatus('invoiced')
    setNote([
      inv.number && `Faktura ${inv.number}`,
      inv.clientIco && `IČO ${inv.clientIco}`,
      inv.vatIncluded && 'částka vč. DPH',
      inv.total && inv.amount && inv.total !== inv.amount && `s DPH ${formatCZK(inv.total)}`,
    ].filter(Boolean).join(' · '))
    if (found.length === 0) {
      setInvoice({ state: 'error', msg: 'Na faktuře jsem nic nepoznal. Vyplň prosím údaje ručně.' })
      return
    }
    const list = found.join(', ')
    setInvoice({
      state: 'done',
      msg: `Z faktury: ${list}.${missing.length ? ` Nenašel jsem: ${missing.join(', ')}.` : ''} Zkontroluj a ulož.`,
    })
    navigator.vibrate?.(10)
  }

  // Oblíbené (opakované) zakázky
  const matchFav = p.favorites.find((f) => favKey(f.client, f.title) === favKey(client, title))
  const useFavorite = (f: JobFavorite) => {
    setQuick('')
    setClient(f.client); setTitle(f.title); setAmount(showAmount(f.amount)); setNote(f.note ?? '')
    setStatus('agreed'); setDate(toDateInput(Date.now())); setDue('')
    setFavUsed(f.id); setFavOn(true); setFavRemove(null)
    navigator.vibrate?.(8)
  }
  const removeFavorite = (f: JobFavorite) => {
    if (favRemove !== f.id) { setFavRemove(f.id); return }
    p.onDeleteFavorite(f)
    setFavRemove(null)
    if (favUsed === f.id) { setFavUsed(null); setFavOn(false) }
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
      // Hvězdička: uložit jako oblíbenou / odebrat z oblíbených
      if (favOn && !matchFav) p.onSaveFavorite({ client: client.trim(), title: title.trim(), amount: value, ...(note.trim() ? { note: note.trim() } : {}) })
      if (!favOn && matchFav) p.onDeleteFavorite(matchFav)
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

      {!editing && kind === 'job' && p.favorites.length > 0 && (
        <div className="biz-favs" aria-label="Oblíbené zakázky">
          {p.favorites.map((f) => (
            <span key={f.id} className={`biz-fav${favUsed === f.id ? ' active' : ''}${favRemove === f.id ? ' confirm' : ''}`}>
              <button type="button" className="biz-fav-use" onClick={() => useFavorite(f)}>
                <span className="biz-fav-star">★</span>
                <span className="biz-fav-text">
                  <b>{f.title || f.client}</b>
                  <small>{[f.title ? f.client : '', formatCZK(f.amount)].filter(Boolean).join(' · ')}</small>
                </span>
              </button>
              <button
                type="button"
                className="biz-fav-remove"
                onClick={() => removeFavorite(f)}
                aria-label={favRemove === f.id ? 'Opravdu odebrat z oblíbených' : 'Odebrat z oblíbených'}
              >
                {favRemove === f.id ? 'Odebrat?' : '×'}
              </button>
            </span>
          ))}
        </div>
      )}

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
          {kind === 'job' && (
            <div className="biz-invoice">
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                hidden
                onChange={(e) => onInvoice(e.target.files?.[0])}
              />
              <button
                type="button"
                className={`biz-invoice-btn${invoice.state === 'reading' ? ' busy' : ''}`}
                onClick={() => fileRef.current?.click()}
                disabled={invoice.state === 'reading'}
              >
                <IconReceipt size={18} />
                {invoice.state === 'reading' ? 'Čtu fakturu…' : 'Načíst z faktury (PDF)'}
              </button>
              {invoice.msg && invoice.state !== 'reading' && (
                <p key={invoice.msg} className={`biz-invoice-msg ${invoice.state}`} role="status">{invoice.msg}</p>
              )}
            </div>
          )}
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
            <button
              type="button"
              className={`biz-fav-toggle${favOn ? ' on' : ''}`}
              onClick={() => setFavOn((v) => !v)}
              aria-pressed={favOn}
            >
              <span key={String(favOn)} className="biz-fav-toggle-star">{favOn ? '★' : '☆'}</span>
              {favOn ? (matchFav ? 'V oblíbených' : 'Uložit do oblíbených') : 'Přidat do oblíbených'}
              <small>pro opakované zakázky</small>
            </button>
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
