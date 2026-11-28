import { useState } from 'react'
import { deletePayment, savePayment } from '../db/actions'
import { formatDate } from '../engine/dates'
import { installmentStatus } from '../engine/forecast'
import type { Occurrence } from '../engine/occurrences'
import { isInstallment, seriesEnd, sortedAmounts } from '../engine/occurrences'
import { money, scheduleText } from '../ui/format'
import { IconCheck } from '../ui/icons'
import { DateInput, Btn, ConfirmBtn, cx, Field, Progress, Sheet, Tag } from '../ui/kit'
import { useStore } from '../ui/store'
import { OccurrenceSheet, quickToggle } from './OccurrenceSheet'
import { PaymentForm } from './PaymentForm'

export function StatusDot({ o, onToggle }: { o: Occurrence; onToggle?: () => void }) {
  const done = o.status === 'paid' || o.status === 'assumed'
  return (
    <button
      type="button"
      aria-label={done ? 'Mark as not paid' : 'Mark as paid'}
      disabled={!onToggle || o.status === 'assumed' || o.status === 'skipped' || o.payment.id.startsWith('goal:')}
      onClick={(e) => {
        e.stopPropagation()
        onToggle?.()
      }}
      className={cx(
        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition',
        o.status === 'paid' && 'border-teal-600 bg-teal-600 text-white',
        o.status === 'assumed' && 'border-slate-300 bg-slate-300 text-white dark:border-slate-600 dark:bg-slate-600',
        o.status === 'skipped' && 'border-dashed border-slate-300 dark:border-slate-600',
        o.status === 'overdue' && 'border-amber-500',
        o.status === 'pending' && 'border-slate-300 dark:border-slate-600',
      )}
    >
      {done && <IconCheck width={14} height={14} />}
    </button>
  )
}

export function OccurrenceRow({ o, onOpen, showDate }: { o: Occurrence; onOpen: (o: Occurrence) => void; showDate?: boolean }) {
  const { today, data } = useStore()
  const card = o.cardId ? data.cards.find((c) => c.id === o.cardId) : undefined
  const sub = [
    showDate && formatDate(o.dueDate),
    o.total != null && o.total > 1 && `${o.index}/${o.total}`,
    card && (o.bankDate !== o.spendDate ? `card charge · on ${card.name} bill ${formatDate(o.bankDate)}` : card.name),
    o.status === 'overdue' && 'overdue',
    o.status === 'skipped' && 'skipped',
    o.status === 'paid' && o.mark?.paidDate && o.mark.paidDate !== o.dueDate && `paid ${formatDate(o.mark.paidDate)}`,
  ].filter(Boolean)
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(o)}
        onKeyDown={(e) => e.key === 'Enter' && onOpen(o)}
        className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left"
      >
        <StatusDot o={o} onToggle={() => quickToggle(o, today)} />
        <div className="min-w-0 flex-1">
          <div className={cx('truncate font-medium', o.status === 'skipped' && 'text-slate-400 line-through')}>{o.payment.name}</div>
          {sub.length > 0 && <div className="truncate text-xs text-slate-500 dark:text-slate-400">{sub.join(' · ')}</div>}
        </div>
        <div className={cx('shrink-0 text-right tabular-nums', o.payment.kind === 'income' ? 'text-teal-700 dark:text-teal-400' : o.bankDate !== o.spendDate && 'text-slate-400 dark:text-slate-500')}>
          {o.payment.kind === 'income' ? '+' : '−'}
          {money(o.amount)}
          {o.payment.estimated && o.status !== 'paid' && <span className="text-slate-400">~</span>}
          {o.status === 'paid' && o.amount !== o.plannedAmount && (
            <div className="text-xs text-slate-400 line-through">{money(o.plannedAmount)}</div>
          )}
        </div>
      </div>
    </li>
  )
}

export function PaymentDetail({ paymentId, onClose }: { paymentId: string | null; onClose: () => void }) {
  const { data, analysis, today } = useStore()
  const [editing, setEditing] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [stopDate, setStopDate] = useState(today)
  const [occ, setOcc] = useState<Occurrence | null>(null)
  const [showAll, setShowAll] = useState(false)

  const p = data.payments.find((x) => x.id === paymentId)
  if (!paymentId || !p) return null

  const occs = analysis.occurrences.filter((o) => o.payment.id === p.id)
  const firstOpen = occs.findIndex((o) => o.status === 'pending' || o.status === 'overdue')
  const anchorIdx = firstOpen < 0 ? occs.length : firstOpen
  const visible = showAll ? occs : occs.slice(Math.max(0, anchorIdx - 3), anchorIdx + 9)
  const inst = isInstallment(p) ? installmentStatus(p, analysis.occurrences) : null
  const end = seriesEnd(p)
  const card = data.cards.find((c) => c.id === p.cardId)
  const versions = sortedAmounts(p)

  return (
    <>
      <Sheet open={!editing && !occ} onClose={onClose} title={p.name}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span>{scheduleText(p)}</span>
            {end && p.repeat && <span>· ends {formatDate(end)}</span>}
            {card && <span>· {card.name} ••{card.last4}</span>}
            {!p.planned && <Tag>unplanned</Tag>}
            {p.estimated && <Tag>approx.</Tag>}
            {p.tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>

          {inst && (
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="mb-2 flex justify-between text-sm">
                <span>
                  {inst.done} of {inst.total} paid
                </span>
                <span className="text-slate-500 dark:text-slate-400">{money(inst.remaining)} left</span>
              </div>
              <Progress value={inst.progress} />
            </div>
          )}

          {versions.length > 1 && (
            <div>
              <h3 className="mb-1 text-sm font-semibold text-slate-500 dark:text-slate-400">Amount history</h3>
              <ul className="text-sm">
                {versions.map((v) => (
                  <li key={v.from} className="flex justify-between py-1">
                    <span>from {formatDate(v.from)}</span>
                    <span>{money(v.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {p.notes && <p className="text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-300">{p.notes}</p>}

          <div>
            <h3 className="mb-1 text-sm font-semibold text-slate-500 dark:text-slate-400">Payments</h3>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visible.map((o) => (
                <OccurrenceRow key={o.key} o={o} onOpen={setOcc} showDate />
              ))}
            </ul>
            {!showAll && visible.length < occs.length && (
              <Btn variant="ghost" small onClick={() => setShowAll(true)}>
                Show all {occs.length}
              </Btn>
            )}
          </div>

          {stopping ? (
            <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <Field label="Last payment on or before" hint="Nothing after this date will be planned.">
                <DateInput value={stopDate} onChange={setStopDate} />
              </Field>
              <div className="flex gap-2">
                <Btn className="flex-1" onClick={() => setStopping(false)}>
                  Cancel
                </Btn>
                <Btn
                  className="flex-1"
                  variant="primary"
                  onClick={async () => {
                    await savePayment({ ...p, endDate: stopDate })
                    setStopping(false)
                  }}
                >
                  Stop series
                </Btn>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" className="flex-1" onClick={() => setEditing(true)}>
                Edit
              </Btn>
              {p.repeat && !p.endDate && (
                <Btn className="flex-1" onClick={() => setStopping(true)}>
                  Stop…
                </Btn>
              )}
              {p.endDate && (
                <Btn className="flex-1" onClick={() => savePayment({ ...p, endDate: undefined })}>
                  Resume
                </Btn>
              )}
              <ConfirmBtn
                label="Delete"
                onConfirm={async () => {
                  await deletePayment(p.id)
                  onClose()
                }}
              />
            </div>
          )}
        </div>
      </Sheet>
      <PaymentForm open={editing} initial={p} onClose={() => setEditing(false)} />
      <OccurrenceSheet occ={occ} onClose={() => setOcc(null)} />
    </>
  )
}
