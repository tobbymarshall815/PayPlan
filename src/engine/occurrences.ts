import type { BalanceAnchor, Card, ISODate, OccurrenceMark, Payment } from '../domain/types'
import { markId } from '../domain/types'
import { addDays, addMonths, daysInMonth, fromParts, parts, startOfMonth } from './dates'

export type OccurrenceStatus =
  | 'paid' // checked by the user
  | 'skipped' // won't happen
  | 'assumed' // dated before the balance date: already reflected in the balance
  | 'overdue' // date passed, not checked: assumed to still happen (moved to today)
  | 'pending' // in the future

export interface Occurrence {
  key: string
  payment: Payment
  dueDate: ISODate
  /** 1-based position in the series */
  index: number
  /** Series length, null = endless */
  total: number | null
  plannedAmount: number
  /** Actual amount if paid with a different amount, else planned */
  amount: number
  /** Signed effect on the bank balance (+income / -expense) */
  delta: number
  status: OccurrenceStatus
  mark?: OccurrenceMark
  /** When the money is actually spent (paid date, or due date, or today if overdue) */
  spendDate: ISODate
  /** When it hits the bank account (credit card → next billing day) */
  bankDate: ISODate
  /** false if already included in the balance anchor, or skipped */
  affectsBalance: boolean
  cardId?: string
  /** Credit limit is taken from this date until bankDate (credit cards with a limit only) */
  limitFrom?: ISODate
}

export function sortedAmounts(p: Payment) {
  return [...p.amounts].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
}

export function amountAt(p: Payment, date: ISODate): number {
  const versions = sortedAmounts(p)
  let amount = versions[0]?.amount ?? 0
  for (const v of versions) if (v.from <= date) amount = v.amount
  return amount
}

/** Date of the i-th (0-based) occurrence, ignoring count/end limits. */
export function nthDate(p: Payment, i: number): ISODate {
  if (!p.repeat || i === 0) return p.startDate
  const { every, unit } = p.repeat
  if (unit === 'week') return addDays(p.startDate, 7 * every * i)
  if (unit === 'month') return addMonths(p.startDate, every * i)
  return addMonths(p.startDate, 12 * every * i)
}

export function dueDates(p: Payment, until: ISODate): { date: ISODate; index: number }[] {
  const out: { date: ISODate; index: number }[] = []
  const limit = p.repeat ? (p.repeat.count ?? Infinity) : 1
  for (let i = 0; i < limit; i++) {
    const d = nthDate(p, i)
    if (d > until) break
    if (p.endDate && d > p.endDate) break
    out.push({ date: d, index: i + 1 })
  }
  return out
}

/** Date of the last payment, or null if the series never ends. */
export function seriesEnd(p: Payment): ISODate | null {
  if (!p.repeat) return p.startDate
  if (p.repeat.count != null) {
    const last = nthDate(p, p.repeat.count - 1)
    return p.endDate && p.endDate < last ? p.endDate : last
  }
  return p.endDate ?? null
}

export const isInstallment = (p: Payment) => p.repeat != null && p.repeat.count != null && p.repeat.count > 1

/** First billing day strictly after `d`. */
export function nextBillDate(billingDay: number, d: ISODate): ISODate {
  const [y, m] = parts(d)
  const thisMonth = fromParts(y, m, Math.min(billingDay, daysInMonth(y, m)))
  if (thisMonth > d) return thisMonth
  const [ny, nm] = parts(addMonths(startOfMonth(d), 1))
  return fromParts(ny, nm, Math.min(billingDay, daysInMonth(ny, nm)))
}

export interface OccurrenceInput {
  payments: Payment[]
  marks: Map<string, OccurrenceMark>
  cards: Map<string, Card>
  anchor: BalanceAnchor
  today: ISODate
  until: ISODate
}

export function buildOccurrences(input: OccurrenceInput): Occurrence[] {
  const { payments, marks, cards, anchor, today, until } = input
  const out: Occurrence[] = []

  for (const p of payments) {
    const card = p.kind === 'expense' && p.cardId ? cards.get(p.cardId) : undefined
    const billingDay = card?.type === 'credit' ? card.billingDay : undefined
    const tracksLimit = card?.type === 'credit' && card.creditLimit != null
    const total = p.repeat ? p.repeat.count : 1

    for (const { date: due, index } of dueDates(p, until)) {
      const key = markId(p.id, due)
      const mark = marks.get(key)
      const plannedAmount = amountAt(p, due)

      let status: OccurrenceStatus
      let spendDate: ISODate
      if (mark?.status === 'skipped') {
        status = 'skipped'
        spendDate = due
      } else if (mark?.status === 'paid') {
        status = 'paid'
        spendDate = mark.paidDate ?? due
      } else if (due < anchor.date) {
        status = 'assumed'
        spendDate = due
      } else if (due < today) {
        status = 'overdue'
        spendDate = today
      } else {
        status = 'pending'
        spendDate = due
      }

      const amount = status === 'paid' && mark?.actualAmount != null ? mark.actualAmount : plannedAmount
      const bankDate = billingDay ? nextBillDate(billingDay, spendDate) : spendDate

      let affectsBalance: boolean
      if (status === 'skipped') affectsBalance = false
      else if (billingDay) affectsBalance = bankDate > anchor.date
      else if (status === 'assumed') affectsBalance = false
      else if (bankDate < anchor.date) affectsBalance = false
      else if (bankDate === anchor.date && status === 'paid') affectsBalance = (mark?.paidAt ?? 0) > anchor.setAt
      else affectsBalance = true

      let limitFrom: ISODate | undefined
      if (tracksLimit && status !== 'skipped') limitFrom = isInstallment(p) ? p.startDate : spendDate

      out.push({
        key,
        payment: p,
        dueDate: due,
        index,
        total,
        plannedAmount,
        amount,
        delta: p.kind === 'income' ? amount : -amount,
        status,
        mark,
        spendDate,
        bankDate,
        affectsBalance,
        cardId: card?.id,
        limitFrom,
      })
    }
  }

  out.sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0))
  return out
}

export const isDone = (o: Occurrence) => o.status === 'paid' || o.status === 'assumed' || o.status === 'skipped'
