import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import {
  AlertTriangle, Camera, CheckCircle2, ChevronRight, CircuitBoard, Construction, Crosshair,
  Download, FileImage, Gauge, History, ImagePlus, Info, Loader2, MapPin, ScanLine, ShieldCheck,
  Sparkles, Upload, X, Cpu, Maximize2,
} from 'lucide-react'
import { api, API_BASE, ApiError } from '../lib/api'
import { useApi } from '../lib/hooks'
import type { CategoryMeta, Complaint, DetectResponse, Detection, DetectionBox } from '../lib/types'
import { dateTime, number, relativeTime, severityMeta, statusLabel } from '../lib/format'
import { Badge, CategoryIcon, DemoBadge, Field, Modal, Panel, ProgressBar, SectionHeading, Spinner, useToast } from '../components/ui'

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

function ConfidenceBar({ value }: { value: number }) {
  const tone = value >= 0.7 ? 'success' : value >= 0.5 ? 'warning' : 'accent'
  return (
    <div className="flex items-center gap-2">
      <ProgressBar value={value * 100} tone={tone} className="w-20" />
      <span className="font-mono text-[10px] text-txt-primary">{Math.round(value * 100)}%</span>
    </div>
  )
}

function BoxOverlay({ boxes }: { boxes: DetectionBox[] }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {boxes.map((box, index) => (
        <div
          key={index}
          className="absolute border-2"
          style={{
            left: `${box.x * 100}%`, top: `${box.y * 100}%`,
            width: `${box.w * 100}%`, height: `${box.h * 100}%`,
            borderColor: box.confidence >= 0.6 ? '#00D4FF' : '#F5A623',
            boxShadow: '0 0 14px rgba(0,212,255,0.25)',
          }}
        >
          <span className="absolute -top-5 left-0 whitespace-nowrap bg-ink-950/85 px-1 py-0.5 text-[9px] font-medium text-accent">
            pothole {Math.round(box.confidence * 100)}%
          </span>
        </div>
      ))}
    </div>
  )
}

interface EngineStatus {
  engine: string
  trainedModelAvailable: boolean
  detail: string
  threshold: number
  pipeline: string
  install: Record<string, string>
  limits: { maxUploadMb: number; formats: string[] }
}

export default function RoadTracePage() {
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const { data: engine } = useApi<EngineStatus>((signal) => api.get<EngineStatus>('/api/roadtrace/status', signal), [])
  const { data: meta } = useApi<{ categories: CategoryMeta[]; wards: string[] }>((signal) => api.get('/api/complaints/meta', signal), [])
  const { data: history, reload: reloadHistory } = useApi<{ items: Detection[]; total: number }>(
    (signal) => api.get<{ items: Detection[]; total: number }>('/api/roadtrace/history?limit=12', signal), [],
  )

  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [result, setResult] = useState<DetectResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [location, setLocation] = useState({ lat: 12.9352, lng: 77.6245 })
  const [address, setAddress] = useState('80 Feet Road, Koramangala 4th Block')
  const [complaintModal, setComplaintModal] = useState(false)
  const [complaintResult, setComplaintResult] = useState<Complaint | null>(null)
  const [savingComplaint, setSavingComplaint] = useState(false)
  const [complaintTitle, setComplaintTitle] = useState('')
  const [complaintNote, setComplaintNote] = useState('')
  const [complaintWard, setComplaintWard] = useState('')
  const [showEngineInfo, setShowEngineInfo] = useState(false)
  const [gpsBusy, setGpsBusy] = useState(false)

  const wards = meta?.wards ?? []

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const acceptFile = useCallback((incoming: File | null | undefined) => {
    if (!incoming) return
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (!allowed.includes(incoming.type)) {
      toast({ title: 'Unsupported file', description: 'Upload a JPG, PNG or WebP road photo.', tone: 'error' })
      return
    }
    if (incoming.size > (engine?.limits.maxUploadMb ?? 8) * 1024 * 1024) {
      toast({ title: 'Image too large', description: `Maximum ${engine?.limits.maxUploadMb ?? 8} MB.`, tone: 'error' })
      return
    }
    setFile(incoming)
    setPreview(URL.createObjectURL(incoming))
    setResult(null)
    setComplaintResult(null)
    setError(null)
  }, [engine?.limits.maxUploadMb, toast])

  const analyze = async () => {
    if (!file) {
      setError('Add a road photo first.')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    setComplaintResult(null)
    try {
      const form = new FormData()
      form.append('image', file)
      form.append('lat', String(location.lat))
      form.append('lng', String(location.lng))
      form.append('address', address)
      const response = await api.upload<DetectResponse>('/api/roadtrace/detect', form)
      setResult(response)
      setComplaintTitle(`Road damage detected — ${response.detection.potholeCount} pothole${response.detection.potholeCount === 1 ? '' : 's'} flagged`)
      setComplaintNote(
        `RoadTrace ${response.engine} inference flagged ${response.detection.potholeCount} road defect(s) at `
        + `${Math.round(response.detection.maxConfidence * 100)}% peak confidence. Field verification requested.`,
      )
      reloadHistory()
      if (response.detection.potholeCount === 0) {
        toast({ title: 'No road damage detected', description: 'The active engine found no confident pothole in this frame.', tone: 'info' })
      } else {
        toast({ title: `${response.detection.potholeCount} defect(s) detected`, description: `${Math.round(response.detection.maxConfidence * 100)}% peak confidence · ${response.processingMs} ms`, tone: 'success' })
      }
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Inference failed'
      setError(message)
      toast({ title: 'Inference failed', description: message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const fileToComplaint = async () => {
    if (!result) return
    setSavingComplaint(true)
    try {
      const complaint = await api.post<Complaint>(`/api/roadtrace/detections/${result.detection.id}/complaint`, {
        title: complaintTitle, description: complaintNote, address, ward: complaintWard || undefined,
      })
      setComplaintResult(complaint)
      setComplaintModal(false)
      reloadHistory()
      toast({ title: `${complaint.ref} filed`, description: 'Complaint is now visible on the city twin.', tone: 'success' })
    } catch (err) {
      toast({ title: 'Could not file complaint', description: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    } finally {
      setSavingComplaint(false)
    }
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) return
    setGpsBusy(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({ lat: +position.coords.latitude.toFixed(6), lng: +position.coords.longitude.toFixed(6) })
        setGpsBusy(false)
      },
      () => {
        setGpsBusy(false)
        toast({ title: 'Location unavailable', description: 'Set coordinates manually or drop the pin.', tone: 'error' })
      },
      { timeout: 8000 },
    )
  }

  const openHistory = (item: Detection) => {
    setResult({
      detection: item,
      engine: item.engine,
      engineDetail: item.isTrainedModel ? 'Trained YOLO model' : 'OpenCV heuristic engine',
      isTrainedModel: item.isTrainedModel,
      threshold: engine?.threshold ?? 0.35,
      image: { url: item.imageUrl ?? '', annotatedUrl: item.annotatedUrl, width: 0, height: 0 },
      imageMeta: { width: 0, height: 0 },
      confidenceAvg: item.maxConfidence,
      severity: item.severity,
      processingMs: item.processingMs ?? 0,
      notice: 'Loaded from detection history.',
    } as DetectResponse)
    setPreview(item.imageUrl ? `${API_BASE}${item.imageUrl}` : null)
    setComplaintResult(null)
    if (item.lat && item.lng) setLocation({ lat: item.lat, lng: item.lng })
    setAddress(item.address ?? '')
    setComplaintTitle(`Road damage detected — ${item.potholeCount} pothole${item.potholeCount === 1 ? '' : 's'} flagged`)
    setComplaintNote(`RoadTrace ${item.engine} inference flagged ${item.potholeCount} road defect(s). Field verification requested.`)
  }

  const shownImage = result?.image.annotatedUrl ? `${API_BASE}${result.image.annotatedUrl}` : preview
  const detections = result?.detection.detections ?? []
  const extraBoxes = shownImage === preview && !result ? [] : []
  void extraBoxes

  const severityCounts = useMemo(() => {
    const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 }
    detections.forEach((box) => {
      const key = box.confidence >= 0.8 ? 'critical' : box.confidence >= 0.65 ? 'high' : box.confidence >= 0.5 ? 'medium' : 'low'
      counts[key] += 1
    })
    return counts
  }, [detections])

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SectionHeading
        eyebrow="RoadTrace · computer vision"
        title="AI road damage detection"
        description="Upload a road photo, run road-damage inference, attach GPS and file a civic complaint in one flow. The engine that runs is always reported — no fabricated confidence."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={engine?.trainedModelAvailable ? 'success' : 'warning'} dot>
              {engine ? (engine.trainedModelAvailable ? 'YOLO model active' : 'OpenCV engine active') : 'Checking engine…'}
            </Badge>
            <button type="button" onClick={() => setShowEngineInfo(true)} className="btn-secondary text-[11px]">
              <Cpu size={13} /> Engine details
            </button>
          </div>
        }
      />

      <Panel bodyClassName="p-3 sm:p-4" className="border-accent/20 bg-accent/[0.02]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent ring-1 ring-accent/20">
            <ScanLine size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-txt-primary">
              {engine?.trainedModelAvailable
                ? 'Trained YOLO weights detected — inference uses the learned model.'
                : 'Running a real OpenCV pipeline (not a trained neural network).'}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-txt-secondary">
              {engine?.detail ?? 'Probing the inference engine…'}
              {!engine?.trainedModelAvailable && ' Detection scores are heuristic. Install trained weights to enable YOLO inference.'}
            </p>
          </div>
          {!engine?.trainedModelAvailable && (
            <button type="button" onClick={() => setShowEngineInfo(true)} className="btn-secondary shrink-0 text-[10.5px]">
              <Download size={12} /> Add YOLO weights
            </button>
          )}
        </div>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-[1.05fr_0.95fr]">
        {/* Upload / result */}
        <div className="space-y-3">
          <Panel
            eyebrow="Step 1 · road image"
            title="Upload evidence"
            subtitle={`JPG, PNG or WebP · max ${engine?.limits.maxUploadMb ?? 8} MB`}
            action={file && (
              <button type="button" className="text-[10px] text-txt-muted hover:text-txt-primary" onClick={() => { setFile(null); setPreview(null); setResult(null) }}>
                Clear
              </button>
            )}
          >
            {!shownImage ? (
              <div
                onClick={() => inputRef.current?.click()}
                onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragging(false)
                  acceptFile(event.dataTransfer.files?.[0])
                }}
                className={`group relative flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 py-12 transition ${
                  dragging ? 'border-accent/60 bg-accent/[0.06]' : 'border-white/[0.12] bg-ink-950/40 hover:border-accent/35 hover:bg-accent/[0.03]'
                }`}
              >
                <span className="grid h-12 w-12 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-txt-muted transition group-hover:border-accent/30 group-hover:text-accent">
                  <ImagePlus size={22} />
                </span>
                <div className="text-center">
                  <p className="text-[13px] font-medium text-txt-primary">Drag & drop a road photo</p>
                  <p className="mt-1 text-[11px] text-txt-secondary">or click to browse your device</p>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  <span className="chip"><FileImage size={10} /> JPG / PNG / WebP</span>
                  <span className="chip"><Camera size={10} /> Phone camera supported</span>
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => acceptFile(event.target.files?.[0])}
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-ink-950">
                  <img src={shownImage} alt="Road evidence with detections" className="max-h-[360px] w-full object-contain" />
                  {busy && (
                    <div className="absolute inset-0 grid place-items-center bg-ink-950/70">
                      <div className="flex flex-col items-center gap-2">
                        <Spinner size={22} className="text-accent" />
                        <p className="text-[10px] uppercase tracking-[0.18em] text-accent">Running inference…</p>
                      </div>
                    </div>
                  )}
                  {!busy && result?.image.annotatedUrl && (
                    <span className="absolute bottom-2 left-2 rounded bg-ink-950/85 px-2 py-1 text-[9px] uppercase tracking-wider text-accent">
                      Annotated · {result.engine}
                    </span>
                  )}
                  {!busy && shownImage === preview && !result && <BoxOverlay boxes={extraBoxes} />}
                </div>
                {preview && !result && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="btn-ghost text-[11px]" onClick={() => inputRef.current?.click()}>
                      <Upload size={12} /> Replace image
                    </button>
                    <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => acceptFile(event.target.files?.[0])} />
                    <span className="text-[10px] text-txt-muted">Ready for analysis</span>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/25 bg-red-500/[0.07] px-3 py-2 text-[11px] text-red-300">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {error}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
              <button type="button" className="btn-primary flex-1 text-[12px]" onClick={analyze} disabled={busy || !file}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {busy ? 'Analyzing image…' : 'Run road-damage inference'}
              </button>
              <button type="button" className="btn-secondary text-[11px]" onClick={() => inputRef.current?.click()}>
                <ImagePlus size={13} /> New image
              </button>
            </div>
          </Panel>

          {result && (
            <Panel
              eyebrow="Step 3 · detection report"
              title={`${result.detection.potholeCount} road defect${result.detection.potholeCount === 1 ? '' : 's'} detected`}
              subtitle={`${result.engine} · ${result.processingMs} ms · threshold ${Math.round(result.threshold * 100)}%`}
              action={<Badge tone={result.isTrainedModel ? 'success' : 'warning'}>{result.isTrainedModel ? 'Trained model' : 'Heuristic CV'}</Badge>}
            >
              {result.detection.potholeCount === 0 ? (
                <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-4 text-center">
                  <p className="text-[12px] font-medium text-txt-primary">No confident pothole detected</p>
                  <p className="mx-auto mt-1 max-w-md text-[10.5px] leading-relaxed text-txt-secondary">
                    The active engine returned no regions above the confidence threshold for this frame.
                    Try a closer, well-lit photo of the damaged surface. This is a real inference result — not a placeholder.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <p className="text-[8.5px] uppercase tracking-[0.14em] text-txt-muted">Peak confidence</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-accent">{Math.round(result.detection.maxConfidence * 100)}%</p>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <p className="text-[8.5px] uppercase tracking-[0.14em] text-txt-muted">Severity</p>
                      <p className={`mt-0.5 text-sm font-semibold capitalize ${severityMeta(result.severity).text}`}>{result.severity}</p>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <p className="text-[8.5px] uppercase tracking-[0.14em] text-txt-muted">Processing</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-txt-primary">{result.processingMs}<span className="text-[10px] text-txt-muted">ms</span></p>
                    </div>
                  </div>

                  <div className="max-h-[230px] space-y-2 overflow-y-auto scroll-thin pr-1">
                    {detections.map((box, index) => (
                      <div key={index} className="rounded-lg border border-white/[0.06] bg-ink-950/40 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-txt-primary">
                            <Construction size={12} className="text-gold" /> Defect #{index + 1}
                            <span className="rounded bg-white/[0.06] px-1 py-0.5 text-[8.5px] uppercase tracking-wider text-txt-muted">{box.signal ?? 'pothole'}</span>
                          </span>
                          <ConfidenceBar value={box.confidence} />
                        </div>
                        <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono text-[9px] text-txt-muted">
                          <span>bbox {Math.round(box.w * 100)}×{Math.round(box.h * 100)}%</span>
                          <span>area {(box.areaRatio * 100).toFixed(1)}%</span>
                          <span>pixel {box.pixel ? `${box.pixel.w}×${box.pixel.h}` : '—'}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                    {complaintResult ? (
                      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                          <CheckCircle2 size={13} /> Complaint {complaintResult.ref} filed
                        </span>
                        <Link to={`/complaints/${complaintResult.id}`} className="inline-flex items-center gap-1 text-[10.5px] text-accent hover:underline">
                          Open complaint <ChevronRight size={11} />
                        </Link>
                      </div>
                    ) : (
                      <>
                        <button type="button" className="btn-primary flex-1 text-[12px]" onClick={() => setComplaintModal(true)}>
                          <ShieldCheck size={14} /> File civic complaint
                        </button>
                        <a href={`${API_BASE}${result.detection.annotatedUrl ?? ''}`} download className="btn-secondary text-[11px]" target="_blank" rel="noreferrer">
                          <Download size={13} /> Evidence
                        </a>
                      </>
                    )}
                  </div>
                  <p className="text-[9.5px] leading-relaxed text-txt-muted">{result.notice}</p>
                </div>
              )}
            </Panel>
          )}
        </div>

        {/* Right column: location + history */}
        <div className="space-y-3">
          <Panel
            eyebrow="Step 2 · geolocation"
            title="Attach a location"
            subtitle="Auto-detected or set manually; used for the civic complaint"
            action={<button type="button" onClick={useMyLocation} className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline" disabled={gpsBusy}>{gpsBusy ? <Loader2 size={11} className="animate-spin" /> : <Crosshair size={11} />} My location</button>}
          >
            <div className="grid grid-cols-2 gap-2">
              <Field label="Latitude" htmlFor="lat">
                <input id="lat" type="number" step="0.000001" className="input py-2 font-mono text-[11px]" value={location.lat} onChange={(event) => setLocation((current) => ({ ...current, lat: Number(event.target.value) }))} />
              </Field>
              <Field label="Longitude" htmlFor="lng">
                <input id="lng" type="number" step="0.000001" className="input py-2 font-mono text-[11px]" value={location.lng} onChange={(event) => setLocation((current) => ({ ...current, lng: Number(event.target.value) }))} />
              </Field>
            </div>
            <div className="mt-2">
              <Field label="Landmark / address" htmlFor="rt-address">
                <input id="rt-address" className="input py-2 text-[11px]" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="e.g. 80 Feet Road, Koramangala" />
              </Field>
            </div>
            <div className="mt-2 overflow-hidden rounded-lg border border-white/[0.08]" style={{ height: 190 }}>
              <MapContainer center={[location.lat, location.lng]} zoom={14} className="h-full w-full" scrollWheelZoom>
                <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; OpenStreetMap &copy; CARTO' subdomains="abcd" />
                <Picker value={location} onChange={setLocation} />
              </MapContainer>
            </div>
            <p className="mt-1 flex items-center gap-1 text-[9.5px] text-txt-muted"><MapPin size={10} /> Click map or drag pin · {location.lat.toFixed(5)}, {location.lng.toFixed(5)}</p>
          </Panel>

          <Panel
            eyebrow="Detection history"
            title="Recent RoadTrace runs"
            subtitle={history ? `${number(history.total)} stored with evidence` : 'Loading…'}
            action={<Link to="/complaints" className="text-[10px] text-accent hover:underline">Complaints</Link>}
            bodyClassName="p-0"
          >
            <div className="max-h-[320px] overflow-y-auto scroll-thin">
              {(history?.items ?? []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openHistory(item)}
                  className="flex w-full items-center gap-2.5 border-b border-white/[0.04] px-3 py-2.5 text-left transition hover:bg-white/[0.03]"
                >
                  {item.annotatedUrl ? (
                    <img src={`${API_BASE}${item.annotatedUrl}`} alt="" className="h-10 w-14 shrink-0 rounded border border-white/10 object-cover" />
                  ) : (
                    <span className="grid h-10 w-14 shrink-0 place-items-center rounded border border-white/10 bg-white/[0.03] text-txt-muted"><FileImage size={14} /></span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-mono text-[9.5px] text-accent">{item.ref}</p>
                      {item.complaintId ? <Badge tone="success">filed</Badge> : <Badge tone="neutral">unfiled</Badge>}
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-txt-secondary">{item.potholeCount} defect(s) · {Math.round(item.maxConfidence * 100)}%</p>
                    <p className="text-[9px] text-txt-muted">{relativeTime(item.createdAt)} · {item.engine}</p>
                  </div>
                  <ChevronRight size={12} className="shrink-0 text-txt-muted" />
                </button>
              ))}
              {history && history.items.length === 0 && (
                <p className="px-4 py-8 text-center text-[11px] text-txt-muted">No detections yet. Run your first inference above.</p>
              )}
            </div>
          </Panel>

          <Panel eyebrow="Pipeline" title="How inference works" bodyClassName="p-4">
            <ol className="space-y-2.5">
              {[
                ['Validate & store', 'MIME, signature and dimension checks; SHA-256 stored with the image.'],
                ['Preprocess', 'Grayscale, median denoise, CLAHE contrast, local-mean differencing.'],
                ['Detect', 'Dark-region segmentation + enclosed-patch texture analysis (or YOLO if weights exist).'],
                ['Score & annotate', 'Confidence from contrast, texture, shape and area; boxes drawn server-side.'],
                ['Geo-tag & file', 'Coordinates attached, complaint generated with a traceable ID.'],
              ].map(([title, body], index) => (
                <li key={title} className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-accent/25 bg-accent/[0.08] font-mono text-[9px] text-accent">{index + 1}</span>
                  <div>
                    <p className="text-[11px] font-medium text-txt-primary">{title}</p>
                    <p className="text-[10px] leading-relaxed text-txt-secondary">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      {/* Complaint modal */}
      <Modal
        open={complaintModal}
        onClose={() => setComplaintModal(false)}
        title="File civic complaint from detection"
        subtitle={result ? `${result.detection.ref} · ${result.detection.potholeCount} defect(s) · ${Math.round(result.detection.maxConfidence * 100)}% confidence` : ''}
        width="max-w-lg"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setComplaintModal(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={fileToComplaint} disabled={savingComplaint || complaintTitle.trim().length < 6}>
              {savingComplaint ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Create complaint
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 text-[10.5px] leading-relaxed text-txt-secondary">
            <Info size={13} className="mt-0.5 shrink-0 text-accent" />
            The detection evidence, coordinates and engine metadata are attached to the complaint automatically.
          </div>
          <Field label="Complaint title" htmlFor="rt-title">
            <input id="rt-title" className="input" value={complaintTitle} onChange={(event) => setComplaintTitle(event.target.value)} maxLength={180} />
          </Field>
          <Field label="Description / note" htmlFor="rt-note">
            <textarea id="rt-note" className="input min-h-[90px]" value={complaintNote} onChange={(event) => setComplaintNote(event.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ward (auto if blank)" htmlFor="rt-ward">
              <select id="rt-ward" className="input" value={complaintWard} onChange={(event) => setComplaintWard(event.target.value)}>
                <option value="">Auto-detect nearest</option>
                {wards.map((ward) => {
                  const name = typeof ward === 'string' ? ward : (ward as { name: string }).name
                  return <option key={name} value={name}>{name}</option>
                })}
              </select>
            </Field>
            <Field label="Severity (from detection)">
              <input className="input capitalize" value={result?.severity ?? 'high'} readOnly />
            </Field>
          </div>
        </div>
      </Modal>

      {/* Engine info modal */}
      <Modal
        open={showEngineInfo}
        onClose={() => setShowEngineInfo(false)}
        title="RoadTrace inference engine"
        subtitle="What is actually running, and how to upgrade it"
        width="max-w-xl"
      >
        <div className="space-y-4 text-[11.5px]">
          <div className={`rounded-lg border p-3 ${engine?.trainedModelAvailable ? 'border-emerald-500/25 bg-emerald-500/[0.06]' : 'border-gold/25 bg-gold/[0.05]'}`}>
            <p className="flex items-center gap-1.5 font-semibold text-txt-primary">
              <CircuitBoard size={13} className={engine?.trainedModelAvailable ? 'text-emerald-400' : 'text-gold'} />
              {engine?.engine ?? 'checking'} {engine?.trainedModelAvailable ? '· trained model' : '· classical CV'}
            </p>
            <p className="mt-1 leading-relaxed text-txt-secondary">{engine?.detail}</p>
          </div>
          <div>
            <p className="eyebrow mb-1.5">Active pipeline</p>
            <p className="leading-relaxed text-txt-secondary">{engine?.pipeline}</p>
          </div>
          <div>
            <p className="eyebrow mb-1.5">Enable trained YOLO inference</p>
            <div className="space-y-2">
              <div className="rounded-lg border border-white/[0.07] bg-ink-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-txt-muted">1 · install runtime</p>
                <p className="mt-0.5 font-mono text-[10.5px] text-accent">pip install ultralytics</p>
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-ink-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-txt-muted">2 · add weights</p>
                <p className="mt-0.5 font-mono text-[10.5px] text-accent break-all">{engine?.install.weights}</p>
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-ink-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-txt-muted">3 · restart API</p>
                <p className="mt-0.5 font-mono text-[10.5px] text-accent">ROADTRACE_CONFIDENCE=0.35</p>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-txt-muted">
              The backend detects a road-damage class set (pothole, road_damage, crack, damage, D40). If weights are absent or
              classes do not match, it falls back to the OpenCV engine and reports <code>is_trained_model=false</code>. It never
              labels heuristic output as a model prediction.
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 text-[10px] leading-relaxed text-txt-secondary">
            <strong className="text-txt-primary">Recommended weights:</strong> a YOLOv8/v11 road-damage checkpoint trained on
            RDD2022 or a pothole dataset, exported as a single .pt file. Limit: {engine?.limits.maxUploadMb} MB, formats {engine?.limits.formats.join(', ')}.
          </div>
        </div>
      </Modal>
    </div>
  )
}
