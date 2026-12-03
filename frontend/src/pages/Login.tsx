import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { ApiError } from '../lib/api'
import { BrandMark } from '../components/BrandMark'
import { Field, useToast } from '../components/ui'

const DEMO = [
  { label: 'Administrator', email: 'admin@uribinix.in', password: 'Admin@123', tone: 'accent' },
  { label: 'Field officer', email: 'officer@uribinix.in', password: 'Officer@123', tone: 'gold' },
  { label: 'Citizen', email: 'citizen@uribinix.in', password: 'Citizen@123', tone: 'emerald' },
]

const toneClasses: Record<string, string> = {
  accent: 'border-accent/25 bg-accent/[0.07] text-accent hover:bg-accent/[0.12]',
  gold: 'border-gold/25 bg-gold/[0.07] text-gold hover:bg-gold/[0.12]',
  emerald: 'border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-300 hover:bg-emerald-500/[0.12]',
}

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard'

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    setErrors({})
    try {
      const user = await login(email.trim(), password)
      toast({ title: `Welcome back, ${user.name.split(' ')[0]}`, description: 'Secure session established.', tone: 'success' })
      navigate(from, { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
        setErrors(err.details ?? {})
      } else {
        setError('Sign in failed. Check your connection and try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fill = (demo: (typeof DEMO)[number]) => {
    setEmail(demo.email)
    setPassword(demo.password)
    setError(null)
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      {/* Left brand panel */}
      <aside className="relative hidden overflow-hidden border-r border-white/[0.06] bg-ink-900/50 p-10 lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 bg-radial-glow" />
        <div className="pointer-events-none absolute inset-0 bg-grid-faint bg-grid opacity-40" />
        <div className="relative flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark size={36} />
            <span>
              <span className="block text-[16px] font-extrabold tracking-[0.16em]">URBINIX</span>
              <span className="block text-[9px] uppercase tracking-[0.2em] text-txt-muted">Bengaluru command centre</span>
            </span>
          </Link>
          <span className="chip"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> API online</span>
        </div>

        <div className="relative my-auto max-w-md">
          <p className="eyebrow">Secure municipal access</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-[1.1] tracking-tight">
            Every civic signal,<br /><span className="bg-gradient-to-r from-accent to-gold bg-clip-text text-transparent">one command grid.</span>
          </h1>
          <p className="mt-4 text-[13px] leading-relaxed text-txt-secondary">
            Sign in to monitor city operations, triage citizen reports, dispatch emergency units
            and explore the interactive digital twin of Bengaluru.
          </p>
          <div className="mt-8 space-y-3">
            {[
              { icon: <ShieldCheck size={15} />, title: 'Role-based access', body: 'Citizen, field officer and administrator consoles are separated at the API layer.' },
              { icon: <Building2 size={15} />, title: 'Department routing', body: 'Reports route to BBMP roads, solid waste, drainage, BESCOM and BWSSB.' },
              { icon: <Lock size={15} />, title: 'Hashed credentials', body: 'scrypt password hashing with signed, expiring JWT sessions.' },
            ].map((item) => (
              <div key={item.title} className="flex gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent ring-1 ring-accent/20">{item.icon}</span>
                <div>
                  <p className="text-[12px] font-medium text-txt-primary">{item.title}</p>
                  <p className="text-[10.5px] leading-relaxed text-txt-secondary">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-[9.5px] uppercase tracking-[0.16em] text-txt-muted">Team Code of Duty · demonstration build</p>
      </aside>

      {/* Form panel */}
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="inline-flex items-center gap-1.5 text-[11px] text-txt-muted transition hover:text-txt-primary">
            <ArrowLeft size={13} /> Back to site
          </Link>
          <Link to="/register" className="text-[11px] text-accent hover:underline">Create an account</Link>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
          <div className="mb-6 lg:hidden">
            <BrandMark size={40} />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Sign in to URBINIX</h2>
          <p className="mt-1.5 text-[12.5px] text-txt-secondary">Use your municipal or citizen credentials.</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <Field label="Email address" htmlFor="email" error={errors.email}>
              <div className="relative">
                <Mail size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@uribinix.in"
                  className="input pl-9"
                />
              </div>
            </Field>

            <Field label="Password" htmlFor="password" error={errors.password}>
              <div className="relative">
                <Lock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
                <input
                  id="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  className="input pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((value) => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-txt-muted transition hover:text-txt-primary"
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </Field>

            {error && (
              <div className="rounded-lg border border-red-500/25 bg-red-500/[0.08] px-3 py-2 text-[11.5px] text-red-300">
                {error}
              </div>
            )}

            <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              {submitting ? 'Authenticating…' : 'Sign in securely'}
            </button>
          </form>

          <div className="mt-7">
            <div className="mb-2.5 flex items-center gap-2">
              <span className="h-px flex-1 bg-white/[0.07]" />
              <span className="text-[9px] uppercase tracking-[0.18em] text-txt-muted">Demo accounts</span>
              <span className="h-px flex-1 bg-white/[0.07]" />
            </div>
            <div className="grid gap-2">
              {DEMO.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  onClick={() => fill(demo)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left transition ${toneClasses[demo.tone]}`}
                >
                  <span>
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <UserRound size={11} /> {demo.label}
                    </span>
                    <span className="mt-0.5 block font-mono text-[9.5px] opacity-70">{demo.email} · {demo.password}</span>
                  </span>
                  <ArrowRight size={12} />
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-center text-[9.5px] leading-relaxed text-txt-muted">
              Seeded demonstration accounts. These credentials are public on purpose and grant access to demo data only.
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
