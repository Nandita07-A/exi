import { useMemo, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import {
  CalendarDays, CheckCircle2, Crosshair, Leaf, Loader2, MapPin, Package, Recycle, Trash2, Truck,
  TriangleAlert, Info, CircleDot,
} from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useApi, useInterval } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { Guidance, TwinData, WasteReport, WasteSchedule, WasteSummary, WasteVehicle } from '../lib/types'
import { number, relativeTime } from '../lib/format'
import { Badge, DemoBadge, EmptyState, ErrorState, Field, Modal, Panel, ProgressBar, SectionHeading, Spinner, StatCard, Tabs, useToast } from '../components/ui'
import MapView from '../components/MapView'

const PIN = L.divIcon({
  className: '',
  html: '<div class="urban-pin" style="width:24px;height:24px;background:#22C55E;color:#06111f;font-size:11px">◉</div>',
  iconSize: [24, 24], iconAnchor: [12, 12],
})

function Picker({ value, onChange }: { value: { lat: number; lng: number }; onChange: (v: { lat: number; lng: number }) => void }) {
  useMapEvents({ click(event) { onChange({ lat: +event.latlng.lat.toFixed(6), lng: +event.latlng.lng.toFixed(6) }) } })
  return <Marker position={[value.lat, value.lng]} icon={PIN} draggable eventHandlers={{
    dragend(event) {
      const point = (event.target as L.Marker).getLatLng()
      onChange({ lat: +point.lat.toFixed(6), lng: +point.lng.toFixed(6) })
    },
  }} />
}

const STREAM_COLORS: Record<string, string> = {
  wet: '#22C55E', dry: '#00D4FF', mixed: '#F5A623', hazardous: '#EF4444', construction: '#A78BFA',
}

export default function WastePage() {
  const { user } = useAuth()
  const toast = useToast()
  const [ward, setWard] = useState('all')
  const [tab, setTab] = useState<'schedule' | 'reports'>('schedule')
  const [reportOpen, setReportOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState<WasteReport | null>(null)
  const [form, setForm] = useState({ wasteType: 'mixed', severity: 'medium', description: '', address: '', title: '' })
  const [location, setLocation] = useState({ lat: 12.9352, lng: 77.6245 })
  const isStaff = user?.role === 'admin' || user?.role === 'officer'

  const { data: summary, loading } = useApi<WasteSummary>((signal) => api.get<WasteSummary>('/api/waste/summary', signal), [])
  const { data: scheduleData } = useApi<{ items: WasteSchedule[]; days: string[]; today: number }>(
    (signal) => api.get('/api/waste/schedules', signal), [],
  )
  const { data: vehicleData } = useApi<{ items: WasteVehicle[]; notice: string }>(
    (signal) => api.get('/api/waste/vehicles', signal), [],
  )
  const { data: reportData, reload: reloadReports } = useApi<{ items: WasteReport[]; total: number }>(
    (signal) => api.get('/api/waste/reports', signal), [],
  )
  const { data: wardData } = useApi<{ items: { ward: string; population: number; reports: number; perLakh: number; vehicle: string | null }[] }>(
    (signal) => api.get('/api/waste/by-ward', signal), [],
  )
  const { data: twin } = useApi<TwinData>((signal) => api.get<TwinData>('/api/city/twin', signal), [])

  useInterval(() => reloadReports(), 60000)

  const schedules = scheduleData?.items ?? []
  const vehicles = vehicleData?.items ?? []
  const reports = reportData?.items ?? []
  const wards = useMemo(() => Array.from(new Set(schedules.map((schedule) => schedule.ward))).sort(), [schedules])
  const todaySchedules = schedules.filter((schedule) => schedule.isToday && (ward === 'all' || schedule.ward === ward))
  const wardSchedules = schedules.filter((schedule) => ward === 'all' || schedule.ward === ward)

  const submit = async () => {
    setSubmitting(true)
    try {
      const response = await api.post<{ report: WasteReport; complaint: { id: number; ref: string } }>('/api/waste/reports', {
        ...form, lat: location.lat, lng: location.lng,
      })
      setCreated(response.report)
      setReportOpen(false)
      reloadReports()
      toast({ title: `${response.complaint.ref} waste report filed`, description: 'Solid Waste Management has been notified.', tone: 'success' })
    } catch (err) {
      toast({ title: 'Could not file report', description: err instanceof ApiError ? err.message : 'Try again', tone: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  const updateStatus = async (report: WasteReport, status: string) => {
    try {
      await api.patch(`/api/waste/reports/${report.id}`, { status })
      reloadReports()
      toast({ title: `${report.ref} → ${status}`, tone: 'success' })
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : '', tone: 'error' })
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SectionHeading
        eyebrow="Solid waste management"
        title="Waste intelligence"
        description="Collection schedules, segregation guidance, vehicle fill levels and ward-level waste complaints tracked through to collection."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DemoBadge label="Simulated fleet" />
            <button type="button" className="btn-primary text-[12px]" onClick={() => setReportOpen(true)}><Trash2 size={14} /> Report waste</button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Waste reports" value={number(summary?.reports)} icon={<Trash2 size={16} />} tone="success" hint={`${number(summary?.pending)} pending collection`} loading={loading} />
        <StatCard label="Collections today" value={number(todaySchedules.length)} icon={<CalendarDays size={16} />} tone="sky" hint={`${number(summary?.schedulesToday)} ward windows scheduled`} loading={loading} />
        <StatCard label="Vehicles active" value={number(summary?.collecting)} icon={<Truck size={16} />} tone="warning" hint={`Avg bin fill ${number(summary?.avgFill)}%`} loading={loading} />
        <StatCard label="Est. processed this week" value={`${number(summary?.tonnesThisWeek)} t`} icon={<Package size={16} />} tone="accent" hint="Modelled estimate — not weighed" loading={loading} />
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.45fr_1fr]">
        <Panel
          eyebrow="Fleet tracking"
          title="Collection vehicles"
          subtitle={vehicleData?.notice}
          action={<DemoBadge label="Simulated GPS" />}
          bodyClassName="p-2"
        >
          <MapView
            height="350px"
            complaints={reports.map((report) => ({
              id: report.id, ref: report.ref, lat: report.lat, lng: report.lng,
              title: `${report.wasteType} waste report`, category: 'garbage',
              severity: report.severity, status: report.status,
              open: report.status !== 'collected', ward: report.ward, address: report.address,
            }))}
            stops={twin?.transit.stops ?? []}
            routes={[]}
            buses={[]}
            waste={vehicles}
            showWaste
            showStops={false}
            showRoutes={false}
            showBuses={false}
            center={[12.962, 77.6]}
            zoom={12}
          />
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {vehicles.slice(0, 4).map((vehicle) => (
              <div key={vehicle.id} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5">
                <p className="truncate font-mono text-[9.5px] text-txt-primary">{vehicle.vehicleNo}</p>
                <p className="truncate text-[9px] text-txt-muted">{vehicle.ward}</p>
                <div className="mt-1 flex items-center gap-1">
                  <ProgressBar value={vehicle.fillPct} tone={vehicle.fillPct > 80 ? 'danger' : vehicle.fillPct > 55 ? 'warning' : 'success'} />
                  <span className="font-mono text-[8.5px] text-txt-muted">{vehicle.fillPct}%</span>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel eyebrow="Segregation" title="What goes where" bodyClassName="p-3">
          <div className="space-y-2">
            {(summary?.guidance ?? []).map((guidance: Guidance) => (
              <div key={guidance.stream} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: guidance.color }}>
                  <Recycle size={12} /> {guidance.stream}
                </p>
                <p className="mt-1 text-[9.5px] leading-relaxed text-txt-muted">{guidance.items.join(' · ')}</p>
                <p className="mt-1 text-[9.5px] leading-relaxed text-txt-secondary">{guidance.note}</p>
              </div>
            ))}
            {!summary?.guidance?.length && <p className="py-4 text-center text-[11px] text-txt-muted">Loading guidance…</p>}
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel
          eyebrow="Operations"
          title={tab === 'schedule' ? 'Collection schedule' : 'Waste reports'}
          subtitle={tab === 'schedule' ? 'Ward windows for the current week' : 'Citizen-reported waste issues'}
          action={
            <div className="flex items-center gap-2">
              <select className="input w-auto py-1 text-[10.5px]" value={ward} onChange={(event) => setWard(event.target.value)} aria-label="Filter ward">
                <option value="all">All wards</option>
                {wards.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              <Tabs size="sm" tabs={[{ key: 'schedule', label: 'Schedule' }, { key: 'reports', label: 'Reports' }]} active={tab} onChange={setTab} />
            </div>
          }
          bodyClassName="p-3"
        >
          {tab === 'schedule' ? (
            <div className="max-h-[360px] overflow-y-auto scroll-thin">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.14em] text-txt-muted">
                    <th className="py-1.5 font-medium">Ward</th>
                    <th className="px-2 py-1.5 font-medium">Day</th>
                    <th className="px-2 py-1.5 font-medium">Window</th>
                    <th className="px-2 py-1.5 font-medium">Stream</th>
                    <th className="px-2 py-1.5 font-medium">Vehicle</th>
                    <th className="px-2 py-1.5 text-right font-medium">State</th>
                  </tr>
                </thead>
                <tbody>
                  {wardSchedules.slice(0, 60).map((schedule) => (
                    <tr key={schedule.id} className={`border-b border-white/[0.04] ${schedule.isToday ? 'bg-accent/[0.03]' : ''}`}>
                      <td className="py-1.5 text-[10px] text-txt-primary">{schedule.ward}</td>
                      <td className="px-2 py-1.5 text-[10px] text-txt-secondary">{schedule.day}</td>
                      <td className="px-2 py-1.5 font-mono text-[9.5px] text-txt-secondary">{schedule.window}</td>
                      <td className="px-2 py-1.5">
                        <span className="inline-flex items-center gap-1 text-[9.5px] capitalize" style={{ color: STREAM_COLORS[schedule.stream] ?? '#94A3B8' }}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: STREAM_COLORS[schedule.stream] ?? '#94A3B8' }} /> {schedule.stream}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 font-mono text-[9px] text-txt-muted">{schedule.vehicle}</td>
                      <td className="px-2 py-1.5 text-right">
                        {schedule.isToday ? <Badge tone="accent">Today</Badge> : <span className="text-[9px] text-txt-muted">Scheduled</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {wardSchedules.length === 0 && <EmptyState title="No schedules" description="Seed data is missing for this ward." />}
            </div>
          ) : (
            <div className="max-h-[360px] overflow-y-auto scroll-thin">
              {reports.length === 0 ? <EmptyState title="No waste reports" description="Citizen waste reports will appear here." /> : (
                <div className="divide-y divide-white/[0.04]">
                  {reports.map((report) => (
                    <div key={report.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[9.5px] text-accent">{report.ref}</p>
                        <p className="truncate text-[10.5px] text-txt-primary">{report.ward} · <span className="capitalize" style={{ color: STREAM_COLORS[report.wasteType] }}>{report.wasteType}</span> waste</p>
                        <p className="truncate text-[9px] text-txt-muted">{report.address ?? 'Pinned location'} · {relativeTime(report.createdAt)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge tone={report.status === 'collected' ? 'success' : report.status === 'scheduled' ? 'info' : 'warning'}>{report.status}</Badge>
                        {isStaff && report.status !== 'collected' && (
                          <button type="button" onClick={() => updateStatus(report, 'collected')} className="rounded border border-white/10 px-1.5 py-0.5 text-[9px] text-txt-secondary hover:border-emerald-500/30 hover:text-emerald-300">
                            Mark collected
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Panel>

        <div className="space-y-3">
          {created && (
            <Panel eyebrow="Report filed" title={`${created.ref} logged`} bodyClassName="p-4">
              <p className="text-[11px] leading-relaxed text-txt-secondary">
                Reported in <strong className="text-txt-primary">{created.ward}</strong>. Solid Waste Management will review the
                location and schedule collection. Track it from the complaints module.
              </p>
              <div className="mt-2 flex items-center gap-2 text-[10px]">
                <Badge tone="warning">{created.status}</Badge>
                <span className="text-txt-muted">Type · {created.wasteType}</span>
              </div>
            </Panel>
          )}

          <Panel eyebrow="Area statistics" title="Waste reports by ward" subtitle="Per 100k residents" bodyClassName="p-4">
            <div className="space-y-2">
              {(wardData?.items ?? []).slice(0, 8).map((row) => (
                <div key={row.ward}>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1.5 text-txt-secondary"><CircleDot size={9} className="text-emerald-400" /> {row.ward}</span>
                    <span className="font-mono text-txt-muted">{row.reports} · {row.perLakh}/L</span>
                  </div>
                  <ProgressBar value={Math.min(100, row.perLakh * 8)} tone="success" />
                </div>
              ))}
            </div>
          </Panel>

          <Panel eyebrow="Compliance" title="Collection status" bodyClassName="p-4">
            <div className="grid grid-cols-2 gap-2 text-[10.5px]">
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                <p className="text-[8.5px] uppercase tracking-[0.12em] text-txt-muted">Collected</p>
                <p className="mt-0.5 font-mono text-sm text-emerald-300">{number(summary?.collected)}</p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                <p className="text-[8.5px] uppercase tracking-[0.12em] text-txt-muted">Pending</p>
                <p className="mt-0.5 font-mono text-sm text-gold">{number(summary?.pending)}</p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                <p className="text-[8.5px] uppercase tracking-[0.12em] text-txt-muted">Vehicles</p>
                <p className="mt-0.5 font-mono text-sm text-txt-primary">{number(summary?.vehicles)}</p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                <p className="text-[8.5px] uppercase tracking-[0.12em] text-txt-muted">Avg. fill</p>
                <p className="mt-0.5 font-mono text-sm text-txt-primary">{number(summary?.avgFill)}%</p>
              </div>
            </div>
            <div className="mt-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 text-[9.5px] leading-relaxed text-txt-muted">
              <Info size={10} className="mr-1 inline text-accent" />
              Tonnage is a modelled estimate. Live weighbridge integration would replace it.
            </div>
          </Panel>
        </div>
      </div>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report a waste issue"
        subtitle="Filed as a garbage complaint and routed to BBMP Solid Waste Management"
        width="max-w-xl"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setReportOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={submit} disabled={submitting}>
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Submit report
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Waste type" htmlFor="waste-type">
            <div className="grid grid-cols-3 gap-2">
              {[
                ['mixed', 'Mixed', <Trash2 key="m" size={13} />], ['wet', 'Wet', <Leaf key="w" size={13} />],
                ['dry', 'Dry', <Recycle key="d" size={13} />], ['hazardous', 'Hazardous', <TriangleAlert key="h" size={13} />],
                ['construction', 'Debris', <Package key="c" size={13} />],
              ].map(([value, label, icon]) => (
                <button
                  key={value as string}
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, wasteType: value as string }))}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-2 text-[10.5px] transition ${
                    form.wasteType === value ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'border-white/[0.08] text-txt-secondary hover:border-white/20'
                  }`}
                >
                  {icon} {label as string}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Severity" htmlFor="waste-severity">
              <select id="waste-severity" className="input" value={form.severity} onChange={(event) => setForm((current) => ({ ...current, severity: event.target.value }))}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </Field>
            <Field label="Landmark" htmlFor="waste-address">
              <input id="waste-address" className="input" placeholder="Near 5th Block junction" value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} />
            </Field>
          </div>
          <Field label="Description" htmlFor="waste-desc">
            <textarea id="waste-desc" className="input min-h-[70px]" placeholder="What is the issue? Overflow, missed pickup, illegal dumping…" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
          </Field>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="label mb-0">Location</span>
              <button type="button" className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline" onClick={() => navigator.geolocation?.getCurrentPosition((position) => setLocation({ lat: +position.coords.latitude.toFixed(6), lng: +position.coords.longitude.toFixed(6) }))}>
                <Crosshair size={11} /> My location
              </button>
            </div>
            <div className="overflow-hidden rounded-lg border border-white/[0.08]" style={{ height: 190 }}>
              <MapContainer center={[location.lat, location.lng]} zoom={14} className="h-full w-full" scrollWheelZoom>
                <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; OpenStreetMap &copy; CARTO' subdomains="abcd" />
                <Picker value={location} onChange={setLocation} />
              </MapContainer>
            </div>
            <p className="mt-1 flex items-center gap-1 font-mono text-[9.5px] text-txt-muted"><MapPin size={10} /> {location.lat.toFixed(5)}, {location.lng.toFixed(5)}</p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
