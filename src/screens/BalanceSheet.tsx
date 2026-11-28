import { useEffect, useState } from 'react'
import { setBalance } from '../db/actions'
import type { ISODate } from '../domain/types'
import { addDays, formatDate } from '../engine/dates'
import type { Analysis } from '../engine/forecast'
import { balanceOn } from '../engine/forecast'
import { money } from '../ui/format'
import { DateInput, Btn, Field, inputCls, Money, parseAmount, Sheet } from '../ui/kit'
import { useStore } from '../ui/store'

/** What the app thinks the balance is on `date` right now: yesterday's close + today's checked items. */
function projectedNow(a: Analysis, date: ISODate): number {
  const prev = date > a.series.start ? balanceOn(a.series, addDays(date, -1)) : a.anchor.amount
  if (date < a.series.start) return prev
  const todays = a.occurrences
    .filter((o) => o.affectsBalance && o.bankDate === date && o.status === 'paid')
    .reduce((s, o) => s + o.delta, 0)
  return date === a.series.start ? a.anchor.amount + todays : prev + todays
}

export function BalanceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { analysis, data, today } = useStore()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)

  useEffect(() => {
    if (open) {
      setAmount('')
      setDate(today)
    }
  }, [open, today])

  const hasHistory = data.anchors.length > 0
  const projected = projectedNow(analysis, date)
  const parsed = parseAmount(amount)
  const diff = parsed != null ? parsed - projected : 0
  const history = [...data.anchors]
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.setAt - a.setAt))
    .slice(0, 6)

  async function save() {
    if (parsed == null) return
    await setBalance(parsed, date, hasHistory ? projected : undefined)
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Update balance">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Enter what your bank account shows. Everything dated before this date counts as done; items you've
          checked today are already included.
        </p>
        <Field label="Balance (₪)">
          <input className={inputCls} inputMode="decimal" autoFocus placeholder={String(Math.round(projected))} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="As of">
          <DateInput max={today} value={date} onChange={setDate} />
        </Field>
        {hasHistory && (
          <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">App expected</span>
              <Money value={projected} />
            </div>
            {parsed != null && (
              <div className="mt-1 flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Untracked difference</span>
                <Money value={diff} signed />
              </div>
            )}
          </div>
        )}
        <Btn variant="primary" disabled={parsed == null} onClick={save}>
          Save balance
        </Btn>
        {history.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-500 dark:text-slate-400">History</h3>
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {history.map((a) => (
                <li key={a.id} className="flex justify-between py-2">
                  <span>{formatDate(a.date)}</span>
                  <span className="flex gap-3">
                    {a.projectedAmount != null && a.amount !== a.projectedAmount && (
                      <span className="text-slate-500">{money(a.amount - a.projectedAmount, { signed: true })}</span>
                    )}
                    <Money value={a.amount} className="font-medium" />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  )
}
