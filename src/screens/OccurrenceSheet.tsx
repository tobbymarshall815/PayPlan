import { useEffect, useState } from 'react'
import { clearMark, markPaid, markSkipped } from '../db/actions'
import { formatDate, minDate } from '../engine/dates'
import type { Occurrence } from '../engine/occurrences'
import { money } from '../ui/format'
import { DateInput, Btn, Field, inputCls, parseAmount, Sheet } from '../ui/kit'
import { useStore } from '../ui/store'

const STATUS_LABEL: Record<Occurrence['status'], string> = {
  paid: 'Paid',
  skipped: 'Skipped',
  assumed: 'Before balance date (counted as done)',
  overdue: 'Overdue, not checked',
  pending: 'Planned',
}

/** Default paid date when checking: due date if it already passed, else today (paying early). */
export const defaultPaidDate = (o: Occurrence, today: string) => minDate(o.dueDate, today)

export function quickToggle(o: Occurrence, today: string) {
  if (o.status === 'paid') return clearMark(o.payment.id, o.dueDate)
  return markPaid(o.payment.id, o.dueDate, defaultPaidDate(o, today))
}

export function OccurrenceSheet({ occ, onClose }: { occ: Occurrence | null; onClose: () => void }) {
  const { today, data } = useStore()
  const [amount, setAmount] = useState('')
  const [paidDate, setPaidDate] = useState(today)

  useEffect(() => {
    if (!occ) return
    setAmount(String(occ.amount))
    setPaidDate(occ.mark?.paidDate ?? defaultPaidDate(occ, today))
  }, [occ, today])

  if (!occ) return null
  const isGoal = occ.payment.id.startsWith('goal:')
  const card = data.cards.find((c) => c.id === occ.cardId)
  const parsed = parseAmount(amount)
  const close = () => onClose()

  async function pay() {
    if (!occ || parsed == null) return
    await markPaid(occ.payment.id, occ.dueDate, paidDate, parsed !== occ.plannedAmount ? parsed : undefined)
    close()
  }

  return (
    <Sheet open onClose={close} title={occ.payment.name}>
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-slate-500 dark:text-slate-400">Due</dt>
          <dd className="text-right">{formatDate(occ.dueDate)}</dd>
          <dt className="text-slate-500 dark:text-slate-400">Planned</dt>
          <dd className="text-right">
            {money(occ.plannedAmount)}
            {occ.payment.estimated && ' (approx.)'}
          </dd>
          {occ.total != null && occ.total > 1 && (
            <>
              <dt className="text-slate-500 dark:text-slate-400">Payment</dt>
              <dd className="text-right">
                {occ.index} of {occ.total}
              </dd>
            </>
          )}
          {card && (
            <>
              <dt className="text-slate-500 dark:text-slate-400">Card</dt>
              <dd className="text-right">
                {card.name} ••{card.last4}
                {occ.bankDate !== occ.spendDate && `, billed ${formatDate(occ.bankDate)}`}
              </dd>
            </>
          )}
          <dt className="text-slate-500 dark:text-slate-400">Status</dt>
          <dd className="text-right">{STATUS_LABEL[occ.status]}</dd>
        </dl>

        {isGoal ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">This is a goal with a planned date. Manage it in Goals.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Actual amount">
                <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Field label="Paid on">
                <DateInput value={paidDate} onChange={setPaidDate} />
              </Field>
            </div>
            <Btn variant="primary" disabled={parsed == null} onClick={pay}>
              {occ.status === 'paid' ? 'Update payment' : 'Mark as paid'}
            </Btn>
            <div className="flex gap-2">
              {occ.mark ? (
                <Btn
                  className="flex-1"
                  onClick={async () => {
                    await clearMark(occ.payment.id, occ.dueDate)
                    close()
                  }}
                >
                  Undo ({occ.status === 'paid' ? 'not paid' : 'not skipped'})
                </Btn>
              ) : (
                <Btn
                  className="flex-1"
                  onClick={async () => {
                    await markSkipped(occ.payment.id, occ.dueDate)
                    close()
                  }}
                >
                  Skip this one
                </Btn>
              )}
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
