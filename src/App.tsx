import type { ComponentType, SVGProps } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { Dashboard } from './screens/Dashboard'
import { Goals } from './screens/Goals'
import { Month } from './screens/Month'
import { Payments } from './screens/Payments'
import { Settings } from './screens/Settings'
import { IconCalendar, IconHome, IconList, IconSettings, IconTarget } from './ui/icons'
import { cx } from './ui/kit'
import { DataProvider } from './ui/store'

const TABS: { to: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { to: '/', label: 'Overview', icon: IconHome },
  { to: '/month', label: 'Month', icon: IconCalendar },
  { to: '/payments', label: 'Payments', icon: IconList },
  { to: '/goals', label: 'Goals', icon: IconTarget },
  { to: '/settings', label: 'Settings', icon: IconSettings },
]

function TabBar() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-xl">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cx(
                'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium',
                isActive ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400',
              )
            }
          >
            <Icon />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export default function App() {
  return (
    <HashRouter>
      <DataProvider>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/month" element={<Month />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <TabBar />
      </DataProvider>
    </HashRouter>
  )
}
