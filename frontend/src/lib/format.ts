export const nf = new Intl.NumberFormat('en-IN')
export const number = (v: number | null | undefined) => (v === null || v === undefined ? '—' : nf.format(Math.round(v)))

export function compact(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  if (Math.abs(v) >= 10000000) return `${(v / 10000000).toFixed(1)}Cr`
  if (Math.abs(v) >= 100000) return `${(v / 100000).toFixed(1)}L`
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1)}k`
  return nf.format(v)
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined) return '—'
  return `${v.toFixed(digits)}%`
}

export function hours(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  if (value < 1) return `${Math.round(value * 60)} min`
  if (value < 24) return `${value.toFixed(1)} h`
  return `${(value / 24).toFixed(1)} d`
}

export function relativeTime(iso?: string | null): string {
  if (!iso) return '—'
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return '—'
  const diff = Date.now() - then
  const mins = Math.round(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.round(days / 30)
  if (months < 12) return `${months}mo ago`
  return `${Math.round(months / 12)}y ago`
}

export function dateTime(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
  })
}

export function dateShort(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export function timeOnly(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

export const STATUS_META: Record<string, { label: string; color: string; bg: string; text: string; dot: string }> = {
  submitted: { label: 'Submitted', color: '#94A3B8', bg: 'bg-slate-400/10', text: 'text-slate-300', dot: 'bg-slate-400' },
  verified: { label: 'Verified', color: '#38BDF8', bg: 'bg-sky-400/10', text: 'text-sky-300', dot: 'bg-sky-400' },
  assigned: { label: 'Assigned', color: '#F5A623', bg: 'bg-amber-400/10', text: 'text-amber-300', dot: 'bg-amber-400' },
  in_progress: { label: 'In progress', color: '#A78BFA', bg: 'bg-violet-400/10', text: 'text-violet-300', dot: 'bg-violet-400' },
  resolved: { label: 'Resolved', color: '#22C55E', bg: 'bg-emerald-400/10', text: 'text-emerald-300', dot: 'bg-emerald-400' },
  rejected: { label: 'Rejected', color: '#EF4444', bg: 'bg-red-400/10', text: 'text-red-300', dot: 'bg-red-400' },
  open: { label: 'Open', color: '#EF4444', bg: 'bg-red-400/10', text: 'text-red-300', dot: 'bg-red-400' },
  dispatched: { label: 'Dispatched', color: '#F5A623', bg: 'bg-amber-400/10', text: 'text-amber-300', dot: 'bg-amber-400' },
  en_route: { label: 'En route', color: '#38BDF8', bg: 'bg-sky-400/10', text: 'text-sky-300', dot: 'bg-sky-400' },
  on_scene: { label: 'On scene', color: '#A78BFA', bg: 'bg-violet-400/10', text: 'text-violet-300', dot: 'bg-violet-400' },
  closed: { label: 'Closed', color: '#22C55E', bg: 'bg-emerald-400/10', text: 'text-emerald-300', dot: 'bg-emerald-400' },
  available: { label: 'Available', color: '#22C55E', bg: 'bg-emerald-400/10', text: 'text-emerald-300', dot: 'bg-emerald-400' },
  collecting: { label: 'Collecting', color: '#22C55E', bg: 'bg-emerald-400/10', text: 'text-emerald-300', dot: 'bg-emerald-400' },
  in_service: { label: 'In service', color: '#22C55E', bg: 'bg-emerald-400/10', text: 'text-emerald-300', dot: 'bg-emerald-400' },
  delayed: { label: 'Delayed', color: '#F5A623', bg: 'bg-amber-400/10', text: 'text-amber-300', dot: 'bg-amber-400' },
  at_depot: { label: 'At depot', color: '#94A3B8', bg: 'bg-slate-400/10', text: 'text-slate-300', dot: 'bg-slate-400' },
  reported: { label: 'Reported', color: '#F5A623', bg: 'bg-amber-400/10', text: 'text-amber-300', dot: 'bg-amber-400' },
  scheduled: { label: 'Scheduled', color: '#38BDF8', bg: 'bg-sky-400/10', text: 'text-sky-300', dot: 'bg-sky-400' },
  collected: { label: 'Collected', color: '#22C55E', bg: 'bg-emerald-400/10', text: 'text-emerald-300', dot: 'bg-emerald-400' },
}

export const statusMeta = (status?: string) =>
  (status && STATUS_META[status]) || { label: status ?? '—', color: '#94A3B8', bg: 'bg-white/5', text: 'text-slate-300', dot: 'bg-slate-500' }

export const statusLabel = (status?: string) => statusMeta(status).label
export const prettyStatus = (status?: string) => (status ? status.replace(/_/g, ' ') : '—')

export const SEVERITY_META: Record<string, { label: string; color: string; text: string; bg: string; ring: string }> = {
  critical: { label: 'Critical', color: '#EF4444', text: 'text-red-300', bg: 'bg-red-500/10', ring: 'ring-red-500/30' },
  high: { label: 'High', color: '#F97316', text: 'text-orange-300', bg: 'bg-orange-500/10', ring: 'ring-orange-500/30' },
  medium: { label: 'Medium', color: '#F5A623', text: 'text-amber-300', bg: 'bg-amber-500/10', ring: 'ring-amber-500/30' },
  low: { label: 'Low', color: '#38BDF8', text: 'text-sky-300', bg: 'bg-sky-500/10', ring: 'ring-sky-500/30' },
}
export const severityMeta = (s?: string) => SEVERITY_META[s ?? ''] ?? { label: s ?? '—', color: '#94A3B8', text: 'text-slate-300', bg: 'bg-white/5', ring: 'ring-white/10' }

export const CATEGORY_META: Record<string, { label: string; short: string; color: string }> = {
  pothole: { label: 'Road damage', short: 'Pothole', color: '#F5A623' },
  garbage: { label: 'Garbage / waste', short: 'Garbage', color: '#22C55E' },
  streetlight: { label: 'Street lighting', short: 'Lighting', color: '#38BDF8' },
  drainage: { label: 'Drainage', short: 'Drainage', color: '#A78BFA' },
  water: { label: 'Water supply', short: 'Water', color: '#00D4FF' },
  traffic: { label: 'Traffic & signals', short: 'Traffic', color: '#F472B6' },
  other: { label: 'Other civic issue', short: 'Other', color: '#94A3B8' },
}
export const categoryMeta = (key?: string) =>
  CATEGORY_META[key ?? ''] ?? { label: key ?? 'Issue', short: key ?? 'Issue', color: '#94A3B8' }

export const initials = (name?: string) =>
  (name ?? '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

export function istNow(): string {
  return new Date().toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  })
}

export function istDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
  })
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') search.set(k, String(v))
  })
  const s = search.toString()
  return s ? `?${s}` : ''
}
