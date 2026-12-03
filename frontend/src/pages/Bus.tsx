import { useMemo, useState } from 'react'
import { Bus as BusIcon, Clock3, IndianRupee, Info, MapPin, Route, Search, Users, Gauge, ArrowRight, CircleDot } from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../lib/hooks'
import type { BusRoute, BusStop, BusVehicle } from '../lib/types'
import { number, relativeTime } from '../lib/format'
import { Badge, DemoBadge, EmptyState, Panel, ProgressBar, SearchInput, SectionHeading, Spinner, StatCard, Tabs } from '../components/ui'
import MapView from '../components/MapView'
import { SimpleBars } from '../components/charts'

interface TransitAnalytics {
  summary: {
    routes: number; stops: number; vehicles: number; avgFrequencyMin: number
    inService: number; delayed: number; avgOccupancy: number; feedSource: string; feedNote: string
  }
  frequency: { bucket: string; routes: number }[]
  routeLoad: { route: string; occupancy: number; vehicles: number }[]
  stopsByWard: { ward: string; stops: number }[]
  fareBand: { min: number; max: number; avgDistanceKm: number }
  punctuality: { onTimePct: number; source: string }
  dataNotice: string
}

export default function BusPage() {
  const [query, setQuery] = useState('')
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [selectedStop, setSelectedStop] = useState<BusStop | null>(null)
  const [tab, setTab] = useState<'map' | 'stops'>('map')

  const { data: routeData, loading } = useApi<{ items: BusRoute[]; source: string }>(
    (signal) => api.get('/api/transit/routes?paths=1', signal), [],
  )
  const { data: vehicleData } = useApi<{ items: BusVehicle[]; notice: string }>(
    (signal) => api.get('/api/transit/vehicles', signal), [],
  )
  const { data: analytics } = useApi<TransitAnalytics>((signal) => api.get<TransitAnalytics>('/api/transit/analytics', signal), [])
  const { data: arrivalData } = useApi<{ stop: BusStop; arrivals: { routeCode: string; routeName: string; color: string; headwayMin: number; etas: number[]; fareRange: string }[]; notice: string }>(
    (signal) => (selectedStop ? api.get(`/api/transit/arrivals?stopId=${selectedStop.id}`, signal) : Promise.resolve(null as never)), [selectedStop?.id],
  )

  const routes = routeData?.items ?? []
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return routes
    return routes.filter((route) =>
      [route.code, route.name, route.origin, route.destination].join(' ').toLowerCase().includes(q),
    )
  }, [routes, query])

  const selected = useMemo(
    () => routes.find((route) => route.code === (selectedCode ?? filtered[0]?.code)) ?? null,
    [routes, filtered, selectedCode],
  )

  const vehicles = vehicleData?.items ?? []
  const routeVehicles = selected ? vehicles.filter((vehicle) => vehicle.routeCode === selected.code) : []
  const stops = selected?.stops ?? []
  const summary = analytics?.summary

  const frequencyData = (analytics?.frequency ?? []).map((bucket, index) => ({
    label: bucket.bucket, count: bucket.routes,
    color: ['#00D4FF', '#22C55E', '#F5A623', '#EF4444'][index] ?? '#00D4FF',
  }))

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SectionHeading
        eyebrow="Public transport"
        title="Smart bus"
        description="Searchable BMTC corridors, stop maps, fares, headways and schedule-derived arrivals. Vehicle positions are a clearly-labelled simulated demo feed."
        action={<DemoBadge label="Simulated vehicle feed" />}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Bus routes" value={number(summary?.routes ?? routes.length)} icon={<Route size={16} />} tone="accent" hint="Indicative BMTC extract" />
        <StatCard label="Bus stops" value={number(summary?.stops)} icon={<MapPin size={16} />} tone="sky" hint="Geo-referenced demo stops" />
        <StatCard label="Vehicles tracked" value={number(summary?.vehicles ?? vehicles.length)} icon={<BusIcon size={16} />} tone="success" hint="Synthetic positions" />
        <StatCard label="Avg. headway" value={`${summary?.avgFrequencyMin ?? '—'} min`} icon={<Clock3 size={16} />} tone="warning" hint="Reported frequency" />
      </div>

      <div className="rounded-xl border border-gold/20 bg-gold/[0.04] px-4 py-2.5 text-[11px] leading-relaxed text-txt-secondary">
        <span className="font-semibold text-gold">Feed status:</span> route metadata is an indicative BMTC demo extract.
        Bus positions and "live" arrival estimates are simulated — URBINIX is not connected to official BMTC tracking.
      </div>

      <div className="grid gap-3 xl:grid-cols-[340px_1fr]">
        {/* Route list */}
        <Panel eyebrow="Network" title="Routes" action={<Badge tone="neutral">{filtered.length}</Badge>} bodyClassName="p-3">
          <SearchInput value={query} onChange={setQuery} placeholder="Search route code, origin, destination…" className="mb-2" />
          <div className="max-h-[520px] space-y-1.5 overflow-y-auto scroll-thin pr-1">
            {loading && <div className="flex justify-center py-8"><Spinner className="text-accent" /></div>}
            {filtered.map((route) => (
              <button
                key={route.code}
                type="button"
                onClick={() => { setSelectedCode(route.code); setSelectedStop(null); setTab('map') }}
                className={`w-full rounded-lg border p-2.5 text-left transition ${
                  selected?.code === route.code
                    ? 'border-accent/35 bg-accent/[0.07]'
                    : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold" style={{ background: `${route.color}20`, color: route.color }}>{route.code}</span>
                  <span className="truncate text-[11px] font-medium text-txt-primary">{route.origin} → {route.destination}</span>
                </div>
                <p className="mt-1 line-clamp-1 text-[10px] text-txt-secondary">{route.name}</p>
                <div className="mt-1 flex items-center gap-2 text-[9px] text-txt-muted">
                  <span>{route.distanceKm} km</span><span>·</span><span>every {route.frequencyMin} min</span><span>·</span><span>₹{route.fareMin}–{route.fareMax}</span>
                </div>
              </button>
            ))}
            {!loading && filtered.length === 0 && <EmptyState title="No routes match" description="Try another route code or destination." />}
          </div>
        </Panel>

        {/* Detail */}
        <div className="space-y-3">
          {selected ? (
            <>
              <Panel
                eyebrow={`${selected.operator} · route ${selected.code}`}
                title={`${selected.origin} → ${selected.destination}`}
                subtitle={selected.name}
                action={
                  <div className="flex items-center gap-2">
                    <Badge tone="accent">{selected.serviceHours}</Badge>
                    <Tabs size="sm" tabs={[{ key: 'map', label: 'Map' }, { key: 'stops', label: 'Stops & ETA' }]} active={tab} onChange={setTab} />
                  </div>
                }
                bodyClassName="p-2"
              >
                {tab === 'map' ? (
                  <MapView
                    height="360px"
                    routes={[selected]}
                    stops={stops}
                    buses={routeVehicles}
                    autoFit
                    showStops
                    showBuses
                    center={stops[0] ? [stops[0].lat, stops[0].lng] : undefined}
                    onSelect={() => undefined}
                  />
                ) : (
                  <div className="p-1">
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {stops.map((stop) => (
                        <button
                          key={stop.id}
                          type="button"
                          onClick={() => setSelectedStop(stop)}
                          className={`rounded-md border px-2 py-1 text-[10px] transition ${
                            selectedStop?.id === stop.id ? 'border-accent/40 bg-accent/10 text-accent' : 'border-white/10 text-txt-secondary hover:border-white/20'
                          }`}
                        >
                          {stop.name}
                        </button>
                      ))}
                    </div>
                    {selectedStop && arrivalData ? (
                      <div className="rounded-lg border border-white/[0.07] bg-ink-950/40 p-3">
                        <div className="flex items-center justify-between">
                          <p className="text-[12px] font-semibold text-txt-primary">{arrivalData.stop.name}</p>
                          <Badge tone="warning">Schedule estimate</Badge>
                        </div>
                        <div className="mt-2 space-y-1.5">
                          {arrivalData.arrivals.map((arrival) => (
                            <div key={arrival.routeCode} className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="rounded px-1 py-0.5 font-mono text-[9px]" style={{ background: `${arrival.color}20`, color: arrival.color }}>{arrival.routeCode}</span>
                                <span className="text-txt-secondary">every {arrival.headwayMin} min</span>
                              </span>
                              <span className="font-mono text-txt-primary">{arrival.etas.slice(0, 3).map((eta) => `${eta}m`).join(' · ')}</span>
                            </div>
                          ))}
                          {arrivalData.arrivals.length === 0 && <p className="text-[11px] text-txt-muted">No demo route serves this stop yet.</p>}
                        </div>
                        <p className="mt-2 text-[9.5px] text-txt-muted">{arrivalData.notice}</p>
                      </div>
                    ) : (
                      <p className="px-1 py-6 text-center text-[11px] text-txt-muted">Select a stop to see schedule-derived arrival estimates.</p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 p-2 pt-0 sm:grid-cols-4">
                  {[
                    ['Fare band', `₹${selected.fareMin}–${selected.fareMax}`],
                    ['Distance', `${selected.distanceKm} km`],
                    ['Headway', `${selected.frequencyMin} min`],
                    ['Stops', `${stops.length}`],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                      <p className="text-[8.5px] uppercase tracking-[0.14em] text-txt-muted">{label}</p>
                      <p className="mt-0.5 font-mono text-[12px] text-txt-primary">{value}</p>
                    </div>
                  ))}
                </div>
              </Panel>

              <div className="grid gap-3 lg:grid-cols-2">
                <Panel eyebrow="Fleet" title={`Vehicles on ${selected.code}`} subtitle={vehicles.length ? 'Simulated telemetry' : undefined} bodyClassName="p-3">
                  {routeVehicles.length === 0 ? (
                    <p className="px-2 py-6 text-center text-[11px] text-txt-muted">No demo vehicle currently assigned to this route.</p>
                  ) : (
                    <div className="space-y-2">
                      {routeVehicles.map((vehicle) => (
                        <div key={vehicle.id} className="rounded-lg border border-white/[0.06] bg-ink-950/40 p-2.5">
                          <div className="flex items-center justify-between">
                            <p className="font-mono text-[11px] text-txt-primary">{vehicle.vehicleNo}</p>
                            <Badge tone={vehicle.status === 'in_service' ? 'success' : 'warning'} dot>{vehicle.status.replace('_', ' ')}</Badge>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <Users size={11} className="text-txt-muted" />
                            <ProgressBar value={vehicle.occupancyPct} tone={vehicle.occupancyPct > 85 ? 'danger' : vehicle.occupancyPct > 60 ? 'warning' : 'success'} className="flex-1" />
                            <span className="font-mono text-[9.5px] text-txt-secondary">{vehicle.occupancyPct}%</span>
                          </div>
                          <p className="mt-1 flex items-center gap-1 text-[9px] text-txt-muted"><MapPin size={9} /> {vehicle.lat.toFixed(4)}, {vehicle.lng.toFixed(4)} · updated {relativeTime(vehicle.updatedAt)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>

                <Panel eyebrow="Route economics" title="Service profile" bodyClassName="p-4">
                  <div className="space-y-3 text-[11px]">
                    <div className="flex items-center justify-between"><span className="text-txt-muted">Operator</span><span className="text-txt-primary">{selected.operator}</span></div>
                    <div className="flex items-center justify-between"><span className="text-txt-muted">Service window</span><span className="text-txt-primary">{selected.serviceHours}</span></div>
                    <div className="flex items-center justify-between"><span className="text-txt-muted">Stops per km</span><span className="font-mono text-txt-primary">{selected.analytics?.stopsPerKm ?? '—'}</span></div>
                    <div className="flex items-center justify-between"><span className="text-txt-muted">Avg. fare / km</span><span className="inline-flex items-center gap-0.5 font-mono text-txt-primary"><IndianRupee size={10} />{selected.analytics?.farePerKm ?? '—'}</span></div>
                    <div className="flex items-center justify-between"><span className="text-txt-muted">Fare range</span><span className="text-txt-primary">₹{selected.fareMin}–{selected.fareMax}</span></div>
                    <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 text-[10px] leading-relaxed text-txt-secondary">
                      <Info size={11} className="mb-1 text-accent" />
                      Timings shown in this module are indicative. Integrate a BMTC GTFS-RT or authorised GPS feed to replace the simulated layer.
                    </div>
                  </div>
                </Panel>
              </div>
            </>
          ) : (
            <Panel><EmptyState title="Select a route" description="Choose a bus route from the list to inspect its corridor, stops and fleet." /></Panel>
          )}
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel eyebrow="Network analytics" title="Headway distribution" subtitle="Routes by service frequency">
          <SimpleBars rows={frequencyData} height={200} valueLabel="routes" />
          <p className="mt-2 text-[9.5px] text-txt-muted">Route counts by scheduled headway band.</p>
        </Panel>

        <Panel eyebrow="Fleet" title="Route load" subtitle="Simulated occupancy average by corridor">
          <div className="space-y-2">
            {(analytics?.routeLoad ?? []).slice(0, 6).map((route) => (
              <div key={route.route}>
                <div className="flex justify-between text-[10px]">
                  <span className="text-txt-secondary">{route.route}</span>
                  <span className="font-mono text-txt-muted">{route.occupancy}%</span>
                </div>
                <ProgressBar value={route.occupancy} tone={route.occupancy > 80 ? 'danger' : route.occupancy > 55 ? 'warning' : 'success'} />
              </div>
            ))}
            {(analytics?.routeLoad ?? []).length === 0 && <p className="py-6 text-center text-[11px] text-txt-muted">No fleet data.</p>}
          </div>
        </Panel>

        <Panel eyebrow="Stops" title="Stops by ward" subtitle="Demo network coverage">
          <div className="space-y-1.5">
            {(analytics?.stopsByWard ?? []).slice(0, 8).map((row) => (
              <div key={row.ward} className="flex items-center justify-between text-[10.5px]">
                <span className="flex items-center gap-1.5 text-txt-secondary"><CircleDot size={9} className="text-accent" /> {row.ward}</span>
                <span className="font-mono text-txt-primary">{row.stops}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 border-t border-white/[0.06] pt-2.5">
            <p className="flex items-center gap-1 text-[10px] text-txt-secondary"><Gauge size={11} className="text-gold" /> Simulated punctuality: {analytics?.punctuality.onTimePct ?? '—'}% on time</p>
            <p className="mt-1 flex items-center gap-1 text-[9.5px] text-txt-muted"><Search size={10} /> {analytics?.dataNotice ?? ''}</p>
          </div>
        </Panel>
      </div>

      <Panel eyebrow="Fleet register" title="All tracked vehicles" subtitle={vehicleData?.notice} bodyClassName="p-0">
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[680px] text-left">
            <thead>
              <tr className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.14em] text-txt-muted">
                <th className="px-4 py-2 font-medium">Vehicle</th>
                <th className="px-3 py-2 font-medium">Route</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Occupancy</th>
                <th className="px-3 py-2 font-medium">Position</th>
                <th className="px-3 py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.slice(0, 12).map((vehicle) => (
                <tr key={vehicle.id} className="table-row">
                  <td className="px-4 py-2 font-mono text-[10.5px] text-txt-primary">{vehicle.vehicleNo}</td>
                  <td className="px-3 py-2 text-[10.5px] text-txt-secondary">{vehicle.routeCode} · {vehicle.routeName}</td>
                  <td className="px-3 py-2"><Badge tone={vehicle.status === 'in_service' ? 'success' : 'warning'}>{vehicle.status.replace('_', ' ')}</Badge></td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <ProgressBar value={vehicle.occupancyPct} tone={vehicle.occupancyPct > 80 ? 'danger' : 'accent'} className="w-16" />
                      <span className="font-mono text-[9.5px] text-txt-secondary">{vehicle.occupancyPct}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono text-[9.5px] text-txt-muted">{vehicle.lat.toFixed(4)}, {vehicle.lng.toFixed(4)}</td>
                  <td className="px-3 py-2"><DemoBadge label="Simulated" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-white/[0.06] px-4 py-2 text-[9.5px] text-txt-muted">
          {number(vehicles.length)} demo vehicles · positions advance on a simulated clock, refreshed from the API.
        </p>
      </Panel>
    </div>
  )
}
