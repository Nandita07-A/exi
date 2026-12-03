import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight, CalendarClock, CheckCircle2, Clock3, MapPin,
  ShieldCheck, UserCheck, Wrench, XCircle,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Complaint, User } from '../lib/types'
import { dateTime, relativeTime, severityMeta, statusLabel, statusMeta } from '../lib/format'
import { Badge, CategoryTag, CopyButton, Drawer, Field, LoadingBlock, ProgressBar, Spinner, useToast } from './ui'

const NEXT_ACTIONS: Record<string, { status: string; label: string; tone: string }[]> = {
  submitted: [
    { status: 'verified', label: 'Verify report', tone: 'btn-secondary' },
    { status: 'assigned', label: 'Assign', tone: 'btn-secondary' },
    { status: 'rejected', label: 'Reject', tone: 'btn-ghost' },
  ],
  verified: [
    { status: 'assigned', label: 'Assign', tone: 'btn-primary' },
    { status: 'in_progress', label: 'Start work', tone: 'btn-secondary' },
    { status: 'rejected', label: 'Reject', tone: 'btn-ghost' },
  ],
  assigned: [
    { status: 'in_progress', label: 'Mark in progress', tone: 'btn-primary' },
    { status: 'resolved', label: 'Resolve', tone: 'btn-secondary' },
  ],
  in_progress: [{ status: 'resolved', label: 'Resolve', tone: 'btn-primary' }],
  resolved: [{ status: 'in_progress', label: 'Reopen', tone: 'btn-secondary' }],
  rejected: [{ status: 'verified', label: 'Reconsider', tone: 'btn-secondary' }],
}

export default function ComplaintDrawer({ complaintId, onClose, onUpdated }: {
  complaintId: number | null; onClose: () => void; onUpdated?: (complaint: Complaint) => void
}) {
  const { user } = useAuth()
  const toast = useToast()
  const [complaint, setComplaint] = useState<Complaint | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [officers, setOfficers] = useState<User[]>([])
  const [assignee, setAssignee] = useState('')
  const [showResolve, setShowResolve] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isStaff = user?.role === 'admin' || user?.role === 'officer'

  useEffect(() => {
    if (!complaintId) return
    setLoading(true)
    setError(null)
    setShowResolve(false)
    setNote('')
    api.get<Complaint>(`/api/complaints/${complaintId}`)
      .then((data) => {
        setComplaint(data)
        setAssignee(data.assignedTo ? String(data.assignedTo) : '')
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [complaintId])

  useEffect(() => {
    if (!isStaff) return
    api.get<{ items: User[] }>('/api/admin/users?role=officer')
      .then((data) => setOfficers(data.items ?? []))
      .catch(() => { /* officer list optional */ })
  }, [isStaff])

  const actions = useMemo(() => (complaint ? NEXT_ACTIONS[complaint.status] ?? [] : []), [complaint])

  const patch = async (payload: Record<string, unknown>, message: string) => {
    if (!complaint) return
    setBusy(true)
    setError(null)
    try {
      const updated = await api.patch<Complaint>(`/api/complaints/${complaint.id}`, payload)
      setComplaint(updated)
      onUpdated?.(updated)
      toast({ title: message, description: `${updated.ref} · ${statusLabel(updated.status)}`, tone: 'success' })
      setShowResolve(false)
      setNote('')
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Update failed'
      setError(text)
      toast({ title: 'Update rejected', description: text, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const applyStatus = (status: string) => {
    if (status === 'resolved') {
      setShowResolve(true)
      return
    }
    if (status === 'rejected' && !note) {
      setShowResolve(true)
      return
    }
    void patch({ status, ...(note ? { resolutionNote: note } : {}) }, `Complaint ${statusLabel(status).toLowerCase()}`)
  }

  return (
    <Drawer
      open={complaintId !== null}
      onClose={onClose}
      title={complaint ? complaint.title : 'Complaint detail'}
      subtitle={complaint && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-accent">{complaint.ref}</span>
          <span className="text-txt-muted">·</span>
          <CategoryTag category={complaint.category} />
          <Badge tone={complaint.severity === 'critical' ? 'danger' : complaint.severity === 'high' ? 'warning' : 'info'}>{severityMeta(complaint.severity).label}</Badge>
        </div>
      )}
      footer={complaint && (
        <div className="flex items-center justify-between gap-2">
          <Link to={`/complaints/${complaint.id}`} className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline">
            Open full record <ArrowUpRight size={12} />
          </Link>
          <span className="text-[10px] text-txt-muted">SLA {complaint.slaHours ?? 72}h</span>
        </div>
      )}
    >
      {loading && <LoadingBlock rows={5} />}
      {!loading && error && !complaint && <p className="text-sm text-red-300">{error}</p>}
      {!loading && complaint && (
        <div className="space-y-4">
          {complaint.imageUrl && (
            <div className="relative overflow-hidden rounded-xl border border-white/[0.08]">
              <img src={complaint.imageUrl} alt="Complaint evidence" className="max-h-56 w-full object-cover" />
              <span className="absolute bottom-2 left-2 rounded bg-ink-950/80 px-2 py-1 text-[9px] uppercase tracking-wider text-txt-secondary">Citizen evidence</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-ink-950/40 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${statusMeta(complaint.status).dot}`} />
              <span className={`text-xs font-semibold ${statusMeta(complaint.status).text}`}>{statusLabel(complaint.status)}</span>
            </div>
            <span className="text-[10px] text-txt-muted">Reported {relativeTime(complaint.createdAt)}</span>
          </div>

          {complaint.description && <p className="text-[12.5px] leading-relaxed text-txt-secondary">{complaint.description}</p>}

          <dl className="grid grid-cols-2 gap-3 text-[11.5px]">
            <div>
              <dt className="eyebrow">Ward</dt>
              <dd className="mt-0.5 text-txt-primary">{complaint.ward ?? '—'}</dd>
            </div>
            <div>
              <dt className="eyebrow">Department</dt>
              <dd className="mt-0.5 text-txt-primary">{complaint.department ?? 'Awaiting triage'}</dd>
            </div>
            <div>
              <dt className="eyebrow">Citizen</dt>
              <dd className="mt-0.5 text-txt-primary">{complaint.citizen ?? '—'}</dd>
            </div>
            <div>
              <dt className="eyebrow">Assigned to</dt>
              <dd className="mt-0.5 text-txt-primary">{complaint.assignee ?? 'Unassigned'}</dd>
            </div>
            <div className="col-span-2">
              <dt className="eyebrow">Location</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 text-txt-primary">
                <MapPin size={12} className="shrink-0 text-accent" /> {complaint.address ?? '—'}
              </dd>
              <dd className="mt-0.5 font-mono text-[10px] text-txt-muted">{complaint.lat.toFixed(5)}, {complaint.lng.toFixed(5)}</dd>
            </div>
            {complaint.resolvedAt && (
              <div className="col-span-2">
                <dt className="eyebrow">Resolved</dt>
                <dd className="mt-0.5 text-emerald-300">{dateTime(complaint.resolvedAt)}</dd>
              </div>
            )}
          </dl>

          {complaint.resolutionNote && (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/90"><CheckCircle2 size={11} /> Resolution note</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-txt-secondary">{complaint.resolutionNote}</p>
            </div>
          )}

          {complaint.timeline && complaint.timeline.length > 0 && (
            <div>
              <p className="eyebrow mb-2">Journey</p>
              <ol className="relative space-y-3 border-l border-white/10 pl-4">
                {complaint.timeline.map((step) => (
                  <li key={step.key} className="relative">
                    <span className={`absolute -left-[21px] top-1 h-2 w-2 rounded-full ring-2 ring-ink-850 ${step.done ? 'bg-accent' : 'bg-slate-600'}`} />
                    <p className={`text-[11.5px] font-medium ${step.done ? 'text-txt-primary' : 'text-txt-muted'}`}>{step.label}</p>
                    {step.note && <p className="text-[10.5px] text-txt-secondary">{step.note}</p>}
                    {step.at && <p className="text-[9.5px] uppercase tracking-wider text-txt-muted">{dateTime(step.at)}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {isStaff ? (
            <div className="space-y-3 rounded-xl border border-accent/15 bg-accent/[0.03] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-accent"><ShieldCheck size={12} /> Municipal actions</p>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label text-[10px]">Assign officer</label>
                  <select className="input py-2 text-[11px]" value={assignee} onChange={(event) => setAssignee(event.target.value)}>
                    <option value="">Unassigned</option>
                    {officers.map((officer) => (
                      <option key={officer.id} value={officer.id}>{officer.name} · {officer.department}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    className="btn-secondary w-full py-2 text-[11px]"
                    disabled={busy || !assignee}
                    onClick={() => patch({ assignedTo: Number(assignee) }, 'Complaint assigned')}
                  >
                    <UserCheck size={13} /> Assign
                  </button>
                </div>
              </div>

              {showResolve && (
                <div className="space-y-2 rounded-lg border border-white/10 bg-ink-950/40 p-2.5">
                  <Field label={complaint.status === 'rejected' ? 'Reason for rejection' : 'Resolution note'} htmlFor="resolution-note">
                    <textarea
                      id="resolution-note"
                      className="input min-h-[70px] text-[11.5px]"
                      placeholder={complaint.status === 'rejected' ? 'Explain why this report cannot be actioned…' : 'Describe the work completed, crew and materials…'}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </Field>
                  <div className="flex justify-end gap-2">
                    <button type="button" className="btn-ghost py-1.5 text-[11px]" onClick={() => setShowResolve(false)}>Cancel</button>
                    <button
                      type="button"
                      className="btn-primary py-1.5 text-[11px]"
                      disabled={busy || note.trim().length < 6}
                      onClick={() => patch({
                        status: complaint.status === 'rejected' ? 'verified' : 'resolved',
                        resolutionNote: note,
                        ...(complaint.status === 'rejected' ? {} : { assignedTo: assignee ? Number(assignee) : complaint.assignedTo }),
                      }, complaint.status === 'rejected' ? 'Complaint reconsidered' : 'Complaint resolved')}
                    >
                      {busy ? <Spinner size={12} /> : <Wrench size={12} />} Confirm
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {actions.filter((action) => action.status !== 'rejected' || complaint.status !== 'rejected').map((action) => (
                  <button
                    key={action.status}
                    type="button"
                    className={`${action.tone} px-3 py-1.5 text-[11px]`}
                    disabled={busy}
                    onClick={() => applyStatus(action.status)}
                  >
                    {action.status === 'resolved' ? <CheckCircle2 size={12} /> : action.status === 'rejected' ? <XCircle size={12} /> : action.status === 'in_progress' ? <Wrench size={12} /> : action.status === 'verified' ? <ShieldCheck size={12} /> : <UserCheck size={12} />}
                    {action.label}
                  </button>
                ))}
              </div>

              {error && <p className="text-[10.5px] text-red-300">{error}</p>}
            </div>
          ) : (
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-txt-muted">
                <Clock3 size={11} /> Tracking
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-txt-secondary">
                Your report is with {complaint.department ?? 'the ward office'}. You will receive a notification at every status change.
              </p>
              <div className="mt-2.5">
                <div className="mb-1 flex justify-between text-[9px] uppercase tracking-wider text-txt-muted">
                  <span>Submitted</span><span>Resolved</span>
                </div>
                <ProgressBar value={complaint.status === 'resolved' ? 100 : complaint.status === 'in_progress' ? 72 : complaint.status === 'assigned' ? 48 : complaint.status === 'verified' ? 28 : 10} tone={complaint.status === 'resolved' ? 'success' : 'accent'} />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-[10px] text-txt-muted">
            <span className="inline-flex items-center gap-1"><CalendarClock size={11} /> Updated {relativeTime(complaint.updatedAt)}</span>
            <CopyButton value={complaint.ref} />
          </div>
        </div>
      )}
    </Drawer>
  )
}
