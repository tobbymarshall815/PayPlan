import type { Card, Goal, ISODate, OccurrenceMark, Payment, Settings } from '../domain/types'
import { DEFAULT_SETTINGS, markId } from '../domain/types'
import { db, loadAll, replaceAll } from './db'
import { parseBackup, toBackup } from './backup'

export const uid = () => crypto.randomUUID()

export async function setBalance(amount: number, date: ISODate, projectedAmount?: number) {
  await db.anchors.put({ id: uid(), amount, date, setAt: Date.now(), projectedAmount })
}

export const savePayment = (p: Payment) => db.payments.put(p)

export async function deletePayment(id: string) {
  await db.transaction('rw', db.payments, db.marks, async () => {
    await db.payments.delete(id)
    await db.marks.where('paymentId').equals(id).delete()
  })
}

/** Change the amount from a date onward. Earlier history is kept; later changes are replaced. */
export function withAmountFrom(p: Payment, from: ISODate, amount: number): Payment {
  const amounts = p.amounts.filter((a) => a.from < from)
  amounts.push({ from, amount })
  return { ...p, amounts }
}

export async function markPaid(
  paymentId: string,
  dueDate: ISODate,
  paidDate: ISODate,
  actualAmount?: number,
) {
  const m: OccurrenceMark = {
    id: markId(paymentId, dueDate),
    paymentId,
    dueDate,
    status: 'paid',
    paidDate,
    paidAt: Date.now(),
    actualAmount,
  }
  await db.marks.put(m)
}

export async function markSkipped(paymentId: string, dueDate: ISODate) {
  await db.marks.put({ id: markId(paymentId, dueDate), paymentId, dueDate, status: 'skipped' })
}

export const clearMark = (paymentId: string, dueDate: ISODate) => db.marks.delete(markId(paymentId, dueDate))

export const saveCard = (c: Card) => db.cards.put(c)
export async function deleteCard(id: string) {
  await db.transaction('rw', db.cards, db.payments, async () => {
    await db.cards.delete(id)
    const ps = await db.payments.filter((p) => p.cardId === id).toArray()
    await db.payments.bulkPut(ps.map((p) => ({ ...p, cardId: undefined })))
  })
}

export const saveGoal = (g: Goal) => db.goals.put(g)
export const deleteGoal = (id: string) => db.goals.delete(id)

export async function updateSettings(patch: Partial<Settings>) {
  const cur = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
  await db.settings.put({ ...cur, ...patch, id: 'settings' })
}

export async function exportJSON(): Promise<string> {
  const data = await loadAll()
  const json = JSON.stringify(toBackup(data), null, 2)
  await updateSettings({ lastExportAt: Date.now() })
  return json
}

export async function importJSON(json: string) {
  const data = parseBackup(json)
  await replaceAll(data)
  return data
}

export async function resetAll() {
  await replaceAll({ settings: DEFAULT_SETTINGS, anchors: [], cards: [], payments: [], marks: [], goals: [] })
}
