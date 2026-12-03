import { useMemo, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import {
  Ambulance, ArrowRight, CheckCircle2, Flame, Loader2, MapPin, PhoneCall, Radio, Shield,
  Siren, TriangleAlert, Clock3, Users, Crosshair,
} from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useApi, useInterval } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { EmergencyRequest, EmergencySummary, EmergencyUnit, TwinData } from '../lib/types'
import { dateTime, number, relativeTime, statusLabel } from '../lib/format'
import { Badge, DemoBadge, EmptyState, ErrorState, Field, Modal, Panel, SectionHeading, Spinner, StatCard, Tabs, useToast } from '../components/ui'
import MapView from '../components/MapView'
import SortableRequestList from '../components/EmergencyRequests'

const PIN = L.divIcon({
  className: '',
  html: '<div class="urban-pin" style="width:24px;height:24px;background:#00D4FF;color:#06111f;font-size:11px">◉</div>',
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

const TYPE_TO_KIND: Record<string, string> = { medical: 'ambulance', accident: 'ambulance', fire: 'fire', police: 'police', disaster: 'disaster' }

const KIND_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  ambulance: { label: 'Ambulance', icon: <Ambulance size={13} />, color: '#22C55E' },
  fire: { label: 'Fire & rescue', icon: <Flame size={13} />, color: '#EF4444' },
  police: { label: 'Police', icon: <Shield size={13} />, color: '#38BDF8' },
  disaster: { label: 'Disaster response', icon: <TriangleAlert size={13} />, color: '#F5A623' },
}

export default function EmergencyPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [tab, setTab] = useState<'active' | 'history'>('active')
  const [kind, setKind] = useState<string>('all')
  const [raiseOpen, setRaiseOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<EmergencyRequest | null>(null)
  const [form, setForm] = useState({ type: 'medical', description: '', address: '', priority: 'high' })
  const [location, setLocation] = useState({ lat: 12.9352, lng: 77.6245 })
  const [locating, setLocating] = useState(false)
  const isStaff = user?.role === 'admin' || user?.role === 'officer'

  const { data: summary, loading: summaryLoading, reload: reloadSummary } = useApi<EmergencySummary>(
    (signal) => api.get<EmergencySummary>('/api/emergency/summary', signal), [],
  )
  const { data: unitData, reload: reloadUnits } = useApi<{ items: EmergencyUnit[] }>(
    (signal) => api.get<{ items: EmergencyUnit[] }>('/api/emergency/units', signal), [],
  )
  const { data: requestData, reload: reloadRequests, loading: requestLoading, error: requestError } = useApi<{ items: EmergencyRequest[]; total: number }>(
    (signal) => api.get<{ items: EmergencyRequest[]; total: number }>('/api/emergency/requests?limit=60', signal), [],
  )
  const { data: twin } = useApi<TwinData>((signal) => api.get<TwinData>('/api/city/twin', signal), [])

  useInterval(() => { reloadRequests(); reloadSummary() }, 45000)

  const units = unitData?.items ?? []
  const requests = requestData?.items ?? []
  const active = requests.filter((request) => request.status !== 'closed')
  const history = requests.filter((request) => request.status === 'closed')
  const shown = (tab === 'active' ? active : history).filter((request) => kind === 'all' || (TYPE_TO_KIND[request.type] ?? request.type) === kind)
  const filteredUnits = units.filter((unit) => kind === 'all' || unit.kind === kind)

  const activeUnits = useMemo(() => units.filter((unit) => unit.status !== 'available').length, [units])

  const submit = async () => {
    setSubmitting(true)
    try {
      const response = await api.post<EmergencyRequest>('/api/emergency/requests', {
        ...form, lat: location.lat, lng: location.lng,
      })
      setResult(response)
      setRaiseOpen(false)
      reloadRequests(); reloadSummary(); reloadUnits()
      toast({ title: `${response.ref} dispatched`, description: response.unit ? `${response.unit} en route · ETA ${response.etaMin} min` : 'Awaiting unit assignment', tone: 'success' })
    } catch (err) {
      toast({ title: 'Request failed', description: err instanceof ApiError ? err.message : 'Try again', tone: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  const advance = async (request: EmergencyRequest) => {
    const next = request.status === 'dispatched' ? 'en_route' : request.status === 'en_route' ? 'on_scene' : 'closed'
    try {
      await api.patch(`/api/emergency/requests/${request.id}`, { status: next })
      reloadRequests(); reloadSummary(); reloadUnits()
      toast({ title: `${request.ref} → ${next.replace('_', ' ')}`, tone: 'success' })
    } catch (err) {
      toast({ title: 'Update rejected', description: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    }
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => { setLocation({ lat: +position.coords.latitude.toFixed(6), lng: +position.coords.longitude.toFixed(6) }); setLocating(false) },
      () => setLocating(false),
      { timeout: 8000 },
    )
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SectionHeading
        eyebrow="Emergency response"
        title="Emergency command"
        description="Monitor ambulance, fire, police and disaster units, raise an emergency request and follow dispatch status. Unit positions are a simulated demo feed."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DemoBadge label="Simulated units" />
            <button type="button" className="btn-primary text-[12px] border-red-500/40 bg-danger text-white hover:bg-red-500" onClick={() => setRaiseOpen(true)}>
              <Siren size={14} /> Raise emergency request
            </button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Units available" value={number(summary?.available)} icon={<Radio size={16} />} tone="success" hint={`${number(summary?.units)} units in the demo fleet`} loading={summaryLoading} />
        <StatCard label="Active requests" value={number(summary?.activeRequests)} icon={<Siren size={16} />} tone="danger" hint={`${number(activeUnits)} units deployed`} loading={summaryLoading} />
        <StatCard label="Avg. response ETA" value={`${summary?.avgEtaMin ?? '—'} min`} icon={<Clock3 size={16} />} tone="warning" hint="Simulated dispatch estimate" loading={summaryLoading} />
        <StatCard label="Closed this cycle" value={number(summary?.closedRequests)} icon={<CheckCircle2 size={16} />} tone="sky" hint="History retained for audit" loading={summaryLoading} />
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.5fr_1fr]">
        <Panel
          eyebrow="Live map"
          title="Units and active requests"
          action={
            <div className="flex flex-wrap gap-1">
              {['all', 'ambulance', 'fire', 'police', 'disaster'].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setKind(value)}
                  className={`rounded border px-1.5 py-0.5 text-[9.5px] capitalize transition ${
                    kind === value ? 'border-accent/40 bg-accent/10 text-accent' : 'border-white/10 text-txt-muted hover:text-txt-primary'
                  }`}
                >{value}</button>
              ))}
            </div>
          }
          bodyClassName="p-2"
        >
          <MapView
            height="380px"
            complaints={[]}
            stops={[]}
            routes={twin?.transit.routes ?? []}
            buses={[]}
            units={filteredUnits}
            center={[12.962, 77.6]}
            zoom={12}
            showComplaints={false}
            showUnits
            showRoutes={false}
            showStops={false}
            showBuses={false}
          />
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.entries(KIND_META).map(([key, meta]) => {
              const count = units.filter((unit) => unit.kind === key).length
              const available = units.filter((unit) => unit.kind === key && unit.status === 'available').length
              return (
                <div key={key} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                  <p className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.12em]" style={{ color: meta.color }}>{meta.icon} {meta.label}</p>
                  <p className="mt-1 font-mono text-[13px] text-txt-primary">{available}<span className="text-[9px] text-txt-muted">/{count} free</span></p>
                </div>
              )
            })}
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel eyebrow="Emergency contacts" title="Public helplines" action={<PhoneCall size={13} className="text-accent" />} bodyClassName="p-0">
            <div className="max-h-[248px] overflow-y-auto scroll-thin">
              {(summary?.contacts ?? []).map((contact) => (
                <div key={contact.service} className="flex items-center justify-between gap-2 border-b border-white/[0.04] px-3 py-2 last:border-0">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] text-txt-primary">{contact.service}</p>
                    <p className="truncate text-[9px] text-txt-muted">{contact.note}</p>
                  </div>
                  <a href={`tel:${contact.number}`} className="shrink-0 rounded-md border border-accent/25 bg-accent/10 px-2 py-1 font-mono text-[11px] text-accent">{contact.number}</a>
                </div>
              ))}
            </div>
          </Panel>

          {result && (
            <Panel eyebrow="Dispatch confirmation" title={`${result.ref} · ${statusLabel(result.status)}`} bodyClassName="p-4">
              <div className="space-y-2 text-[11px]">
                <div className="flex items-center justify-between"><span className="text-txt-muted">Unit</span><span className="font-mono text-txt-primary">{result.unit ?? 'Assigning…'}</span></div>
                <div className="flex items-center justify-between"><span className="text-txt-muted">ETA</span><span className="font-mono text-accent">{result.etaMin ?? '—'} min</span></div>
                <div className="flex items-center justify-between"><span className="text-txt-muted">Distance</span><span className="font-mono text-txt-primary">{result.distanceKm ?? '—'} km</span></div>
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-2 text-[10px] leading-relaxed text-txt-secondary">
                  This is a demonstration dispatch. In production, this endpoint integrates with the state emergency
                  response system and a live AVL feed.
                </div>
              </div>
            </Panel>
          )}

          <Panel eyebrow="Response protocol" title="How dispatch works" bodyClassName="p-4">
            <ol className="space-y-2 text-[10.5px]">
              {[
                'Request logged with type, GPS and requester identity.',
                'Nearest available unit of the matching kind is selected by haversine distance.',
                'ETA estimated from road distance at a 33 km/h response speed.',
                'Unit moves through dispatched → en route → on scene → closed.',
              ].map((step, index) => (
                <li key={step} className="flex gap-2">
                  <span className="grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full border border-red-500/25 bg-red-500/10 font-mono text-[8.5px] text-red-300">{index + 1}</span>
                  <span className="leading-relaxed text-txt-secondary">{step}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <Panel
        eyebrow="Requests"
        title="Emergency request queue"
        subtitle={`${active.length} active · ${history.length} closed`}
        action={<Tabs size="sm" tabs={[{ key: 'active', label: 'Active', count: active.length }, { key: 'history', label: 'History', count: history.length }]} active={tab} onChange={setTab} />}
        bodyClassName="p-3"
      >
        {requestLoading ? <div className="flex justify-center py-8"><Spinner className="text-accent" /></div>
          : requestError ? <ErrorState message={requestError} onRetry={reloadRequests} />
          : shown.length === 0 ? <EmptyState title="No emergency requests" description="Requests raised from this platform will appear here." />
          : (
            <SortableRequestList requests={shown} isStaff={isStaff} onAdvance={advance} />
          )}
        <div className="mt-3 grid gap-2 border-t border-white/[0.06] pt-3 sm:grid-cols-2">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 text-[10px] leading-relaxed text-txt-secondary">
            <strong className="text-txt-primary">Privacy:</strong> caller identity is stored with the request for authorised responders only.
          </div>
          <div className="rounded-lg border border-gold/20 bg-gold/[0.04] p-2.5 text-[10px] leading-relaxed text-txt-secondary">
            <strong className="text-gold">Not for real emergencies:</strong> dial 112 / 108 in Bengaluru. This console is a demonstration.
          </div>
        </div>
      </Panel>

      <Panel eyebrow="Fleet" title="Unit register" bodyClassName="p-0">
        <div className="grid gap-px bg-white/[0.04] sm:grid-cols-2 lg:grid-cols-3">
          {units.map((unit) => {
            const meta = KIND_META[unit.kind] ?? KIND_META.ambulance
            return (
              <div key={unit.id} className="bg-ink-800/70 p-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-txt-primary" style={{ color: meta.color }}>{meta.icon} {unit.callsign}</span>
                  <Badge tone={unit.status === 'available' ? 'success' : unit.status === 'on_scene' ? 'info' : 'warning'} dot>{unit.status.replace('_', ' ')}</Badge>
                </div>
                <p className="mt-1 truncate text-[10px] text-txt-secondary">{unit.base}</p>
                <p className="mt-0.5 font-mono text-[9px] text-txt-muted">{unit.lat.toFixed(4)}, {unit.lng.toFixed(4)}</p>
              </div>
            )
          })}
        </div>
      </Panel>

      <Modal
        open={raiseOpen}
        onClose={() => setRaiseOpen(false)}
        title="Raise emergency request"
        subtitle="Dispatch uses the nearest simulated unit of the matching kind"
        width="max-w-xl"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setRaiseOpen(false)}>Cancel</button>
            <button type="button" className="btn-danger" onClick={submit} disabled={submitting}>
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Siren size={14} />} Dispatch now
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-red-500/25 bg-red-500/[0.07] p-2.5 text-[10.5px] leading-relaxed text-red-200">
            For a real emergency call 112 (unified) or 108 (ambulance). This action creates a demonstration dispatch record only.
          </div>
          <Field label="Emergency type" htmlFor="em-type">
            <div className="grid grid-cols-2 gap-2">
              {[
                ['medical', 'Medical', <Ambulance key="a" size={14} />], ['fire', 'Fire', <Flame key="f" size={14} />],
                ['police', 'Police', <Shield key="p" size={14} />], ['accident', 'Accident', <TriangleAlert key="t" size={14} />],
                ['disaster', 'Disaster', <Users key="d" size={14} />],
              ].map(([value, label, icon]) => (
                <button
                  key={value as string}
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, type: value as string }))}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] transition ${
                    form.type === value ? 'border-red-500/50 bg-red-500/10 text-red-200' : 'border-white/[0.08] text-txt-secondary hover:border-white/20'
                  }`}
                >
                  {icon} {label as string}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Situation" htmlFor="em-desc">
            <textarea id="em-desc" className="input min-h-[70px]" placeholder="Briefly describe the emergency, casualties and access constraints." value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Landmark" htmlFor="em-address">
              <input id="em-address" className="input" placeholder="Near Forum Mall, Hosur Road" value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} />
            </Field>
            <Field label="Priority" htmlFor="em-priority">
              <select id="em-priority" className="input" value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}>
                <option value="high">High</option>
                <option value="critical">Critical</option>
                <option value="medium">Medium</option>
              </select>
            </Field>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="label mb-0">Dispatch location</span>
              <button type="button" onClick={useMyLocation} className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline">
                {locating ? <Loader2 size={11} className="animate-spin" /> : <Crosshair size={11} />} Use my location
              </button>
            </div>
            <div className="overflow-hidden rounded-lg border border-white/[0.08]" style={{ height: 200 }}>
              <MapContainer center={[location.lat, location.lng]} zoom={14} className="h-full w-full" scrollWheelZoom>
                <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; OpenStreetMap &copy; CARTO' subdomains="abcd" />
                <Picker value={location} onChange={setLocation} />
              </MapContainer>
            </div>
            <p className="mt-1 flex items-center gap-1 font-mono text-[9.5px] text-txt-muted"><MapPin size={10} /> {location.lat.toFixed(5)}, {location.lng.toFixed(5)}</p>
          </div>
        </div>
      </Modal>

      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-[10px] leading-relaxed text-txt-muted">
        <Radio size={11} className="mr-1 inline text-accent" />
        {requests.length} request records · {units.length} units · refreshed every 45 s.
        Live integration target: Karnataka State Emergency Response & BMTC AVL feeds.
        {' '}
        <a href={summary?.contacts?.[4] ? '#' : '#'} className="hidden">.</a>
        <span className="ml-1">{active.length > 0 ? `${active.length} active dispatch${active.length === 1 ? '' : 'es'} in the demo feed.` : 'No active dispatches.'}</span>
      </div>
    </div>
  )
}
