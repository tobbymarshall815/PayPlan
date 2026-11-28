import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { formatDate } from '../engine/dates'
import { money } from './format'
import { IconCalendar } from './icons'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 pb-28">
      <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between bg-slate-50/90 px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 backdrop-blur dark:bg-slate-950/90">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {action}
      </header>
      <div className="flex flex-col gap-4">{children}</div>
    </div>
  )
}

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx('rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide dark:text-slate-400">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; small?: boolean }

export function Btn({ variant = 'secondary', small, className, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition active:scale-[0.98] disabled:opacity-40',
        small ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5',
        variant === 'primary' && 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500',
        variant === 'secondary' && 'bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
        variant === 'ghost' && 'text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-slate-800',
        variant === 'danger' && 'bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950 dark:text-rose-300',
        className,
      )}
    />
  )
}

export function IconBtn({ label, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800',
        rest.className,
      )}
    >
      {children}
    </button>
  )
}

export const inputCls =
  'w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-base text-slate-900 outline-none ring-teal-600 focus:ring-2 dark:bg-slate-800 dark:text-slate-100 disabled:opacity-50'

/**
 * Date field that always displays dd/mm/yyyy. The native date input decides its display
 * format from the system language, so it sits invisible on top and only supplies the picker.
 */
export function DateInput({ value, onChange, max, min }: { value: string; onChange: (v: string) => void; max?: string; min?: string }) {
  return (
    <div className={cx(inputCls, 'relative flex items-center justify-between')}>
      <span className="tabular-nums">{value ? formatDate(value) : 'dd/mm/yyyy'}</span>
      <IconCalendar width={18} height={18} className="text-slate-400" />
      <input
        type="date"
        value={value}
        max={max}
        min={min}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onClick={(e) => {
          try {
            e.currentTarget.showPicker()
          } catch {
            // Older browsers: focusing the input is enough to open the picker.
          }
        }}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </div>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 py-1 text-left">
      <span>
        <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
        {hint && <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      </span>
      <span
        role="switch"
        aria-checked={checked}
        className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700')}
      >
        <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
    </button>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div className={cx('flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800', className)}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-lg px-2 py-1.5 text-sm font-medium transition',
            value === o.value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white' : 'text-slate-500 dark:text-slate-400',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Progress({ value, tone = 'teal' }: { value: number; tone?: 'teal' | 'amber' | 'rose' | 'slate' }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
      <div
        className={cx(
          'h-full rounded-full transition-all',
          tone === 'teal' && 'bg-teal-600 dark:bg-teal-500',
          tone === 'amber' && 'bg-amber-500',
          tone === 'rose' && 'bg-rose-500',
          tone === 'slate' && 'bg-slate-400',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export function Money({ value, signed, className }: { value: number; signed?: boolean; className?: string }) {
  return <span className={cx('tabular-nums', value < 0 && 'text-rose-600 dark:text-rose-400', className)}>{money(value, { signed })}</span>
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-3xl dark:bg-slate-900">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconBtn label="Close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </IconBtn>
        </div>
        <div className="overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),20px)]">{children}</div>
      </div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{children}</p>
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{children}</span>
}

/** Two-step confirmation inline button (the app avoids browser dialogs). */
export function ConfirmBtn({
  label,
  confirmLabel = 'Tap again to confirm',
  onConfirm,
  variant = 'danger',
  small,
}: {
  label: string
  confirmLabel?: string
  onConfirm: () => void
  variant?: BtnProps['variant']
  small?: boolean
}) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <Btn type="button" variant={variant} small={small} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? confirmLabel : label}
    </Btn>
  )
}

/** Parse a user-typed number: "1,234.5" / "1234,5" / "2080/4" are all accepted. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[₪\s]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!t) return null
  if (/^[\d.]+\s*[/*]\s*[\d.]+$/.test(t)) {
    const [a, op, b] = t.split(/([/*])/)
    const r = op === '/' ? Number(a) / Number(b) : Number(a) * Number(b)
    return Number.isFinite(r) ? Math.round(r * 100) / 100 : null
  }
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
