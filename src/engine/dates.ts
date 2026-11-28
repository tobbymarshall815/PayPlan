import type { ISODate } from '../domain/types'

const pad = (n: number) => String(n).padStart(2, '0')

export function parts(d: ISODate): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number)
  return [y, m, day]
}

export function fromParts(y: number, m: number, d: number): ISODate {
  return `${y}-${pad(m)}-${pad(d)}`
}

/** m is 1-12 */
export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

function toUTC(d: ISODate): number {
  const [y, m, day] = parts(d)
  return Date.UTC(y, m - 1, day)
}

function fromUTC(ms: number): ISODate {
  const dt = new Date(ms)
  return fromParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

export function addDays(d: ISODate, n: number): ISODate {
  return fromUTC(toUTC(d) + n * 86400000)
}

/** Adds months, clamping the day to the target month's length (Jan 31 + 1 → Feb 28). */
export function addMonths(d: ISODate, n: number): ISODate {
  const [y, m, day] = parts(d)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return fromParts(ny, nm, Math.min(day, daysInMonth(ny, nm)))
}

export const addYears = (d: ISODate, n: number) => addMonths(d, n * 12)

/** b - a in days */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b) - toUTC(a)) / 86400000)
}

export function today(): ISODate {
  const n = new Date()
  return fromParts(n.getFullYear(), n.getMonth() + 1, n.getDate())
}

export function startOfMonth(d: ISODate): ISODate {
  const [y, m] = parts(d)
  return fromParts(y, m, 1)
}

export function endOfMonth(d: ISODate): ISODate {
  const [y, m] = parts(d)
  return fromParts(y, m, daysInMonth(y, m))
}

export const monthKey = (d: ISODate) => d.slice(0, 7)

export const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b)
export const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b)

/** Day of week, 0 = Monday */
export function weekday(d: ISODate): number {
  return (new Date(toUTC(d)).getUTCDay() + 6) % 7
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** dd/mm/yyyy */
export function formatDate(d: ISODate): string {
  const [y, m, day] = parts(d)
  return `${pad(day)}/${pad(m)}/${y}`
}

export function formatMonth(d: ISODate): string {
  const [y, m] = parts(d)
  return `${MONTHS_LONG[m - 1]} ${y}`
}

export function formatMonthShort(d: ISODate): string {
  const [y, m] = parts(d)
  return `${MONTHS[m - 1]} ’${String(y).slice(2)}`
}
