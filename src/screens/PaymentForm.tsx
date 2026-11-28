import { useEffect, useMemo, useState } from 'react'
import { markPaid, savePayment, uid, withAmountFrom } from '../db/actions'
import type { ISODate, Payment, RepeatUnit } from '../domain/types'
import { formatDate } from '../engine/dates'
import { amountAt, seriesEnd } from '../engine/occurrences'
import { money } from '../ui/format'
import { DateInput, Btn, Field, inputCls, parseAmount, Segmented, Sheet, Tag, Toggle } from '../ui/kit'
import { useStore } from '../ui/store'

interface Props {
  open: boolean
  onClose: () => void
  initial?: Payment
  defaultDate?: ISODate
}

export function PaymentForm({ open, onClose, initial, defaultDate }: Props) {
  const { data, analysis, today } = useStore()
  const [kind, setKind] = useState<Payment['kind']>('expense')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [oneTime, setOneTime] = useState(true)
  const [every, setEvery] = useState('1')
  const [unit, setUnit] = useState<RepeatUnit>('month')
  const [count, setCount] = useState('')
  const [cardId, setCardId] = useState('')
  const [tags, setTags] = useState('')
  const [estimated, setEstimated] = useState(false)
  const [unplanned, setUnplanned] = useState(false)
  const [notes, setNotes] = useState('')
  const [amountFrom, setAmountFrom] = useState(today)
  const [error, setError] = useState('')

  const nextDue = useMemo(() => {
    if (!initial) return undefined
    return analysis.occurrences.find((o) => o.payment.id === initial.id && (o.status === 'pending' || o.status === 'overdue'))?.dueDate
  }, [analysis, initial])

  useEffect(() => {
    if (!open) return
    setError('')
    if (initial) {
      setKind(initial.kind)
      setName(initial.name)
      const from = nextDue ?? initial.startDate
      setAmount(String(amountAt(initial, from)))
      setAmountFrom(from)
      setStartDate(initial.startDate)
      setOneTime(!initial.repeat)
      setEvery(String(initial.repeat?.every ?? 1))
      setUnit(initial.repeat?.unit ?? 'month')
      setCount(initial.repeat?.count != null ? String(initial.repeat.count) : '')
      setCardId(initial.cardId ?? '')
      setTags(initial.tags.join(', '))
      setEstimated(initial.estimated)
      setUnplanned(!initial.planned)
      setNotes(initial.notes ?? '')
    } else {
      setKind('expense')
      setName('')
      setAmount('')
      setStartDate(defaultDate ?? today)
      setOneTime(true)
      setEvery('1')
      setUnit('month')
      setCount('')
      setCardId('')
      setTags('')
      setEstimated(false)
      setUnplanned(false)
      setNotes('')
    }
  }, [open, initial?.id])

  const allTags = useMemo(() => [...new Set(data.payments.flatMap((p) => p.tags))].sort(), [data.payments])
  const tagList = tags.split(',').map((t) => t.trim()).filter(Boolean)
  const parsedAmount = parseAmount(amount)
  const parsedCount = count.trim() ? Number(count) : null
  const repeat = oneTime ? null : { every: Math.max(1, Number(every) || 1), unit, count: parsedCount }
  const preview: Payment = {
    id: 'preview', name, kind, tags: tagList, estimated, planned: true, startDate, repeat,
    amounts: [{ from: startDate, amount: parsedAmount ?? 0 }], createdAt: 0,
  }
  const end = seriesEnd(preview)
  const amountChanged = initial && repeat && parsedAmount != null && parsedAmount !== amountAt(initial, amountFrom)
  const cards = data.cards.filter((c) => !c.archived || c.id === cardId)

  async function save() {
    if (!name.trim()) return setError('Name is required')
    if (parsedAmount == null || parsedAmount < 0) return setError('Enter a valid amount')
    if (parsedCount != null && (!Number.isInteger(parsedCount) || parsedCount < 1)) return setError('Number of payments must be a whole number')

    const fields = {
      name: name.trim(),
      kind,
      tags: tagList,
      cardId: kind === 'expense' && cardId ? cardId : undefined,
      estimated,
      planned: !(oneTime && unplanned),
      startDate,
      repeat,
      notes: notes.trim() || undefined,
    }
    let p: Payment
    if (initial) {
      p = { ...initial, ...fields }
      if (!repeat) p.amounts = [{ from: startDate, amount: parsedAmount }]
      else if (amountChanged) p = withAmountFrom(p, amountFrom, parsedAmount)
    } else {
      p = { id: uid(), createdAt: Date.now(), amounts: [{ from: startDate, amount: parsedAmount }], ...fields }
    }
    await savePayment(p)
    if (!initial && !p.planned) await markPaid(p.id, startDate, startDate)
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={initial ? 'Edit payment' : 'New payment'}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Segmented
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
          ]}
          value={kind}
          onChange={setKind}
        />
        <Field label="Name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mortgage, phone, vacation…" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={oneTime ? 'Amount (₪)' : 'Amount per payment (₪)'} hint="You can type 2450/10">
            <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label={oneTime ? 'Date' : 'First payment'}>
            <DateInput value={startDate} onChange={setStartDate} />
          </Field>
        </div>
        {amountChanged && (
          <Field label="New amount applies from" hint="Payments before this date keep their old amount. Later amount changes are replaced.">
            <DateInput value={amountFrom} onChange={setAmountFrom} />
          </Field>
        )}

        <Toggle checked={oneTime} onChange={setOneTime} label="One-time payment" />
        {!oneTime && (
          <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="grid grid-cols-[5rem_1fr] gap-3">
              <Field label="Every">
                <input className={inputCls} inputMode="numeric" value={every} onChange={(e) => setEvery(e.target.value)} />
              </Field>
              <Field label={'\u00a0'}>
                <select className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)}>
                  <option value="week">week(s)</option>
                  <option value="month">month(s)</option>
                  <option value="year">year(s)</option>
                </select>
              </Field>
            </div>
            <Field
              label="Number of payments"
              hint={
                parsedCount != null && end
                  ? `Last payment ${formatDate(end)} · total ${money((parsedAmount ?? 0) * parsedCount)}`
                  : 'Leave empty if it never ends'
              }
            >
              <input className={inputCls} inputMode="numeric" placeholder="No end" value={count} onChange={(e) => setCount(e.target.value)} />
            </Field>
          </div>
        )}

        {kind === 'expense' && (
          <Field label="Paid with">
            <select className={inputCls} value={cardId} onChange={(e) => setCardId(e.target.value)}>
              <option value="">Bank account (direct)</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ••{c.last4} {c.type === 'credit' ? '(credit)' : '(debit)'}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Tags" hint="Comma separated">
          <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="apartment, car" />
        </Field>
        {allTags.filter((t) => !tagList.includes(t)).length > 0 && (
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {allTags
              .filter((t) => !tagList.includes(t))
              .map((t) => (
                <button type="button" key={t} onClick={() => setTags([...tagList, t].join(', '))}>
                  <Tag>+ {t}</Tag>
                </button>
              ))}
          </div>
        )}

        <Toggle checked={estimated} onChange={setEstimated} label="Approximate amount" hint="e.g. electricity: plan with the max" />
        {oneTime && kind === 'expense' && !initial && (
          <Toggle checked={unplanned} onChange={setUnplanned} label="Unplanned, already spent" hint="Logged as paid; shows in the month report" />
        )}
        <Field label="Notes">
          <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
        <Btn variant="primary" type="submit">
          {initial ? 'Save changes' : 'Add payment'}
        </Btn>
      </form>
    </Sheet>
  )
}
