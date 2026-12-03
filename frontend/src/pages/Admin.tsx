import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity, ArrowRight, ArrowUpRight, Building2, CheckCircle2, Database, Download, FileText,
  Gauge, LayoutDashboard, RefreshCw, ShieldCheck, Users, Workflow, ClipboardCheck,
} from 'lucide-react'
import { api } from '../lib/api'
import { useApi, useInterval } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { AdminStats, Complaint } from '../lib/types'
import { hours, number, pct, relativeTime } from '../lib/format'
import { Avatar, Badge, ErrorState, Panel, ProgressBar, SectionHeading, StatCard, useToast } from '../components/ui'
import ComplaintTable from '../components/ComplaintTable'
import ComplaintDrawer from '../components/ComplaintDrawer'

export default function AdminPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [selected, setSelected] = useState<number | null>(null)
  const [triageTab, setTriageTab] = useState<'open' | 'recent'>('open')

  const { data: stats, loading: statsLoading, error: statsError, reload: reloadStats } = useApi<AdminStats>(
    (signal) => api.get<AdminStats>('/api/admin/stats', signal), [],
  )
  const { data: activity, reload: reloadActivity } = useApi<{ items: { id: number; actor: string; action: string; detail?: string; createdAt: string }[] }>(
    (signal) => api.get('/api/admin/activity?limit=24', signal), [],
  )
  const { data: openQueue, reload: reloadOpen } = useApi<{ items: Complaint[]; total: number }>(
    (signal) => api.get('/api/complaints?status=open&limit=8', signal), [],
  )
  const { data: recentQueue, reload: reloadRecent } = useApi<{ items: Complaint[]; total: number }>(
    (signal) => api.get('/api/complaints?limit=8', signal), [],
  )

  useInterval(() => { reloadStats(); reloadOpen() }, 60000)

  const refreshAll = () => { reloadStats(); reloadOpen(); reloadRecent(); reloadActivity(); toast({ title: 'Admin feed refreshed', tone: 'info' }) }
  const kpis = stats?.kpis

  const exportRegister = async () => {
    try {
      const response = await fetch('/api/analytics/export.csv', {
        headers: { Authorization: `Bearer ${localStorage.getItem('uribinix.token') ?? ''}` },
      })
      if (!response.ok) throw new Error('failed')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'uribinix-complaint-register.csv'
      link.click()
      URL.revokeObjectURL(url)
      toast({ title: 'Complaint register exported', tone: 'success' })
    } catch {
      toast({ title: 'Export failed', description: 'Try again shortly.', tone: 'error' })
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SectionHeading
        eyebrow="Administration"
        title="Admin command centre"
        description="Triage the complaint queue, monitor department performance and audit every action taken on the platform."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary text-[11px]" onClick={refreshAll}><RefreshCw size={13} /> Refresh</button>
            <button type="button" className="btn-secondary text-[11px]" onClick={exportRegister}><Download size={13} /> Export register</button>
            <Link to="/complaints" className="btn-primary text-[11px]"><ClipboardCheck size={13} /> Complaint queue</Link>
          </div>
        }
      />

      {statsError && <Panel><ErrorState message={statsError} onRetry={reloadStats} /></Panel>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Platform users" value={number(stats?.users.total)} icon={<Users size={16} />} tone="accent" loading={statsLoading}
          hint={`${stats?.users.byRole.citizen ?? 0} citizens · ${stats?.users.byRole.officer ?? 0} officers`} />
        <StatCard label="Open complaint queue" value={number(kpis?.openComplaints)} icon={<Workflow size={16} />} tone="warning" loading={statsLoading}
          hint={`${number(kpis?.criticalOpen)} high or critical`} />
        <StatCard label="Resolved all-time" value={number(kpis?.resolvedComplaints)} icon={<CheckCircle2 size={16} />} tone="success" loading={statsLoading}
          hint={`${pct(kpis?.resolutionRate, 0)} resolution rate`} />
        <StatCard label="SLA compliance" value={pct(kpis?.slaCompliance, 0)} icon={<Gauge size={16} />} tone="sky" loading={statsLoading}
          hint={`${number(kpis?.overdueComplaints)} overdue beyond 72h`} />
      </div>

      {user?.role === 'admin' && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { to: '/admin/users', icon: <Users size={16} />, title: 'Users & roles', body: 'Create accounts, change roles, deactivate access.' },
            { to: '/analytics', icon: <LayoutDashboard size={16} />, title: 'Analytics', body: 'Ward scorecards, officer workload, hotspots.' },
            { to: '/complaints', icon: <FileText size={16} />, title: 'Complaint register', body: 'Filter, review evidence and update status.' },
            { to: '/city-twin', icon: <Building2 size={16} />, title: 'Digital twin', body: 'Inspect the city and open complaints spatially.' },
          ].map((action) => (
            <Link key={action.to} to={action.to} className="panel panel-hover flex items-center gap-3 p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent ring-1 ring-accent/20">{action.icon}</span>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium text-txt-primary">{action.title}</p>
                <p className="truncate text-[10px] text-txt-secondary">{action.body}</p>
              </div>
              <ArrowUpRight size={13} className="ml-auto shrink-0 text-txt-muted" />
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-[1.4fr_0.6fr]">
        <Panel
          eyebrow="Triage"
          title={triageTab === 'open' ? 'Open complaint queue' : 'Recently filed'}
          subtitle={triageTab === 'open' ? `${number(openQueue?.total)} complaints awaiting closure` : 'Newest reports across all wards'}
          action={
            <div className="flex gap-1">
              <button type="button" onClick={() => setTriageTab('open')} className={`rounded px-2 py-1 text-[10px] ${triageTab === 'open' ? 'bg-accent/15 text-accent' : 'text-txt-muted'}`}>Open</button>
              <button type="button" onClick={() => setTriageTab('recent')} className={`rounded px-2 py-1 text-[10px] ${triageTab === 'recent' ? 'bg-accent/15 text-accent' : 'text-txt-muted'}`}>Recent</button>
            </div>
          }
          bodyClassName="p-2"
        >
          <ComplaintTable
            items={triageTab === 'open' ? openQueue?.items ?? [] : recentQueue?.items ?? []}
            loading={statsLoading}
            onSelect={(complaint) => setSelected(complaint.id)}
          />
          <Link to="/complaints?status=open" className="mt-2 inline-flex items-center gap-1 px-2 text-[10px] text-accent hover:underline">
            Open full queue <ArrowRight size={11} />
          </Link>
        </Panel>

        <div className="space-y-3">
          <Panel eyebrow="System" title="Deployment" bodyClassName="p-4">
            <div className="space-y-2 text-[10.5px]">
              <div className="flex items-center justify-between"><span className="text-txt-muted">City</span><span className="text-txt-primary">{stats?.system.city}</span></div>
              <div className="flex items-center justify-between"><span className="text-txt-muted">Database</span><span className="inline-flex items-center gap-1 text-txt-primary"><Database size={10} /> {stats?.system.database}</span></div>
              <div className="flex items-center justify-between"><span className="text-txt-muted">Data mode</span><span className="text-txt-primary">{stats?.system.dataMode}</span></div>
              <div className="flex items-center justify-between"><span className="text-txt-muted">Signed in as</span><span className="text-txt-primary capitalize">{user?.role}</span></div>
              <div className="flex items-center justify-between"><span className="text-txt-muted">API</span><span className="inline-flex items-center gap-1 text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> healthy</span></div>
            </div>
            <a href="/api/health" target="_blank" rel="noreferrer" className="mt-2.5 inline-flex items-center gap-1 text-[10px] text-accent hover:underline"><ShieldCheck size={11} /> Health endpoint</a>
          </Panel>

          <Panel eyebrow="Accountability" title="Platform activity" bodyClassName="p-0">
            <div className="max-h-[290px] overflow-y-auto scroll-thin">
              {(activity?.items ?? []).slice(0, 10).map((entry) => (
                <div key={entry.id} className="border-b border-white/[0.04] px-3 py-2 last:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 truncate text-[10px] text-txt-primary"><Activity size={10} className="shrink-0 text-accent" /> {entry.action}</span>
                    <span className="shrink-0 text-[8.5px] uppercase tracking-wider text-txt-muted">{relativeTime(entry.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[9.5px] text-txt-secondary">{entry.detail ?? '—'}</p>
                  <p className="auth mt-0.5 text-[8.5px] text-txt-muted">{entry.actor}</p>
                </div>
              ))}
              {!activity?.items.length && <p className="px-3 py-6 text-center text-[10.5px] text-txt-muted">No activity recorded.</p>}
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel eyebrow="Department performance" title="Officer workload" subtitle="Assignments and closure rate" bodyClassName="p-0">
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[520px] text-left">
              <thead>
                <tr className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.14em] text-txt-muted">
                  <th className="px-4 py-2 font-medium">Officer</th>
                  <th className="px-2 py-2 font-medium">Department</th>
                  <th className="px-2 py-2 text-right font-medium">Assigned</th>
                  <th className="px-2 py-2 text-right font-medium">Open</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {(stats?.officers ?? []).map((officer) => (
                  <tr key={officer.id} className="table-row">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <Avatar name={officer.name} size={22} />
                        <div className="min-w-0">
                          <p className="truncate text-[10.5px] text-txt-primary">{officer.name}</p>
                          <p className="truncate text-[8.5px] text-txt-muted">{officer.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-[9.5px] text-txt-secondary">{officer.department?.replace('BBMP ', '') ?? '—'}</td>
                    <td className="px-2 py-2 text-right font-mono text-[10px] text-txt-primary">{officer.assigned}</td>
                    <td className="px-2 py-2 text-right font-mono text-[10px] text-gold">{officer.open}</td>
                    <td className="px-2 py-2"><Badge tone={officer.isActive ? 'success' : 'danger'} dot>{officer.isActive ? 'active' : 'disabled'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {user?.role === 'admin' && (
            <div className="border-t border-white/[0.06] px-4 py-2">
              <Link to="/admin/users" className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline">Manage users & roles <ArrowRight size={11} /></Link>
            </div>
          )}
        </Panel>

        <Panel eyebrow="Coverage" title="Ward load" subtitle="Open pressure across the city" bodyClassName="p-4">
          <div className="space-y-2">
            {(stats?.wards ?? []).map((ward) => (
              <div key={ward.ward}>
                <div className="flex justify-between text-[10px]">
                  <span className="text-txt-secondary">{ward.ward}</span>
                  <span className="font-mono text-txt-muted">{ward.open} open · {pct(ward.resolutionRate, 0)} resolved</span>
                </div>
                <ProgressBar value={ward.resolutionRate ?? 0} tone={(ward.resolutionRate ?? 0) >= 65 ? 'success' : (ward.resolutionRate ?? 0) >= 45 ? 'warning' : 'danger'} />
              </div>
            ))}
          </div>
          <p className="mt-3 border-t border-white/[0.06] pt-2 text-[9.5px] text-txt-muted">
            Average age of open complaints: <span className="font-mono text-txt-secondary">{hours(kpis?.avgResolutionHours)}</span> · resolution baseline.
          </p>
        </Panel>
      </div>

      <Panel eyebrow="Governance" title="Administrative responsibilities" bodyClassName="p-4">
        <div className="grid gap-3 text-[10.5px] leading-relaxed text-txt-secondary sm:grid-cols-3">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
            <p className="font-medium text-txt-primary">Every action is audited</p>
            <p className="mt-0.5">Assignments, status changes, user edits and dispatches append to <code>activity_logs</code> with actor, IP and timestamp.</p>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
            <p className="font-medium text-txt-primary">Transitions are enforced</p>
            <p className="mt-0.5">The API rejects illegal status changes (for example submitted → resolved) and non-staff updates.</p>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
            <p className="font-medium text-txt-primary">Least privilege</p>
            <p className="mt-0.5">Only administrators can manage users or change roles; officers can triage assigned complaints.</p>
          </div>
        </div>
      </Panel>

      <ComplaintDrawer
        complaintId={selected}
        onClose={() => setSelected(null)}
        onUpdated={() => { reloadStats(); reloadOpen(); reloadRecent() }}
      />
    </div>
  )
}
