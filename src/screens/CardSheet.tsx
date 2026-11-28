import { useEffect, useMemo, useState } from 'react'
import type { ISODate } from '../domain/types'
import { addDays, formatDate } from '../engine/dates'
import { money } from '../ui/format'
import { cx, Empty, Money, Sheet } from '../ui/kit'
import { useStore } from '../ui/store'

/**
 * Card details: which payments make up each upcoming bill (credit),
 * or upcoming payments (debit).
 */
export function CardSheet({ cardId, onClose, onOpenPayment }: {
  cardId: string | null
  onClose: () => void
  onOpenPayment: (paymentId: string) => void
}) {
  const { analysis, today } = useStore()
  const status = analysis.cards.find((c) => c.card.id === cardId)
  const isCredit = status?.card.type === 'credit' && status.card.billingDay != null

  const mine = useMemo(
    () => analysis.occurrences.filter((o) => o.cardId === cardId && o.status !== 'skipped'),
    [analysis, cardId],
  )

  // Upcoming bill dates, with the free limit after each one.
  const bills = useMemo(() => {
    if (!isCredit) return []
    const dates = [...new Set(mine.filter((o) => o.bankDate >= today).map((o) => o.bankDate))].sort().slice(0, 12)
    return dates.map((date) => ({
      date,
      items: mine.filter((o) => o.bankDate === date),
      available: status?.timeline.find((t) => t.date === date)?.available ?? null,
    }))
  }, [mine, isCredit, today, status])

  const [selected, setSelected] = useState<ISODate | null>(null)
  useEffect(() => setSelected(null), [cardId])
  if (!cardId || !status) return null

  const card = status.card
  const bill = bills.find((b) => b.date === selected) ?? bills[0]
  const items = isCredit
    ? (bill?.items ?? [])
    : mine.filter((o) => o.spendDate >= today && o.spendDate <= addDays(today, 31))
  const total = items.reduce((s, o) => s + o.amount, 0)

  return (
    <Sheet open onClose={onClose} title={`${card.name} ••${card.last4}`}>
      <div className="flex flex-col gap-5">
        {card.creditLimit != null && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">Free now</span>
            <span>
              <Money value={status.available!} className="font-semibold" /> of {money(card.creditLimit)}
            </span>
          </div>
        )}

        {isCredit && bills.length > 1 && (
          <div className="-mx-5 overflow-x-auto px-5">
            <div className="flex gap-2">
              {bills.map((b) => {
                const active = b.date === bill?.date
                return (
                  <button
                    key={b.date}
                    type="button"
                    onClick={() => setSelected(b.date)}
                    aria-pressed={active}
                    className={cx(
                      'shrink-0 rounded-xl px-3 py-2 text-left text-xs transition',
                      active ? 'bg-teal-700 text-white dark:bg-teal-600' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
                    )}
                  >
                    <div className="font-medium">{formatDate(b.date)}</div>
                    <div className="tabular-nums opacity-80">{money(b.items.reduce((s, o) => s + o.amount, 0))}</div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {isCredit ? (bill ? `Bill on ${formatDate(bill.date)}` : 'No upcoming bills') : 'Next 31 days'}
            </h3>
            {items.length > 0 && <span className="font-semibold tabular-nums">{money(total)}</span>}
          </div>
          {items.length === 0 ? (
            <Empty>Nothing planned on this card.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((o) => (
                <li key={o.key}>
                  <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => onOpenPayment(o.payment.id)}>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{o.payment.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {[
                          o.total != null && o.total > 1 && `${o.index}/${o.total}`,
                          isCredit ? `charged ${formatDate(o.spendDate)}` : formatDate(o.spendDate),
                          o.status === 'paid' && 'paid',
                          o.payment.estimated && 'approx.',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <span className="shrink-0 tabular-nums">{money(o.amount)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {isCredit && bill?.available != null && (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Free limit after this bill: <Money value={bill.available} className="font-medium text-slate-900 dark:text-slate-100" />
            </p>
          )}
        </div>
      </div>
    </Sheet>
  )
}
