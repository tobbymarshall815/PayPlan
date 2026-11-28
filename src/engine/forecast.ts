import type { AppData, BalanceAnchor, Card, Goal, ISODate, Payment } from '../domain/types'
import { addDays, addMonths, addYears, diffDays, endOfMonth, maxDate } from './dates'
import type { Occurrence } from './occurrences'
import { buildOccurrences, isDone, isInstallment, seriesEnd } from './occurrences'

export const HORIZON_YEARS = 5

/** End-of-day balances for each day from `start`. */
export interface Series {
  start: ISODate
  values: number[]
}

export function idx(s: Series, d: ISODate): number {
  return Math.max(0, Math.min(s.values.length - 1, diffDays(s.start, d)))
}

export function balanceOn(s: Series, d: ISODate): number {
  if (d < s.start) return s.values[0] ?? 0
  return s.values[idx(s, d)]
}

export function buildSeries(anchor: BalanceAnchor, occs: Occurrence[], until: ISODate): Series {
  const n = diffDays(anchor.date, until) + 1
  const deltas = new Array<number>(n).fill(0)
  for (const o of occs) {
    if (!o.affectsBalance) continue
    const i = diffDays(anchor.date, o.bankDate)
    if (i >= 0 && i < n) deltas[i] += o.delta
  }
  const values = new Array<number>(n)
  let bal = anchor.amount
  for (let i = 0; i < n; i++) {
    bal += deltas[i]
    values[i] = bal
  }
  return { start: anchor.date, values }
}

export function minOver(s: Series, from: ISODate, to: ISODate): { value: number; date: ISODate } {
  const a = idx(s, from)
  const b = idx(s, to)
  let best = a
  for (let i = a + 1; i <= b; i++) if (s.values[i] < s.values[best]) best = i
  return { value: s.values[best], date: addDays(s.start, best) }
}

function firstBelow(s: Series, from: ISODate, threshold: number): ISODate | null {
  for (let i = idx(s, from); i < s.values.length; i++) if (s.values[i] < threshold) return addDays(s.start, i)
  return null
}

/** suffixMin[i] = min(values[i..end]) */
function suffixMin(values: number[]): number[] {
  const out = new Array<number>(values.length)
  let m = Infinity
  for (let i = values.length - 1; i >= 0; i--) {
    m = Math.min(m, values[i])
    out[i] = m
  }
  return out
}

// ---------- Goals ----------

export interface GoalResult {
  goal: Goal
  /** Earliest date it's affordable (undated goals), or the planned date. null = not within horizon */
  eta: ISODate | null
  /** 0..1 */
  progress: number
  /** Free cash available toward this goal today */
  available: number
  /** For dated goals: does the plan stay above the buffer? */
  feasible: boolean
}

export function planGoals(
  s: Series,
  goals: Goal[],
  from: ISODate,
  buffer: number,
): GoalResult[] {
  const values = [...s.values]
  const fromIdx = idx(s, from)
  const results: GoalResult[] = []
  const active = goals.filter((g) => g.status === 'active')

  // Dated goals are already part of the series as expenses.
  const sm0 = suffixMin(values)
  for (const g of active.filter((g) => g.plannedDate)) {
    const d = maxDate(g.plannedDate!, from)
    const freeAfter = sm0[idx(s, d)] - buffer
    results.push({
      goal: g,
      eta: g.plannedDate!,
      progress: 1,
      available: g.cost,
      feasible: freeAfter >= 0,
    })
  }

  const undated = active.filter((g) => !g.plannedDate).sort((a, b) => a.priority - b.priority)
  for (const g of undated) {
    const sm = suffixMin(values)
    const freeNow = sm[fromIdx] - buffer
    let etaIdx = -1
    for (let i = fromIdx; i < values.length; i++) {
      if (sm[i] - buffer >= g.cost) {
        etaIdx = i
        break
      }
    }
    results.push({
      goal: g,
      eta: etaIdx >= 0 ? addDays(s.start, etaIdx) : null,
      progress: g.cost > 0 ? Math.max(0, Math.min(1, freeNow / g.cost)) : 1,
      available: Math.max(0, freeNow),
      feasible: etaIdx >= 0,
    })
    if (etaIdx >= 0) for (let i = etaIdx; i < values.length; i++) values[i] -= g.cost
  }
  return results
}

// ---------- Cards ----------

export interface CardStatus {
  card: Card
  used: number
  available: number | null
  /** Upcoming limit changes on billing days: available after that bill */
  timeline: { date: ISODate; used: number; available: number | null }[]
  /** Date when all installments on this card are billed, null if none */
  installmentsFreeOn: ISODate | null
  /** Next bill: date and amount */
  nextBill: { date: ISODate; amount: number } | null
}

export function cardUsed(cardId: string, occs: Occurrence[], d: ISODate): number {
  let used = 0
  for (const o of occs) {
    if (o.cardId !== cardId || o.limitFrom == null) continue
    if (o.limitFrom <= d && d < o.bankDate) used += o.amount
  }
  return used
}

export function cardStatus(card: Card, occs: Occurrence[], from: ISODate, months = 12): CardStatus {
  const mine = occs.filter((o) => o.cardId === card.id && o.status !== 'skipped')
  const limit = card.type === 'credit' ? (card.creditLimit ?? null) : null
  const used = limit != null ? cardUsed(card.id, mine, from) : 0

  const billDates = [...new Set(mine.filter((o) => o.bankDate > from).map((o) => o.bankDate))].sort()
  const until = addMonths(from, months)
  const timeline = billDates
    .filter((d) => d <= until)
    .map((d) => {
      const u = limit != null ? cardUsed(card.id, mine, d) : 0
      return { date: d, used: u, available: limit != null ? limit - u : null }
    })

  const inst = mine.filter((o) => isInstallment(o.payment))
  const installmentsFreeOn = inst.length ? inst.reduce((m, o) => maxDate(m, o.bankDate), inst[0].bankDate) : null

  let nextBill: CardStatus['nextBill'] = null
  if (card.type === 'credit' && billDates.length) {
    const d = billDates[0]
    nextBill = { date: d, amount: mine.filter((o) => o.bankDate === d).reduce((s, o) => s + o.amount, 0) }
  }

  return {
    card,
    used,
    available: limit != null ? limit - used : null,
    timeline,
    installmentsFreeOn: installmentsFreeOn && installmentsFreeOn > from ? installmentsFreeOn : null,
    nextBill,
  }
}

// ---------- Installments ----------

export interface InstallmentStatus {
  payment: Payment
  done: number
  total: number
  progress: number
  remaining: number
  endDate: ISODate
}

export function installmentStatus(p: Payment, occs: Occurrence[]): InstallmentStatus {
  const mine = occs.filter((o) => o.payment.id === p.id)
  const done = mine.filter(isDone).length
  const total = p.repeat!.count!
  const remaining = mine.filter((o) => !isDone(o)).reduce((s, o) => s + o.amount, 0)
  return { payment: p, done, total, progress: done / total, remaining, endDate: seriesEnd(p)! }
}

/** Active = still has something to do (future or unchecked occurrences). */
export function isPaymentActive(p: Payment, occs: Occurrence[], today: ISODate): boolean {
  const end = seriesEnd(p)
  if (end == null || end >= today) return true
  return occs.some((o) => o.payment.id === p.id && (o.status === 'pending' || o.status === 'overdue'))
}

// ---------- Full analysis ----------

export interface Analysis {
  today: ISODate
  horizon: ISODate
  anchor: BalanceAnchor
  occurrences: Occurrence[]
  series: Series
  /** Balance at end of today */
  balanceToday: number
  lowest: { value: number; date: ISODate }
  firstBelowZero: ISODate | null
  firstBelowBuffer: ISODate | null
  safeToSpend: { amount: number; until: ISODate; lowestOn: ISODate }
  /** Free cash today across the whole horizon */
  freeCash: number
  goals: GoalResult[]
  cards: CardStatus[]
  installments: InstallmentStatus[]
}

export function goalAsPayment(g: Goal): Payment {
  return {
    id: `goal:${g.id}`,
    name: g.name,
    kind: 'expense',
    tags: ['goal'],
    estimated: true,
    planned: true,
    startDate: g.plannedDate!,
    repeat: null,
    amounts: [{ from: g.plannedDate!, amount: g.cost }],
    createdAt: 0,
  }
}

export function currentAnchor(anchors: BalanceAnchor[], today: ISODate): BalanceAnchor {
  if (!anchors.length) return { id: 'none', amount: 0, date: today, setAt: 0 }
  return anchors.reduce((a, b) => (b.date > a.date || (b.date === a.date && b.setAt > a.setAt) ? b : a))
}

export function analyze(data: AppData, today: ISODate): Analysis {
  const anchor = currentAnchor(data.anchors, today)
  const horizon = addYears(today, HORIZON_YEARS)
  const datedGoals = data.goals.filter((g) => g.status === 'active' && g.plannedDate)

  const occurrences = buildOccurrences({
    payments: [...data.payments, ...datedGoals.map(goalAsPayment)],
    marks: new Map(data.marks.map((m) => [m.id, m])),
    cards: new Map(data.cards.map((c) => [c.id, c])),
    anchor,
    today,
    until: horizon,
  })

  const series = buildSeries(anchor, occurrences, horizon)
  const buffer = data.settings.safetyBuffer
  const from = maxDate(today, anchor.date)

  const safeUntil = endOfMonth(addMonths(today, data.settings.safeWindowMonths))
  const safeMin = minOver(series, from, safeUntil)
  const lowest = minOver(series, from, horizon)

  return {
    today,
    horizon,
    anchor,
    occurrences,
    series,
    balanceToday: balanceOn(series, today),
    lowest,
    firstBelowZero: firstBelow(series, from, 0),
    firstBelowBuffer: buffer > 0 ? firstBelow(series, from, buffer) : null,
    safeToSpend: { amount: safeMin.value - buffer, until: safeUntil, lowestOn: safeMin.date },
    freeCash: lowest.value - buffer,
    goals: planGoals(series, data.goals, from, buffer),
    cards: data.cards.filter((c) => !c.archived).map((c) => cardStatus(c, occurrences, today)),
    installments: data.payments
      .filter((p) => isInstallment(p) && isPaymentActive(p, occurrences, today))
      .map((p) => installmentStatus(p, occurrences)),
  }
}
