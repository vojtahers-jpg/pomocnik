import type { Job, JobStatus } from '../../types'
import { JOB_STATUS_LABEL } from '../../lib/money'
import { Money, shortDate, EmptyState } from './shared'

interface Props {
  jobs: Job[]
  onEdit: (job: Job) => void
  onAdvance: (job: Job) => void
}

const GROUPS: { status: JobStatus; title: string }[] = [
  { status: 'invoiced', title: 'Čeká na platbu' },
  { status: 'inProgress', title: 'Rozpracováno' },
  { status: 'agreed', title: 'Domluveno' },
  { status: 'paid', title: 'Zaplaceno' },
]

const NEXT_LABEL: Record<JobStatus, string> = {
  agreed: 'Začít',
  inProgress: 'Vyfakturovat',
  invoiced: 'Zaplaceno',
  paid: '',
}

export function JobsList({ jobs, onEdit, onAdvance }: Props) {
  if (jobs.length === 0) {
    return (
      <div className="biz-scroll">
        <EmptyState
          title="Zatím žádné zakázky"
          text="Klepni na + a napiš třeba „web pro Nováka 25 000 Kč splatnost za 14 dní“."
        />
      </div>
    )
  }

  const now = Date.now()

  return (
    <div className="biz-scroll">
      {GROUPS.map(({ status, title }) => {
        let items = jobs.filter((j) => j.status === status)
        if (status === 'invoiced') items = [...items].sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity))
        if (status === 'paid') items = items.slice(0, 30)
        if (items.length === 0) return null
        const total = items.reduce((s, j) => s + j.amount, 0)
        return (
          <section key={status} className="biz-group">
            <div className="biz-group-head">
              <span>{title}</span>
              {status !== 'paid' && <span className="biz-muted"><Money value={total} /></span>}
            </div>
            <div className="biz-list">
              {items.map((j) => {
                const overdue = status === 'invoiced' && j.dueAt != null && j.dueAt < now
                return (
                  <div key={j.id} className="biz-row" onClick={() => onEdit(j)} role="button" tabIndex={0}>
                    <div className="biz-row-main">
                      <span className="biz-row-title">{j.title || 'Bez názvu'}</span>
                      <span className="biz-row-meta">
                        {j.client && <>{j.client} · </>}
                        {status === 'invoiced' && j.dueAt
                          ? <span className={overdue ? 'biz-overdue' : ''}>splatnost {shortDate(j.dueAt)}</span>
                          : status === 'paid' && j.paidAt
                            ? <>zaplaceno {shortDate(j.paidAt)}</>
                            : shortDate(j.date)}
                      </span>
                    </div>
                    <div className="biz-row-side">
                      <b><Money value={j.amount} /></b>
                      {status !== 'paid' ? (
                        <button
                          className={`biz-chip biz-chip-${status}`}
                          onClick={(e) => { e.stopPropagation(); onAdvance(j) }}
                          aria-label={`${JOB_STATUS_LABEL[status]} – posunout na další stav`}
                        >
                          {NEXT_LABEL[status]} →
                        </button>
                      ) : (
                        <span className="biz-chip biz-chip-paid">✓ {JOB_STATUS_LABEL.paid}</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
