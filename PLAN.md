# Expances — Plan

A personal cash-flow forecaster. You enter your current balance and all planned incomes/expenses
(one-time, recurring, installments). The app answers:

- **Will I hit rock bottom?** When does the balance go below 0 / below my safety buffer?
- **How much can I safely spend right now** without breaking payments this month and next?
- **When can I afford a goal** (e.g. a 10k PC)?
- **When will my credit card limit free up?**
- **How did this month go**: what I planned vs what I actually paid.

## Platform

- **PWA** (installable web app, works offline), React + TypeScript + Vite + Tailwind.
- **Data lives on the device** in IndexedDB (Dexie). Nothing goes to a server.
  The code can be hosted publicly (GitHub Pages); the data cannot be seen by anyone.
- **Export / Import JSON** from day one. Dashboard shows "last backup N days ago".
- Later: automatic backups (Dropbox / file), then a real backend with auth + sync for a public release.
  All DB access goes through `src/db/` so swapping storage touches one module.
- Single account, currency ILS (₪), English UI. Calendar months.

## Domain model

Dates are stored as `YYYY-MM-DD` strings (local, no timezones).

```ts
Settings      { safetyBuffer, safeWindowMonths /* 1 = protect through end of next month */,
                lastExportAt }
BalanceAnchor { id, amount, date, setAt /* ms */, projectedAmount /* what the app expected */ }
Card          { id, name, last4, type: 'credit' | 'debit', creditLimit?, billingDay?, archived }
Payment       { id, name, kind: 'expense' | 'income', tags: string[], cardId?,
                estimated /* amount is approximate */, planned /* false = logged unplanned spend */,
                startDate, repeat: null | { every: number, unit: 'week'|'month'|'year', count: number|null },
                amounts: { from: date, amount }[]  /* amount history */,
                endDate? /* series stopped manually */, notes?, createdAt }
OccurrenceMark{ id = `${paymentId}:${dueDate}`, paymentId, dueDate,
                status: 'paid' | 'skipped', paidDate?, paidAt?, actualAmount? }
Goal          { id, name, cost, plannedDate?, priority, status: 'active'|'bought'|'dropped', closedAt?, notes? }
```

- **Payment rule vs occurrence**: a Payment is a rule; the engine expands it into dated occurrences.
  Only user actions on an occurrence (paid / skipped / actual amount) are stored, as `OccurrenceMark`.
- **Repeat**: every N weeks/months/years. `count = null` → no end. With a count, end date is computed and shown.
  Monthly dates are computed from the start date each time (Jan 31 → Feb 28 → Mar 31, no drift).
- **Amount changes over time** (mortgage changes): `amounts` is a history. Editing the amount asks
  "effective from" (default: next unpaid occurrence); it applies to all later occurrences until changed again.
- **Payment form**: name, amount (per payment), date (first payment), expense/income, one-time toggle;
  if recurring: every N [week/month/year] + number of payments (empty = forever, disabled for one-time);
  card, tags, "estimated".

## Forecast engine (`src/engine/`, pure functions, fully unit-tested)

### Balance rules

The balance anchor is "what I have on date A". Rules:

1. Anything **dated before A** is history: it's already in the balance (shown as "assumed paid" if unchecked).
2. Items **on A** or later: checked ones that were checked before the balance was entered are already included.
   Everything else will still move the balance.
3. A **paid** item takes effect on its paid date (paying early moves it earlier) with its actual amount.
4. An **unpaid item whose date has passed** (overdue) is assumed to still happen: it's moved to today.
5. **Skipped** items have no effect.

### Credit cards

- **Debit card**: money leaves the bank on the payment date. No limit.
- **Credit card** (`billingDay`, `creditLimit`): every charge is billed to the bank on the next billing
  day after the charge. Card bills on or before the anchor date are assumed already in the balance.
- **Limit usage**: a charge takes limit from the time it's made until it's billed.
  For an **installment series** (finite count), the *whole remaining* amount takes limit from the first
  payment, and each installment releases its part when billed. That's how 5 × 100 left frees +100 per month.
  Recurring-forever card payments take limit only for their current cycle.
- Card view: used / available now, plus a timeline of when the limit frees up.

### Outputs

- **Daily balance series** from the anchor to today + 5 years.
- **Rock bottom**: lowest balance and its date; first date below 0; first date below the safety buffer.
- **Safe to spend now** = lowest balance between today and end of (current month + `safeWindowMonths`) − buffer.
- **Free cash** on date D = lowest balance from D to the horizon − buffer (spending more than this
  on D breaks something later).
- **Goals**:
  - Goals with a planned date become planned expenses on that date (they appear in the forecast).
  - Goals without a date, in priority order: ETA = earliest date where free cash ≥ cost. That amount is then
    reserved from that date onward before the next goal is calculated.
  - Progress % = free cash today (after reservations of higher-priority goals) / cost.
- **Installment progress**: paid k of N, %, remaining amount, end date.
- **Month report**: planned vs actual expenses and income, items paid at a different amount, skipped items,
  unplanned spends, and the "untracked difference" when you correct your balance manually
  (projected vs entered).

## Screens (bottom tab bar)

1. **Dashboard**: balance (tap to update), rock-bottom warning, safe-to-spend, forecast chart
   (6m / 1y / 2y / 3y / 5y, with 0 and buffer lines), goals with progress + ETA, installments progress,
   cards (used/limit, next release), link to last month's report, backup reminder.
2. **Month**: calendar of the month with markers per day (income / expense / overdue / done);
   tapping a day shows its items underneath (today selected by default). Check an item → paid
   (optionally edit actual amount / paid date), or skip. Month totals + report button.
3. **Payments**: Active / Archived. Optional group-by-tag with per-tag monthly totals. Add / edit / change amount
   from date / stop series / delete. Payment detail shows all occurrences.
4. **Goals**: list, add/edit, reorder priority, mark bought (optionally logs it as an expense) / dropped.
5. **Settings**: cards, safety buffer, safe window, export / import JSON, reset.

## Milestones

1. ✅ Scaffold (Vite, React, TS, Tailwind, Dexie, PWA, Vitest).
2. ✅ Engine: dates, recurrence, occurrences, balance series, cards, goals, reports with tests.
3. ✅ DB layer + export/import (versioned JSON, validated with zod).
4. ✅ UI: tab shell, Dashboard, Month, Payments, Goals, Settings.
5. 🟡 Seed file from the Apple Note: `seed/from-note.json` generated, payment days are placeholders to confirm.
6. PWA polish (icons, offline), deploy to GitHub Pages.
7. Later: auto-backup (Dropbox / file), notifications for due payments, backend + auth + sync.
