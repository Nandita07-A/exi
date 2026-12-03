import { useMemo, useState } from 'react'
import {
  Box, Building2, Bus, Eye, EyeOff, Info, Layers, Map as MapIcon, Maximize2, Moon, Navigation,
  RotateCcw, Sun, Siren, Trash2, TriangleAlert, Minimize2,
} from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../lib/hooks'
import type { TwinData, TwinMarker } from '../lib/types'
import { categoryMeta, number, severityMeta, statusLabel } from '../lib/format'
import CityTwin, { triggerTwinReset, type SelectedBuilding, type SelectedUnit, type TwinLayers, type TwinMode } from '../components/city/CityTwin'
import MapView from '../components/MapView'
import ComplaintDrawer from '../components/ComplaintDrawer'
import { Badge, DemoBadge, ErrorState, Panel, SectionHeading, Toggle } from '../components/ui'

const LAYER_META: { key: keyof TwinLayers; label: string; icon: React.ReactNode; hint: string }[] = [
  { key: 'complaints', label: 'Civic complaints', icon: <TriangleAlert size={13} />, hint: 'Severity-coloured markers' },
  { key: 'streets', label: 'Road network', icon: <Navigation size={13} />, hint: 'Generalised centrelines' },
  { key: 'buildings', label: 'Buildings', icon: <Building2 size={13} />, hint: 'Procedural massing' },
  { key: 'bus', label: 'Bus corridors', icon: <Bus size={13} />, hint: 'Indicative BMTC routes' },
  { key: 'emergency', label: 'Emergency units', icon: <Siren size={13} />, hint: 'Simulated positions' },
  { key: 'waste', label: 'Waste fleet', icon: <Trash2 size={13} />, hint: 'Simulated positions' },
  { key: 'labels', label: 'Landmark labels', icon: <Info size={13} />, hint: 'Real Bengaluru landmarks' },
]

const VIEWS: { key: TwinMode | 'map'; label: string; icon: React.ReactNode }[] = [
  { key: '3d', label: '3D', icon: <Box size={13} /> },
  { key: '2d', label: '2D plan', icon: <Layers size={13} /> },
  { key: 'map', label: 'GIS map', icon: <MapIcon size={13} /> },
]

export default function CityTwinPage() {
  const { data, loading, error, reload } = useApi<TwinData>((signal) => api.get<TwinData>('/api/city/twin', signal), [])
  const [view, setView] = useState<TwinMode | 'map'>('3d')
  const [night, setNight] = useState(true)
  const [layers, setLayers] = useState<TwinLayers>({
    complaints: true, streets: true, bus: true, emergency: true, waste: true, labels: true, buildings: true,
  })
  const [selectedComplaint, setSelectedComplaint] = useState<number | null>(null)
  const [selectedBuilding, setSelectedBuilding] = useState<SelectedBuilding | null>(null)
  const [selectedUnit, setSelectedUnit] = useState<SelectedUnit | null>(null)
  const [severityFilter, setSeverityFilter] = useState<string>('all')
  const [fullscreen, setFullscreen] = useState(false)
  const [showProvenance, setShowProvenance] = useState(false)

  const markers = useMemo<TwinMarker[]>(() => {
    const all = data?.markers ?? []
    return severityFilter === 'all' ? all : all.filter((marker) => marker.severity === severityFilter)
  }, [data?.markers, severityFilter])

  const openCount = useMemo(() => markers.filter((marker) => marker.open).length, [markers])
  const sortedMarkers = useMemo(
    () => [...markers].sort((a, b) => Number(b.open) - Number(a.open)),
    [markers],
  )

  const toggleLayer = (key: keyof TwinLayers) => setLayers((current) => ({ ...current, [key]: !current[key] }))

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <SectionHeading
        eyebrow="Geospatial intelligence"
        title="Bengaluru digital twin"
        description="An interactive 3D model anchored to real Bengaluru coordinates. Building massing is procedural and illustrative — not survey-grade footprints."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent" dot>{number(data?.landmarks?.length ?? 0)} landmarks</Badge>
            <Badge tone="warning" dot>{number(openCount)} open issues</Badge>
            <Badge tone="info">{number(data?.transit?.routes?.length ?? 0)} bus corridors</Badge>
          </div>
        }
      />

      {error && <Panel><ErrorState message={error} onRetry={reload} /></Panel>}

      <div className={`grid gap-3 ${fullscreen ? '' : 'xl:grid-cols-[1fr_320px]'}`}>
        <div className={`panel relative overflow-hidden ${fullscreen ? 'fixed inset-0 z-[90] rounded-none' : ''}`}>
          {/* toolbar */}
          <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
            <div className="flex rounded-lg border border-white/10 bg-ink-950/85 p-1 backdrop-blur">
              {VIEWS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setView(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[10.5px] font-medium transition ${
                    view === item.key ? 'bg-accent/15 text-accent' : 'text-txt-secondary hover:text-txt-primary'
                  }`}
                >
                  {item.icon} {item.label}
                </button>
              ))}
            </div>
            {view !== 'map' && (
              <button
                type="button"
                onClick={() => setNight((value) => !value)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-ink-950/85 px-2.5 py-2 text-[10.5px] text-txt-secondary backdrop-blur transition hover:text-txt-primary"
              >
                {night ? <Moon size={13} /> : <Sun size={13} />} {night ? 'Night' : 'Day'}
              </button>
            )}
            <button
              type="button"
              onClick={() => { triggerTwinReset(); setSelectedBuilding(null); setSelectedUnit(null) }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-ink-950/85 px-2.5 py-2 text-[10.5px] text-txt-secondary backdrop-blur transition hover:text-txt-primary"
            >
              <RotateCcw size={13} /> Reset
            </button>
            <button
              type="button"
              onClick={() => setFullscreen((value) => !value)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-ink-950/85 px-2.5 py-2 text-[10.5px] text-txt-secondary backdrop-blur transition hover:text-txt-primary"
            >
              {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>

          {/* legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden rounded-lg border border-white/10 bg-ink-950/85 px-3 py-2 backdrop-blur sm:block">
            <p className="mb-1.5 text-[8.5px] uppercase tracking-[0.16em] text-txt-muted">Complaint severity</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {(['critical', 'high', 'medium', 'low'] as const).map((severity) => (
                <span key={severity} className="inline-flex items-center gap-1 text-[9px] text-txt-secondary">
                  <span className="h-1.5 w-1.5 rounded-sm" style={{ background: severityMeta(severity).color }} />
                  {severityMeta(severity).label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 text-[9px] text-txt-secondary">
                <span className="h-1.5 w-1.5 rounded-sm bg-emerald-400" /> Resolved
              </span>
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-lg border border-white/10 bg-ink-950/85 px-2.5 py-1.5 text-right backdrop-blur">
            <p className="text-[9px] text-txt-secondary">Drag to orbit · scroll to zoom · click markers</p>
            <p className="text-[8px] uppercase tracking-[0.14em] text-txt-muted">Illustrative twin · real geography</p>
          </div>

          <div className="h-[58vh] min-h-[420px] w-full sm:h-[62vh] xl:h-[calc(100vh-260px)]">
            {loading && (
              <div className="grid h-full place-items-center bg-ink-950">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-accent/20 border-t-accent" />
                  <p className="text-[10px] uppercase tracking-[0.2em] text-txt-muted">Projecting city geometry…</p>
                </div>
              </div>
            )}
            {!loading && data && view !== 'map' && (
              <CityTwin
                data={{ ...data, markers: sortedMarkers }}
                layers={layers}
                mode={view}
                night={night}
                selectedComplaintId={selectedComplaint}
                onSelectComplaint={(marker) => { setSelectedBuilding(null); setSelectedComplaint(marker.id) }}
                onSelectBuilding={(building) => { setSelectedBuilding(building); setSelectedUnit(null) }}
                onSelectUnit={(unit) => { setSelectedUnit(unit); setSelectedBuilding(null) }}
              />
            )}
            {!loading && data && view === 'map' && (
              <div className="h-full p-2">
                <MapView
                  height="100%"
                  complaints={sortedMarkers}
                  routes={data.transit?.routes ?? []}
                  stops={data.transit?.stops ?? []}
                  buses={layers.bus ? data.transit?.vehicles ?? [] : []}
                  units={layers.emergency ? data.emergency?.units ?? [] : []}
                  waste={layers.waste ? data.waste?.vehicles ?? [] : []}
                  selectedId={selectedComplaint}
                  onSelect={(marker) => setSelectedComplaint((marker as TwinMarker).id)}
                  autoFit
                  showStops={layers.bus}
                  showRoutes={layers.bus}
                />
              </div>
            )}
          </div>
        </div>

        {/* Side panel */}
        <div className={`space-y-3 ${fullscreen ? 'hidden' : ''}`}>
          <Panel eyebrow="View controls" title="Map layers" bodyClassName="p-0">
            <div className="divide-y divide-white/[0.04]">
              {LAYER_META.map((layer) => (
                <div key={layer.key} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-txt-muted">{layer.icon}</span>
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] text-txt-primary">{layer.label}</p>
                      <p className="truncate text-[9px] text-txt-muted">{layer.hint}</p>
                    </div>
                  </div>
                  <Toggle checked={layers[layer.key]} onChange={() => toggleLayer(layer.key)} label={layer.label} />
                </div>
              ))}
            </div>
          </Panel>

          <Panel eyebrow="Filter" title="Severity focus" bodyClassName="p-4">
            <div className="flex flex-wrap gap-1.5">
              {['all', 'critical', 'high', 'medium', 'low'].map((severity) => (
                <button
                  key={severity}
                  type="button"
                  onClick={() => setSeverityFilter(severity)}
                  className={`rounded-md border px-2 py-1 text-[10px] font-medium capitalize transition ${
                    severityFilter === severity
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-white/10 bg-white/[0.02] text-txt-secondary hover:border-white/20'
                  }`}
                >
                  {severity === 'all' ? 'All severities' : severityMeta(severity).label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <select
                className="input py-1.5 text-[11px]"
                value={severityFilter}
                onChange={(event) => setSeverityFilter(event.target.value)}
                aria-label="Severity filter"
              >
                <option value="all">All severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <button type="button" className="btn-secondary shrink-0 px-2.5 py-1.5 text-[10.5px]" onClick={() => setLayers({ complaints: true, streets: true, bus: true, emergency: true, waste: true, labels: true, buildings: true })}>
                <Eye size={12} /> All
              </button>
              <button type="button" className="btn-secondary shrink-0 px-2.5 py-1.5 text-[10.5px]" onClick={() => setLayers({ complaints: false, streets: false, bus: false, emergency: false, waste: false, labels: false, buildings: false })}>
                <EyeOff size={12} />
              </button>
            </div>
            <p className="mt-2 text-[9.5px] leading-relaxed text-txt-muted">
              {number(markers.length)} markers loaded · showing {number(Math.min(sortedMarkers.length, 260))} in the 3D scene for performance.
            </p>
          </Panel>

          {(selectedBuilding || selectedUnit) && (
            <Panel
              eyebrow={selectedBuilding ? 'Selected structure' : 'Selected unit'}
              title={selectedBuilding?.name ?? selectedUnit?.callsign ?? ''}
              action={<button type="button" onClick={() => { setSelectedBuilding(null); setSelectedUnit(null) }} className="text-[10px] text-txt-muted hover:text-txt-primary">Clear</button>}
              bodyClassName="p-4"
            >
              {selectedBuilding && (
                <div className="space-y-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <Badge tone={selectedBuilding.kind === 'government' ? 'warning' : 'info'}>{selectedBuilding.kind}</Badge>
                    <span className="text-txt-muted">{selectedBuilding.heightM} m mass</span>
                  </div>
                  {selectedBuilding.description && <p className="leading-relaxed text-txt-secondary">{selectedBuilding.description}</p>}
                  <p className="font-mono text-[10px] text-txt-muted">{selectedBuilding.lat.toFixed(5)}, {selectedBuilding.lng.toFixed(5)}</p>
                  {selectedBuilding.ward && <p className="text-[10px] text-txt-muted">Ward · {selectedBuilding.ward}</p>}
                  {selectedBuilding.kind === 'procedural' && <DemoBadge label="Illustrative mass" />}
                </div>
              )}
              {selectedUnit && (
                <div className="space-y-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <Badge tone="success" dot>{selectedUnit.status.replace('_', ' ')}</Badge>
                    <span className="capitalize text-txt-muted">{selectedUnit.kind}</span>
                  </div>
                  <p className="text-txt-secondary">{selectedUnit.base}</p>
                  <p className="font-mono text-[10px] text-txt-muted">{selectedUnit.lat.toFixed(5)}, {selectedUnit.lng.toFixed(5)}</p>
                  <DemoBadge label="Simulated position" />
                </div>
              )}
            </Panel>
          )}

          <Panel eyebrow="Scene inventory" title="What you are looking at" bodyClassName="p-4">
            <dl className="grid grid-cols-2 gap-2 text-[10.5px]">
              {[
                ['Landmarks', number(data?.landmarks?.length)],
                ['Road corridors', number(data?.roads?.length)],
                ['Complaint markers', number(markers.length)],
                ['Bus stops', number(data?.transit?.stops?.length)],
                ['Emergency units', number(data?.emergency?.units?.length)],
                ['Waste vehicles', number(data?.waste?.vehicles?.length)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-white/[0.05] bg-white/[0.02] px-2 py-1.5">
                  <dt className="text-[8.5px] uppercase tracking-[0.12em] text-txt-muted">{label}</dt>
                  <dd className="mt-0.5 font-mono text-[12px] text-txt-primary">{value}</dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              onClick={() => setShowProvenance((value) => !value)}
              className="mt-3 inline-flex items-center gap-1 text-[10px] text-accent hover:underline"
            >
              <Info size={11} /> {showProvenance ? 'Hide' : 'Show'} data provenance
            </button>
          </Panel>
        </div>
      </div>

      {showProvenance && data && (
        <Panel eyebrow="Provenance" title="How this model was built" bodyClassName="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(data.provenance).map(([key, value]) => (
              <div key={key} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-txt-muted">{key}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-txt-secondary">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-gold/20 bg-gold/[0.04] p-3 text-[11px] leading-relaxed text-txt-secondary">
            <strong className="text-gold">Honest limitation:</strong> the buildings you see are generated massing blocks.
            Landmark positions and road centre lines are approximate references to real Bengaluru geography. This is a
            demonstration twin, not an authoritative municipal digital twin.
          </div>
        </Panel>
      )}

      <ComplaintDrawer complaintId={selectedComplaint} onClose={() => setSelectedComplaint(null)} />
    </div>
  )
}
