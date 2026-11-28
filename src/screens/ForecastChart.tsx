import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ISODate } from '../domain/types'
import { addDays, addMonths, diffDays, formatDate, formatMonthShort } from '../engine/dates'
import { idx, type Series } from '../engine/forecast'
import { money } from '../ui/format'
import { Segmented } from '../ui/kit'

type Range = '6' | '12' | '24' | '36' | '60'
const RANGES: { value: Range; label: string }[] = [
  { value: '6', label: '6m' },
  { value: '12', label: '1y' },
  { value: '24', label: '2y' },
  { value: '36', label: '3y' },
  { value: '60', label: '5y' },
]

interface Point {
  date: ISODate
  /** Lowest balance in the bucket, so short dips are never hidden by sampling */
  balance: number
}

function sample(series: Series, from: ISODate, months: number): Point[] {
  const to = addMonths(from, months)
  const days = diffDays(from, to)
  const step = Math.max(1, Math.ceil(days / 240))
  const out: Point[] = []
  for (let d = 0; d <= days; d += step) {
    const start = addDays(from, d)
    let lo = Infinity
    let loDate = start
    for (let k = 0; k < step && d + k <= days; k++) {
      const dd = addDays(from, d + k)
      const v = series.values[idx(series, dd)]
      if (v < lo) {
        lo = v
        loDate = dd
      }
    }
    out.push({ date: step === 1 ? start : loDate, balance: lo })
  }
  return out
}

/** Round axis ticks (steps of 1/2/5 × 10^k) covering [lo, hi]. */
function niceTicks(lo: number, hi: number, target = 6): number[] {
  const span = hi - lo || Math.abs(hi) || 1
  const raw = span / target
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((f) => f * mag).find((st) => span / st <= target) ?? 10 * mag
  const start = Math.floor(lo / step) * step
  const ticks: number[] = []
  for (let t = start; t < hi + step; t += step) ticks.push(t)
  return ticks
}

const axisMoney = (n: number) => {
  const a = Math.abs(n)
  const s = a >= 1000 ? `${Math.round(a / 100) / 10}k` : String(Math.round(a))
  return n < 0 ? `−${s}` : s
}

export function ForecastChart({ series, from, buffer }: { series: Series; from: ISODate; buffer: number }) {
  const [range, setRange] = useState<Range>('12')
  const points = useMemo(() => sample(series, from, Number(range)), [series, from, range])

  // Gradients are relative to the line's own bounding box (data extent), so the
  // color switch must be computed from the data, not the axis domain.
  const dMin = Math.min(...points.map((p) => p.balance))
  const dMax = Math.max(...points.map((p) => p.balance))
  const ticks = niceTicks(Math.min(dMin, 0), Math.max(dMax, buffer))
  const zeroAt = dMax === dMin ? (dMin < 0 ? 0 : 1) : Math.max(0, Math.min(1, dMax / (dMax - dMin)))

  return (
    <div>
      <Segmented options={RANGES} value={range} onChange={setRange} className="mb-3" />
      <div className="h-56 w-full text-slate-500 dark:text-slate-400" role="img" aria-label="Projected balance over time">
        <ResponsiveContainer>
          <AreaChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="fc-stroke" x1="0" y1="0" x2="0" y2="1">
                <stop offset={zeroAt} stopColor="var(--fc-pos)" />
                <stop offset={zeroAt} stopColor="var(--fc-neg)" />
              </linearGradient>
              <linearGradient id="fc-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset={0} stopColor="var(--fc-pos)" stopOpacity={0.22} />
                <stop offset={zeroAt} stopColor="var(--fc-pos)" stopOpacity={0.04} />
                <stop offset={zeroAt} stopColor="var(--fc-neg)" stopOpacity={0.08} />
                <stop offset={1} stopColor="var(--fc-neg)" stopOpacity={0.25} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
            <XAxis
              dataKey="date"
              tickFormatter={formatMonthShort}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
            />
            <YAxis
              tickFormatter={axisMoney}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
              width={40}
              domain={[ticks[0], ticks[ticks.length - 1]]}
              ticks={ticks}
            />
            <ReferenceLine y={0} stroke="currentColor" strokeOpacity={0.5} />
            {buffer > 0 && (
              <ReferenceLine
                y={buffer}
                stroke="var(--fc-warn)"
                strokeDasharray="4 4"
                label={{ value: 'buffer', position: 'insideTopLeft', fontSize: 10, fill: 'currentColor' }}
              />
            )}
            <Tooltip
              cursor={{ stroke: 'currentColor', strokeOpacity: 0.3 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as Point
                return (
                  <div className="rounded-lg bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                    <div className="text-xs text-slate-500 dark:text-slate-400">{formatDate(p.date)}</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{money(p.balance)}</div>
                  </div>
                )
              }}
            />
            <Area
              type="stepAfter"
              dataKey="balance"
              stroke="url(#fc-stroke)"
              strokeWidth={2}
              fill="url(#fc-fill)"
              isAnimationActive={false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--fc-surface)', fill: 'var(--fc-pos)' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
