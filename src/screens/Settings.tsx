import { useEffect, useRef, useState } from 'react'
import { deleteCard, exportJSON, importJSON, resetAll, saveCard, uid, updateSettings } from '../db/actions'
import { parseBackup } from '../db/backup'
import type { Card } from '../domain/types'
import { formatDate, fromParts } from '../engine/dates'
import { money } from '../ui/format'
import { IconPlus } from '../ui/icons'
import { Btn, ConfirmBtn, Empty, Field, IconBtn, inputCls, Page, Panel, parseAmount, Segmented, Sheet } from '../ui/kit'
import { useStore } from '../ui/store'

function CardForm({ open, initial, onClose }: { open: boolean; initial?: Card; onClose: () => void }) {
  const [name, setName] = useState('')
  const [last4, setLast4] = useState('')
  const [type, setType] = useState<Card['type']>('credit')
  const [limit, setLimit] = useState('')
  const [billingDay, setBillingDay] = useState('10')

  useEffect(() => {
    if (!open) return
    setName(initial?.name ?? '')
    setLast4(initial?.last4 ?? '')
    setType(initial?.type ?? 'credit')
    setLimit(initial?.creditLimit != null ? String(initial.creditLimit) : '')
    setBillingDay(String(initial?.billingDay ?? 10))
  }, [open, initial])

  const day = Number(billingDay)
  const valid = name.trim() && /^\d{4}$/.test(last4) && (type === 'debit' || (day >= 1 && day <= 31))

  async function save() {
    if (!valid) return
    await saveCard({
      id: initial?.id ?? uid(),
      name: name.trim(),
      last4,
      type,
      creditLimit: type === 'credit' ? (parseAmount(limit) ?? undefined) : undefined,
      billingDay: type === 'credit' ? day : undefined,
      archived: initial?.archived ?? false,
    })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={initial ? 'Edit card' : 'New card'}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Segmented options={[{ value: 'credit', label: 'Credit' }, { value: 'debit', label: 'Debit' }]} value={type} onChange={setType} />
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field label="Name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Max, Isracard…" />
          </Field>
          <Field label="Last 4">
            <input className={inputCls} inputMode="numeric" maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))} />
          </Field>
        </div>
        {type === 'credit' ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Credit limit (₪)" hint="Empty = don't track">
              <input className={inputCls} inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
            </Field>
            <Field label="Billing day" hint="Day the bill hits your bank">
              <input className={inputCls} inputMode="numeric" value={billingDay} onChange={(e) => setBillingDay(e.target.value)} />
            </Field>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">Debit card payments leave the bank on the payment date.</p>
        )}
        <Btn variant="primary" type="submit" disabled={!valid}>{initial ? 'Save' : 'Add card'}</Btn>
        {initial && (
          <ConfirmBtn
            label="Delete card"
            confirmLabel="Payments move to bank account. Confirm?"
            onConfirm={async () => {
              await deleteCard(initial.id)
              onClose()
            }}
          />
        )}
      </form>
    </Sheet>
  )
}

const localDate = (ms: number) => {
  const d = new Date(ms)
  return fromParts(d.getFullYear(), d.getMonth() + 1, d.getDate())
}

async function shareOrDownload(json: string) {
  const name = `expances-backup-${new Date().toISOString().slice(0, 10)}.json`
  const file = new File([json], name, { type: 'application/json' })
  // On phones the share sheet lets you save to Files / Dropbox / Drive.
  if (navigator.canShare?.({ files: [file] }) && /Mobi|iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: 'Expances backup' })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Settings() {
  const { data } = useStore()
  const [cardForm, setCardForm] = useState<{ open: boolean; card?: Card }>({ open: false })
  const [buffer, setBuffer] = useState(String(data.settings.safetyBuffer))
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [pendingImport, setPendingImport] = useState<{ json: string; summary: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function onFile(f: File) {
    setMsg(null)
    const json = await f.text()
    try {
      const d = parseBackup(json)
      setPendingImport({
        json,
        summary: `${d.payments.length} payments, ${d.cards.length} cards, ${d.goals.length} goals, ${d.anchors.length} balance entries`,
      })
    } catch (e) {
      setMsg({ tone: 'err', text: (e as Error).message })
    }
  }

  const lastExport = data.settings.lastExportAt

  return (
    <Page title="Settings">
      <Panel title="Cards" action={<IconBtn label="Add card" onClick={() => setCardForm({ open: true })}><IconPlus /></IconBtn>}>
        {data.cards.length === 0 ? (
          <Empty>No cards. Payments without a card come straight from your bank account.</Empty>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.cards.map((c) => (
              <li key={c.id}>
                <button type="button" className="flex w-full justify-between py-2.5 text-left" onClick={() => setCardForm({ open: true, card: c })}>
                  <span className="font-medium">
                    {c.name} <span className="text-slate-400">••{c.last4}</span>
                  </span>
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    {c.type === 'credit' ? `${c.creditLimit != null ? `limit ${money(c.creditLimit)} · ` : ''}bill on ${c.billingDay}` : 'debit'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Planning">
        <div className="flex flex-col gap-4">
          <Field label="Safety buffer (₪)" hint="Never plan below this. Warnings, safe-to-spend and goals respect it.">
            <input
              className={inputCls}
              inputMode="decimal"
              value={buffer}
              onChange={(e) => setBuffer(e.target.value)}
              onBlur={() => {
                const n = parseAmount(buffer)
                if (n != null && n >= 0) updateSettings({ safetyBuffer: n })
                else setBuffer(String(data.settings.safetyBuffer))
              }}
            />
          </Field>
          <Field label="“Safe to spend” protects payments through">
            <Segmented
              options={[
                { value: '0', label: 'This month' },
                { value: '1', label: 'Next month' },
                { value: '2', label: '+2 months' },
              ]}
              value={String(data.settings.safeWindowMonths) as '0' | '1' | '2'}
              onChange={(v) => updateSettings({ safeWindowMonths: Number(v) })}
            />
          </Field>
        </div>
      </Panel>

      <Panel title="Backup">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
          Your data lives only on this device. Export a backup regularly. On a phone you can save it straight to Files or Dropbox.
          {lastExport && <> Last export: {formatDate(localDate(lastExport))}.</>}
        </p>
        <div className="flex gap-2">
          <Btn variant="primary" className="flex-1" onClick={async () => shareOrDownload(await exportJSON())}>Export</Btn>
          <Btn className="flex-1" onClick={() => fileRef.current?.click()}>Import…</Btn>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void onFile(f)
            e.target.value = ''
          }}
        />
        {pendingImport && (
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
            <p className="mb-2">
              Replace <b>all</b> current data with this file? ({pendingImport.summary})
            </p>
            <div className="flex gap-2">
              <Btn small onClick={() => setPendingImport(null)}>Cancel</Btn>
              <Btn
                small
                variant="primary"
                onClick={async () => {
                  try {
                    await importJSON(pendingImport.json)
                    setMsg({ tone: 'ok', text: 'Imported.' })
                    setBuffer(String(parseBackup(pendingImport.json).settings.safetyBuffer))
                  } catch (e) {
                    setMsg({ tone: 'err', text: (e as Error).message })
                  }
                  setPendingImport(null)
                }}
              >
                Replace & import
              </Btn>
            </div>
          </div>
        )}
        {msg && <p className={msg.tone === 'ok' ? 'mt-2 text-sm text-teal-700 dark:text-teal-400' : 'mt-2 text-sm text-rose-600 dark:text-rose-400'}>{msg.text}</p>}
      </Panel>

      <Panel title="Danger zone">
        <ConfirmBtn label="Erase all data" confirmLabel="Erase everything? Tap again" onConfirm={() => resetAll()} />
      </Panel>

      <CardForm open={cardForm.open} initial={cardForm.card} onClose={() => setCardForm({ open: false })} />
    </Page>
  )
}
