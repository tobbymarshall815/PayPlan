import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { AppData } from '../domain/types'
import { DEFAULT_SETTINGS } from '../domain/types'
import { parseBackup, toBackup } from './backup'
import { ExpancesDB, loadAll, replaceAll } from './db'

const sample: AppData = {
  settings: { ...DEFAULT_SETTINGS, safetyBuffer: 2000 },
  anchors: [{ id: 'a1', amount: 12000, date: '2026-11-28', setAt: 1 }],
  cards: [{ id: 'c1', name: 'Max', last4: '4321', type: 'credit', creditLimit: 15000, billingDay: 10, archived: false }],
  payments: [
    {
      id: 'p1', name: 'Sofa', kind: 'expense', tags: ['home'], cardId: 'c1', estimated: false, planned: true,
      startDate: '2026-10-15', repeat: { every: 1, unit: 'month', count: 10 },
      amounts: [{ from: '2026-10-15', amount: 240 }], createdAt: 1,
    },
  ],
  marks: [{ id: 'p1:2026-10-15', paymentId: 'p1', dueDate: '2026-10-15', status: 'paid', paidDate: '2026-10-15' }],
  goals: [{ id: 'g1', name: 'PC', cost: 10000, priority: 1, status: 'active' }],
}

describe('backup', () => {
  it('round-trips through JSON and the database', async () => {
    const parsed = parseBackup(JSON.stringify(toBackup(sample)))
    expect(parsed).toEqual(sample)
    const d = new ExpancesDB('test-db')
    await replaceAll(parsed, d)
    expect(await loadAll(d)).toEqual(sample)
  })

  it('fills defaults for minimal hand-written files', () => {
    const data = parseBackup(
      JSON.stringify({
        app: 'expances',
        version: 1,
        data: {
          payments: [{ id: 'x', name: 'Phone', kind: 'expense', startDate: '2026-12-10', repeat: { every: 1, unit: 'month', count: null }, amounts: [{ from: '2026-12-10', amount: 54 }] }],
        },
      }),
    )
    expect(data.payments[0].tags).toEqual([])
    expect(data.payments[0].planned).toBe(true)
    expect(data.settings.safeWindowMonths).toBe(1)
  })

  it('rejects bad input with a readable message', () => {
    expect(() => parseBackup('nope')).toThrow('Not valid JSON')
    expect(() => parseBackup(JSON.stringify({ app: 'expances', version: 1, data: { anchors: [{ id: 'a', amount: 1, date: '28.11.2026', setAt: 1 }] } }))).toThrow(/anchors\.0\.date/)
    const bad = toBackup({ ...sample, cards: [] })
    expect(() => parseBackup(JSON.stringify(bad))).toThrow(/unknown card/)
  })
})
