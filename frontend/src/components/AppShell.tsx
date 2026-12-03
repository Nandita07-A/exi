import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, Bell, Bus, ChevronDown, ChevronRight, CircleDot, Construction, Gauge, LayoutDashboard,
  LifeBuoy, LogOut, Menu, Radio, Search, Settings2, ShieldCheck, Siren, Trash2, UserRound, Users,
  BarChart3, Boxes, X, Building2,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import type { AppNotification } from '../lib/types'
import { relativeTime } from '../lib/format'
import { useInterval } from '../lib/hooks'
import { Avatar, Badge, DemoBadge } from './ui'

type NavItem = { to: string; label: string; icon: React.ReactNode; end?: boolean; badge?: string }
type NavGroup = { label: string; items: NavItem[] }

const GROUPS: NavGroup[] = [
  {
    label: 'Command',
    items: [
      { to: '/dashboard', label: 'Command dashboard', icon: <LayoutDashboard size={16} /> },
      { to: '/city-twin', label: 'City digital twin', icon: <Boxes size={16} /> },
      { to: '/analytics', label: 'Analytics & reports', icon: <BarChart3 size={16} /> },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/roadtrace', label: 'RoadTrace AI', icon: <Construction size={16} />, badge: 'AI' },
      { to: '/complaints', label: 'Civic complaints', icon: <Radio size={16} /> },
    ],
  },
  {
    label: 'City services',
    items: [
      { to: '/bus', label: 'Smart bus', icon: <Bus size={16} /> },
      { to: '/emergency', label: 'Emergency response', icon: <Siren size={16} /> },
      { to: '/waste', label: 'Waste intelligence', icon: <Trash2 size={16} /> },
    ],
  },
]

const ADMIN_GROUP: NavGroup = {
  label: 'Administration',
  items: [
    { to: '/admin', label: 'Admin command', icon: <ShieldCheck size={16} /> },
    { to: '/admin/users', label: 'Users & roles', icon: <Users size={16} /> },
  ],
}

const TITLES: Record<string, { title: string; crumb: string }> = {
  '/dashboard': { title: 'City command dashboard', crumb: 'Operations / Overview' },
  '/city-twin': { title: 'Digital twin', crumb: 'Operations / Geospatial' },
  '/analytics': { title: 'Analytics & reports', crumb: 'Operations / Insights' },
  '/roadtrace': { title: 'RoadTrace AI', crumb: 'Intelligence / Road damage' },
  '/complaints': { title: 'Civic complaints', crumb: 'Intelligence / Grievances' },
  '/bus': { title: 'Smart bus', crumb: 'Services / Public transport' },
  '/emergency': { title: 'Emergency response', crumb: 'Services / Dispatch' },
  '/waste': { title: 'Waste intelligence', crumb: 'Services / Solid waste' },
  '/admin': { title: 'Admin command centre', crumb: 'Administration / Control' },
  '/admin/users': { title: 'Users & roles', crumb: 'Administration / Access' },
  '/profile': { title: 'Profile & settings', crumb: 'Account' },
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/dashboard" className="group flex items-center gap-2.5">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl border border-accent/30 bg-accent/[0.08] shadow-glow">
        <svg width="19" height="19" viewBox="0 0 64 64" fill="none">
          <path d="M14 44V22l18-10 18 10v22L32 54z" stroke="#00D4FF" strokeWidth="3.4" strokeLinejoin="round" />
          <path d="M32 22v20M23 30h18" stroke="#F5A623" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block text-[17px] font-extrabold tracking-[0.14em] text-txt-primary">URBINIX</span>
          <span className="mt-1 block text-[9px] font-medium uppercase tracking-[0.22em] text-txt-muted">Bengaluru · v2.0</span>
        </span>
      )}
    </Link>
  )
}

function NavGroups({ onNavigate, isStaff, isAdmin }: { onNavigate?: () => void; isStaff: boolean; isAdmin: boolean }) {
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto scroll-thin px-3 py-4">
      {GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.2em] text-txt-muted/80">{group.label}</p>
          <div className="space-y-0.5">
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              >
                <span className="text-txt-muted transition group-hover:text-accent [.nav-link-active_&]:text-accent">{item.icon}</span>
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && <span className="rounded border border-accent/25 bg-accent/10 px-1 py-0.5 text-[8px] font-bold tracking-wider text-accent">{item.badge}</span>}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
      {(isStaff || isAdmin) && (
        <div>
          <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.2em] text-txt-muted/80">Administration</p>
          <div className="space-y-0.5">
            {ADMIN_GROUP.items.filter((item) => isAdmin || !item.to.includes('users')).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              >
                <span className="text-txt-muted [.nav-link-active_&]:text-accent">{item.icon}</span>
                <span className="flex-1 truncate">{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </nav>
  )
}

function SidebarFooter() {
  const { user } = useAuth()
  const link = '/profile'
  return (
    <div className="border-t border-white/[0.06] p-3">
      <Link to={link} className="flex items-center gap-2.5 rounded-lg px-2 py-2 transition hover:bg-white/[0.04]">
        <Avatar name={user?.name} color={user?.avatarColor} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-semibold text-txt-primary">{user?.name}</p>
          <p className="truncate text-[10px] capitalize text-txt-muted">{user?.role} · {user?.ward ?? 'Bengaluru'}</p>
        </div>
        <Settings2 size={14} className="text-txt-muted" />
      </Link>
      <div className="mt-2 flex items-center justify-between px-2 text-[9px] uppercase tracking-wider text-txt-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Systems nominal</span>
        <span>Team Code of Duty</span>
      </div>
    </div>
  )
}

export function AppShell() {
  const { user, logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const meta = TITLES[location.pathname] ?? { title: 'URBINIX', crumb: 'Command centre' }
  const isStaff = user?.role === 'admin' || user?.role === 'officer'
  const isAdmin = user?.role === 'admin'
  const [now, setNow] = useState(() => new Date())
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unread, setUnread] = useState(0)
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const loadNotifications = () => {
    api.get<{ items: AppNotification[]; unread: number }>('/api/notifications?limit=8')
      .then((data) => { setNotifications(data.items); setUnread(data.unread) })
      .catch(() => { /* auth or network — silent */ })
  }

  useEffect(() => { loadNotifications() }, [])
  useInterval(loadNotifications, 60000)

  useEffect(() => {
    setMobileOpen(false)
    setNotifOpen(false)
    setProfileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) setNotifOpen(false)
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const ist = useMemo(() => now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }), [now])
  const dateLabel = useMemo(() => now.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short',
  }), [now])

  const onSearch = (event: React.FormEvent) => {
    event.preventDefault()
    navigate(`/complaints?q=${encodeURIComponent(query.trim())}`)
  }

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-white/[0.06] bg-ink-900/80 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center border-b border-white/[0.06] px-5"><Brand /></div>
        <div className="px-3 pt-3">
          <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-ink-950/50 px-2.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-txt-secondary"><Building2 size={12} className="text-accent" /> Bengaluru · BBMP</span>
            <DemoBadge label="Demo" />
          </div>
        </div>
        <NavGroups isStaff={isStaff} isAdmin={isAdmin} />
        <SidebarFooter />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="animate-slide-in-right absolute inset-y-0 left-0 flex w-[270px] flex-col border-r border-white/10 bg-ink-900">
            <div className="flex h-16 items-center justify-between border-b border-white/[0.06] px-4">
              <Brand />
              <button type="button" onClick={() => setMobileOpen(false)} className="text-txt-muted" aria-label="Close menu"><X size={18} /></button>
            </div>
            <NavGroups onNavigate={() => setMobileOpen(false)} isStaff={isStaff} isAdmin={isAdmin} />
            <SidebarFooter />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[248px]">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/[0.06] bg-ink-950/75 px-3 backdrop-blur-xl sm:px-5">
          <button type="button" onClick={() => setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-txt-secondary lg:hidden" aria-label="Open menu">
            <Menu size={17} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="hidden items-center gap-1.5 text-[10px] uppercase tracking-wider text-txt-muted sm:flex">
              <CircleDot size={9} className="text-emerald-400" /> Live operations <ChevronRight size={10} /> {meta.crumb}
            </div>
            <h1 className="truncate text-[14px] font-semibold text-txt-primary sm:text-[15px]">{meta.title}</h1>
          </div>

          <form onSubmit={onSearch} className="relative hidden md:block">
            <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search complaints, refs, wards…"
              className="w-56 rounded-lg border border-white/10 bg-ink-900/70 py-2 pl-8 pr-14 text-[11px] text-txt-primary placeholder:text-txt-muted focus:border-accent/40 focus:outline-none xl:w-72"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/10 px-1 py-0.5 text-[9px] text-txt-muted">↵</kbd>
          </form>

          <div className="hidden items-center gap-2 rounded-lg border border-white/[0.07] bg-ink-900/60 px-2.5 py-1.5 lg:flex">
            <Activity size={12} className="text-emerald-400" />
            <div className="leading-tight">
              <p className="font-mono text-[11px] font-medium text-txt-primary">{ist}</p>
              <p className="text-[9px] uppercase tracking-wider text-txt-muted">IST · {dateLabel}</p>
            </div>
          </div>

          <Link to="/emergency" className="hidden items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-red-300 transition hover:bg-red-500/15 sm:flex">
            <Siren size={13} /> SOS
          </Link>

          <div className="relative" ref={notifRef}>
            <button type="button" onClick={() => setNotifOpen((v) => !v)} className="relative grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-txt-secondary transition hover:border-white/20 hover:text-txt-primary" aria-label="Notifications">
              <Bell size={16} />
              {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
            </button>
            {notifOpen && (
              <div className="animate-slide-up absolute right-0 top-11 w-[320px] overflow-hidden rounded-xl border border-white/10 bg-ink-850 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                  <p className="text-xs font-semibold text-txt-primary">Notifications</p>
                  <button
                    type="button"
                    className="text-[10px] text-accent hover:underline"
                    onClick={async () => {
                      await api.post('/api/notifications/read-all').catch(() => null)
                      loadNotifications()
                    }}
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-[330px] overflow-y-auto scroll-thin">
                  {notifications.length === 0 && <p className="px-4 py-6 text-center text-xs text-txt-muted">No notifications yet.</p>}
                  {notifications.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        api.patch(`/api/notifications/${note.id}`).catch(() => null)
                        setNotifOpen(false)
                        if (note.link) navigate(note.link)
                      }}
                      className="flex w-full gap-2.5 border-b border-white/[0.04] px-4 py-2.5 text-left transition hover:bg-white/[0.03]"
                    >
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${note.level === 'critical' ? 'bg-red-400' : note.level === 'success' ? 'bg-emerald-400' : note.level === 'warning' ? 'bg-amber-400' : 'bg-accent'}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11.5px] font-medium text-txt-primary">{note.title}</span>
                        <span className="mt-0.5 line-clamp-2 block text-[10.5px] leading-relaxed text-txt-secondary">{note.message}</span>
                        <span className="mt-0.5 block text-[9px] uppercase tracking-wider text-txt-muted">{relativeTime(note.createdAt)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="relative" ref={profileRef}>
            <button type="button" onClick={() => setProfileOpen((v) => !v)} className="flex items-center gap-2 rounded-lg border border-white/10 py-1 pl-1 pr-2 transition hover:border-white/20">
              <Avatar name={user?.name} color={user?.avatarColor} size={27} />
              <span className="hidden text-left sm:block">
                <span className="block max-w-[110px] truncate text-[11px] font-medium text-txt-primary">{user?.name}</span>
                <span className="block text-[9px] uppercase tracking-wider text-txt-muted">{user?.role}</span>
              </span>
              <ChevronDown size={12} className="text-txt-muted" />
            </button>
            {profileOpen && (
              <div className="animate-slide-up absolute right-0 top-11 w-56 overflow-hidden rounded-xl border border-white/10 bg-ink-850 shadow-2xl">
                <div className="border-b border-white/[0.07] px-4 py-3">
                  <p className="truncate text-xs font-semibold text-txt-primary">{user?.name}</p>
                  <p className="truncate text-[10px] text-txt-muted">{user?.email}</p>
                  <div className="mt-1.5"><Badge tone={user?.role === 'admin' ? 'accent' : user?.role === 'officer' ? 'warning' : 'info'}>{user?.role}</Badge></div>
                </div>
                <Link to="/profile" className="flex items-center gap-2 px-4 py-2.5 text-[11.5px] text-txt-secondary transition hover:bg-white/[0.04] hover:text-txt-primary"><UserRound size={13} /> Profile & settings</Link>
                <Link to="/roadtrace" className="flex items-center gap-2 px-4 py-2.5 text-[11.5px] text-txt-secondary transition hover:bg-white/[0.04] hover:text-txt-primary"><Construction size={13} /> Report road damage</Link>
                <Link to="/complaints" className="flex items-center gap-2 px-4 py-2.5 text-[11.5px] text-txt-secondary transition hover:bg-white/[0.04] hover:text-txt-primary"><LifeBuoy size={13} /> My complaints</Link>
                <button type="button" onClick={() => { logout(); navigate('/login') }} className="flex w-full items-center gap-2 border-t border-white/[0.07] px-4 py-2.5 text-left text-[11.5px] text-red-300 transition hover:bg-red-500/10"><LogOut size={13} /> Sign out</button>
              </div>
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-6">
          <Outlet />
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] px-4 py-3 text-[10px] text-txt-muted">
          <span>URBINIX v2.0 · Integrated Smart City Platform · Bengaluru</span>
          <span className="inline-flex items-center gap-2">
            <Gauge size={11} /> Demo dataset · not an official municipal system
          </span>
        </footer>
      </div>
    </div>
  )
}
