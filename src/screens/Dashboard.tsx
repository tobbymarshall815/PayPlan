import { useState } from 'react'
import { Link } from 'react-router-dom'
import { diffDays, formatDate, formatMonth, startOfMonth } from '../engine/dates'
import { money, relDays } from '../ui/format'
import { IconAlert, IconOk } from '../ui/icons'
import { Btn, cx, Money, Page, Panel, Progress } from '../ui/kit'
import { useStore } from '../ui/store'
import { BalanceSheet } from './BalanceSheet'
import { CardSheet } from './CardSheet'
import { ForecastChart } from './ForecastChart'
import { PaymentDetail } from './PaymentDetail'
import { ReportSheet } from './ReportSheet'

function Alert() {
  const { analysis: a, data, today } = useStore()
  const buffer = data.settings.safetyBuffer
  let tone: 'bad' | 'warn' | 'ok'
  let title: string
  if (a.firstBelowZero) {
    tone = 'bad'
    title = `Below ₪0 on ${formatDate(a.firstBelowZero)} (${relDays(diffDays(today, a.firstBelowZero))})`
  } else if (a.firstBelowBuffer) {
    tone = 'warn'
    title = `Below your ${money(buffer)} buffer on ${formatDate(a.firstBelowBuffer)}`
  } else {
    tone = 'ok'
    title = 'No rock bottom in the next 5 years'
  }
  return (
    <div
      role="status"
      className={cx(
        'flex gap-3 rounded-2xl p-4',
        tone === 'bad' && 'bg-rose-50 text-rose-900 dark:bg-rose-950/70 dark:text-rose-100',
        tone === 'warn' && 'bg-amber-50 text-amber-900 dark:bg-amber-950/70 dark:text-amber-100',
        tone === 'ok' && 'bg-teal-50 text-teal-900 dark:bg-teal-950/70 dark:text-teal-100',
      )}
    >
      {tone === 'ok' ? <IconOk className="shrink-0" /> : <IconAlert className="shrink-0" />}
      <div className="text-sm">
        <div className="font-semibold">{title}</div>
        <div className="opacity-80">
          Lowest point: {money(a.lowest.value)} on {formatDate(a.lowest.date)}
        </div>
      </div>
    </div>
  )
}

export function Dashboard() {
  const { analysis: a, data, today } = useStore()
  const [balanceOpen, setBalanceOpen] = useState(false)
  const [report, setReport] = useState<string | null>(null)
  const [detail, setDetail] = useState<string | null>(null)
  const [cardId, setCardId] = useState<string | null>(null)

  const noData = data.anchors.length === 0 && data.payments.length === 0
  const goals = a.goals.slice().sort((x, y) => (x.eta ?? '9999') < (y.eta ?? '9999') ? -1 : 1).slice(0, 4)
  const lastExport = data.settings.lastExportAt
  const backupDays = lastExport ? Math.floor((Date.now() - lastExport) / 86400000) : null
  const thisMonth = startOfMonth(today)

  return (
    <Page title="Overview">
      <button
        type="button"
        onClick={() => setBalanceOpen(true)}
        className="rounded-2xl bg-teal-700 p-5 text-left text-white shadow-sm active:scale-[0.99] dark:bg-teal-800"
      >
        <div className="text-sm opacity-80">Balance today</div>
        <div className="text-4xl font-bold tracking-tight">{money(a.balanceToday)}</div>
        <div className="mt-1 text-xs opacity-75">
          {data.anchors.length
            ? `${a.balanceToday !== a.anchor.amount ? `Was ${money(a.anchor.amount)} on ${formatDate(a.anchor.date)}, with planned items applied` : `Entered on ${formatDate(a.anchor.date)}`} · tap to update`
            : 'Tap to enter your current balance'}
        </div>
      </button>

      {noData ? (
        <Panel>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Start by entering your balance, then add your incomes and payments in the <Link className="font-medium text-teal-700 dark:text-teal-400" to="/payments">Payments</Link> tab. Or import a backup in <Link className="font-medium text-teal-700 dark:text-teal-400" to="/settings">Settings</Link>.
          </p>
        </Panel>
      ) : (
        <>
          <Alert />

          <div className="grid grid-cols-2 gap-3">
            <Panel>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Safe to spend now</div>
              <Money value={a.safeToSpend.amount} className="text-2xl font-bold" />
              <div className="text-xs text-slate-500 dark:text-slate-400">keeps everything paid through {formatMonth(a.safeToSpend.until)}</div>
            </Panel>
            <Panel>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Free cash</div>
              <Money value={a.freeCash} className="text-2xl font-bold" />
              <div className="text-xs text-slate-500 dark:text-slate-400">spendable today without breaking any plan in 5 years</div>
            </Panel>
          </div>

          <Panel title="Forecast">
            <ForecastChart series={a.series} from={today} buffer={data.settings.safetyBuffer} />
          </Panel>
        </>
      )}

      {goals.length > 0 && (
        <Panel title="Goals" action={<Link to="/goals" className="text-sm font-medium text-teal-700 dark:text-teal-400">All</Link>}>
          <ul className="flex flex-col gap-3">
            {goals.map((g) => (
              <li key={g.goal.id}>
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span className="font-medium">{g.goal.name}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {g.goal.plannedDate
                      ? `planned ${formatDate(g.goal.plannedDate)}${g.feasible ? '' : ' ⚠'}`
                      : g.eta
                        ? `${Math.round(g.progress * 100)}% · ${formatDate(g.eta)}`
                        : `${Math.round(g.progress * 100)}% · not in 5y`}
                  </span>
                </div>
                <Progress value={g.progress} tone={g.feasible ? 'teal' : 'amber'} />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {a.installments.length > 0 && (
        <Panel title="Installments">
          <ul className="flex flex-col gap-3">
            {a.installments.map((i) => (
              <li key={i.payment.id}>
                <button type="button" className="w-full text-left" onClick={() => setDetail(i.payment.id)}>
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{i.payment.name}</span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                      {i.done}/{i.total}
                    </span>
                  </div>
                  <div className="mb-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {money(i.remaining)} left · last payment {formatDate(i.endDate)}
                  </div>
                  <Progress value={i.progress} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {a.cards.length > 0 && (
        <Panel title="Cards">
          <ul className="flex flex-col gap-4">
            {a.cards.map((c) => {
              const limit = c.card.creditLimit
              const nextRelease = c.timeline.find((t) => t.used < c.used)
              return (
                <li key={c.card.id} className="text-sm">
                  <button type="button" className="w-full text-left" onClick={() => setCardId(c.card.id)}>
                  <div className="mb-1 flex justify-between gap-2">
                    <span className="font-medium">
                      {c.card.name} <span className="text-slate-400">••{c.card.last4}</span>
                    </span>
                    {limit != null ? (
                      <span>
                        <Money value={c.available!} className="font-semibold" /> <span className="text-slate-500">of {money(limit)} free</span>
                      </span>
                    ) : (
                      <span className="text-slate-500">{c.card.type}</span>
                    )}
                  </div>
                  {limit != null && <Progress value={limit ? c.used / limit : 0} tone={c.available! < 0 ? 'rose' : 'slate'} />}
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-slate-400">
                    {c.nextBill && <span>Next bill {money(c.nextBill.amount)} on {formatDate(c.nextBill.date)}</span>}
                    {nextRelease && nextRelease.available != null && (
                      <span>
                        {money(nextRelease.available)} free from {formatDate(nextRelease.date)}
                      </span>
                    )}
                    {c.installmentsFreeOn && <span>Installments done {formatDate(c.installmentsFreeOn)}</span>}
                  </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      <div className="flex flex-col gap-2">
        <Btn onClick={() => setReport(thisMonth)}>Report for {formatMonth(thisMonth)}</Btn>
        {!noData && (backupDays == null || backupDays >= 14) && (
          <Link to="/settings" className="text-center text-sm text-amber-700 dark:text-amber-400">
            {backupDays == null ? 'No backup yet' : `Last backup ${backupDays} days ago`}: export one in Settings
          </Link>
        )}
      </div>

      <BalanceSheet open={balanceOpen} onClose={() => setBalanceOpen(false)} />
      <ReportSheet month={report} onClose={() => setReport(null)} />
      <CardSheet
        cardId={detail ? null : cardId}
        onClose={() => setCardId(null)}
        onOpenPayment={setDetail}
      />
      <PaymentDetail paymentId={detail} onClose={() => setDetail(null)} />
    </Page>
  )
}
