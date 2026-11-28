import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formatDate } from '../engine/dates'
import { analyze, balanceOn } from '../engine/forecast'
import { monthReport } from '../engine/report'
import { parseBackup } from './backup'

const SEED = new URL('../../seed/from-note.json', import.meta.url)

// The seed holds personal data and is not committed; this test only runs locally.
describe('seed from note', () => {
  it.skipIf(!existsSync(SEED))('parses and forecasts', () => {
    const data = parseBackup(readFileSync(SEED, 'utf8'))
    const a = analyze(data, '2026-11-28')
    const months = ['2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01']
    const rows = months.map((m) => {
      const r = monthReport(a.occurrences, data.anchors, m)
      return `${m.slice(0, 7)} planned ${r.plannedExpense} · end ${Math.round(balanceOn(a.series, m.slice(0, 8) + '28'))}`
    })
    console.log(rows.join('\n'))
    console.log('lowest', a.lowest.value, formatDate(a.lowest.date), '| safe', a.safeToSpend.amount, '| PC eta', a.goals[0].eta)
    expect(a.occurrences.length).toBeGreaterThan(100)
  })
})
