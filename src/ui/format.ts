import type { Payment } from '../domain/types'
import { formatDate, parts } from '../engine/dates'

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export function money(n: number, opts: { signed?: boolean } = {}): string {
  const abs = nf.format(Math.abs(Math.round(n * 100) / 100))
  const sign = n < 0 ? '−' : opts.signed && n > 0 ? '+' : ''
  return `${sign}₪${abs}`
}

const ord = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

export function scheduleText(p: Payment): string {
  if (!p.repeat) return `One-time · ${formatDate(p.startDate)}`
  const { every, unit, count } = p.repeat
  let base: string
  if (every === 1) base = { week: 'Weekly', month: 'Monthly', year: 'Yearly' }[unit]
  else base = `Every ${every} ${unit}s`
  if (unit === 'month') base += ` · ${ord(parts(p.startDate)[2])}`
  if (count != null) base += ` · ${count}×`
  return base
}

export function relDays(n: number): string {
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}
