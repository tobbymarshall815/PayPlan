import type { ReactNode } from 'react'
import type { ISODate } from '../domain/types'
import { formatDate, formatMonth } from '../engine/dates'
import type { Occurrence } from '../engine/occurrences'
import { monthReport } from '../engine/report'
import { money } from '../ui/format'
import { cx, Money, Sheet } from '../ui/kit'
import { useStore } from '../ui/store'

function Row({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={cx('flex justify-between py-1.5', strong && 'font-semibold')}>
      <span className={strong ? '' : 'text-slate-600 dark:text-slate-300'}>{label}</span>
      <span>{value}</span>
    </div>
  )
}

function List({ title, items, render }: { title: string; items: Occurrence[]; render: (o: Occurrence) => ReactNode }) {
  if (!items.length) return null
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-slate-500 dark:text-slate-400">{title}</h3>
      <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {items.map((o) => (
          <li key={o.key} className="flex justify-between gap-3 py-2">
            <span>
              {o.payment.name} <span className="text-slate-400">· {formatDate(o.dueDate)}</span>
            </span>
            <span className="shrink-0">{render(o)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ReportSheet({ month, onClose }: { month: ISODate | null; onClose: () => void }) {
  const { analysis, data } = useStore()
  if (!month) return null
  const r = monthReport(analysis.occurrences, data.anchors, month)
  const openExpense = r.open.filter((o) => o.payment.kind === 'expense').reduce((s, o) => s + o.amount, 0)
  // Positive = spent less than planned.
  const saved = r.plannedExpense - r.actualExpense - openExpense

  return (
    <Sheet open onClose={onClose} title={`Report · ${formatMonth(month)}`}>
      <div className="flex flex-col gap-5 text-sm">
        <div
          className={cx(
            'rounded-2xl p-4',
            saved >= 0 ? 'bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-100' : 'bg-rose-50 text-rose-900 dark:bg-rose-950 dark:text-rose-100',
          )}
        >
          <div className="text-xs font-medium uppercase tracking-wide opacity-70">{saved >= 0 ? 'Under plan' : 'Over plan'}</div>
          <div className="text-2xl font-bold">{money(Math.abs(saved))}</div>
          <div className="opacity-80">
            Planned {money(r.plannedExpense)}, spent {money(r.actualExpense)}
            {openExpense > 0 && `, ${money(openExpense)} still open`}
          </div>
        </div>

        <div>
          <Row label="Planned expenses" value={money(r.plannedExpense)} />
          <Row label="Actual expenses" value={money(r.actualExpense)} />
          <Row label="Planned income" value={money(r.plannedIncome)} />
          <Row label="Actual income" value={money(r.actualIncome)} />
          {r.untracked !== 0 && (
            <Row
              label="Untracked (balance corrections)"
              value={<Money value={r.untracked} signed />}
            />
          )}
        </div>

        <List
          title="Paid a different amount"
          items={r.changed}
          render={(o) => (
            <>
              {money(o.amount)} <span className="text-slate-400">(planned {money(o.plannedAmount)})</span>
            </>
          )}
        />
        <List title="Unplanned spends" items={r.unplanned} render={(o) => money(o.amount)} />
        <List title="Skipped" items={r.skipped} render={(o) => <span className="text-slate-400">{money(o.plannedAmount)}</span>} />
        <List title="Still open" items={r.open} render={(o) => money(o.amount)} />
      </div>
    </Sheet>
  )
}
