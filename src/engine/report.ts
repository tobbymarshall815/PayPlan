import type { BalanceAnchor, ISODate } from '../domain/types'
import { monthKey } from './dates'
import type { Occurrence } from './occurrences'

export interface MonthReport {
  month: string // YYYY-MM
  plannedExpense: number
  actualExpense: number
  plannedIncome: number
  actualIncome: number
  /** Paid, but with a different amount than planned */
  changed: Occurrence[]
  skipped: Occurrence[]
  /** Unplanned spends logged in this month */
  unplanned: Occurrence[]
  /** Not done yet */
  open: Occurrence[]
  /** Sum of (entered - projected) for balance corrections in this month. Negative = money went somewhere untracked */
  untracked: number
}

const doneAmount = (o: Occurrence) => (o.status === 'paid' || o.status === 'assumed' ? o.amount : 0)

/** `month` is any date inside the month. */
export function monthReport(occs: Occurrence[], anchors: BalanceAnchor[], month: ISODate): MonthReport {
  const key = monthKey(month)
  const r: MonthReport = {
    month: key,
    plannedExpense: 0,
    actualExpense: 0,
    plannedIncome: 0,
    actualIncome: 0,
    changed: [],
    skipped: [],
    unplanned: [],
    open: [],
    untracked: 0,
  }

  for (const o of occs) {
    if (monthKey(o.dueDate) !== key) continue
    const income = o.payment.kind === 'income'
    if (o.payment.planned) {
      if (income) r.plannedIncome += o.plannedAmount
      else r.plannedExpense += o.plannedAmount
    } else if (o.status !== 'skipped') {
      r.unplanned.push(o)
    }
    if (income) r.actualIncome += doneAmount(o)
    else r.actualExpense += doneAmount(o)

    if (o.status === 'skipped') r.skipped.push(o)
    else if (o.status === 'pending' || o.status === 'overdue') r.open.push(o)
    else if (o.status === 'paid' && o.amount !== o.plannedAmount) r.changed.push(o)
  }

  for (const a of anchors) {
    if (monthKey(a.date) === key && a.projectedAmount != null) r.untracked += a.amount - a.projectedAmount
  }
  return r
}
