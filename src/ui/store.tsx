import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadAll } from '../db/db'
import type { AppData, ISODate } from '../domain/types'
import { today as getToday } from '../engine/dates'
import { analyze, type Analysis } from '../engine/forecast'

interface Store {
  data: AppData
  analysis: Analysis
  today: ISODate
}

const Ctx = createContext<Store | null>(null)

/** Today's date, refreshed when the app comes back to the foreground or the day changes. */
function useToday(): ISODate {
  const [t, setT] = useState(getToday)
  useEffect(() => {
    const update = () => setT(getToday())
    const id = setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return t
}

export function DataProvider({ children }: { children: ReactNode }) {
  const data = useLiveQuery(() => loadAll(), [])
  const today = useToday()
  const analysis = useMemo(() => (data ? analyze(data, today) : null), [data, today])
  if (!data || !analysis) {
    return <div className="flex h-full items-center justify-center text-slate-400">Loading…</div>
  }
  return <Ctx.Provider value={{ data, analysis, today }}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside DataProvider')
  return s
}
