import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Loader2, Plus, ShieldCheck, UserPlus, Users, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { User } from '../lib/types'
import { dateTime, relativeTime } from '../lib/format'
import {
  Avatar, Badge, ErrorState, Field, Modal, Panel, SearchInput, SectionHeading, Spinner, Tabs, useToast,
} from '../components/ui'

interface UserRow extends User {
  createdAt?: string
  lastLoginAt?: string | null
  isActive?: boolean
}

export default function AdminUsersPage() {
  const { user: me } = useAuth()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('all')
  const [createOpen, setCreateOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', role: 'officer', department: '', ward: '', password: 'Urbinix@2026' })
  const [errors, setErrors] = useState<Record<string, string>>({})

  const { data, loading, error, reload } = useApi<{ items: UserRow[]; total: number }>(
    (signal) => api.get('/api/admin/users', signal), [],
  )
  const { data: complaintsMeta } = useApi<{ wards: string[]; departments: string[] }>(
    (signal) => api.get('/api/complaints/meta', signal), [],
  )

  const users = data?.items ?? []
  const filtered = useMemo(() => {
    return users.filter((entry) => {
      const matchesRole = role === 'all' || entry.role === role
      const haystack = `${entry.name} ${entry.email} ${entry.ward ?? ''} ${entry.department ?? ''}`.toLowerCase()
      return matchesRole && (!search || haystack.includes(search.toLowerCase()))
    })
  }, [users, role, search])

  const counts = useMemo(() => ({
    all: users.length,
    admin: users.filter((entry) => entry.role === 'admin').length,
    officer: users.filter((entry) => entry.role === 'officer').length,
    citizen: users.filter((entry) => entry.role === 'citizen').length,
  }), [users])

  const createUser = async () => {
    setSubmitting(true)
    setErrors({})
    try {
      const created = await api.post<UserRow>('/api/admin/users', form)
      toast({ title: `${created.name} created`, description: `${created.role} account · ${created.email}`, tone: 'success' })
      setCreateOpen(false)
      setForm({ name: '', email: '', role: 'officer', department: '', ward: '', password: 'Urbinix@2026' })
      reload()
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.details ?? {})
      toast({ title: 'Could not create user', description: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  const toggleActive = async (entry: UserRow) => {
    try {
      await api.patch(`/api/admin/users/${entry.id}`, { isActive: !entry.isActive })
      toast({ title: `${entry.name} ${entry.isActive ? 'deactivated' : 'reactivated'}`, tone: 'success' })
      reload()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : '', tone: 'error' })
    }
  }

  const changeRole = async (entry: UserRow, nextRole: string) => {
    try {
      await api.patch(`/api/admin/users/${entry.id}`, { role: nextRole })
      toast({ title: `Role updated`, description: `${entry.name} is now ${nextRole}.`, tone: 'success' })
      reload()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : '', tone: 'error' })
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <Link to="/admin" className="inline-flex items-center gap-1.5 text-[11px] text-txt-muted transition hover:text-txt-primary">
        <ArrowLeft size={13} /> Admin command
      </Link>

      <SectionHeading
        eyebrow="Access control"
        title="Users & roles"
        description="Create municipal accounts, promote officers and revoke access. All changes are validated server-side and logged."
        action={
          <button type="button" className="btn-primary text-[12px]" onClick={() => setCreateOpen(true)}>
            <UserPlus size={14} /> Create user
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total accounts', value: counts.all, tone: 'text-accent', icon: <Users size={15} /> },
          { label: 'Administrators', value: counts.admin, tone: 'text-accent', icon: <ShieldCheck size={15} /> },
          { label: 'Field officers', value: counts.officer, tone: 'text-gold', icon: <ShieldCheck size={15} /> },
          { label: 'Citizens', value: counts.citizen, tone: 'text-emerald-300', icon: <Users size={15} /> },
        ].map((stat) => (
          <div key={stat.label} className="panel px-4 py-3">
            <div className="flex items-center justify-between">
              <p className="eyebrow">{stat.label}</p>
              <span className="text-txt-muted">{stat.icon}</span>
            </div>
            <p className={`mt-1 font-mono text-xl font-semibold ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      <Panel bodyClassName="p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name, email, ward or department…" className="min-w-[240px] flex-1" />
          <Tabs
            size="sm"
            active={role}
            onChange={setRole}
            tabs={[
              { key: 'all', label: `All ${counts.all}` },
              { key: 'admin', label: `Admins ${counts.admin}` },
              { key: 'officer', label: `Officers ${counts.officer}` },
              { key: 'citizen', label: `Citizens ${counts.citizen}` },
            ]}
          />
        </div>

        <div className="mt-3 overflow-x-auto scroll-thin">
          {loading ? (
            <div className="flex justify-center py-10"><Spinner className="text-accent" /></div>
          ) : error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : (
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.14em] text-txt-muted">
                  <th className="px-2 py-2 font-medium">User</th>
                  <th className="px-2 py-2 font-medium">Role</th>
                  <th className="px-2 py-2 font-medium">Ward / department</th>
                  <th className="px-2 py-2 font-medium">Last login</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr key={entry.id} className="table-row">
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={entry.name} color={entry.avatarColor} size={28} />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-txt-primary">
                            {entry.name}
                            {entry.id === me?.id && <span className="rounded bg-accent/15 px-1 text-[8px] text-accent">you</span>}
                          </p>
                          <p className="truncate text-[9.5px] text-txt-muted">{entry.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <Badge tone={entry.role === 'admin' ? 'accent' : entry.role === 'officer' ? 'warning' : 'info'}>{entry.role}</Badge>
                    </td>
                    <td className="px-2 py-2.5">
                      <p className="text-[10px] text-txt-secondary">{entry.ward ?? '—'}</p>
                      <p className="truncate text-[9px] text-txt-muted">{entry.department ?? '—'}</p>
                    </td>
                    <td className="px-2 py-2.5">
                      <p className="text-[9.5px] text-txt-secondary">{entry.lastLoginAt ? relativeTime(entry.lastLoginAt) : 'Never'}</p>
                      <p className="text-[8.5px] text-txt-muted">{entry.lastLoginAt ? dateTime(entry.lastLoginAt).split(',')[0] : ''}</p>
                    </td>
                    <td className="px-2 py-2.5">
                      <Badge tone={entry.isActive ? 'success' : 'danger'} dot>{entry.isActive ? 'active' : 'disabled'}</Badge>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <select
                          className="rounded border border-white/10 bg-ink-950/60 px-1.5 py-1 text-[9.5px] text-txt-secondary outline-none"
                          value={entry.role}
                          onChange={(event) => changeRole(entry, event.target.value)}
                          disabled={entry.id === me?.id}
                          aria-label={`Role for ${entry.name}`}
                        >
                          <option value="citizen">citizen</option>
                          <option value="officer">officer</option>
                          <option value="admin">admin</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => toggleActive(entry)}
                          disabled={entry.id === me?.id}
                          className={`rounded border px-1.5 py-1 text-[9px] transition disabled:opacity-40 ${
                            entry.isActive
                              ? 'border-red-500/25 text-red-300 hover:bg-red-500/10'
                              : 'border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/10'
                          }`}
                        >
                          {entry.isActive ? <><X size={9} className="inline" /> Disable</> : <><Check size={9} className="inline" /> Enable</>}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!loading && !error && filtered.length === 0 && (
            <p className="py-10 text-center text-[11px] text-txt-muted">No users match this filter.</p>
          )}
        </div>
        <p className="mt-2 border-t border-white/[0.06] pt-2 text-[9.5px] text-txt-muted">
          {filtered.length} shown · role changes and deactivations are rejected for your own account to prevent lockout.
        </p>
      </Panel>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create municipal user"
        subtitle="Administrators and officers can triage complaints; citizens can file reports."
        width="max-w-lg"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={createUser} disabled={submitting || form.name.length < 2 || !form.email}>
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create account
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name" error={errors.name} htmlFor="nu-name">
              <input id="nu-name" className="input" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Ananya Rao" />
            </Field>
            <Field label="Email" error={errors.email} htmlFor="nu-email">
              <input id="nu-email" type="email" className="input" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} placeholder="ananya@uribinix.in" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Role" htmlFor="nu-role">
              <select id="nu-role" className="input" value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value }))}>
                <option value="officer">Field officer</option>
                <option value="admin">Administrator</option>
                <option value="citizen">Citizen</option>
              </select>
            </Field>
            <Field label="Temporary password" error={errors.password} htmlFor="nu-password">
              <input id="nu-password" className="input font-mono text-[11px]" value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Department" htmlFor="nu-dept">
              <select id="nu-dept" className="input" value={form.department} onChange={(event) => setForm((current) => ({ ...current, department: event.target.value }))}>
                <option value="">None</option>
                {(complaintsMeta?.departments ?? []).map((department) => <option key={department} value={department}>{department}</option>)}
              </select>
            </Field>
            <Field label="Ward" htmlFor="nu-ward">
              <select id="nu-ward" className="input" value={form.ward} onChange={(event) => setForm((current) => ({ ...current, ward: event.target.value }))}>
                <option value="">None</option>
                {(complaintsMeta?.wards ?? []).map((ward) => {
                  const name = typeof ward === 'string' ? ward : (ward as { name: string }).name
                  return <option key={name} value={name}>{name}</option>
                })}
              </select>
            </Field>
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 text-[10px] leading-relaxed text-txt-secondary">
            Share the temporary password securely. Passwords are hashed with scrypt; this value is never returned by the API.
          </div>
        </div>
      </Modal>
    </div>
  )
}
