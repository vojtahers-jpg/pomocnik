import type { Expense, ExpenseCategory } from '../../types'
import { EXPENSE_CATEGORIES } from '../../types'
import { EXPENSE_CATEGORY_LABEL } from '../../lib/money'
import { Money, shortDate, monthYearFmt, EmptyState } from './shared'

interface Props {
  expenses: Expense[]
  onEdit: (e: Expense) => void
}

export function ExpensesList({ expenses, onEdit }: Props) {
  if (expenses.length === 0) {
    return (
      <div className="biz-scroll">
        <EmptyState title="Zatím žádné výdaje" text="Klepni na + a napiš třeba „Figma 380“ nebo „benzín 1 200 včera“." />
      </div>
    )
  }

  // Rozpad aktuálního měsíce podle kategorií
  const now = new Date()
  const thisMonth = expenses.filter((e) => {
    const d = new Date(e.date)
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })
  const monthTotal = thisMonth.reduce((s, e) => s + e.amount, 0)
  const byCat = EXPENSE_CATEGORIES
    .map((c) => ({ c, total: thisMonth.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0) }))
    .filter((x) => x.total > 0)

  // Seskupení po měsících
  const groups = new Map<string, Expense[]>()
  for (const e of expenses) {
    const d = new Date(e.date)
    const key = `${d.getFullYear()}-${d.getMonth()}`
    groups.set(key, [...(groups.get(key) ?? []), e])
  }

  return (
    <div className="biz-scroll">
      {monthTotal > 0 && (
        <div className="biz-card">
          <div className="biz-card-head">
            <span>Tento měsíc</span>
            <b><Money value={monthTotal} /></b>
          </div>
          <div className="biz-split" aria-hidden="true">
            {byCat.map(({ c, total }) => (
              <span key={c} className={`cat-${c}`} style={{ flex: total }} />
            ))}
          </div>
          <div className="biz-split-legend">
            {byCat.map(({ c, total }) => (
              <span key={c}><i className={`cat-${c}`} />{EXPENSE_CATEGORY_LABEL[c as ExpenseCategory]} <Money value={total} /></span>
            ))}
          </div>
        </div>
      )}

      {[...groups.entries()].map(([key, items]) => (
        <section key={key} className="biz-group">
          <div className="biz-group-head">
            <span>{monthYearFmt.format(new Date(items[0].date))}</span>
            <span className="biz-muted"><Money value={items.reduce((s, e) => s + e.amount, 0)} /></span>
          </div>
          <div className="biz-list">
            {items.map((e) => (
              <div key={e.id} className="biz-row" onClick={() => onEdit(e)} role="button" tabIndex={0}>
                <i className={`biz-dot cat-${e.category}`} aria-hidden="true" />
                <div className="biz-row-main">
                  <span className="biz-row-title">{e.title || 'Výdaj'}</span>
                  <span className="biz-row-meta">{EXPENSE_CATEGORY_LABEL[e.category]} · {shortDate(e.date)}</span>
                </div>
                <div className="biz-row-side">
                  <b>−<Money value={e.amount} /></b>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
