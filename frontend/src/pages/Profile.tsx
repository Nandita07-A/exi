import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity, Bell, Check, Cpu, Database, KeyRound, Loader2, LogOut, MapPin, Phone, Save,
  ShieldCheck, Smartphone, UserRound, Wrench, Building2,
} from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { Ward } from '../lib/types'
import { dateTime, relativeTime } from '../lib/format'
import { Avatar, Badge, Field, Panel, SectionHeading, Toggle, useToast } from '../components/ui'

const COLORS = ['#00D4FF', '#F5A623', '#22C55E', '#A78BFA', '#F472B6', '#38BDF8']

interface Health {
  status: string
  version: string
  database: string
  databaseEngine: string
  inference: { engine: string; trainedModel: boolean; detail: string }
  city: string
}

export default function ProfilePage() {
  const { user, stats, updateUser, logout, refresh } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [profile, setProfile] = useState({ name: user?.name ?? '', phone: user?.phone ?? '', ward: user?.ward ?? '', avatarColor: user?.avatarColor ?? '#00D4FF' })
  const [savingProfile, setSavingProfile] = useState(false)
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({})
  const [prefs, setPrefs] = useState({ statusUpdates: true, emergency: true, weeklyDigest: false, sound: false })

  useEffect(() => {
    if (user) setProfile({ name: user.name, phone: user.phone ?? '', ward: user.ward ?? '', avatarColor: user.avatarColor ?? '#00D4FF' })
  }, [user])

  const { data: meta } = useApi<{ wards: (string | Ward)[] }>((signal) => api.get('/api/complaints/meta', signal), [])
  const { data: health } = useApi<Health>((signal) => api.get<Health>('/api/health', signal), [])

  const wards: string[] = (meta?.wards ?? []).map((item) => (typeof item === 'string' ? item : item.name))

  const saveProfile = async () => {
    setSavingProfile(true)
    try {
      const response = await api.patch<{ user: typeof user }>('/api/auth/me', profile)
      if (response.user) updateUser(response.user)
      toast({ title: 'Profile saved', description: 'Your details have been updated.', tone: 'success' })
      refresh()
    } catch (err) {
      toast({ title: 'Could not save profile', description: err instanceof Error ? err.message : '', tone: 'error' })
    } finally {
      setSavingProfile(false)
    }
  }

  const changePassword = async () => {
    setPasswordErrors({})
    if (passwords.newPassword !== passwords.confirm) {
      setPasswordErrors({ confirm: 'Passwords do not match.' })
      return
    }
    setSavingPassword(true)
    try {
      await api.post('/api/auth/change-password', { currentPassword: passwords.currentPassword, newPassword: passwords.newPassword })
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' })
      toast({ title: 'Password changed', description: 'Use the new password next time you sign in.', tone: 'success' })
    } catch (err) {
      if (err instanceof ApiError) {
        setPasswordErrors(err.details ?? {})
        toast({ title: 'Password not changed', description: err.message, tone: 'error' })
      }
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-4">
      <SectionHeading
        eyebrow="Account"
        title="Profile & settings"
        description="Manage your identity, security and notification preferences."
        action={<Badge tone={user?.role === 'admin' ? 'accent' : user?.role === 'officer' ? 'warning' : 'info'}>{user?.role}</Badge>}
      />

      <div className="grid gap-3 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-3">
          <Panel bodyClassName="p-5">
            <div className="flex items-center gap-3">
              <Avatar name={user?.name} color={profile.avatarColor} size={56} />
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold text-txt-primary">{user?.name}</p>
                <p className="truncate text-[11px] text-txt-secondary">{user?.email}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge tone="accent">{user?.role}</Badge>
                  {user?.ward && <Badge tone="neutral">{user.ward}</Badge>}
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3 text-center">
              <div><p className="eyebrow">Reported</p><p className="mt-0.5 font-mono text-lg text-txt-primary">{stats?.reported ?? 0}</p></div>
              <div><p className="eyebrow">Open</p><p className="mt-0.5 font-mono text-lg text-gold">{stats?.open ?? 0}</p></div>
              <div><p className="eyebrow">Resolved</p><p className="mt-0.5 font-mono text-lg text-emerald-300">{stats?.resolved ?? 0}</p></div>
            </div>
            <div className="mt-3 flex gap-2">
              <Link to="/complaints?mine=1" className="btn-secondary flex-1 text-[11px]">My complaints</Link>
              <Link to="/roadtrace" className="btn-primary flex-1 text-[11px]"><Wrench size={12} /> Report damage</Link>
            </div>
          </Panel>

          <Panel eyebrow="Session" title="Security status" bodyClassName="p-4">
            <div className="space-y-2 text-[10.5px]">
              <div className="flex justify-between"><span className="text-txt-muted">Auth</span><span className="inline-flex items-center gap-1 text-emerald-300"><ShieldCheck size={10} /> JWT (HS256)</span></div>
              <div className="flex justify-between"><span className="text-txt-muted">Password</span><span className="text-txt-primary">scrypt hash</span></div>
              <div className="flex justify-between"><span className="text-txt-muted">Last login</span><span className="text-txt-primary">{user?.lastLoginAt ? relativeTime(user.lastLoginAt) : 'This session'}</span></div>
              <div className="flex justify-between"><span className="text-txt-muted">Account created</span><span className="text-txt-primary">{user?.createdAt ? dateTime(user.createdAt).split(',')[0] : '—'}</span></div>
            </div>
            <button type="button" onClick={() => { logout(); navigate('/login') }} className="btn-secondary mt-3 w-full border-red-500/25 text-[11px] text-red-300 hover:bg-red-500/10">
              <LogOut size={13} /> Sign out of this session
            </button>
          </Panel>

          <Panel eyebrow="Platform" title="API health" bodyClassName="p-4">
            <div className="space-y-2 text-[10.5px]">
              <div className="flex justify-between"><span className="text-txt-muted">Service</span><span className="inline-flex items-center gap-1 text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> {health?.status ?? 'checking'}</span></div>
              <div className="flex justify-between"><span className="text-txt-muted">Version</span><span className="font-mono text-txt-primary">{health?.version ?? '—'}</span></div>
              <div className="flex justify-between"><span className="text-txt-muted">Database</span><span className="inline-flex items-center gap-1 text-txt-primary"><Database size={10} /> {health?.databaseEngine ?? '—'}</span></div>
              <div className="flex justify-between"><span className="text-txt-muted">Inference</span><span className="text-txt-primary">{health?.inference.engine ?? '—'}</span></div>
              <p className="rounded border border-white/[0.06] bg-white/[0.02] p-2 text-[9.5px] leading-relaxed text-txt-muted">
                <Cpu size={10} className="mr-1 inline" /> {health?.inference.detail}
              </p>
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel eyebrow="Identity" title="Edit profile" action={<span className="text-[9px] uppercase tracking-wider text-txt-muted">Saved to database</span>}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name" htmlFor="p-name">
                <div className="relative">
                  <UserRound size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                  <input id="p-name" className="input pl-9" value={profile.name} onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))} />
                </div>
              </Field>
              <Field label="Mobile" htmlFor="p-phone">
                <div className="relative">
                  <Phone size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                  <input id="p-phone" className="input pl-9" value={profile.phone} onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))} placeholder="+91" />
                </div>
              </Field>
              <Field label="Home ward" htmlFor="p-ward">
                <div className="relative">
                  <MapPin size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                  <select id="p-ward" className="input appearance-none pl-9" value={profile.ward} onChange={(event) => setProfile((current) => ({ ...current, ward: event.target.value }))}>
                    <option value="">Not set</option>
                    {wards.map((ward) => <option key={ward} value={ward}>{ward}</option>)}
                  </select>
                </div>
              </Field>
              <Field label="Email (read-only)" htmlFor="p-email">
                <input id="p-email" className="input opacity-60" value={user?.email ?? ''} readOnly />
              </Field>
            </div>
            <div className="mt-3">
              <p className="label">Avatar colour</p>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setProfile((current) => ({ ...current, avatarColor: color }))}
                    className={`grid h-8 w-8 place-items-center rounded-full ring-2 transition ${profile.avatarColor === color ? 'ring-white/70' : 'ring-transparent hover:ring-white/25'}`}
                    style={{ background: color }}
                    aria-label={`Choose ${color}`}
                  >
                    {profile.avatarColor === color && <Check size={13} className="text-ink-950" />}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="btn-primary mt-4 text-[12px]" onClick={saveProfile} disabled={savingProfile || profile.name.trim().length < 2}>
              {savingProfile ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save profile
            </button>
          </Panel>

          <Panel eyebrow="Security" title="Change password" subtitle="Minimum 8 characters with letters and numbers">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Current password" error={passwordErrors.currentPassword} htmlFor="cur-pass">
                  <div className="relative">
                    <KeyRound size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                    <input id="cur-pass" type="password" className="input pl-9" value={passwords.currentPassword} onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))} autoComplete="current-password" />
                  </div>
                </Field>
              </div>
              <Field label="New password" htmlFor="new-pass">
                <input id="new-pass" type="password" className="input" value={passwords.newPassword} onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))} autoComplete="new-password" />
              </Field>
              <Field label="Confirm new password" error={passwordErrors.confirm} htmlFor="conf-pass">
                <input id="conf-pass" type="password" className="input" value={passwords.confirm} onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))} autoComplete="new-password" />
              </Field>
            </div>
            <button type="button" className="btn-secondary mt-3 text-[12px]" onClick={changePassword} disabled={savingPassword || passwords.newPassword.length < 8}>
              {savingPassword ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Update password
            </button>
          </Panel>

          <Panel eyebrow="Preferences" title="Notifications" subtitle="Stored locally in this browser" bodyClassName="p-0">
            {[
              { key: 'statusUpdates' as const, icon: <Bell size={13} />, title: 'Complaint status updates', body: 'Notify when a report you filed changes status.' },
              { key: 'emergency' as const, icon: <Activity size={13} />, title: 'Emergency advisories', body: 'City-wide emergency and disaster advisories.' },
              { key: 'weeklyDigest' as const, icon: <Building2 size={13} />, title: 'Weekly ward digest', body: 'Summary of civic activity in your ward.' },
              { key: 'sound' as const, icon: <Smartphone size={13} />, title: 'Sound alerts', body: 'Play a subtle tone for critical notifications.' },
            ].map((preference) => (
              <div key={preference.key} className="flex items-center justify-between gap-3 border-b border-white/[0.05] px-4 py-2.5 last:border-0">
                <div className="flex min-w-0 items-start gap-2">
                  <span className="mt-0.5 text-txt-muted">{preference.icon}</span>
                  <div>
                    <p className="text-[11px] text-txt-primary">{preference.title}</p>
                    <p className="text-[9.5px] text-txt-muted">{preference.body}</p>
                  </div>
                </div>
                <Toggle
                  checked={prefs[preference.key]}
                  onChange={(value) => {
                    setPrefs((current) => ({ ...current, [preference.key]: value }))
                    toast({ title: `${preference.title} ${value ? 'enabled' : 'disabled'}`, tone: 'info' })
                  }}
                  label={preference.title}
                />
              </div>
            ))}
          </Panel>
        </div>
      </div>
    </div>
  )
}
