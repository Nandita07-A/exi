import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, CalendarClock, CheckCircle2, Clock3, FileText, MapPin, ShieldCheck, Sparkles, UserRound,
} from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { Complaint } from '../lib/types'
import { categoryMeta, dateTime, hours, relativeTime, severityMeta, statusLabel, statusMeta } from '../lib/format'
import { Badge, CategoryTag, CopyButton, ErrorState, Panel, ProgressBar, Spinner } from '../components/ui'
import MapView from '../components/MapView'
import ComplaintDrawer from '../components/ComplaintDrawer'

export default function ComplaintDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const [manageOpen, setManageOpen] = useState(false)
  const { data: complaint, loading, error, reload } = useApi<Complaint>(
    (signal) => api.get<Complaint>(`/api/complaints/${id}`, signal), [id],
  )
  const isStaff = user?.role === 'admin' || user?.role === 'officer'
  const status = statusMeta(complaint?.status)
  const severity = severityMeta(complaint?.severity)

  const progress = complaint?.status === 'resolved' ? 100
    : complaint?.status === 'in_progress' ? 72
    : complaint?.status === 'assigned' ? 48
    : complaint?.status === 'verified' ? 28 : 10

  if (loading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center gap-3 py-24 text-txt-secondary">
        <Spinner size={20} className="text-accent" /> Loading complaint record…
      </div>
    )
  }

  if (error || !complaint) {
    return (
      <div className="mx-auto max-w-2xl pt-10">
        <Panel><ErrorState message={error ?? 'Complaint not found'} onRetry={reload} /></Panel>
        <Link to="/complaints" className="btn-secondary mt-3"><ArrowLeft size={14} /> Back to complaints</Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <Link to="/complaints" className="inline-flex items-center gap-1.5 text-[11px] text-txt-muted transition hover:text-txt-primary">
        <ArrowLeft size={13} /> All complaints
      </Link>

      <div className="panel relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-radial-glow opacity-40" />
        <div className="relative flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-accent">{complaint.ref}</span>
              <CopyButton value={complaint.ref} />
              <CategoryTag category={complaint.category} />
              <Badge tone={complaint.severity === 'critical' ? 'danger' : complaint.severity === 'high' ? 'warning' : 'info'}>{severity.label}</Badge>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${status.bg} ${status.text}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} /> {status.label}
              </span>
            </div>
            <h1 className="mt-2.5 text-xl font-bold tracking-tight sm:text-2xl">{complaint.title}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-txt-secondary">
              <span className="inline-flex items-center gap-1"><MapPin size={11} /> {complaint.address ?? complaint.ward}</span>
              <span className="inline-flex items-center gap-1"><UserRound size={11} /> {complaint.citizen}</span>
              <span className="inline-flex items-center gap-1"><CalendarClock size={11} /> Filed {dateTime(complaint.createdAt)}</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {isStaff && (
              <button type="button" className="btn-primary text-[12px]" onClick={() => setManageOpen(true)}>
                <ShieldCheck size={14} /> Manage complaint
              </button>
            )}
            <Link to="/city-twin" className="btn-secondary text-[12px]"><MapPin size={13} /> View on twin</Link>
          </div>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-3">
          <Panel eyebrow="Citizen report" title="Issue details" bodyClassName="p-4">
            <p className="text-[12.5px] leading-relaxed text-txt-secondary">{complaint.description}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-[11.5px] sm:grid-cols-4">
              {[
                ['Category', categoryMeta(complaint.category).label],
                ['Ward', complaint.ward ?? '—'],
                ['Department', complaint.department ?? 'Pending triage'],
                ['Assigned officer', complaint.assignee ?? 'Unassigned'],
                ['Priority', `P${complaint.priority}`],
                ['SLA', `${complaint.slaHours ?? 72} hours`],
                ['Coordinates', `${complaint.lat.toFixed(4)}, ${complaint.lng.toFixed(4)}`],
                ['Age', relativeTime(complaint.createdAt)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="eyebrow">{label}</dt>
                  <dd className="mt-0.5 text-txt-primary">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          {complaint.imageUrl && (
            <Panel eyebrow="Evidence" title="Attached photograph" subtitle={complaint.detectionId ? 'RoadTrace detection evidence — annotated by the inference engine' : 'Citizen-supplied evidence'} bodyClassName="p-3">
              <img src={complaint.imageUrl} alt="Complaint evidence" className="max-h-[420px] w-full rounded-lg border border-white/[0.07] object-contain bg-ink-950" />
              {complaint.detectionId && (
                <Link to="/roadtrace" className="mt-2 inline-flex items-center gap-1 text-[10.5px] text-accent hover:underline">
                  <Sparkles size={11} /> View RoadTrace detection
                </Link>
              )}
            </Panel>
          )}

          <Panel eyebrow="Audit trail" title="Complaint journey" bodyClassName="p-4">
            <ol className="relative space-y-4 border-l border-white/10 pl-5">
              {(complaint.timeline ?? []).map((step) => (
                <li key={step.key} className="relative">
                  <span className={`absolute -left-[26px] top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full ring-4 ring-ink-800 ${step.done ? 'bg-accent' : 'bg-slate-600'}`}>
                    {step.done && <CheckCircle2 size={9} className="text-ink-950" />}
                  </span>
                  <p className={`text-[12px] font-medium ${step.done ? 'text-txt-primary' : 'text-txt-muted'}`}>{step.label}</p>
                  {step.note && <p className="mt-0.5 text-[10.5px] leading-relaxed text-txt-secondary">{step.note}</p>}
                  <p className="mt-0.5 text-[9.5px] uppercase tracking-wider text-txt-muted">{step.at ? dateTime(step.at) : 'Pending'}</p>
                </li>
              ))}
            </ol>
            {complaint.resolutionNote && (
              <div className="mt-4 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300"><FileText size={11} /> Resolution</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-txt-secondary">{complaint.resolutionNote}</p>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel eyebrow="Status" title="Tracking" bodyClassName="p-4">
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${status.text}`}><span className={`h-2 w-2 rounded-full ${status.dot}`} /> {statusLabel(complaint.status)}</span>
              <span className="text-txt-muted">{complaint.resolvedAt ? 'Closed' : `SLA ${complaint.slaHours ?? 72}h`}</span>
            </div>
            <div className="mt-2"><ProgressBar value={progress} tone={complaint.status === 'resolved' ? 'success' : 'accent'} /></div>
            <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-3 text-[11px]">
              <div className="flex items-center justify-between"><span className="text-txt-muted">Last update</span><span className="text-txt-primary">{relativeTime(complaint.updatedAt)}</span></div>
              <div className="flex items-center justify-between"><span className="text-txt-muted">Age</span><span className="inline-flex items-center gap-1 text-txt-primary"><Clock3 size={11} /> {hours(complaint.ageHours ?? 0)}</span></div>
              <div className="flex items-center justify-between"><span className="text-txt-muted">Resolved</span><span className="text-txt-primary">{complaint.resolvedAt ? dateTime(complaint.resolvedAt) : '—'}</span></div>
              <div className="flex items-center justify-between"><span className="text-txt-muted">Department</span><span className="text-right text-txt-primary">{complaint.department ?? '—'}</span></div>
            </div>
            {isStaff && (
              <button type="button" className="btn-secondary mt-3 w-full text-[11px]" onClick={() => setManageOpen(true)}>
                <ShieldCheck size={13} /> Assign / update status
              </button>
            )}
          </Panel>

          <Panel eyebrow="Location" title="Where it is" bodyClassName="p-2">
            <MapView
              height="240px"
              complaints={[complaint]}
              stops={[]}
              routes={[]}
              buses={[]}
              selectedId={complaint.id}
              zoom={15}
              center={[complaint.lat, complaint.lng]}
            />
            <p className="px-1 pt-2 font-mono text-[9.5px] text-txt-muted">{complaint.lat.toFixed(6)}, {complaint.lng.toFixed(6)}</p>
          </Panel>

          {(complaint.nearby ?? []).length > 0 && (
            <Panel eyebrow="Nearby" title="Other issues around here" bodyClassName="p-2">
              <div className="divide-y divide-white/[0.04]">
                {(complaint.nearby ?? []).slice(0, 5).map((item) => (
                  <Link key={item.id} to={`/complaints/${item.id}`} className="flex items-center justify-between gap-2 px-2 py-2 transition hover:bg-white/[0.03]">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] text-txt-primary">{item.title}</p>
                      <p className="text-[9px] text-txt-muted">{item.ref} · {categoryMeta(item.category).short}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[9.5px] text-txt-muted">{item.distanceKm} km</span>
                  </Link>
                ))}
              </div>
            </Panel>
          )}

          <Panel eyebrow="Transparency" title="Record integrity" bodyClassName="p-4">
            <p className="text-[10.5px] leading-relaxed text-txt-secondary">
              This complaint is a demonstration record. Status changes are written to the database and logged
              in the activity audit trail with the acting user, timestamp and IP address.
            </p>
            <Link to="/analytics" className="mt-2 inline-flex items-center gap-1 text-[10px] text-accent hover:underline">See city-wide analytics</Link>
          </Panel>
        </div>
      </div>

      <ComplaintDrawer complaintId={manageOpen ? complaint.id : null} onClose={() => setManageOpen(false)} onUpdated={() => reload()} />
    </div>
  )
}
