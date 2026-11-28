import { z } from 'zod'
import type { AppData } from '../domain/types'
import { DEFAULT_SETTINGS } from '../domain/types'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')

const settings = z.object({
  id: z.literal('settings').default('settings'),
  safetyBuffer: z.number().default(DEFAULT_SETTINGS.safetyBuffer),
  safeWindowMonths: z.number().int().min(0).default(DEFAULT_SETTINGS.safeWindowMonths),
  lastExportAt: z.number().optional(),
})

const anchor = z.object({
  id: z.string(),
  amount: z.number(),
  date,
  setAt: z.number(),
  projectedAmount: z.number().optional(),
})

const card = z.object({
  id: z.string(),
  name: z.string(),
  last4: z.string(),
  type: z.enum(['credit', 'debit']),
  creditLimit: z.number().optional(),
  billingDay: z.number().int().min(1).max(31).optional(),
  archived: z.boolean().default(false),
})

const payment = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['expense', 'income']),
  tags: z.array(z.string()).default([]),
  cardId: z.string().optional(),
  estimated: z.boolean().default(false),
  planned: z.boolean().default(true),
  startDate: date,
  repeat: z
    .object({
      every: z.number().int().min(1),
      unit: z.enum(['week', 'month', 'year']),
      count: z.number().int().min(1).nullable(),
    })
    .nullable(),
  amounts: z.array(z.object({ from: date, amount: z.number() })).min(1),
  endDate: date.optional(),
  notes: z.string().optional(),
  createdAt: z.number().default(0),
})

const mark = z.object({
  id: z.string(),
  paymentId: z.string(),
  dueDate: date,
  status: z.enum(['paid', 'skipped']),
  paidDate: date.optional(),
  paidAt: z.number().optional(),
  actualAmount: z.number().optional(),
})

const goal = z.object({
  id: z.string(),
  name: z.string(),
  cost: z.number(),
  plannedDate: date.optional(),
  priority: z.number().default(0),
  status: z.enum(['active', 'bought', 'dropped']).default('active'),
  closedAt: z.number().optional(),
  notes: z.string().optional(),
})

export const BACKUP_VERSION = 1

const backupSchema = z.object({
  app: z.literal('expances'),
  version: z.number().int().max(BACKUP_VERSION),
  exportedAt: z.string().optional(),
  data: z.object({
    settings: settings.default(DEFAULT_SETTINGS),
    anchors: z.array(anchor).default([]),
    cards: z.array(card).default([]),
    payments: z.array(payment).default([]),
    marks: z.array(mark).default([]),
    goals: z.array(goal).default([]),
  }),
})

export function toBackup(data: AppData) {
  return {
    app: 'expances' as const,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  }
}

export function parseBackup(json: string): AppData {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new Error('Not valid JSON')
  }
  const res = backupSchema.safeParse(raw)
  if (!res.success) {
    const issue = res.error.issues[0]
    throw new Error(`Invalid backup at "${issue.path.join('.')}": ${issue.message}`)
  }
  const data = res.data.data as AppData
  const cardIds = new Set(data.cards.map((c) => c.id))
  for (const p of data.payments) {
    if (p.cardId && !cardIds.has(p.cardId)) throw new Error(`Payment "${p.name}" refers to unknown card "${p.cardId}"`)
  }
  return data
}
