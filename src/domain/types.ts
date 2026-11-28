/** Local calendar date, `YYYY-MM-DD`. */
export type ISODate = string

export type RepeatUnit = 'week' | 'month' | 'year'

export interface Repeat {
  every: number
  unit: RepeatUnit
  /** Number of payments; null = no end. */
  count: number | null
}

export interface AmountVersion {
  /** Applies to occurrences due on or after this date. */
  from: ISODate
  amount: number
}

export interface Payment {
  id: string
  name: string
  kind: 'expense' | 'income'
  tags: string[]
  cardId?: string
  /** Amount is approximate. */
  estimated: boolean
  /** false = an unplanned spend logged after the fact. */
  planned: boolean
  startDate: ISODate
  /** null = one-time payment. */
  repeat: Repeat | null
  amounts: AmountVersion[]
  /** Series stopped manually: no occurrences after this date. */
  endDate?: ISODate
  notes?: string
  createdAt: number
}

export interface OccurrenceMark {
  /** `${paymentId}:${dueDate}` */
  id: string
  paymentId: string
  dueDate: ISODate
  status: 'paid' | 'skipped'
  paidDate?: ISODate
  /** When the user checked it (ms). */
  paidAt?: number
  actualAmount?: number
}

export interface Card {
  id: string
  name: string
  last4: string
  type: 'credit' | 'debit'
  creditLimit?: number
  /** Day of month the card bill is charged to the bank (credit cards). */
  billingDay?: number
  archived: boolean
}

export interface BalanceAnchor {
  id: string
  amount: number
  date: ISODate
  /** When it was entered (ms). */
  setAt: number
  /** What the app expected the balance to be at that moment, if known. */
  projectedAmount?: number
}

export interface Goal {
  id: string
  name: string
  cost: number
  /** If set, the goal is treated as a planned expense on this date. */
  plannedDate?: ISODate
  /** Lower = more important. */
  priority: number
  status: 'active' | 'bought' | 'dropped'
  closedAt?: number
  notes?: string
}

export interface Settings {
  id: 'settings'
  safetyBuffer: number
  /** Safe-to-spend protects through the end of (current month + N). */
  safeWindowMonths: number
  lastExportAt?: number
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  safetyBuffer: 0,
  safeWindowMonths: 1,
}

export interface AppData {
  settings: Settings
  anchors: BalanceAnchor[]
  cards: Card[]
  payments: Payment[]
  marks: OccurrenceMark[]
  goals: Goal[]
}

export const markId = (paymentId: string, dueDate: ISODate) => `${paymentId}:${dueDate}`
