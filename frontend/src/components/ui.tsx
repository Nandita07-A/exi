import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type ButtonHTMLAttributes, type ReactNode,
} from 'react'
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Check, CheckCircle2, Construction, Droplets,
  FileWarning, Info, Lightbulb, Loader2, TrafficCone, Trash2, Waves, X, XCircle,
} from 'lucide-react'
import { categoryMeta, initials } from '../lib/format'

/* ── Panels ─────────────────────────────────────────────────────────────── */
export function Panel({
  title, subtitle, eyebrow, action, children, className = '', bodyClassName = '', padded = true, tag,
}: {
  title?: ReactNode; subtitle?: ReactNode; eyebrow?: string; action?: ReactNode
  children?: ReactNode; className?: string; bodyClassName?: string; padded?: boolean; tag?: ReactNode
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action || eyebrow) && (
        <header className="panel-head">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
            {title && <h2 className="truncate text-[15px] font-semibold text-txt-primary">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-txt-secondary">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {tag}
            {action}
          </div>
        </header>
      )}
      <div className={`${padded ? 'p-4 sm:p-5' : ''} ${bodyClassName}`}>{children}</div>
    </section>
  )
}

export function SectionHeading({ eyebrow, title, description, action }: {
  eyebrow?: string; title: string; description?: string; action?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="text-xl font-semibold tracking-tight text-txt-primary sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-txt-secondary">{description}</p>}
      </div>
      {action}
    </div>
  )
}

/* ── Badges ─────────────────────────────────────────────────────────────── */
export function Badge({ children, tone = 'neutral', dot = false, className = '' }: {
  children: ReactNode; tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'; dot?: boolean; className?: string
}) {
  const tones: Record<string, string> = {
    neutral: 'border-white/10 bg-white/[0.04] text-txt-secondary',
    accent: 'border-accent/25 bg-accent/10 text-accent',
    success: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    warning: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    danger: 'border-red-500/25 bg-red-500/10 text-red-300',
    info: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  }
  const dotTones: Record<string, string> = {
    neutral: 'bg-slate-400', accent: 'bg-accent', success: 'bg-emerald-400',
    warning: 'bg-amber-400', danger: 'bg-red-400', info: 'bg-sky-400',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${tones[tone]} ${className}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotTones[tone]}`} />}
      {children}
    </span>
  )
}

export function DemoBadge({ label = 'Simulated feed' }: { label?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded border border-gold/30 bg-gold/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-gold"
      title="This dataset is synthetic demonstration data, not a live municipal feed."
    >
      <span className="h-1 w-1 animate-pulse rounded-full bg-gold" /> {label}
    </span>
  )
}

/* ── Stat card ──────────────────────────────────────────────────────────── */
type Tone = 'accent' | 'success' | 'danger' | 'warning' | 'violet' | 'sky' | 'neutral'
const toneRing: Record<Tone, string> = {
  accent: 'text-accent bg-accent/10 ring-accent/20',
  success: 'text-emerald-300 bg-emerald-500/10 ring-emerald-500/20',
  danger: 'text-red-300 bg-red-500/10 ring-red-500/20',
  warning: 'text-amber-300 bg-amber-500/10 ring-amber-500/20',
  violet: 'text-violet-300 bg-violet-500/10 ring-violet-500/20',
  sky: 'text-sky-300 bg-sky-500/10 ring-sky-500/20',
  neutral: 'text-slate-300 bg-white/5 ring-white/10',
}

export function StatCard({ label, value, icon, tone = 'accent', hint, delta, footer, loading }: {
  label: string; value: ReactNode; icon: ReactNode; tone?: Tone
  hint?: ReactNode; delta?: number | null; footer?: ReactNode; loading?: boolean
}) {
  return (
    <div className="panel panel-hover group p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow truncate">{label}</p>
          {loading ? (
            <div className="skeleton mt-3 h-7 w-20" />
          ) : (
            <p className="stat-value mt-2.5">{value}</p>
          )}
        </div>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ring-1 transition group-hover:scale-105 ${toneRing[tone]}`}>
          {icon}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-txt-muted">
        {delta !== undefined && delta !== null && (
          <span className={`inline-flex items-center gap-0.5 font-semibold ${delta >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {delta >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        )}
        <span className="truncate">{hint}</span>
      </div>
      {footer && <div className="mt-3 border-t border-white/[0.06] pt-2.5 text-[11px] text-txt-secondary">{footer}</div>}
    </div>
  )
}

/* ── Buttons / controls ─────────────────────────────────────────────────── */
export function IconButton({ children, label, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-txt-secondary transition hover:border-white/20 hover:bg-white/[0.07] hover:text-txt-primary disabled:opacity-40 ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ?? 'Toggle'}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-accent/80 shadow-glow' : 'bg-white/15'}`}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all duration-200 ${checked ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  )
}

export function Tabs<T extends string>({ tabs, active, onChange, size = 'md' }: {
  tabs: { key: T; label: string; count?: number }[]; active: T; onChange: (key: T) => void; size?: 'sm' | 'md'
}) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-white/[0.06] bg-ink-950/50 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => onChange(tab.key)}
          className={`rounded-md font-medium transition-all duration-200 ${size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'} ${
            active === tab.key ? 'bg-accent/15 text-accent shadow-[inset_0_0_0_1px_rgba(0,212,255,0.2)]' : 'text-txt-secondary hover:bg-white/[0.04] hover:text-txt-primary'
          }`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ml-1.5 text-[10px] opacity-70">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string
}) {
  return (
    <div className={`relative ${className}`}>
      <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" />
      </svg>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="input py-2 pl-9 pr-8 text-xs"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-txt-muted hover:text-txt-primary" aria-label="Clear search">
          <X size={13} />
        </button>
      )}
    </div>
  )
}

export function ProgressBar({ value, tone = 'accent', className = '' }: { value: number; tone?: 'accent' | 'success' | 'warning' | 'danger'; className?: string }) {
  const colors = {
    accent: 'from-accent/70 to-accent', success: 'from-emerald-500/60 to-emerald-400',
    warning: 'from-amber-500/60 to-amber-400', danger: 'from-red-500/60 to-red-400',
  }
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07] ${className}`}>
      <div
        className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ease-premium ${colors[tone]}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

/* ── Category icon ──────────────────────────────────────────────────────── */
export function CategoryIcon({ category, size = 14 }: { category: string; size?: number }) {
  const map: Record<string, ReactNode> = {
    pothole: <Construction size={size} />,
    garbage: <Trash2 size={size} />,
    streetlight: <Lightbulb size={size} />,
    drainage: <Waves size={size} />,
    water: <Droplets size={size} />,
    traffic: <TrafficCone size={size} />,
    other: <FileWarning size={size} />,
  }
  return <>{map[category] ?? <FileWarning size={size} />}</>
}

export function CategoryTag({ category }: { category: string }) {
  const meta = categoryMeta(category)
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium"
      style={{ borderColor: `${meta.color}33`, backgroundColor: `${meta.color}12`, color: meta.color }}
    >
      <CategoryIcon category={category} size={11} />
      {meta.short}
    </span>
  )
}

/* ── Avatar / modal / drawer ────────────────────────────────────────────── */
export function Avatar({ name, color = '#00D4FF', size = 32 }: { name?: string; color?: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-bold text-ink-950"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${color}, ${color}99)`, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  )
}

export function Modal({ open, onClose, title, subtitle, children, footer, width = 'max-w-lg' }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode
  children: ReactNode; footer?: ReactNode; width?: string
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-ink-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={onClose}>
      <div
        className={`animate-slide-up max-h-[92vh] w-full ${width} overflow-hidden rounded-t-2xl border border-white/10 bg-ink-850 shadow-2xl sm:rounded-2xl`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-txt-primary">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-txt-secondary">{subtitle}</p>}
          </div>
          <IconButton label="Close" onClick={onClose}><X size={16} /></IconButton>
        </header>
        <div className="max-h-[70vh] overflow-y-auto scroll-thin px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.07] bg-ink-900/60 px-5 py-3">{footer}</footer>}
      </div>
    </div>
  )
}

export function Drawer({ open, onClose, title, subtitle, children, footer }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[110] flex justify-end">
      <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="animate-slide-in-right relative flex h-full w-full max-w-md flex-col border-l border-white/10 bg-ink-850 shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-txt-primary">{title}</h3>
            {subtitle && <div className="mt-1 text-xs text-txt-secondary">{subtitle}</div>}
          </div>
          <IconButton label="Close panel" onClick={onClose}><X size={16} /></IconButton>
        </header>
        <div className="flex-1 overflow-y-auto scroll-thin px-5 py-4">{children}</div>
        {footer && <footer className="border-t border-white/[0.07] bg-ink-900/60 px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  )
}

/* ── States ─────────────────────────────────────────────────────────────── */
export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`animate-spin ${className}`} />
}

export function LoadingBlock({ rows = 3, className = '' }: { rows?: number; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <div className="skeleton h-9 w-9 rounded-lg" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3 w-2/5" />
            <div className="skeleton h-2.5 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-txt-muted">
        {icon ?? <Info size={18} />}
      </span>
      <div>
        <p className="text-sm font-medium text-txt-primary">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-sm text-xs text-txt-secondary">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-10 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-300"><AlertTriangle size={18} /></span>
      <p className="max-w-sm text-sm text-txt-secondary">{message}</p>
      {onRetry && <button type="button" className="btn-secondary" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function Field({ label, error, hint, htmlFor, children }: {
  label: string; error?: string; hint?: string; htmlFor?: string; children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">{label}</label>
      {children}
      {error ? <p className="mt-1 text-[11px] text-red-400">{error}</p> : hint ? <p className="mt-1 text-[11px] text-txt-muted">{hint}</p> : null}
    </div>
  )
}

/* ── Toasts ─────────────────────────────────────────────────────────────── */
type Toast = { id: number; title: string; description?: string; tone: 'success' | 'error' | 'info' }
const ToastContext = createContext<{ push: (t: Omit<Toast, 'id'>) => void } | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random()
    setToasts((current) => [...current, { ...toast, id }])
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4600)
  }, [])
  const value = useMemo(() => ({ push }), [push])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-[min(92vw,360px)] flex-col gap-2">
        {toasts.map((toast) => (
          <div key={toast.id} className="animate-slide-up pointer-events-auto flex items-start gap-3 rounded-xl border border-white/10 bg-ink-800/95 p-3 shadow-2xl backdrop-blur">
            <span className={`mt-0.5 shrink-0 ${toast.tone === 'success' ? 'text-emerald-400' : toast.tone === 'error' ? 'text-red-400' : 'text-accent'}`}>
              {toast.tone === 'success' ? <CheckCircle2 size={17} /> : toast.tone === 'error' ? <XCircle size={17} /> : <Info size={17} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-txt-primary">{toast.title}</p>
              {toast.description && <p className="mt-0.5 text-[11px] leading-relaxed text-txt-secondary">{toast.description}</p>}
            </div>
            <button type="button" onClick={() => setToasts((current) => current.filter((t) => t.id !== toast.id))} className="text-txt-muted hover:text-txt-primary" aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx.push
}

export function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        } catch { /* clipboard unavailable */ }
      }}
      className="inline-flex items-center gap-1 text-[11px] text-txt-muted transition hover:text-accent"
    >
      {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

// Local icon to avoid an extra import clash above.
function Copy({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  )
}
