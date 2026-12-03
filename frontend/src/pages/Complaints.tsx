import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Filter, Map as MapIcon, Plus, RefreshCw, Search, SlidersHorizontal, TriangleAlert, X } from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import type { CategoryMeta, Complaint, TwinData } from '../lib/types'
import { number, qs } from '../lib/format'
import { Badge, DemoBadge, EmptyState, ErrorState, Panel, SearchInput, SectionHeading, Tabs, useToast } from '../components/ui'
import ComplaintTable from '../components/ComplaintTable'
import ComplaintDrawer from '../components/ComplaintDrawer'
import ComplaintFormModal from '../components/ComplaintForm'
import MapView from '../components/MapView'

const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'resolved', label: 'Resolved' },
]

interface ComplaintPage {
  items: Complaint[]
  total: number
  page: number
  pages: number
  limit: number
}

export default function ComplaintsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState(params.get('status') ?? 'all')
  const [category, setCategory] = useState(params.get('category') ?? 'all')
  const [ward, setWard] = useState(params.get('ward') ?? 'all')
  const [severity, setSeverity] = useState(params.get('severity') ?? 'all')
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [mine, setMine] = useState(params.get('mine') === '1')
  const [page, setPage] = useState(1)
  const [mapOpen, setMapOpen] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const isStaff = user?.role === 'admin' || user?.role === 'officer'

  const { data: meta } = useApi<{ categories: CategoryMeta[]; wards: string[] }>((signal) => api.get('/api/complaints/meta', signal), [])
  const { data: twin } = useApi<TwinData>((signal) => api.get<TwinData>('/api/city/twin', signal), [])

  const filters = useMemo(() => qs({ status, category, ward, severity, q: search, mine: mine ? 1 : undefined, page, limit: 20 }), [status, category, ward, severity, search, mine, page])

  const { data, loading, error, reload } = useApi<ComplaintPage>(
    (signal) => api.get<ComplaintPage>(`/api/complaints${filters}`, signal),
    [filters],
  )

  useEffect(() => {
    const next = new URLSearchParams()
    if (status !== 'all') next.set('status', status)
    if (category !== 'all') next.set('category', category)
    if (ward !== 'all') next.set('ward', ward)
    if (severity !== 'all') next.set('severity', severity)
    if (search) next.set('q', search)
    if (mine) next.set('mine', '1')
    setParams(next, { replace: true })
    setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, category, ward, severity, search, mine])

  const clearFilters = () => {
    setStatus('all'); setCategory('all'); setWard('all'); setSeverity('all'); setSearch(''); setMine(false); setPage(1)
  }

  const activeFilters = [status !== 'all', category !== 'all', ward !== 'all', severity !== 'all', mine].filter(Boolean).length
  const wards = meta?.wards ?? []
  const categories = meta?.categories ?? []
  const items = data?.items ?? []

  const exportCsv = async () => {
    try {
      const response = await fetch('/api/analytics/export.csv', {
        headers: { Authorization: `Bearer ${localStorage.getItem('uribinix.token') ?? ''}` },
      })
      if (!response.ok) throw new Error('Export failed')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'uribinix-complaints.csv'
      link.click()
      URL.revokeObjectURL(url)
      toast({ title: 'Report exported', description: 'Complaint register downloaded as CSV.', tone: 'success' })
    } catch {
      toast({ title: 'Export failed', description: 'Try again in a moment.', tone: 'error' })
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SectionHeading
        eyebrow="Grievance management"
        title="Civic complaints"
        description="Every citizen report, its evidence, department routing and repair status. Staff can triage, assign and resolve from here."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary text-[11px]" onClick={() => setMapOpen((value) => !value)}>
              <MapIcon size={13} /> {mapOpen ? 'Hide map' : 'Map view'}
            </button>
            {isStaff && <button type="button" className="btn-secondary text-[11px]" onClick={exportCsv}><Download size={13} /> Export</button>}
            <button type="button" className="btn-primary text-[11px]" onClick={() => setFormOpen(true)}><Plus size={13} /> New complaint</button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Matching complaints', value: number(data?.total), tone: 'text-accent' },
          { label: 'Open queue', value: number(twin?.markers.filter((marker) => marker.open).length), tone: 'text-gold' },
          { label: 'Critical severity', value: number(items.filter((item) => item.severity === 'critical').length), tone: 'text-red-300' },
          { label: 'Resolved on page', value: number(items.filter((item) => item.status === 'resolved').length), tone: 'text-emerald-300' },
        ].map((stat) => (
          <div key={stat.label} className="panel px-4 py-3">
            <p className="eyebrow">{stat.label}</p>
            <p className={`mt-1 font-mono text-xl font-semibold ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {mapOpen && (
        <Panel eyebrow="Geospatial view" title="Filtered complaints on the city map" bodyClassName="p-2" action={<DemoBadge label="Osm basemap" />}>
          <MapView
            height="380px"
            complaints={items}
            routes={twin?.transit.routes ?? []}
            stops={twin?.transit.stops ?? []}
            buses={[]}
            selectedId={selected}
            onSelect={(complaint) => setSelected((complaint as Complaint).id)}
            autoFit
            showStops={false}
          />
        </Panel>
      )}

      <Panel bodyClassName="p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search reference, title, street or ward…" className="min-w-[220px] flex-1" />
          <Tabs tabs={STATUS_TABS} active={status} onChange={setStatus} size="sm" />
          <button
            type="button"
            onClick={() => setShowFilters((value) => !value)}
            className={`btn-secondary text-[11px] ${activeFilters ? 'border-accent/30 text-accent' : ''}`}
          >
            <SlidersHorizontal size={13} /> Filters {activeFilters > 0 && <span className="rounded bg-accent/20 px-1 text-[9px]">{activeFilters}</span>}
          </button>
          <button type="button" className="btn-secondary px-2.5 text-[11px]" onClick={reload} aria-label="Refresh"><RefreshCw size={13} /></button>
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-2 rounded-lg border border-white/[0.06] bg-ink-950/40 p-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <span className="label text-[10px]">Category</span>
              <select className="input py-2 text-[11px]" value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="all">All categories</option>
                {categories.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label text-[10px]">Ward</span>
              <select className="input py-2 text-[11px]" value={ward} onChange={(event) => setWard(event.target.value)}>
                <option value="all">All wards</option>
                {wards.map((name) => {
                  const label = typeof name === 'string' ? name : (name as { name: string }).name
                  return <option key={label} value={label}>{label}</option>
                })}
              </select>
            </label>
            <label className="block">
              <span className="label text-[10px]">Severity</span>
              <select className="input py-2 text-[11px]" value={severity} onChange={(event) => setSeverity(event.target.value)}>
                <option value="all">All severities</option>
                {['critical', 'high', 'medium', 'low'].map((value) => <option key={value} value={value} className="capitalize">{value}</option>)}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg border border-white/[0.08] px-2.5 py-2 text-[11px] text-txt-secondary">
                <input type="checkbox" checked={mine} onChange={(event) => setMine(event.target.checked)} className="accent-accent" />
                Only my reports
              </label>
              {activeFilters > 0 && (
                <button type="button" className="btn-ghost px-2 text-[10px]" onClick={clearFilters}><X size={12} /> Clear</button>
              )}
            </div>
          </div>
        )}

        <div className="mt-3">
          {loading ? <ComplaintTable items={[]} loading /> : error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<TriangleAlert size={18} />}
              title="No complaints found"
              description="Adjust the filters, or file a new report to populate the queue."
              action={<button type="button" className="btn-secondary text-[11px]" onClick={() => setFormOpen(true)}><Plus size={13} /> File a complaint</button>}
            />
          ) : (
            <ComplaintTable items={items} onSelect={(complaint) => setSelected(complaint.id)} />
          )}
        </div>

        {data && data.pages > 1 && (
          <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px]">
            <p className="text-txt-muted">Showing {(data.page - 1) * data.limit + 1}–{Math.min(data.page * data.limit, data.total)} of {number(data.total)}</p>
            <div className="flex items-center gap-1">
              <button type="button" className="btn-secondary px-2.5 py-1.5 text-[10.5px]" disabled={data.page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
              <span className="px-2 font-mono text-[10px] text-txt-muted">{data.page} / {data.pages}</span>
              <button type="button" className="btn-secondary px-2.5 py-1.5 text-[10.5px]" disabled={data.page >= data.pages} onClick={() => setPage((value) => Math.min(data.pages, value + 1))}>Next</button>
            </div>
          </div>
        )}
      </Panel>

      <Panel eyebrow="Workflow" title="How a complaint moves" bodyClassName="p-4">
        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          {['Submitted', 'Verified', 'Assigned', 'In progress', 'Resolved'].map((step, index) => (
            <span key={step} className="flex items-center gap-2">
              <span className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-txt-secondary">{step}</span>
              {index < 4 && <span className="text-txt-muted">→</span>}
            </span>
          ))}
          <span className="ml-auto inline-flex items-center gap-1 text-txt-muted"><Filter size={11} /> Staff-only transitions are enforced server-side</span>
        </div>
      </Panel>

      <ComplaintDrawer complaintId={selected} onClose={() => setSelected(null)} onUpdated={() => reload()} />
      <ComplaintFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onCreated={() => { reload(); setFormOpen(false) }}
        categories={categories}
        wards={wards.map((item) => (typeof item === 'string' ? item : (item as { name: string }).name))}
      />
    </div>
  )
}
