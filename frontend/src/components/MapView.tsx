import { useEffect, useMemo } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip as LTooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { BusRoute, BusStop, BusVehicle, Complaint, EmergencyUnit, TwinMarker, WasteVehicle } from '../lib/types'

export interface Hotspot { lat: number; lng: number; count: number; intensity: number; open?: number; highSeverity?: number; potholes?: number }
import { categoryMeta, severityMeta, statusMeta } from '../lib/format'

const SEV_COLOR: Record<string, string> = {
  critical: '#EF4444', high: '#F97316', medium: '#F5A623', low: '#38BDF8',
}

function pin(color: string, glyph: string, size = 26) {
  return L.divIcon({
    className: '',
    html: `<div class="urban-pin" style="width:${size}px;height:${size}px;background:${color};color:#06111f;font-size:${size * 0.42}px">${glyph}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  })
}

const GLYPH: Record<string, string> = {
  pothole: 'P', garbage: '♻', streetlight: 'L', drainage: '≈', water: 'W', traffic: 'T', other: '!',
}

function FitBounds({ points, enabled }: { points: [number, number][]; enabled: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!enabled || !points.length) return
    const bounds = L.latLngBounds(points.map(([lat, lng]) => L.latLng(lat, lng)))
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.18), { animate: false })
  }, [map, points, enabled])
  return null
}

function Recenter({ center }: { center: [number, number] }) {
  const map = useMap()
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: true })
  }, [center, map])
  return null
}

export interface MapViewProps {
  height?: string
  center?: [number, number]
  zoom?: number
  complaints?: (Complaint | TwinMarker)[]
  routes?: Pick<BusRoute, 'code' | 'name' | 'color' | 'path'>[]
  stops?: BusStop[]
  buses?: BusVehicle[]
  units?: EmergencyUnit[]
  waste?: WasteVehicle[]
  selectedId?: number | null
  onSelect?: (complaint: Complaint | TwinMarker) => void
  autoFit?: boolean
  showComplaints?: boolean
  showRoutes?: boolean
  showStops?: boolean
  showBuses?: boolean
  showUnits?: boolean
  showWaste?: boolean
  hotspots?: Hotspot[]
  className?: string
}

export default function MapView({
  height = '420px', center = [12.962, 77.6], zoom = 12,
  complaints = [], routes = [], stops = [], buses = [], units = [], waste = [],
  selectedId = null, onSelect, autoFit = false,
  showComplaints = true, showRoutes = true, showStops = true, showBuses = true,
  showUnits = false, showWaste = false, hotspots = [], className = '',
}: MapViewProps) {
  const points = useMemo<[number, number][]>(
    () => complaints.slice(0, 200).map((item) => [item.lat, item.lng] as [number, number]),
    [complaints],
  )

  return (
    <div className={`relative overflow-hidden rounded-xl border border-white/[0.07] ${className}`} style={{ height }}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom className="h-full w-full" zoomControl attributionControl>
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          subdomains="abcd"
          maxZoom={19}
        />
        <FitBounds points={points} enabled={autoFit} />
        <Recenter center={center} />

        {showRoutes && routes.map((route) => route.path && route.path.length > 1 && (
          <Polyline
            key={`route-${route.code}`}
            positions={route.path.map(([lat, lng]) => [lat, lng] as [number, number])}
            pathOptions={{ color: route.color || '#00D4FF', weight: 2.5, opacity: 0.7, dashArray: '1 0' }}
          >
            <LTooltip sticky>{route.code} · {route.name}</LTooltip>
          </Polyline>
        ))}

        {showStops && stops.map((stop) => (
          <CircleMarker key={`stop-${stop.id}`} center={[stop.lat, stop.lng]} radius={3}
            pathOptions={{ color: '#94A3B8', fillColor: '#0B1220', fillOpacity: 1, weight: 1.5 }}>
            <Popup>
              <div>
                <p className="font-semibold">{stop.name}</p>
                <p className="text-slate-400">{stop.code} · {stop.ward}</p>
                <p className="mt-1 text-slate-300">Routes: {stop.routes?.join(', ') || '—'}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {hotspots.map((spot, index) => {
          const radius = 7 + spot.intensity * 22
          const color = spot.intensity > 0.66 ? '#EF4444' : spot.intensity > 0.33 ? '#F5A623' : '#00D4FF'
          return (
            <CircleMarker key={`hotspot-${index}`} center={[spot.lat, spot.lng]} radius={radius}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.16, weight: 1.5, opacity: 0.75 }}>
              <Popup>
                <div>
                  <p className="font-semibold">Complaint hotspot</p>
                  <p className="mt-1">{spot.count} complaints in this grid cell</p>
                  <p className="text-slate-400">{spot.open ?? 0} open · {spot.highSeverity ?? 0} high severity · {spot.potholes ?? 0} potholes</p>
                </div>
              </Popup>
            </CircleMarker>
          )
        })}

        {showComplaints && complaints.map((item) => {
          const sev = severityMeta(item.severity)
          const color = item.severity === 'critical' ? SEV_COLOR.critical : sev.color
          const selected = selectedId === item.id
          return (
            <Marker
              key={`complaint-${item.id}`}
              position={[item.lat, item.lng]}
              icon={pin(selected ? '#00D4FF' : color, GLYPH[item.category] ?? '!', selected ? 32 : 24)}
              eventHandlers={onSelect ? { click: () => onSelect(item) } : undefined}
              zIndexOffset={selected ? 1000 : 0}
            >
              <Popup>
                <div className="min-w-[190px]">
                  <p className="text-[11px] font-mono text-cyan-400">{item.ref}</p>
                  <p className="mt-0.5 font-semibold text-slate-100">{item.title}</p>
                  <p className="mt-1 text-slate-400">{item.address ?? item.ward}</p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                    <span className="rounded px-1.5 py-0.5" style={{ background: `${statusMeta(item.status).color}22`, color: statusMeta(item.status).color }}>
                      {statusMeta(item.status).label}
                    </span>
                    <span style={{ color: categoryMeta(item.category).color }}>{categoryMeta(item.category).short}</span>
                  </div>
                </div>
              </Popup>
            </Marker>
          )
        })}

        {showBuses && buses.map((bus) => (
          <Marker key={`bus-${bus.id}`} position={[bus.lat, bus.lng]} icon={pin(bus.routeColor || '#00D4FF', 'B', 20)}>
            <Popup>
              <p className="font-semibold">{bus.routeCode} · {bus.vehicleNo}</p>
              <p className="text-slate-400">{bus.routeName}</p>
              <p className="mt-1">Occupancy: {bus.occupancyPct}% · {bus.status.replace('_', ' ')}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-amber-400">Simulated position</p>
            </Popup>
          </Marker>
        ))}

        {showUnits && units.map((unit) => {
          const color = unit.kind === 'fire' ? '#EF4444' : unit.kind === 'police' ? '#38BDF8' : unit.kind === 'disaster' ? '#F5A623' : '#22C55E'
          return (
            <Marker key={`unit-${unit.id}`} position={[unit.lat, unit.lng]} icon={pin(color, unit.kind === 'fire' ? 'F' : unit.kind === 'police' ? 'P' : 'A', 22)}>
              <Popup>
                <p className="font-semibold">{unit.callsign}</p>
                <p className="text-slate-400">{unit.base}</p>
                <p className="mt-1 capitalize">{unit.kind} · {unit.status.replace('_', ' ')}</p>
              </Popup>
            </Marker>
          )
        })}

        {showWaste && waste.map((vehicle) => (
          <Marker key={`waste-${vehicle.id}`} position={[vehicle.lat, vehicle.lng]} icon={pin('#22C55E', 'W', 20)}>
            <Popup>
              <p className="font-semibold">{vehicle.vehicleNo}</p>
              <p className="text-slate-400">{vehicle.ward} · {vehicle.status.replace('_', ' ')}</p>
              <p className="mt-1">Bin fill: {vehicle.fillPct}%</p>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="pointer-events-none absolute bottom-1 left-1 z-[400] rounded bg-ink-950/70 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-txt-muted">
        Basemap © OSM · Dark tiles © CARTO
      </div>
    </div>
  )
}
