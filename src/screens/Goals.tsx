import { useEffect, useState } from 'react'
import { deleteGoal, markPaid, saveGoal, savePayment, uid } from '../db/actions'
import type { Goal } from '../domain/types'
import { formatDate } from '../engine/dates'
import type { GoalResult } from '../engine/forecast'
import { money } from '../ui/format'
import { IconDown, IconPlus, IconUp } from '../ui/icons'
import { DateInput, Btn, ConfirmBtn, Empty, Field, IconBtn, inputCls, Page, Panel, parseAmount, Progress, Sheet, Toggle } from '../ui/kit'
import { useStore } from '../ui/store'

function GoalForm({ open, initial, onClose }: { open: boolean; initial?: Goal; onClose: () => void }) {
  const { data, today } = useStore()
  const [name, setName] = useState('')
  const [cost, setCost] = useState('')
  const [dated, setDated] = useState(false)
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!open) return
    setName(initial?.name ?? '')
    setCost(initial ? String(initial.cost) : '')
    setDated(!!initial?.plannedDate)
    setDate(initial?.plannedDate ?? today)
    setNotes(initial?.notes ?? '')
  }, [open, initial?.id, today])

  const parsed = parseAmount(cost)
  async function save() {
    if (!name.trim() || parsed == null) return
    const maxPriority = Math.max(0, ...data.goals.map((g) => g.priority))
    await saveGoal({
      id: initial?.id ?? uid(),
      priority: initial?.priority ?? maxPriority + 1,
      status: initial?.status ?? 'active',
      name: name.trim(),
      cost: parsed,
      plannedDate: dated ? date : undefined,
      notes: notes.trim() || undefined,
    })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={initial ? 'Edit goal' : 'New goal'}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="New PC" />
        </Field>
        <Field label="Cost (₪)">
          <input className={inputCls} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
        <Toggle
          checked={dated}
          onChange={setDated}
          label="I plan to buy it on a date"
          hint="Then it counts as a planned expense in the forecast. Otherwise the app finds the earliest date you can afford it."
        />
        {dated && (
          <Field label="Planned date">
            <DateInput value={date} onChange={setDate} />
          </Field>
        )}
        <Field label="Notes">
          <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Btn variant="primary" type="submit" disabled={!name.trim() || parsed == null}>
          {initial ? 'Save' : 'Add goal'}
        </Btn>
      </form>
    </Sheet>
  )
}

function CloseGoal({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const { today } = useStore()
  const [log, setLog] = useState(true)
  const [amount, setAmount] = useState('')
  useEffect(() => {
    if (goal) {
      setLog(true)
      setAmount(String(goal.cost))
    }
  }, [goal])
  if (!goal) return null
  const parsed = parseAmount(amount)

  async function bought() {
    if (!goal) return
    if (log && parsed != null) {
      const id = uid()
      await savePayment({
        id, name: goal.name, kind: 'expense', tags: ['goal'], estimated: false, planned: true,
        startDate: today, repeat: null, amounts: [{ from: today, amount: parsed }], createdAt: Date.now(),
      })
      await markPaid(id, today, today)
    }
    await saveGoal({ ...goal, status: 'bought', closedAt: Date.now() })
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={`Close “${goal.name}”`}>
      <div className="flex flex-col gap-4">
        <Toggle checked={log} onChange={setLog} label="Log the purchase as a paid expense today" hint="Turn off if you'll add it yourself (e.g. paid by card in installments)." />
        {log && (
          <Field label="Paid (₪)">
            <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        )}
        <Btn variant="primary" onClick={bought}>Bought it</Btn>
        <Btn
          onClick={async () => {
            await saveGoal({ ...goal, status: 'dropped', closedAt: Date.now() })
            onClose()
          }}
        >
          Don't want it anymore
        </Btn>
      </div>
    </Sheet>
  )
}

function GoalCard({ r, onEdit, onClose, onMove, first, last }: {
  r: GoalResult
  onEdit: () => void
  onClose: () => void
  onMove: (dir: -1 | 1) => void
  first: boolean
  last: boolean
}) {
  const g = r.goal
  const missing = Math.max(0, g.cost - r.available)
  return (
    <Panel>
      <div className="flex items-start gap-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onEdit}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-lg font-semibold">{g.name}</span>
            <span className="shrink-0 font-medium tabular-nums">{money(g.cost)}</span>
          </div>
          <div className="mt-2">
            <Progress value={r.progress} tone={r.feasible ? 'teal' : 'amber'} />
          </div>
          <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {g.plannedDate ? (
              r.feasible ? (
                <>Planned for {formatDate(g.plannedDate)}. The plan holds.</>
              ) : (
                <span className="text-amber-700 dark:text-amber-400">Planned for {formatDate(g.plannedDate)}, but your balance drops below the buffer after it.</span>
              )
            ) : r.eta ? (
              <>
                {Math.round(r.progress * 100)}% · {missing > 0 ? `${money(missing)} to go · ` : ''}affordable from <b>{formatDate(r.eta)}</b>
              </>
            ) : (
              <span className="text-amber-700 dark:text-amber-400">Not affordable within 5 years with current plans.</span>
            )}
          </div>
        </button>
        {!g.plannedDate && (
          <div className="-mr-2 flex flex-col">
            <IconBtn label="Higher priority" disabled={first} onClick={() => onMove(-1)} className="disabled:opacity-25"><IconUp /></IconBtn>
            <IconBtn label="Lower priority" disabled={last} onClick={() => onMove(1)} className="disabled:opacity-25"><IconDown /></IconBtn>
          </div>
        )}
      </div>
      <div className="mt-3 flex justify-end">
        <Btn small onClick={onClose}>Close goal…</Btn>
      </div>
    </Panel>
  )
}

export function Goals() {
  const { analysis, data } = useStore()
  const [form, setForm] = useState<{ open: boolean; goal?: Goal }>({ open: false })
  const [closing, setClosing] = useState<Goal | null>(null)
  const [showClosed, setShowClosed] = useState(false)

  const dated = analysis.goals.filter((r) => r.goal.plannedDate)
  const undated = analysis.goals.filter((r) => !r.goal.plannedDate)
  const closed = data.goals.filter((g) => g.status !== 'active').sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0))

  async function move(i: number, dir: -1 | 1) {
    const a = undated[i].goal
    const b = undated[i + dir].goal
    await saveGoal({ ...a, priority: b.priority })
    await saveGoal({ ...b, priority: a.priority === b.priority ? a.priority + dir : a.priority })
  }

  return (
    <Page title="Goals" action={<IconBtn label="Add goal" onClick={() => setForm({ open: true })}><IconPlus /></IconBtn>}>
      <p className="px-1 text-sm text-slate-600 dark:text-slate-300">
        Free cash now: <b className="tabular-nums">{money(Math.max(0, analysis.freeCash))}</b>. Goals are funded top to bottom.
        Reorder them to change priority.
      </p>

      {analysis.goals.length === 0 && (
        <Panel><Empty>No goals yet. Add something you want to buy and see when you can afford it.</Empty></Panel>
      )}

      {undated.map((r, i) => (
        <GoalCard
          key={r.goal.id}
          r={r}
          first={i === 0}
          last={i === undated.length - 1}
          onMove={(d) => move(i, d)}
          onEdit={() => setForm({ open: true, goal: r.goal })}
          onClose={() => setClosing(r.goal)}
        />
      ))}
      {dated.length > 0 && <h2 className="px-1 pt-2 text-sm font-semibold text-slate-500 uppercase tracking-wide">Planned purchases</h2>}
      {dated.map((r) => (
        <GoalCard key={r.goal.id} r={r} first last onMove={() => {}} onEdit={() => setForm({ open: true, goal: r.goal })} onClose={() => setClosing(r.goal)} />
      ))}

      {closed.length > 0 && (
        <Panel title={`Closed (${closed.length})`} action={<Btn variant="ghost" small onClick={() => setShowClosed(!showClosed)}>{showClosed ? 'Hide' : 'Show'}</Btn>}>
          {showClosed && (
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {closed.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {g.name} <span className="text-slate-400">· {g.status} · {money(g.cost)}</span>
                  </span>
                  <span className="flex gap-1">
                    <Btn small variant="ghost" onClick={() => saveGoal({ ...g, status: 'active', closedAt: undefined })}>Reopen</Btn>
                    <ConfirmBtn small label="Delete" confirmLabel="Sure?" onConfirm={() => deleteGoal(g.id)} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <GoalForm open={form.open} initial={form.goal} onClose={() => setForm({ open: false })} />
      <CloseGoal goal={closing} onClose={() => setClosing(null)} />
    </Page>
  )
}
