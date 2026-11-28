import { describe, expect, it } from 'vitest'
import type { AppData, BalanceAnchor, Card, Goal, OccurrenceMark, Payment } from '../domain/types'
import { DEFAULT_SETTINGS, markId } from '../domain/types'
import { addMonths, diffDays } from './dates'
import { analyze, balanceOn, cardStatus } from './forecast'
import { amountAt, buildOccurrences, dueDates, nextBillDate, seriesEnd } from './occurrences'
import { monthReport } from './report'

const TODAY = '2026-11-28'

let n = 0
function pay(p: Partial<Payment> & { amount?: number }): Payment {
  const { amount = 100, ...rest } = p
  const startDate = rest.startDate ?? TODAY
  return {
    id: `p${++n}`,
    name: 'x',
    kind: 'expense',
    tags: [],
    estimated: false,
    planned: true,
    startDate,
    repeat: null,
    amounts: [{ from: startDate, amount }],
    createdAt: 0,
    ...rest,
  }
}

const anchor = (amount: number, date = TODAY, setAt = 1000): BalanceAnchor => ({ id: 'a', amount, date, setAt })

function data(over: Partial<AppData>): AppData {
  return {
    settings: DEFAULT_SETTINGS,
    anchors: [anchor(1000)],
    cards: [],
    payments: [],
    marks: [],
    goals: [],
    ...over,
  }
}

describe('dates', () => {
  it('clamps month ends without drift', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31')
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15')
    expect(diffDays('2026-12-30', '2027-01-02')).toBe(3)
  })
})

describe('recurrence', () => {
  it('monthly with count', () => {
    const p = pay({ startDate: '2026-10-31', repeat: { every: 1, unit: 'month', count: 4 } })
    expect(dueDates(p, '2030-01-01').map((d) => d.date)).toEqual([
      '2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31',
    ])
    expect(seriesEnd(p)).toBe('2027-01-31')
  })

  it('every 2 months, yearly, weekly, endless until horizon', () => {
    const bi = pay({ startDate: '2026-12-05', repeat: { every: 2, unit: 'month', count: null } })
    expect(dueDates(bi, '2027-06-01').map((d) => d.date)).toEqual(['2026-12-05', '2027-02-05', '2027-04-05'])
    const y = pay({ startDate: '2026-03-01', repeat: { every: 1, unit: 'year', count: null } })
    expect(dueDates(y, '2028-12-31')).toHaveLength(3)
    const w = pay({ startDate: '2026-12-01', repeat: { every: 1, unit: 'week', count: null } })
    expect(dueDates(w, '2026-12-31')).toHaveLength(5)
  })

  it('stopped series ends at endDate', () => {
    const p = pay({ startDate: '2026-12-01', repeat: { every: 1, unit: 'month', count: null }, endDate: '2027-02-15' })
    expect(dueDates(p, '2030-01-01')).toHaveLength(3)
  })

  it('amount history applies from a date onward', () => {
    const p = pay({
      startDate: '2026-12-01',
      repeat: { every: 1, unit: 'month', count: null },
      amounts: [
        { from: '2026-12-01', amount: 4000 },
        { from: '2027-03-01', amount: 4300 },
        { from: '2027-09-01', amount: 3900 },
      ],
    })
    expect(amountAt(p, '2027-02-01')).toBe(4000)
    expect(amountAt(p, '2027-03-01')).toBe(4300)
    expect(amountAt(p, '2028-01-01')).toBe(3900)
  })
})

describe('balance', () => {
  it('projects incomes and expenses forward', () => {
    const a = analyze(
      data({
        payments: [
          pay({ startDate: '2026-12-01', amount: 300, repeat: { every: 1, unit: 'month', count: null } }),
          pay({ kind: 'income', startDate: '2026-12-23', amount: 500, repeat: { every: 1, unit: 'month', count: null } }),
        ],
      }),
      TODAY,
    )
    expect(balanceOn(a.series, '2026-11-30')).toBe(1000)
    expect(balanceOn(a.series, '2026-12-01')).toBe(700)
    expect(balanceOn(a.series, '2026-12-23')).toBe(1200)
    expect(balanceOn(a.series, '2027-01-01')).toBe(900)
  })

  it('items before the balance date are assumed paid; overdue ones move to today', () => {
    const before = pay({ startDate: '2026-11-20', amount: 50 })
    const overdue = pay({ startDate: '2026-11-25', amount: 70 })
    const d = data({ anchors: [anchor(1000, '2026-11-22')], payments: [before, overdue] })
    const a = analyze(d, TODAY)
    const [o1, o2] = a.occurrences
    expect(o1.status).toBe('assumed')
    expect(o1.affectsBalance).toBe(false)
    expect(o2.status).toBe('overdue')
    expect(o2.bankDate).toBe(TODAY)
    expect(balanceOn(a.series, '2026-11-27')).toBe(1000)
    expect(a.balanceToday).toBe(930)
  })

  it('paying early moves the effect to the paid date with the actual amount', () => {
    const p = pay({ startDate: '2026-12-10', amount: 200 })
    const mark: OccurrenceMark = {
      id: markId(p.id, '2026-12-10'), paymentId: p.id, dueDate: '2026-12-10',
      status: 'paid', paidDate: '2026-11-30', paidAt: 5000, actualAmount: 180,
    }
    const a = analyze(data({ payments: [p], marks: [mark] }), TODAY)
    expect(balanceOn(a.series, '2026-11-29')).toBe(1000)
    expect(balanceOn(a.series, '2026-11-30')).toBe(820)
    expect(balanceOn(a.series, '2026-12-10')).toBe(820)
  })

  it('items checked on the balance date before entering the balance are already included', () => {
    const p1 = pay({ startDate: TODAY, amount: 100 })
    const p2 = pay({ startDate: TODAY, amount: 40 })
    const m = (p: Payment, paidAt: number): OccurrenceMark => ({
      id: markId(p.id, TODAY), paymentId: p.id, dueDate: TODAY, status: 'paid', paidDate: TODAY, paidAt,
    })
    const a = analyze(data({ anchors: [anchor(1000, TODAY, 1000)], payments: [p1, p2], marks: [m(p1, 500), m(p2, 2000)] }), TODAY)
    expect(a.balanceToday).toBe(960)
  })

  it('skipped items have no effect', () => {
    const p = pay({ startDate: '2026-12-10', amount: 200 })
    const mark: OccurrenceMark = { id: markId(p.id, '2026-12-10'), paymentId: p.id, dueDate: '2026-12-10', status: 'skipped' }
    const a = analyze(data({ payments: [p], marks: [mark] }), TODAY)
    expect(balanceOn(a.series, '2027-01-01')).toBe(1000)
  })

  it('finds rock bottom and safe-to-spend', () => {
    const a = analyze(
      data({
        settings: { ...DEFAULT_SETTINGS, safetyBuffer: 100 },
        payments: [
          pay({ startDate: '2026-12-05', amount: 1500 }),
          pay({ kind: 'income', startDate: '2026-12-23', amount: 2000 }),
          pay({ startDate: '2027-03-01', amount: 2000 }),
        ],
      }),
      TODAY,
    )
    expect(a.firstBelowZero).toBe('2026-12-05')
    expect(a.lowest).toEqual({ value: -500, date: '2026-12-05' })
    // window: through end of next month (Dec)
    expect(a.safeToSpend.amount).toBe(-600)
    expect(a.safeToSpend.until).toBe('2026-12-31')
  })
})

describe('credit cards', () => {
  const card: Card = { id: 'c1', name: 'Visa', last4: '1234', type: 'credit', creditLimit: 1000, billingDay: 10, archived: false }

  it('next bill date', () => {
    expect(nextBillDate(10, '2026-11-20')).toBe('2026-12-10')
    expect(nextBillDate(10, '2026-11-09')).toBe('2026-11-10')
    expect(nextBillDate(10, '2026-11-10')).toBe('2026-12-10')
    expect(nextBillDate(31, '2027-02-01')).toBe('2027-02-28')
  })

  it('card charges hit the bank on the billing day', () => {
    const p = pay({ startDate: '2026-11-29', amount: 300, cardId: 'c1' })
    const a = analyze(data({ cards: [card], payments: [p] }), TODAY)
    expect(balanceOn(a.series, '2026-12-09')).toBe(1000)
    expect(balanceOn(a.series, '2026-12-10')).toBe(700)
  })

  it('a purchase before the balance date still hits the bank if billed after it', () => {
    const p = pay({ startDate: '2026-11-20', amount: 300, cardId: 'c1' })
    const a = analyze(data({ cards: [card], payments: [p] }), TODAY)
    expect(a.occurrences[0].status).toBe('assumed')
    expect(balanceOn(a.series, '2026-12-10')).toBe(700)
  })

  it('installments hold the remaining amount and release one per bill', () => {
    // 5 x 100 starting Nov 1: Nov 1 billed Nov 10 → already gone; 4 remain
    const inst = pay({ startDate: '2026-11-01', amount: 100, cardId: 'c1', repeat: { every: 1, unit: 'month', count: 5 } })
    const phone = pay({ startDate: '2026-12-05', amount: 50, cardId: 'c1', repeat: { every: 1, unit: 'month', count: null } })
    const d = data({ cards: [card], payments: [inst, phone] })
    const a = analyze(d, TODAY)
    const st = cardStatus(card, a.occurrences, TODAY)
    expect(st.used).toBe(400)
    expect(st.available).toBe(600)
    // Dec 10: Dec installment billed (and the phone charge of Dec 5) → 300 left
    expect(st.timeline[0]).toEqual({ date: '2026-12-10', used: 300, available: 700 })
    expect(st.installmentsFreeOn).toBe('2027-03-10')
    const last = st.timeline.find((t) => t.date === '2027-03-10')!
    expect(last.used).toBe(0)
    expect(st.nextBill).toEqual({ date: '2026-12-10', amount: 150 })
  })

  it('debit card payments are immediate and have no limit', () => {
    const debit: Card = { id: 'd1', name: 'Debit', last4: '9999', type: 'debit', archived: false }
    const p = pay({ startDate: '2026-12-01', amount: 100, cardId: 'd1' })
    const occs = buildOccurrences({
      payments: [p], marks: new Map(), cards: new Map([[debit.id, debit]]),
      anchor: anchor(1000), today: TODAY, until: '2027-01-01',
    })
    expect(occs[0].bankDate).toBe('2026-12-01')
    expect(occs[0].limitFrom).toBeUndefined()
  })
})

describe('goals', () => {
  const salary = pay({ kind: 'income', startDate: '2026-12-23', amount: 1000, repeat: { every: 1, unit: 'month', count: null } })
  const goal = (g: Partial<Goal>): Goal => ({ id: `g${++n}`, name: 'g', cost: 0, priority: 0, status: 'active', ...g })

  it('ETA is the first date free cash covers the cost, considering later dips', () => {
    const bigLater = pay({ startDate: '2027-02-01', amount: 1500 })
    const pc = goal({ cost: 2000 })
    const a = analyze(data({ payments: [salary, bigLater], goals: [pc] }), TODAY)
    // balance: 1000 → 2000 (Dec 23) → 3000 (Jan 23) → 1500 (Feb 1) → 2500 (Feb 23) → 3500 (Mar 23)
    // free(D) = min from D onward; reaches 2000 on Feb 23
    const r = a.goals[0]
    expect(r.eta).toBe('2027-02-23')
    expect(r.progress).toBe(0.5)
  })

  it('reserves higher-priority goals first', () => {
    const g1 = goal({ cost: 1500, priority: 1 })
    const g2 = goal({ cost: 1000, priority: 2 })
    const a = analyze(data({ payments: [salary], goals: [g2, g1] }), TODAY)
    const r1 = a.goals.find((r) => r.goal.id === g1.id)!
    const r2 = a.goals.find((r) => r.goal.id === g2.id)!
    expect(r1.eta).toBe('2026-12-23') // 2000 available
    expect(r2.eta).toBe('2027-01-23') // 3000 - 1500 = 1500 ≥ 1000
  })

  it('dated goals are planned expenses', () => {
    const g = goal({ cost: 500, plannedDate: '2026-12-01' })
    const a = analyze(data({ goals: [g] }), TODAY)
    expect(balanceOn(a.series, '2026-12-01')).toBe(500)
    expect(a.goals[0].feasible).toBe(true)
  })
})

describe('month report', () => {
  it('planned vs actual', () => {
    const p1 = pay({ startDate: '2026-11-05', amount: 100 })
    const p2 = pay({ startDate: '2026-11-10', amount: 200 })
    const p3 = pay({ startDate: '2026-11-15', amount: 300 })
    const unplanned = pay({ startDate: '2026-11-12', amount: 80, planned: false })
    const marks: OccurrenceMark[] = [
      { id: markId(p1.id, '2026-11-05'), paymentId: p1.id, dueDate: '2026-11-05', status: 'paid', paidDate: '2026-11-05', actualAmount: 120 },
      { id: markId(p2.id, '2026-11-10'), paymentId: p2.id, dueDate: '2026-11-10', status: 'skipped' },
      { id: markId(unplanned.id, '2026-11-12'), paymentId: unplanned.id, dueDate: '2026-11-12', status: 'paid', paidDate: '2026-11-12' },
    ]
    const anchors: BalanceAnchor[] = [
      { id: 'a0', amount: 2000, date: '2026-11-01', setAt: 0 },
      { id: 'a1', amount: 1400, date: '2026-11-20', setAt: 1, projectedAmount: 1500 },
    ]
    const a = analyze(data({ anchors, payments: [p1, p2, p3, unplanned], marks }), TODAY)
    const r = monthReport(a.occurrences, anchors, '2026-11-01')
    expect(r.plannedExpense).toBe(600)
    // p1 120 (paid), p3 assumed 300 (before latest anchor), unplanned 80
    expect(r.actualExpense).toBe(500)
    expect(r.changed).toHaveLength(1)
    expect(r.skipped).toHaveLength(1)
    expect(r.unplanned).toHaveLength(1)
    expect(r.untracked).toBe(-100)
  })
})
