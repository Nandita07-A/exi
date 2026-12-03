import { Link } from 'react-router-dom'
import {
  ArrowRight, Boxes, Bus, CheckCircle2, ChevronRight, Construction, Cpu, Database, Gauge,
  Layers, MapPin, Radio, ShieldCheck, Siren, Smartphone, Sparkles, Trash2, TrendingUp, Users,
} from 'lucide-react'
import { useApi } from '../lib/hooks'
import { api } from '../lib/api'
import type { DashboardData } from '../lib/types'
import { compact, number, pct } from '../lib/format'
import { BrandMark } from '../components/BrandMark'

const MODULES = [
  {
    icon: <Construction size={18} />, title: 'RoadTrace AI', tag: 'Computer vision',
    body: 'Upload a road photo; OpenCV segmentation or an optional YOLO model returns bounding boxes, confidence and severity, then files a GPS-tagged complaint.',
    to: '/roadtrace', accent: '#F5A623',
  },
  {
    icon: <Boxes size={18} />, title: '3D city digital twin', tag: 'Three.js + GIS',
    body: 'A live, interactive model of central Bengaluru anchored to real coordinates, with complaint markers, bus corridors, emergency units and waste fleets.',
    to: '/city-twin', accent: '#00D4FF',
  },
  {
    icon: <Bus size={18} />, title: 'Smart bus', tag: 'Public transport',
    body: 'Searchable BMTC corridors, stop-level maps, fares, headways and schedule-derived ETAs — with simulated feeds labelled honestly.',
    to: '/bus', accent: '#38BDF8',
  },
  {
    icon: <Siren size={18} />, title: 'Emergency response', tag: 'Dispatch',
    body: 'Track ambulance, fire and police units, raise an emergency request and watch nearest-unit dispatch with ETA and status flow.',
    to: '/emergency', accent: '#EF4444',
  },
  {
    icon: <Trash2 size={18} />, title: 'Waste intelligence', tag: 'Sanitation',
    body: 'Ward-level collection schedules, segregation guidance, vehicle fill levels and waste complaints tracked to collection.',
    to: '/waste', accent: '#22C55E',
  },
  {
    icon: <Gauge size={18} />, title: 'Municipal command', tag: 'Operations',
    body: 'One dashboard for complaints, SLA compliance, potholes, transport health and infrastructure status, with a full analytics workbench.',
    to: '/dashboard', accent: '#A78BFA',
  },
]

const STEPS = [
  { n: '01', title: 'Citizen reports', body: 'RoadTrace analyses a road photo, attaches GPS and files a complaint with an ID.' },
  { n: '02', title: 'City sees it live', body: 'The complaint appears on the 3D twin and command dashboard instantly.' },
  { n: '03', title: 'Officer assigned', body: 'Admin triages evidence, sets priority and assigns the responsible department.' },
  { n: '04', title: 'Resolved & tracked', body: 'Status flows to resolved with notes; the citizen gets a notification at each step.' },
]

export default function LandingPage() {
  const { data } = useApi<DashboardData>((signal) => api.get<DashboardData>('/api/dashboard', signal), [])
  const kpis = data?.kpis

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-ink-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark size={34} />
            <span>
              <span className="block text-[15px] font-extrabold tracking-[0.16em] text-txt-primary">URBINIX</span>
              <span className="block text-[8.5px] uppercase tracking-[0.2em] text-txt-muted">Smart city command</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-7 text-[12px] text-txt-secondary md:flex">
            <a href="#platform" className="transition hover:text-txt-primary">Platform</a>
            <a href="#modules" className="transition hover:text-txt-primary">Modules</a>
            <a href="#workflow" className="transition hover:text-txt-primary">Workflow</a>
            <a href="#stack" className="transition hover:text-txt-primary">Stack</a>
            <a href="#data" className="transition hover:text-txt-primary">Data integrity</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-ghost px-3 py-2 text-[12px]">Sign in</Link>
            <Link to="/register" className="btn-primary px-3.5 py-2 text-[12px]">Launch console <ArrowRight size={14} /></Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative isolate overflow-hidden px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-radial-glow" />
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-full bg-grid-faint bg-grid opacity-[0.55]" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.08fr_0.92fr]">
          <div className="animate-fade-in">
            <div className="chip border-accent/25 bg-accent/[0.06] text-accent">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              Bengaluru · Integrated municipal intelligence · v2.0
            </div>
            <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.06] tracking-tight text-txt-primary sm:text-5xl xl:text-[58px]">
              The operating system for a
              <span className="relative ml-2 inline-block bg-gradient-to-r from-accent via-accent-soft to-gold bg-clip-text text-transparent">
                smarter city
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-[14.5px] leading-relaxed text-txt-secondary sm:text-base">
              URBINIX unifies AI road-damage detection, a geospatial digital twin, civic grievance
              management and city service monitoring into one command centre — for citizens and
              municipal administrators alike.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to="/register" className="btn-primary px-5 py-3">Create citizen account <ArrowRight size={15} /></Link>
              <Link to="/login" className="btn-secondary px-5 py-3"><ShieldCheck size={15} /> Enter command centre</Link>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-txt-muted">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={13} className="text-emerald-400" /> Working AI inference pipeline</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={13} className="text-emerald-400" /> Live REST API + database</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={13} className="text-emerald-400" /> Role-based access</span>
            </div>
          </div>

          {/* Console preview panel */}
          <div className="animate-slide-up">
            <div className="relative rounded-2xl border border-white/10 bg-ink-900/70 p-3 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl">
              <div className="flex items-center justify-between px-1.5 pb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-red-400/80" />
                  <span className="h-2 w-2 rounded-full bg-amber-400/80" />
                  <span className="h-2 w-2 rounded-full bg-emerald-400/80" />
                </div>
                <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-txt-muted">bbmp · command feed · demo</span>
              </div>
              <div className="relative overflow-hidden rounded-xl border border-white/[0.07] bg-ink-950">
                <svg viewBox="0 0 520 340" className="h-auto w-full">
                  <defs>
                    <linearGradient id="heroGlow" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#00D4FF" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#F5A623" stopOpacity="0.05" />
                    </linearGradient>
                    <filter id="blurGlow"><feGaussianBlur stdDeviation="7" /></filter>
                  </defs>
                  <rect width="520" height="340" fill="#060c16" />
                  <g opacity="0.5" stroke="#132a3d" strokeWidth="1">
                    {Array.from({ length: 18 }).map((_, i) => <line key={`v${i}`} x1={i * 30} y1="0" x2={i * 30} y2="340" />)}
                    {Array.from({ length: 12 }).map((_, i) => <line key={`h${i}`} x1="0" y1={i * 30} x2="520" y2={i * 30} />)}
                  </g>
                  {/* river / park */}
                  <ellipse cx="150" cy="120" rx="86" ry="52" fill="#0d3a28" opacity="0.7" />
                  <ellipse cx="382" cy="238" rx="58" ry="38" fill="#0d3a28" opacity="0.6" />
                  {/* roads */}
                  <g stroke="#1c3b52" strokeWidth="7" strokeLinecap="round">
                    <path d="M20 250 C 140 220, 210 160, 340 150 S 470 110, 505 70" />
                    <path d="M70 30 C 120 130, 210 200, 250 320" />
                    <path d="M340 20 C 330 120, 380 210, 420 330" />
                  </g>
                  <g stroke="#00D4FF" strokeWidth="1.2" opacity="0.55">
                    <path d="M20 250 C 140 220, 210 160, 340 150 S 470 110, 505 70" fill="none" />
                  </g>
                  {/* buildings */}
                  <g fill="#17293e">
                    {[[60, 60, 26, 40], [96, 78, 20, 26], [190, 60, 30, 52], [230, 90, 22, 30], [300, 60, 26, 34],
                      [356, 96, 30, 46], [430, 60, 24, 30], [250, 210, 28, 40], [300, 190, 20, 28], [150, 250, 24, 32],
                      [420, 200, 26, 36], [470, 160, 18, 22], [70, 160, 22, 32], [120, 300, 28, 22]].map(([x, y, w, h], i) => (
                      <rect key={i} x={x} y={y} width={w} height={h} rx="2" />
                    ))}
                  </g>
                  <g fill="#00D4FF" opacity="0.8">
                    <circle cx="340" cy="150" r="4" />
                    <circle cx="210" cy="160" r="3" />
                  </g>
                  <g>
                    <circle cx="250" cy="210" r="16" fill="#EF4444" opacity="0.12" filter="url(#blurGlow)" />
                    <circle cx="250" cy="210" r="4.5" fill="#EF4444" />
                    <circle cx="300" cy="190" r="3.5" fill="#F5A623" />
                    <circle cx="150" cy="250" r="3.5" fill="#22C55E" />
                  </g>
                  <g fill="#94A3B8" fontFamily="Inter" fontSize="7" letterSpacing="1.5">
                    <text x="20" y="24">LIVE TWIN · BENGALURU</text>
                    <text x="430" y="330">DEMO FEED</text>
                  </g>
                  <g stroke="#00D4FF" opacity="0.35">
                    <line x1="0" y1="330" x2="520" y2="330" strokeWidth="1" />
                  </g>
                </svg>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-16 animate-scan bg-gradient-to-b from-accent/15 to-transparent" />
                <div className="grid grid-cols-3 gap-px border-t border-white/[0.07] bg-white/[0.03]">
                  {[
                    { label: 'Complaints', value: compact(kpis?.totalComplaints), tone: 'text-accent' },
                    { label: 'Resolved', value: pct(kpis?.resolutionRate, 0), tone: 'text-emerald-300' },
                    { label: 'Active potholes', value: number(kpis?.activePotholes), tone: 'text-gold' },
                  ].map((item) => (
                    <div key={item.label} className="bg-ink-950/80 px-3 py-2.5">
                      <p className="text-[8px] uppercase tracking-[0.18em] text-txt-muted">{item.label}</p>
                      <p className={`mt-0.5 font-mono text-lg font-semibold ${item.tone}`}>{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-center text-[9.5px] uppercase tracking-[0.16em] text-txt-muted">
              Conceptual console preview · illustrative geometry
            </p>
          </div>
        </div>

        {/* Live stats strip */}
        <div className="mx-auto mt-14 grid max-w-7xl grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Civic complaints tracked', value: number(kpis?.totalComplaints), icon: <Radio size={14} /> },
            { label: 'Resolution rate', value: pct(kpis?.resolutionRate, 0), icon: <TrendingUp size={14} /> },
            { label: 'Registered citizens', value: number(kpis?.citizens), icon: <Users size={14} /> },
            { label: 'Avg. resolution time', value: `${kpis?.avgResolutionHours ?? '—'}h`, icon: <Gauge size={14} /> },
          ].map((stat) => (
            <div key={stat.label} className="panel px-4 py-3.5">
              <div className="flex items-center gap-2 text-txt-muted">
                <span className="text-accent">{stat.icon}</span>
                <p className="text-[9.5px] uppercase tracking-[0.16em]">{stat.label}</p>
              </div>
              <p className="mt-1.5 font-mono text-xl font-semibold text-txt-primary">{stat.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Platform */}
      <section id="platform" className="border-t border-white/[0.05] px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow">One platform · many departments</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Built like a municipal control room, not a college demo.</h2>
              <p className="mt-3 text-sm leading-relaxed text-txt-secondary">
                Every screen reads from the same PostgreSQL-ready SQL schema and Flask REST API. Complaints
                filed by a citizen are the same records an administrator assigns and a 3D twin plots.
              </p>
              <div className="mt-6 space-y-3">
                {[
                  ['Real backend, real persistence', 'Flask + SQLAlchemy with MySQL target and SQLite fallback.'],
                  ['Role-based workflows', 'Citizen, field officer and administrator each see a different console.'],
                  ['Honest data labelling', 'Simulated feeds are badged. Provenance is exposed via /api/meta.'],
                ].map(([title, body]) => (
                  <div key={title} className="flex gap-3">
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                    <div>
                      <p className="text-[13px] font-medium text-txt-primary">{title}</p>
                      <p className="text-[11.5px] leading-relaxed text-txt-secondary">{body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: <Cpu size={16} />, title: 'AI road diagnostics', body: 'OpenCV segmentation + optional YOLO weights, with confidence scoring and annotated evidence.', meta: 'RoadTrace' },
                { icon: <Layers size={16} />, title: 'Geospatial twin', body: 'Real landmark coordinates, road centrelines and live civic layers in a performant WebGL scene.', meta: 'Three.js' },
                { icon: <ShieldCheck size={16} />, title: 'Secure by design', body: 'Hashed passwords, signed JWTs, guarded admin endpoints and validated uploads.', meta: 'JWT + scrypt' },
                { icon: <Smartphone size={16} />, title: 'Responsive operations', body: 'Works on a command-room wall, a laptop and an Android phone with touch camera controls.', meta: 'Citizen-ready' },
              ].map((card) => (
                <div key={card.title} className="panel panel-hover p-4">
                  <div className="flex items-center justify-between">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent ring-1 ring-accent/20">{card.icon}</span>
                    <span className="text-[8.5px] uppercase tracking-[0.16em] text-txt-muted">{card.meta}</span>
                  </div>
                  <p className="mt-3 text-[13px] font-semibold text-txt-primary">{card.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-txt-secondary">{card.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Modules */}
      <section id="modules" className="border-t border-white/[0.05] px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Integrated modules</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Six services. One command layer.</h2>
            </div>
            <Link to="/login" className="btn-secondary text-[12px]">Explore the console <ChevronRight size={14} /></Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {MODULES.map((module) => (
              <Link key={module.title} to={module.to} className="panel panel-hover group p-5">
                <div className="flex items-start justify-between">
                  <span className="grid h-9 w-9 place-items-center rounded-lg ring-1" style={{ background: `${module.accent}14`, color: module.accent, borderColor: `${module.accent}33`, boxShadow: `inset 0 0 0 1px ${module.accent}22` }}>
                    {module.icon}
                  </span>
                  <span className="text-[8.5px] uppercase tracking-[0.16em] text-txt-muted">{module.tag}</span>
                </div>
                <h3 className="mt-4 text-[15px] font-semibold text-txt-primary">{module.title}</h3>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-txt-secondary">{module.body}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-[10.5px] font-medium text-accent opacity-0 transition group-hover:opacity-100">
                  Open module <ArrowRight size={12} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-t border-white/[0.05] px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <p className="eyebrow">Demonstration workflow</p>
          <h2 className="mt-2 max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">From a single photo to a closed work order.</h2>
          <div className="mt-8 grid gap-3 md:grid-cols-4">
            {STEPS.map((step, index) => (
              <div key={step.n} className="panel relative p-5">
                <span className="font-mono text-[26px] font-bold text-white/[0.07]">{step.n}</span>
                <p className="mt-1 text-[13px] font-semibold text-txt-primary">{step.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-txt-secondary">{step.body}</p>
                {index < STEPS.length - 1 && <ArrowRight size={13} className="absolute -right-2 top-1/2 hidden text-txt-muted md:block" />}
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-3 rounded-2xl border border-accent/15 bg-accent/[0.03] p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent ring-1 ring-accent/20"><Sparkles size={18} /></span>
            <div>
              <p className="text-[13px] font-semibold text-txt-primary">Try the exact hackathon scenario</p>
              <p className="text-[11.5px] text-txt-secondary">Sign in as a citizen, upload a road photo in RoadTrace, then switch to the admin console to assign and resolve it.</p>
            </div>
            <Link to="/login" className="btn-primary text-[12px]">Run the demo <ArrowRight size={14} /></Link>
          </div>
        </div>
      </section>

      {/* Stack */}
      <section id="stack" className="border-t border-white/[0.05] px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="eyebrow">Technology</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight">A stack chosen for the demo floor.</h2>
              <p className="mt-3 text-sm leading-relaxed text-txt-secondary">
                React and TypeScript for a precise console UI, Three.js for the twin, Flask and SQL for
                persistence, OpenCV for on-device inference. No mock servers — the same API the UI calls
                is the one you can curl.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { title: 'Frontend', icon: <Layers size={15} />, items: ['React 18 + Vite + TypeScript', 'Tailwind design system', 'Three.js / React Three Fiber', 'Leaflet + OpenStreetMap', 'Recharts analytics'] },
                { title: 'Backend', icon: <Database size={15} />, items: ['Python + Flask REST API', 'SQLAlchemy models + migrations path', 'MySQL target · SQLite fallback', 'JWT auth + scrypt hashing', 'Pillow / OpenCV upload pipeline'] },
                { title: 'Intelligence', icon: <Cpu size={15} />, items: ['OpenCV heuristic CV engine', 'Optional YOLO weights (documented)', 'Confidence + severity scoring', 'Annotated evidence output'] },
                { title: 'Geospatial', icon: <MapPin size={15} />, items: ['WGS-84 Bengaluru reference data', 'Approx. OSM-derived landmarks', 'Real road corridor centrelines', 'Illustrative procedural massing'] },
              ].map((group) => (
                <div key={group.title} className="panel p-4">
                  <p className="flex items-center gap-2 text-[12px] font-semibold text-txt-primary"><span className="text-accent">{group.icon}</span> {group.title}</p>
                  <ul className="mt-2.5 space-y-1.5">
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-[11px] text-txt-secondary">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent/60" /> {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Data integrity */}
      <section id="data" className="border-t border-white/[0.05] px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-2xl border border-gold/20 bg-gold/[0.03] p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow text-gold/80">Data integrity statement</p>
                <h2 className="mt-2 text-xl font-bold tracking-tight">What is real, what is simulated — stated plainly.</h2>
              </div>
              <span className="chip border-gold/30 bg-gold/10 text-gold">Judges' note</span>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { title: 'Working', body: 'Flask API, SQL database, JWT auth, complaint workflow, road-damage inference, 3D interaction, maps.' },
                { title: 'Real geography', body: 'Approximate coordinates of Bengaluru landmarks, wards and principal road corridors. Not survey-grade.' },
                { title: 'Illustrative', body: '3D building footprints are procedurally generated. The twin is anchored to real coordinates, not an authoritative model.' },
                { title: 'Simulated', body: 'Live vehicle positions, emergency unit locations and waste fleet tracking are demo feeds, badged throughout.' },
              ].map((item) => (
                <div key={item.title}>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-txt-primary">{item.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-txt-secondary">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA / footer */}
      <section className="border-t border-white/[0.05] px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="eyebrow">Team Code of Duty</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight">Bengaluru deserves a command centre it can see through.</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-txt-secondary">
            URBINIX was built for a national smart-city hackathon — a working platform, honest about its data, ready to extend with municipal feeds.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/login" className="btn-primary px-5 py-3">Launch command centre <ArrowRight size={15} /></Link>
            <Link to="/register" className="btn-secondary px-5 py-3">Register as a citizen</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.06] px-4 py-7 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-[10.5px] text-txt-muted sm:flex-row">
          <div className="flex items-center gap-2">
            <BrandMark size={22} />
            <span>URBINIX v2.0 · Team Code of Duty · Bengaluru</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <span>Demonstration build · not an official BBMP system</span>
            <a href="#data" className="hover:text-txt-secondary">Data provenance</a>
            <a href="/api/meta" className="hover:text-txt-secondary">API meta</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
