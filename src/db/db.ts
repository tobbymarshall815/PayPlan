import Dexie, { type EntityTable } from 'dexie'
import type { AppData, BalanceAnchor, Card, Goal, OccurrenceMark, Payment, Settings } from '../domain/types'
import { DEFAULT_SETTINGS } from '../domain/types'

export class ExpancesDB extends Dexie {
  settings!: EntityTable<Settings, 'id'>
  anchors!: EntityTable<BalanceAnchor, 'id'>
  cards!: EntityTable<Card, 'id'>
  payments!: EntityTable<Payment, 'id'>
  marks!: EntityTable<OccurrenceMark, 'id'>
  goals!: EntityTable<Goal, 'id'>

  constructor(name = 'expances') {
    super(name)
    this.version(1).stores({
      settings: 'id',
      anchors: 'id, date',
      cards: 'id',
      payments: 'id',
      marks: 'id, paymentId',
      goals: 'id',
    })
  }
}

export const db = new ExpancesDB()

export async function loadAll(d: ExpancesDB = db): Promise<AppData> {
  const [settings, anchors, cards, payments, marks, goals] = await Promise.all([
    d.settings.get('settings'),
    d.anchors.toArray(),
    d.cards.toArray(),
    d.payments.toArray(),
    d.marks.toArray(),
    d.goals.toArray(),
  ])
  return { settings: { ...DEFAULT_SETTINGS, ...settings }, anchors, cards, payments, marks, goals }
}

export async function replaceAll(data: AppData, d: ExpancesDB = db) {
  await d.transaction('rw', [d.settings, d.anchors, d.cards, d.payments, d.marks, d.goals], async () => {
    await Promise.all([d.settings.clear(), d.anchors.clear(), d.cards.clear(), d.payments.clear(), d.marks.clear(), d.goals.clear()])
    await d.settings.put(data.settings)
    await d.anchors.bulkPut(data.anchors)
    await d.cards.bulkPut(data.cards)
    await d.payments.bulkPut(data.payments)
    await d.marks.bulkPut(data.marks)
    await d.goals.bulkPut(data.goals)
  })
}
