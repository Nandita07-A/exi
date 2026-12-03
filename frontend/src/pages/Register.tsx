import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, Check, Loader2, Lock, Mail, MapPin, Phone, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { ApiError, api } from '../lib/api'
import { BrandMark } from '../components/BrandMark'
import { Field, useToast } from '../components/ui'
import { useApi } from '../lib/hooks'
import type { Ward } from '../lib/types'

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: wardData } = useApi<{ wards: Ward[] }>((signal) => api.get<{ wards: Ward[] }>('/api/auth/me', signal).catch(() => ({ wards: [] })), [])
  const [form, setForm] = useState({ name: '', email: '', phone: '', ward: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [show, setShow] = useState(false)

  const wards = useMemo(() => wardData?.wards ?? [], [wardData])
  const strength = useMemo(() => {
    let score = 0
    if (form.password.length >= 8) score += 1
    if (/[A-Z]/.test(form.password)) score += 1
    if (/[0-9]/.test(form.password)) score += 1
    if (/[^A-Za-z0-9]/.test(form.password)) score += 1
    return score
  }, [form.password])

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'Enter your full name.'
    if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(form.email)) next.email = 'Enter a valid email address.'
    if (form.password.length < 8) next.password = 'Use at least 8 characters.'
    if (!/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) next.password = 'Include at least one letter and one number.'
    if (form.password !== form.confirm) next.confirm = 'Passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSubmitting(true)
    try {
      const user = await register({
        name: form.name.trim(), email: form.email.trim(), password: form.password,
        phone: form.phone.trim() || undefined, ward: form.ward || undefined,
      })
      toast({ title: `Welcome to URBINIX, ${user.name.split(' ')[0]}`, description: 'Your citizen console is ready.', tone: 'success' })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
        setErrors(err.details ?? {})
      } else {
        setError('Registration failed. Try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="relative hidden overflow-hidden border-r border-white/[0.06] bg-ink-900/50 p-10 lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 bg-radial-glow" />
        <div className="pointer-events-none absolute inset-0 bg-grid-faint bg-grid opacity-40" />
        <Link to="/" className="relative flex items-center gap-2.5">
          <BrandMark size={36} />
          <span>
            <span className="block text-[16px] font-extrabold tracking-[0.16em]">URBINIX</span>
            <span className="block text-[9px] uppercase tracking-[0.2em] text-txt-muted">Citizen access</span>
          </span>
        </Link>

        <div className="relative my-auto max-w-md">
          <p className="eyebrow">Join the civic network</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-[1.1] tracking-tight">
            Report what you see.<br /><span className="bg-gradient-to-r from-accent to-gold bg-clip-text text-transparent">Track what changes.</span>
          </h1>
          <p className="mt-4 text-[13px] leading-relaxed text-txt-secondary">
            A citizen account unlocks road-damage reporting with AI assistance, garbage complaints,
            nearby civic issues, bus information and live status updates on everything you file.
          </p>
          <ul className="mt-7 space-y-3">
            {[
              'File pothole and waste reports with GPS evidence',
              'Follow your complaint from submitted to resolved',
              'See nearby civic issues on the map',
              'Receive notifications at every status change',
              'Access emergency contacts and city services',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[12px] text-txt-secondary">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-400"><Check size={10} /></span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-2 text-[10px] text-txt-muted">
          <ShieldCheck size={13} className="text-emerald-400" /> Passwords hashed with scrypt · sessions signed with JWT
        </div>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="inline-flex items-center gap-1.5 text-[11px] text-txt-muted transition hover:text-txt-primary">
            <ArrowLeft size={13} /> Back to site
          </Link>
          <Link to="/login" className="text-[11px] text-accent hover:underline">Already registered? Sign in</Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <div className="mb-6 lg:hidden"><BrandMark size={40} /></div>
          <h2 className="text-2xl font-bold tracking-tight">Create your citizen account</h2>
          <p className="mt-1.5 text-[12.5px] text-txt-secondary">One account for complaints, transport and emergency services.</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <Field label="Full name" htmlFor="name" error={errors.name}>
              <div className="relative">
                <UserRound size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                <input id="name" className="input pl-9" value={form.name} onChange={set('name')} placeholder="Priya Sharma" autoComplete="name" required />
              </div>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Email" htmlFor="reg-email" error={errors.email}>
                <div className="relative">
                  <Mail size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                  <input id="reg-email" type="email" className="input pl-9" value={form.email} onChange={set('email')} placeholder="you@example.in" autoComplete="email" required />
                </div>
              </Field>
              <Field label="Mobile (optional)" htmlFor="phone" error={errors.phone}>
                <div className="relative">
                  <Phone size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                  <input id="phone" className="input pl-9" value={form.phone} onChange={set('phone')} placeholder="+91 98…" autoComplete="tel" />
                </div>
              </Field>
            </div>

            <Field label="Home ward (optional)" htmlFor="ward">
              <div className="relative">
                <MapPin size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                <select id="ward" className="input appearance-none pl-9" value={form.ward} onChange={set('ward')}>
                  <option value="">Select your ward</option>
                  {wards.map((ward) => <option key={ward.name} value={ward.name}>{ward.name} · {ward.zone}</option>)}
                </select>
              </div>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Password" htmlFor="reg-password" error={errors.password}>
                <div className="relative">
                  <Lock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                  <input id="reg-password" type={show ? 'text' : 'password'} className="input pl-9" value={form.password} onChange={set('password')} placeholder="Min. 8 characters" autoComplete="new-password" required />
                </div>
              </Field>
              <Field label="Confirm password" htmlFor="confirm" error={errors.confirm}>
                <input id="confirm" type={show ? 'text' : 'password'} className="input" value={form.confirm} onChange={set('confirm')} placeholder="Repeat password" autoComplete="new-password" required />
              </Field>
            </div>

            <div>
              <div className="flex items-center justify-between text-[9.5px] uppercase tracking-wider text-txt-muted">
                <span>Password strength</span>
                <button type="button" onClick={() => setShow((v) => !v)} className="text-[9.5px] normal-case tracking-normal text-accent hover:underline">
                  {show ? 'Hide' : 'Show'} passwords
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((index) => (
                  <span key={index} className={`h-1 rounded-full ${index < strength ? (strength <= 2 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-white/10'}`} />
                ))}
              </div>
            </div>

            {error && <div className="rounded-lg border border-red-500/25 bg-red-500/[0.08] px-3 py-2 text-[11.5px] text-red-300">{error}</div>}

            <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Building2 size={15} />}
              {submitting ? 'Creating account…' : 'Create citizen account'}
            </button>
            <p className="text-center text-[9.5px] leading-relaxed text-txt-muted">
              By registering you agree that URBINIX is a demonstration platform and reports filed here do not reach BBMP.
            </p>
          </form>
        </div>
      </main>
    </div>
  )
}
