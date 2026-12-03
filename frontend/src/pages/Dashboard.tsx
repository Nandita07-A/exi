import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, Building2, Bus, CheckCircle2, CircleAlert,
  ClipboardList, Clock3, Construction, Gauge, MapPin, Plus, Radio, RefreshCw, ShieldCheck,
  Siren, Trash2, TrendingUp, Truck, Users, Waves, Zap,
} from 'lucide-react'
import { api } from '../lib/api'
import { useApi, useInterval } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { CategoryMeta, Complaint, DashboardData, Ward } from '../lib/types'
import { compact, hours, number, pct, relativeTime, severityMeta, statusMeta } from '../lib/format'
import { Avatar, Badge, CategoryTag, DemoBadge, EmptyState, ErrorState, Panel, ProgressBar, SectionHeading, StatCard, Tabs, useToast } from '../components/ui'
import { CategoryBars, DonutChart, GaugeChart, TrendChart, WardBars } from '../components/charts'
import ComplaintTable from '../components/ComplaintTable'
import ComplaintDrawer from '../components/ComplaintDrawer'
import ComplaintFormModal from '../components/ComplaintForm'

function greeting(): string {
  const hour = Number(new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }))
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const INFRA_TONE: Record<string, { color: string; bg: string; text: string; label: string }> = {
  operational: { color: '#22C55E', bg: 'bg-emerald-500/10', text: 'text-emerald-300', label: 'Operational' },
  degraded: { color: '#F5A623', bg: 'bg-amber-500/10', text: 'text-amber-300', label: 'Degraded' },
  critical: { color: '#EF4444', bg: 'bg-red-500/10', text: 'text-red-300', label: 'Critical' },
}

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [tab, setTab] = useState<'trend' | 'wards'>('trend')
  const [selected, setSelected] = useState<number | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [meta, setMeta] = useState<{ categories: CategoryMeta[]; wards: string[] }>({ categories: [], wards: [] })
  const { data, loading, error, reload } = useApi<DashboardData>((signal) => api.get<DashboardData>('/api/dashboard', signal), [])

  useInterval(reload, 90000)

  useApi(async () => {
    const [m] = await Promise.all([api.get<{ categories: CategoryMeta[]; wards: string[] }>('/api/complaints/meta')])
    setMeta({ categories: m.categories, wards: m.wards.map((w: unknown) => (typeof w === 'string' ? w : (w as Ward).name)) })
    return m
  }, [])

  const kpis = data?.kpis
  const statusData = useMemo(() => {
    const palette: Record<string, string> = {
      submitted: '#94A3B8', verified: '#38BDF8', assigned: '#F5A623',
      in_progress: '#A78BFA', resolved: '#22C55E', rejected: '#EF4444',
    }
    return (data?.statusMix ?? []).filter((item) => item.count > 0).map((item) => ({
      name: statusMeta(item.status).label, value: item.count, color: palette[item.status ?? ''] ?? '#64748B',
    }))
  }, [data?.statusMix])

  const categoryData = useMemo(() => (data?.categories ?? []).map((item) => ({
    name: item.label ?? item.key ?? '', value: item.count,
    color: item.key === 'pothole' ? '#F5A623' : item.key === 'garbage' ? '#22C55E'
      : item.key === 'streetlight' ? '#38BDF8' : item.key === 'drainage' ? '#A78BFA'
      : item.key === 'water' ? '#00D4FF' : item.key === 'traffic' ? '#F472B6' : '#94A3B8',
  })), [data?.categories])

  const onboarding = !kpis && loading

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      {/* Hero strip */}
      <section className="panel relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-radial-glow opacity-70" />
        <div className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-grid-faint bg-grid opacity-30" />
        <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success" dot>Live operations</Badge>
              <span className="chip"><Building2 size={11} className="text-accent" /> BBMP · Bengaluru</span>
              <span className="chip"><Users size={11} /> {number(kpis?.citizens)} citizens</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight sm:text-[28px]">
              {greeting()}, {user?.name?.split(' ')[0]}
            </h1>
            <p className="mt-1 max-w-2xl text-[12.5px] text-txt-secondary">
              {kpis ? (
                <>
                  <strong className="text-txt-primary">{number(kpis.openComplaints)}</strong> complaints open across 16 wards ·{' '}
                  <strong className="text-gold">{number(kpis.activePotholes)}</strong> active road defects ·{' '}
                  <strong className="text-emerald-300">{pct(kpis.slaCompliance, 0)}</strong> of closures within SLA.
                </>
              ) : 'Loading the operational picture…'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary text-[12px]" onClick={() => { reload(); toast({ title: 'Command feed refreshed', tone: 'info' }) }}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button type="button" className="btn-secondary text-[12px]" onClick={() => setFormOpen(true)}>
              <Plus size={14} /> New complaint
            </button>
            <Link to="/roadtrace" className="btn-primary text-[12px]"><Construction size={14} /> RoadTrace AI</Link>
          </div>
        </div>
      </section>

      {error && <Panel><ErrorState message={error} onRetry={reload} /></Panel>}

      {/* KPI grid */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total civic complaints" value={number(kpis?.totalComplaints)} icon={<ClipboardList size={17} />}
          tone="accent" loading={onboarding}
          hint={`${number(kpis?.newThisWeek)} new this week`}
          footer={<div className="flex items-center justify-between"><span>Resolution rate</span><span className="font-mono text-emerald-300">{pct(kpis?.resolutionRate, 0)}</span></div>}
        />
        <StatCard
          label="Active pothole reports" value={number(kpis?.activePotholes)} icon={<Construction size={17} />}
          tone="warning" loading={onboarding}
          hint={`${number(kpis?.potholeReports)} road defects all-time`}
          footer={<div className="flex items-center justify-between"><span>High / critical open</span><span className="font-mono text-red-300">{number(kpis?.criticalOpen)}</span></div>}
        />
        <StatCard
          label="Resolved complaints" value={number(kpis?.resolvedComplaints)} icon={<CheckCircle2 size={17} />}
          tone="success" loading={onboarding}
          hint={`${number(kpis?.resolvedThisWeek)} resolved this week`}
          footer={<div className="flex items-center justify-between"><span>Avg. resolution</span><span className="font-mono text-txt-primary">{hours(kpis?.avgResolutionHours)}</span></div>}
        />
        <StatCard
          label="SLA compliance" value={pct(kpis?.slaCompliance, 0)} icon={<Gauge size={17} />}
          tone={((kpis?.slaCompliance ?? 0) >= 75 ? 'sky' : 'danger') as 'sky' | 'danger'} loading={onboarding}
          hint={`${number(kpis?.overdueComplaints)} complaints past 72h`}
          footer={
            <div className="space-y-1">
              <ProgressBar value={kpis?.slaCompliance ?? 0} tone={(kpis?.slaCompliance ?? 0) >= 75 ? 'success' : 'warning'} />
              <span className="block text-[9.5px] uppercase tracking-wider text-txt-muted">Target ≥ 80%</span>
            </div>
          }
        />
      </div>

      {/* Charts row */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          eyebrow="Volume & throughput"
          title="Complaint flow · last 30 days"
          subtitle="Reported vs resolved with a 7-day moving average"
          action={<Tabs size="sm" tabs={[{ key: 'trend', label: 'Trend' }, { key: 'wards', label: 'Wards' }]} active={tab} onChange={setTab} />}
        >
          {loading ? <div className="skeleton h-[220px] w-full" /> : tab === 'trend' ? (
            <TrendChart data={data?.trend ?? []} />
          ) : (
            <WardBars data={data?.wards ?? []} />
          )}
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3">
            {[
              { label: 'Reported (30d)', value: number((data?.trend ?? []).reduce((sum, point) => sum + point.submitted, 0)) },
              { label: 'Resolved (30d)', value: number((data?.trend ?? []).reduce((sum, point) => sum + point.resolved, 0)) },
              { label: 'Backlog', value: number(kpis?.openComplaints), tone: 'text-gold' },
            ].map((item) => (
              <div key={item.label}>
                <p className="text-[9px] uppercase tracking-[0.14em] text-txt-muted">{item.label}</p>
                <p className={`mt-0.5 font-mono text-sm font-semibold ${item.tone ?? 'text-txt-primary'}`}>{item.value}</p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel eyebrow="Status distribution" title="Where complaints stand" subtitle="All records in the municipal database">
          {loading ? <div className="skeleton h-[200px] w-full" /> : (
            <>
              <DonutChart data={statusData} centerLabel="complaints" centerValue={number(kpis?.totalComplaints)} height={190} />
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
                {statusData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-[10.5px]">
                    <span className="flex items-center gap-1.5 text-txt-secondary">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.color }} /> {item.name}
                    </span>
                    <span className="font-mono text-txt-primary">{number(item.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Panel>
      </div>

      {/* Category + performance + infra */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel eyebrow="Category mix" title="Issues by civic category" subtitle="Reported vs resolved" action={<Link to="/analytics" className="text-[10.5px] text-accent hover:underline">Details</Link>}>
          {loading ? <div className="skeleton h-[240px] w-full" /> : <CategoryBars data={data?.categories ?? []} />}
        </Panel>

        <Panel eyebrow="Area intelligence" title="Ward performance" subtitle="Top wards by complaint volume" action={<Link to="/analytics" className="text-[10.5px] text-accent hover:underline">All wards</Link>}>
          {loading ? <div className="skeleton h-[240px] w-full" /> : (
            <div className="space-y-2.5">
              {(data?.wards ?? []).slice(0, 6).map((ward) => (
                <div key={ward.ward}>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="truncate text-txt-secondary">{ward.ward}</span>
                    <span className="ml-2 shrink-0 font-mono text-[10px] text-txt-muted">{ward.resolved}/{ward.total} · {pct(ward.resolutionRate, 0)}</span>
                  </div>
                  <ProgressBar value={ward.resolutionRate ?? 0} tone={(ward.resolutionRate ?? 0) >= 70 ? 'success' : (ward.resolutionRate ?? 0) >= 50 ? 'warning' : 'danger'} />
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel eyebrow="Infrastructure" title="City systems status" subtitle="Derived from live complaint pressure" action={<Badge tone="accent">Auto</Badge>}>
          {loading ? <div className="skeleton h-[240px] w-full" /> : (
            <div className="space-y-2">
              {(data?.infrastructure ?? []).map((system) => {
                const tone = INFRA_TONE[system.status] ?? INFRA_TONE.operational
                return (
                  <div key={system.system} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full`} style={{ background: tone.color, boxShadow: `0 0 8px ${tone.color}` }} />
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-medium text-txt-primary">{system.system}</p>
                        <p className="truncate text-[9.5px] text-txt-muted">{system.metric}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wider ${tone.bg} ${tone.text}`}>{tone.label}</span>
                  </div>
                )
              })}
            </div>
          )}
        </Panel>
      </div>

      {/* Services snapshot */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Link to="/bus" className="panel panel-hover group p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Public transport</p>
              <p className="mt-1.5 text-lg font-semibold">{number(data?.transport.routes)} routes · {number(data?.transport.vehicles)} vehicles</p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent/10 text-accent ring-1 ring-accent/20"><Bus size={16} /></span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <DemoBadge label="Simulated feed" />
            <span className="text-[10px] text-txt-muted">Avg headway {data?.transport.avgFrequencyMin ?? '—'} min</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-2.5 text-[10px]">
            <div><p className="text-txt-muted">Stops</p><p className="font-mono text-txt-primary">{number(data?.transport.stops)}</p></div>
            <div><p className="text-txt-muted">In service</p><p className="font-mono text-emerald-300">{number(data?.transport.inService)}</p></div>
            <div><p className="text-txt-muted">Occupancy</p><p className="font-mono text-txt-primary">{number(data?.transport.avgOccupancy)}%</p></div>
          </div>
          <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-accent opacity-0 transition group-hover:opacity-100">Open module <ArrowUpRight size={11} /></span>
        </Link>

        <Link to="/emergency" className="panel panel-hover group p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Emergency response</p>
              <p className="mt-1.5 text-lg font-semibold">{number(data?.emergency.available)} units available</p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-red-500/10 text-red-300 ring-1 ring-red-500/20"><Siren size={16} /></span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="chip border-red-500/25 bg-red-500/10 text-red-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" /> {number(data?.emergency.activeRequests)} active</span>
            <span className="text-[10px] text-txt-muted">Avg ETA {data?.emergency.avgEtaMin ?? '—'} min</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-2.5 text-[10px]">
            <div><p className="text-txt-muted">Ambulance</p><p className="font-mono text-txt-primary">{data?.emergency.byKind?.ambulance ?? 0}</p></div>
            <div><p className="text-txt-muted">Fire</p><p className="font-mono text-txt-primary">{data?.emergency.byKind?.fire ?? 0}</p></div>
            <div><p className="text-txt-muted">Police</p><p className="font-mono text-txt-primary">{data?.emergency.byKind?.police ?? 0}</p></div>
          </div>
          <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-accent opacity-0 transition group-hover:opacity-100">Open module <ArrowUpRight size={11} /></span>
        </Link>

        <Link to="/waste" className="panel panel-hover group p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Waste intelligence</p>
              <p className="mt-1.5 text-lg font-semibold">{number(data?.waste.collecting)} vehicles collecting</p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/20"><Trash2 size={16} /></span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="chip border-emerald-500/25 bg-emerald-500/10 text-emerald-300">{number(data?.waste.pending)} pending</span>
            <span className="text-[10px] text-txt-muted">Bin fill avg {number(data?.waste.avgFill)}%</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-2.5 text-[10px]">
            <div><p className="text-txt-muted">Vehicles</p><p className="font-mono text-txt-primary">{number(data?.waste.vehicles)}</p></div>
            <div><p className="text-txt-muted">Collected</p><p className="font-mono text-emerald-300">{number(data?.waste.collected)}</p></div>
            <div><p className="text-txt-muted">Est. tonnes</p><p className="font-mono text-txt-primary">{number(data?.waste.tonnesThisWeek)}</p></div>
          </div>
          <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-accent opacity-0 transition group-hover:opacity-100">Open module <ArrowUpRight size={11} /></span>
        </Link>
      </div>

      {/* Recent + activity */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          eyebrow="Latest signals"
          title="Recent complaints"
          subtitle="Click a row to open the full record"
          action={<Link to="/complaints" className="inline-flex items-center gap-1 text-[10.5px] text-accent hover:underline">View all <ArrowRight size={11} /></Link>}
          bodyClassName="px-2 pb-2 sm:px-3"
        >
          <ComplaintTable
            items={data?.recentComplaints ?? []}
            loading={loading}
            compact
            onSelect={(complaint: Complaint) => setSelected(complaint.id)}
          />
        </Panel>

        <div className="space-y-3">
          <Panel eyebrow="Operations log" title="Activity stream" action={<Badge tone="accent">Live</Badge>} bodyClassName="p-0">
            <div className="max-h-[280px] overflow-y-auto scroll-thin">
              {(data?.activity ?? []).map((entry) => (
                <div key={entry.id} className="flex gap-2.5 border-b border-white/[0.04] px-4 py-2.5 last:border-0">
                  <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md ${
                    entry.action.includes('resolved') ? 'bg-emerald-500/10 text-emerald-300'
                    : entry.action.includes('assign') ? 'bg-amber-500/10 text-amber-300'
                    : entry.action.includes('emergency') ? 'bg-red-500/10 text-red-300'
                    : 'bg-accent/10 text-accent'
                  }`}>
                    {entry.action.includes('resolved') ? <CheckCircle2 size={12} />
                      : entry.action.includes('assign') ? <Users size={12} />
                      : entry.action.includes('emergency') ? <Siren size={12} />
                      : <Activity size={12} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] text-txt-primary">{entry.detail ?? entry.action}</p>
                    <p className="text-[9px] uppercase tracking-wider text-txt-muted">{entry.actor} · {relativeTime(entry.createdAt)}</p>
                  </div>
                </div>
              ))}
              {!loading && (data?.activity ?? []).length === 0 && <EmptyState title="No activity yet" />}
            </div>
          </Panel>

          <Panel eyebrow="Attention" title="Needs review" subtitle="High severity complaints still open">
            <div className="space-y-2">
              {(data?.recentComplaints ?? []).filter((c) => c.status !== 'resolved' && (c.severity === 'critical' || c.severity === 'high')).slice(0, 3).map((complaint) => (
                <button
                  key={complaint.id}
                  type="button"
                  onClick={() => setSelected(complaint.id)}
                  className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 text-left transition hover:border-red-500/25 hover:bg-red-500/[0.04]"
                >
                  <p className="line-clamp-1 text-[11px] font-medium text-txt-primary">{complaint.title}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <span className={`text-[9.5px] ${severityMeta(complaint.severity).text}`}>{severityMeta(complaint.severity).label} priority</span>
                    <span className="text-[9px] text-txt-muted">{relativeTime(complaint.createdAt)}</span>
                  </div>
                </button>
              ))}
              {(data?.recentComplaints ?? []).filter((c) => c.status !== 'resolved' && (c.severity === 'critical' || c.severity === 'high')).length === 0 && !loading && (
                <p className="py-4 text-center text-[11px] text-txt-muted">No high-severity open complaints. Nice.</p>
              )}
            </div>
            <Link to="/complaints?severity=critical" className="mt-2.5 inline-flex items-center gap-1 text-[10px] text-accent hover:underline">Open critical queue <ArrowUpRight size={11} /></Link>
          </Panel>
        </div>
      </div>

      <Panel eyebrow="Data integrity" title="What this dashboard shows" bodyClassName="p-4">
        <div className="grid gap-3 text-[11px] text-txt-secondary sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5"><p className="font-medium text-txt-primary">Live database</p><p className="mt-0.5 leading-relaxed">Every figure is aggregated with SQL from the seeded municipal database, not hard-coded.</p></div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5"><p className="font-medium text-txt-primary">Demonstration records</p><p className="mt-0.5 leading-relaxed">Citizen complaints, officers and wards are realistic demo data for Bengaluru.</p></div>
          <div className="rounded-lg border border-gold/20 bg-gold/[0.04] p-2.5"><p className="font-medium text-gold">Simulated feeds</p><p className="mt-0.5 leading-relaxed">Bus, emergency and waste vehicle positions are synthetic and badged as such.</p></div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5"><p className="font-medium text-txt-primary">No false claims</p><p className="mt-0.5 leading-relaxed">URBINIX is not connected to official BBMP, BMTC or emergency systems.</p></div>
        </div>
      </Panel>

      <ComplaintDrawer complaintId={selected} onClose={() => setSelected(null)} onUpdated={() => reload()} />
      <ComplaintFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onCreated={(complaint) => { reload(); navigate(`/complaints/${complaint.id}`) }}
        categories={meta.categories}
        wards={meta.wards}
      />
    </div>
  )
}
