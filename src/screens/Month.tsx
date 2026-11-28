import { useMemo, useState } from 'react'
import type { ISODate } from '../domain/types'
import { addDays, addMonths, daysInMonth, endOfMonth, formatDate, formatMonth, monthKey, parts, startOfMonth, weekday } from '../engine/dates'
import { balanceOn } from '../engine/forecast'
import type { Occurrence } from '../engine/occurrences'
import { money } from '../ui/format'
import { IconCard, IconLeft, IconPlus, IconRight } from '../ui/icons'
import { Btn, cx, Empty, IconBtn, Money, Page, Panel } from '../ui/kit'
import { useStore } from '../ui/store'
import { OccurrenceSheet } from './OccurrenceSheet'
import { OccurrenceRow } from './PaymentDetail'
import { PaymentForm } from './PaymentForm'
import { ReportSheet } from './ReportSheet'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

interface CardBill {
  key: string
  date: ISODate
  name: string
  last4: string
  amount: number
}

export function Month() {
  const { analysis: a, data, today } = useStore()
  const [month, setMonth] = useState(startOfMonth(today))
  const [selected, setSelected] = useState(today)
  const [occ, setOcc] = useState<Occurrence | null>(null)
  const [adding, setAdding] = useState(false)
  const [report, setReport] = useState<string | null>(null)

  const key = monthKey(month)
  const inMonth = useMemo(() => a.occurrences.filter((o) => monthKey(o.dueDate) === key), [a, key])
  const byDay = useMemo(() => {
    const m = new Map<ISODate, Occurrence[]>()
    for (const o of inMonth) m.set(o.dueDate, [...(m.get(o.dueDate) ?? []), o])
    return m
  }, [inMonth])

  const bills = useMemo(() => {
    const m = new Map<string, CardBill>()
    for (const o of a.occurrences) {
      if (!o.cardId || o.bankDate === o.spendDate || monthKey(o.bankDate) !== key || !o.affectsBalance) continue
      const card = data.cards.find((c) => c.id === o.cardId)!
      const k = `${o.cardId}:${o.bankDate}`
      const b = m.get(k) ?? { key: k, date: o.bankDate, name: card.name, last4: card.last4, amount: 0 }
      b.amount += o.amount
      m.set(k, b)
    }
    return [...m.values()]
  }, [a, key, data.cards])

  const income = inMonth.filter((o) => o.payment.kind === 'income' && o.status !== 'skipped').reduce((s, o) => s + o.amount, 0)
  const expense = inMonth.filter((o) => o.payment.kind === 'expense' && o.status !== 'skipped').reduce((s, o) => s + o.amount, 0)
  const monthEnd = endOfMonth(month)
  const endBalance = monthEnd >= a.series.start ? balanceOn(a.series, monthEnd) : null

  const [y, m] = parts(month)
  const lead = weekday(month)
  const cells: (ISODate | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth(y, m) }, (_, i) => addDays(month, i)),
  ]

  const go = (n: number) => {
    const next = addMonths(month, n)
    setMonth(next)
    setSelected(monthKey(today) === monthKey(next) ? today : next)
  }

  const dayItems = byDay.get(selected) ?? []
  const dayBills = bills.filter((b) => b.date === selected)
  const dayBalance = selected >= a.series.start ? balanceOn(a.series, selected) : null

  return (
    <Page
      title="Month"
      action={
        <IconBtn label="Add payment" onClick={() => setAdding(true)}>
          <IconPlus />
        </IconBtn>
      }
    >
      <Panel>
        <div className="mb-3 flex items-center justify-between">
          <IconBtn label="Previous month" onClick={() => go(-1)}>
            <IconLeft />
          </IconBtn>
          <button
            type="button"
            className="text-base font-semibold"
            onClick={() => {
              setMonth(startOfMonth(today))
              setSelected(today)
            }}
          >
            {formatMonth(month)}
          </button>
          <IconBtn label="Next month" onClick={() => go(1)}>
            <IconRight />
          </IconBtn>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-400">
          {WEEKDAYS.map((d, i) => (
            <div key={i} className="pb-1">
              {d}
            </div>
          ))}
          {cells.map((d, i) => {
            if (!d) return <div key={i} />
            const items = (byDay.get(d) ?? []).filter((o) => o.status !== 'skipped')
            const hasIncome = items.some((o) => o.payment.kind === 'income')
            const expenses = items.filter((o) => o.payment.kind === 'expense')
            const overdue = items.some((o) => o.status === 'overdue')
            const open = items.some((o) => o.status === 'pending' || o.status === 'overdue')
            const hasBill = bills.some((b) => b.date === d)
            const isSel = d === selected
            return (
              <button
                key={d}
                type="button"
                onClick={() => setSelected(d)}
                aria-label={formatDate(d)}
                aria-pressed={isSel}
                className={cx(
                  'flex aspect-square flex-col items-center justify-center rounded-xl text-sm transition',
                  isSel ? 'bg-teal-700 text-white dark:bg-teal-600' : 'hover:bg-slate-100 dark:hover:bg-slate-800',
                  !isSel && d === today && 'ring-2 ring-teal-600 ring-inset',
                  !isSel && d < today && 'text-slate-400',
                  !isSel && d >= today && 'text-slate-800 dark:text-slate-100',
                )}
              >
                <span className="font-medium">{parts(d)[2]}</span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {hasIncome && <span className={cx('h-1.5 w-1.5 rounded-full', isSel ? 'bg-white' : 'bg-teal-500')} />}
                  {expenses.length > 0 && (
                    <span
                      className={cx(
                        'h-1.5 w-1.5 rounded-full',
                        isSel ? 'bg-white/80' : overdue ? 'bg-amber-500' : open ? 'bg-slate-500 dark:bg-slate-300' : 'bg-slate-300 dark:bg-slate-600',
                      )}
                    />
                  )}
                  {hasBill && <span className={cx('h-1.5 w-1.5 rounded-sm', isSel ? 'bg-white/80' : 'bg-indigo-400')} />}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-sm dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Income</div>
            <div className="font-semibold text-teal-700 dark:text-teal-400">{money(income)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Expenses</div>
            <div className="font-semibold">{money(expense)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">End of month</div>
            <div className="font-semibold">{endBalance != null ? <Money value={endBalance} /> : '—'}</div>
          </div>
        </div>
      </Panel>

      <Panel
        title={formatDate(selected) + (selected === today ? ' · today' : '')}
        action={dayBalance != null && <span className="text-sm text-slate-500 dark:text-slate-400">end of day <Money value={dayBalance} className="font-medium text-slate-900 dark:text-slate-100" /></span>}
      >
        {dayItems.length === 0 && dayBills.length === 0 ? (
          <Empty>Nothing planned for this day.</Empty>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {dayItems.map((o) => (
              <OccurrenceRow key={o.key} o={o} onOpen={setOcc} />
            ))}
            {dayBills.map((b) => (
              <li key={b.key} className="flex items-center gap-3 py-2.5">
                <span className="flex h-7 w-7 items-center justify-center text-indigo-500">
                  <IconCard width={20} height={20} />
                </span>
                <div className="flex-1">
                  <div className="font-medium">{b.name} bill</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">from your bank account</div>
                </div>
                <span className="tabular-nums">−{money(b.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        <Btn variant="ghost" small className="mt-2" onClick={() => setAdding(true)}>
          <IconPlus width={16} height={16} /> Add on this day
        </Btn>
      </Panel>

      <Btn onClick={() => setReport(month)}>Report for {formatMonth(month)}</Btn>

      <OccurrenceSheet occ={occ} onClose={() => setOcc(null)} />
      <PaymentForm open={adding} defaultDate={selected} onClose={() => setAdding(false)} />
      <ReportSheet month={report} onClose={() => setReport(null)} />
    </Page>
  )
}
