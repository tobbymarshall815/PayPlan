import { useMemo, useState } from 'react'
import type { Payment } from '../domain/types'
import { formatDate, monthKey } from '../engine/dates'
import { isPaymentActive } from '../engine/forecast'
import type { Occurrence } from '../engine/occurrences'
import { amountAt } from '../engine/occurrences'
import { money, scheduleText } from '../ui/format'
import { IconPlus } from '../ui/icons'
import { cx, Empty, IconBtn, Page, Panel, Segmented, Tag, Toggle } from '../ui/kit'
import { useStore } from '../ui/store'
import { PaymentDetail } from './PaymentDetail'
import { PaymentForm } from './PaymentForm'

type View = 'active' | 'archived'

export function Payments() {
  const { data, analysis, today } = useStore()
  const [view, setView] = useState<View>('active')
  const [byTag, setByTag] = useState(true)
  const [adding, setAdding] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)

  const thisMonth = monthKey(today)
  const occByPayment = useMemo(() => {
    const m = new Map<string, Occurrence[]>()
    for (const o of analysis.occurrences) m.set(o.payment.id, [...(m.get(o.payment.id) ?? []), o])
    return m
  }, [analysis])

  const list = useMemo(() => {
    const ps = data.payments.filter((p) => isPaymentActive(p, analysis.occurrences, today) === (view === 'active'))
    const next = (p: Payment) => occByPayment.get(p.id)?.find((o) => o.status === 'pending' || o.status === 'overdue')?.dueDate ?? '9999'
    return ps.sort((a, b) => (view === 'active' ? next(a).localeCompare(next(b)) : b.startDate.localeCompare(a.startDate)))
  }, [data.payments, analysis, today, view, occByPayment])

  const monthTotal = (p: Payment) =>
    (occByPayment.get(p.id) ?? [])
      .filter((o) => monthKey(o.dueDate) === thisMonth && o.status !== 'skipped')
      .reduce((s, o) => s + o.amount, 0)

  const groups = useMemo(() => {
    if (!byTag) return [{ tag: null as string | null, items: list }]
    const tags = [...new Set(list.flatMap((p) => p.tags))].sort()
    const g = tags.map((t) => ({ tag: t as string | null, items: list.filter((p) => p.tags.includes(t)) }))
    const untagged = list.filter((p) => !p.tags.length)
    if (untagged.length) g.push({ tag: 'Untagged', items: untagged })
    return g
  }, [list, byTag])

  const monthIncome = list.filter((p) => p.kind === 'income').reduce((s, p) => s + monthTotal(p), 0)
  const monthExpense = list.filter((p) => p.kind === 'expense').reduce((s, p) => s + monthTotal(p), 0)

  return (
    <Page
      title="Payments"
      action={
        <IconBtn label="Add payment" onClick={() => setAdding(true)}>
          <IconPlus />
        </IconBtn>
      }
    >
      <Segmented
        options={[
          { value: 'active', label: 'Active' },
          { value: 'archived', label: 'Archived' },
        ]}
        value={view}
        onChange={setView}
      />
      <div className="flex items-end justify-between gap-4 px-1">
        {view === 'active' ? (
          <div className="text-sm text-slate-600 dark:text-slate-300">
            This month: <span className="font-semibold text-teal-700 dark:text-teal-400">+{money(monthIncome)}</span> ·{' '}
            <span className="font-semibold">−{money(monthExpense)}</span>
          </div>
        ) : (
          <div className="text-sm text-slate-500">Finished or stopped payments</div>
        )}
        <div className="w-36">
          <Toggle checked={byTag} onChange={setByTag} label="By tag" />
        </div>
      </div>

      {list.length === 0 && (
        <Panel>
          <Empty>{view === 'active' ? 'No payments yet. Tap + to add your salary, rent, subscriptions…' : 'Nothing archived yet.'}</Empty>
        </Panel>
      )}

      {groups.map((g) => {
        const total = g.items.reduce((s, p) => s + (p.kind === 'income' ? monthTotal(p) : -monthTotal(p)), 0)
        return (
          <Panel
            key={g.tag ?? 'all'}
            title={g.tag ?? undefined}
            action={g.tag && view === 'active' ? <span className="text-sm text-slate-500 dark:text-slate-400">{money(total, { signed: true })} this month</span> : undefined}
            className="py-1"
          >
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {g.items.map((p) => {
                const occs = occByPayment.get(p.id) ?? []
                const nextOcc = occs.find((o) => o.status === 'pending' || o.status === 'overdue')
                const done = occs.filter((o) => o.status === 'paid' || o.status === 'assumed' || o.status === 'skipped').length
                const card = data.cards.find((c) => c.id === p.cardId)
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => setDetail(p.id)} className="flex w-full items-center gap-3 py-3 text-left">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">{p.name}</span>
                          {!byTag && p.tags.slice(0, 2).map((t) => <Tag key={t}>{t}</Tag>)}
                        </div>
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {[
                            scheduleText(p),
                            p.repeat?.count && p.repeat.count > 1 && `${done}/${p.repeat.count} done`,
                            card && card.name,
                            nextOcc && `next ${formatDate(nextOcc.dueDate)}`,
                            nextOcc?.status === 'overdue' && 'overdue',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <div className={cx('shrink-0 tabular-nums', p.kind === 'income' && 'text-teal-700 dark:text-teal-400')}>
                        {p.kind === 'income' ? '+' : ''}
                        {money(nextOcc?.plannedAmount ?? amountAt(p, today))}
                        {p.estimated && <span className="text-slate-400">~</span>}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Panel>
        )
      })}

      <PaymentForm open={adding} onClose={() => setAdding(false)} />
      <PaymentDetail paymentId={detail} onClose={() => setDetail(null)} />
    </Page>
  )
}
