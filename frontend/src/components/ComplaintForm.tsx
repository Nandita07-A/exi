import { useEffect, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { Crosshair, Loader2, MapPin, Send } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { CategoryMeta, Complaint } from '../lib/types'
import { CategoryIcon, Field, Modal, useToast } from './ui'

const SEVERITIES = [
  { key: 'low', label: 'Low · 120h SLA' },
  { key: 'medium', label: 'Medium · 72h SLA' },
  { key: 'high', label: 'High · 48h SLA' },
  { key: 'critical', label: 'Critical · 24h SLA' },
]

const pinIcon = L.divIcon({
  className: '',
  html: '<div class="urban-pin" style="width:26px;height:26px;background:#00D4FF;color:#06111f;font-size:12px">◉</div>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
})

function LocationPicker({ value, onChange }: { value: { lat: number; lng: number }; onChange: (v: { lat: number; lng: number }) => void }) {
  useMapEvents({
    click(event) {
      onChange({ lat: +event.latlng.lat.toFixed(6), lng: +event.latlng.lng.toFixed(6) })
    },
  })
  return (
    <Marker
      position={[value.lat, value.lng]}
      icon={pinIcon}
      draggable
      eventHandlers={{
        dragend(event) {
          const latlng = (event.target as L.Marker).getLatLng()
          onChange({ lat: +latlng.lat.toFixed(6), lng: +latlng.lng.toFixed(6) })
        },
      }}
    />
  )
}

export default function ComplaintFormModal({ open, onClose, onCreated, categories, wards, initialCategory = 'pothole', defaultLocation }: {
  open: boolean
  onClose: () => void
  onCreated?: (complaint: Complaint) => void
  categories: CategoryMeta[]
  wards: string[]
  initialCategory?: string
  defaultLocation?: { lat: number; lng: number }
}) {
  const toast = useToast()
  const [category, setCategory] = useState(initialCategory)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState('medium')
  const [ward, setWard] = useState('')
  const [address, setAddress] = useState('')
  const [location, setLocation] = useState(defaultLocation ?? { lat: 12.9352, lng: 77.6245 })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    if (open) {
      setCategory(initialCategory)
      setErrors({})
      if (defaultLocation) setLocation(defaultLocation)
    }
  }, [open, initialCategory, defaultLocation])

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      toast({ title: 'Geolocation unavailable', description: 'Your browser does not expose a location API.', tone: 'error' })
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({ lat: +position.coords.latitude.toFixed(6), lng: +position.coords.longitude.toFixed(6) })
        setLocating(false)
        toast({ title: 'Pin placed', description: 'Location captured from your device.', tone: 'success' })
      },
      () => {
        setLocating(false)
        toast({ title: 'Location denied', description: 'Drop the pin manually on the map instead.', tone: 'error' })
      },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setErrors({})
    try {
      const complaint = await api.post<Complaint>('/api/complaints', {
        category, title, description, severity, ward: ward || undefined, address, lat: location.lat, lng: location.lng,
      })
      toast({ title: `${complaint.ref} filed`, description: 'Ward verification will begin shortly.', tone: 'success' })
      setTitle('')
      setDescription('')
      setAddress('')
      onCreated?.(complaint)
      onClose()
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.details ?? {})
      toast({ title: 'Could not file report', description: error instanceof Error ? error.message : 'Try again', tone: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="File a civic complaint"
      subtitle="Pin the exact location. Reports route to the responsible BBMP department automatically."
      width="max-w-2xl"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="complaint-form" className="btn-primary" disabled={submitting}>
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Submit report
          </button>
        </>
      }
    >
      <form id="complaint-form" onSubmit={submit} className="space-y-4">
        <div>
          <p className="label">Issue category</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {categories.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategory(item.key)}
                className={`flex flex-col items-start gap-1.5 rounded-lg border p-2.5 text-left transition ${
                  category === item.key ? 'border-accent/50 bg-accent/[0.08] text-txt-primary' : 'border-white/[0.08] bg-white/[0.02] text-txt-secondary hover:border-white/20'
                }`}
              >
                <span className={category === item.key ? 'text-accent' : 'text-txt-muted'}><CategoryIcon category={item.key} size={15} /></span>
                <span className="text-[11px] font-medium leading-tight">{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" error={errors.title} htmlFor="complaint-title">
            <input id="complaint-title" className="input" placeholder="e.g. Deep pothole at 80 Feet Road" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} required />
          </Field>
          <Field label="Severity" htmlFor="complaint-severity">
            <select id="complaint-severity" className="input" value={severity} onChange={(event) => setSeverity(event.target.value)}>
              {SEVERITIES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Description" error={errors.description} htmlFor="complaint-description">
          <textarea id="complaint-description" className="input min-h-[80px]" placeholder="What is the issue, how long has it been there, and what risk does it create?" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={4000} required />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Ward (optional — auto-detected)" htmlFor="complaint-ward">
            <select id="complaint-ward" className="input" value={ward} onChange={(event) => setWard(event.target.value)}>
              <option value="">Auto-detect nearest ward</option>
              {wards.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>
          <Field label="Landmark / address" htmlFor="complaint-address">
            <input id="complaint-address" className="input" placeholder="Near Forum Mall, Hosur Road" value={address} onChange={(event) => setAddress(event.target.value)} />
          </Field>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="label mb-0">Pin location</p>
            <button type="button" onClick={useMyLocation} className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline" disabled={locating}>
              {locating ? <Loader2 size={11} className="animate-spin" /> : <Crosshair size={11} />} Use my location
            </button>
          </div>
          <div className="overflow-hidden rounded-lg border border-white/[0.08]" style={{ height: 210 }}>
            <MapContainer center={[location.lat, location.lng]} zoom={14} className="h-full w-full" scrollWheelZoom>
              <TileLayer
                url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                attribution='&copy; OpenStreetMap &copy; CARTO'
                subdomains="abcd"
              />
              <LocationPicker value={location} onChange={setLocation} />
            </MapContainer>
          </div>
          <p className="mt-1 flex items-center gap-1 text-[10px] text-txt-muted">
            <MapPin size={10} /> {location.lat.toFixed(5)}, {location.lng.toFixed(5)} · click the map or drag the pin
          </p>
          {errors.location && <p className="mt-1 text-[11px] text-red-400">{errors.location}</p>}
        </div>
      </form>
    </Modal>
  )
}
