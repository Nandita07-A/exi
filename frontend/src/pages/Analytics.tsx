import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight, BarChart3, Clock3, Download, Gauge, Layers, MapPin, Target, TrendingUp, Users,
} from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../lib/hooks'
import type { AnalyticsData, TwinData } from '../lib/types'
import { hours, number, pct } from '../lib/format'
import { Badge, DemoBadge, ErrorState, Panel, ProgressBar, SectionHeading, StatCard, Tabs, useToast } from '../components/ui'
import { CategoryBars, GaugeChart, HeatLegend, SimpleBars, StatusDonut, TrendChart, WardBars } from '../components/charts'
import MapView from '../components/MapView'

const RANGES = [
  { key: '30', label: '30 days' },
  { key: '60', label: '60 days' },
  { key: '90', label: '90 days' },
  { key: '180', label: '6 months' },
]

export default function AnalyticsPage() {
  const toast = useToast()
  const [range, setRange] = useState('30')
  const [tab, setTab] = useState<'trend' | 'ward' | 'weekly'>('trend')
  const { data, loading, error, reload } = useApi<AnalyticsData>(
    (signal) => api.get<AnalyticsData>(`/api/analytics/overview?days=${range}`, signal), [range],
  )
  const { data: twin } = useApi<TwinData>((signal) => api.get<TwinData>('/api/city/twin', signal), [])

  const kpis = data?.kpis
  const wardRows = data?.wards ?? []
  const categoryResolution = data?.resolutionByCategory ?? []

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
      link.download = 'uribinix-analytics-complaints.csv'
      link.click()
      URL.revokeObjectURL(url)
      toast({ title: 'Register exported', description: 'CSV downloaded with all complaint rows.', tone: 'success' })
    } catch {
      toast({ title: 'Export failed', description: 'Try again shortly.', tone: 'error' })
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SectionHeading
        eyebrow="Insights"
        title="Analytics & reports"
        description="Operational analytics computed with SQL over the municipal database — throughput, SLA performance, ward pressure, hotspots and officer workload."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Tabs size="sm" tabs={RANGES} active={range} onChange={setRange} />
            <button type="button" className="btn-secondary text-[11px]" onClick={exportCsv}><Download size={13} /> Export CSV</button>
          </div>
        }
      />

      {error && <Panel><ErrorState message={error} onRetry={reload} /></Panel>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Complaints in range" value={number(kpis?.totalComplaints)} icon={<BarChart3 size={16} />} tone="accent" hint={`${number(kpis?.newThisWeek)} in the last 7 days`} loading={loading} />
        <StatCard label="Resolution rate" value={pct(kpis?.resolutionRate, 0)} icon={<TrendingUp size={16} />} tone="success" hint={`${number(kpis?.resolvedComplaints)} resolved all-time`} loading={loading} />
        <StatCard label="SLA compliance" value={pct(kpis?.slaCompliance, 0)} icon={<Target size={16} />} tone="sky" hint={`Target 80% · ${number(kpis?.overdueComplaints)} overdue`} loading={loading} />
        <StatCard label="Avg. resolution time" value={hours(kpis?.avgResolutionHours)} icon={<Clock3 size={16} />} tone="warning" hint="From submission to closure" loading={loading} />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          eyebrow={`Throughput · ${range} days`}
          title="Reported vs resolved"
          action={<Tabs size="sm" tabs={[{ key: 'trend', label: 'Trend' }, { key: 'ward', label: 'By ward' }, { key: 'weekly', label: 'Weekly' }]} active={tab} onChange={setTab} />}
        >
          {loading ? <div className="skeleton h-[240px] w-full" /> : tab === 'trend' ? (
            <TrendChart data={data?.trend ?? []} height={240} />
          ) : tab === 'ward' ? (
            <WardBars data={wardRows} height={240} />
          ) : (
            <SimpleBars
              height={240}
              valueLabel="complaints"
              rows={(data?.weekly ?? []).flatMap((week) => [
                { label: `${week.label} in`, count: week.submitted, color: '#00D4FF' },
                { label: `${week.label} out`, count: week.resolved, color: '#22C55E' },
              ])}
            />
          )}
        </Panel>

        <Panel eyebrow="Closure quality" title="SLA gauge" subtitle="Closures inside their severity SLA">
          <GaugeChart value={kpis?.slaCompliance ?? 0} label="within SLA" color={(kpis?.slaCompliance ?? 0) >= 75 ? '#22C55E' : '#F5A623'} height={170} />
          <div className="mt-1 space-y-1.5 border-t border-white/[0.06] pt-3 text-[10.5px]">
            <div className="flex justify-between"><span className="text-txt-muted">Critical open</span><span className="font-mono text-red-300">{number(kpis?.criticalOpen)}</span></div>
            <div className="flex justify-between"><span className="text-txt-muted">Overdue &gt;72h</span><span className="font-mono text-gold">{number(kpis?.overdueComplaints)}</span></div>
            <div className="flex justify-between"><span className="text-txt-muted">Avg. resolution</span><span className="font-mono text-txt-primary">{hours(kpis?.avgResolutionHours)}</span></div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel eyebrow="Category" title="Volume & closure" subtitle="All-time distribution">
          {loading ? <div className="skeleton h-[240px] w-full" /> : <CategoryBars data={data?.categories ?? []} />}
        </Panel>

        <Panel eyebrow="Speed" title="Average resolution by category" subtitle="Hours from report to closure">
          <SimpleBars
            height={240}
            color="#F5A623"
            valueLabel="hours"
            rows={categoryResolution.map((row) => ({ label: row.label.split(' ')[0], count: row.avgHours, color: row.avgHours > 72 ? '#EF4444' : row.avgHours > 48 ? '#F5A623' : '#22C55E' }))}
          />
          <p className="mt-1 text-[9.5px] text-txt-muted">Closure timestamps from resolved complaints in the selected range.</p>
        </Panel>

        <Panel eyebrow="Composition" title="Status mix" subtitle="Current queue state">
          <StatusDonut data={data?.statusMix ?? []} height={210} />
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {(data?.severityMix ?? []).map((row) => (
              <div key={row.severity} className="flex items-center justify-between rounded border border-white/[0.05] px-2 py-1 text-[9.5px]">
                <span className="capitalize text-txt-secondary">{row.severity}</span>
                <span className="font-mono text-txt-primary">{number(row.count)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.3fr_0.7fr]">
        <Panel eyebrow="Geospatial analytics" title="Complaint hotspots" subtitle="Grid-aggregated density (~1.1 km cells)" action={<HeatLegend max={Math.max(0, ...(data?.hotspots ?? []).map((spot) => spot.count))} />} bodyClassName="p-2">
          <MapView
            height="380px"
            complaints={[]}
            routes={twin?.transit.routes ?? []}
            stops={[]}
            buses={[]}
            hotspots={data?.hotspots ?? []}
            showComplaints={false}
            showStops={false}
            showBuses={false}
            showRoutes={false}
            center={[12.962, 77.6]}
            zoom={12}
          />
          <div className="mt-2 flex flex-wrap gap-2 px-1">
            {(data?.hotspots ?? []).slice(0, 3).map((spot, index) => (
              <div key={index} className="rounded border border-white/[0.06] bg-white/[0.02] px-2 py-1 text-[9.5px]">
                <span className="text-txt-muted">Hotspot {index + 1}</span>
                <span className="ml-1.5 font-mono text-txt-primary">{spot.count} issues</span>
                <span className="ml-1.5 text-red-300">{spot.highSeverity} high</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel eyebrow="Accountability" title="Officer workload" subtitle="Assigned, open and closed" bodyClassName="p-4">
          <div className="space-y-2.5">
            {(data?.officers ?? []).map((officer) => (
              <div key={officer.id}>
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="truncate text-txt-primary">{officer.name}</span>
                  <span className="shrink-0 font-mono text-[9.5px] text-txt-muted">{officer.resolved}/{officer.assigned} · {officer.closureRate}%</span>
                </div>
                <p className="truncate text-[9px] text-txt-muted">{officer.department}</p>
                <ProgressBar value={officer.closureRate} tone={officer.closureRate >= 65 ? 'success' : officer.closureRate >= 45 ? 'warning' : 'danger'} />
              </div>
            ))}
            {(data?.officers ?? []).length === 0 && <p className="py-4 text-center text-[10.5px] text-txt-muted">No assigned officers in this range.</p>}
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.4fr_0.6fr]">
        <Panel eyebrow="Area intelligence" title="Ward scorecard" subtitle="Volume, resolution and pothole pressure" bodyClassName="p-0">
          <div className="max-h-[420px] overflow-auto scroll-thin">
            <table className="w-full min-w-[720px] text-left">
              <thead className="sticky top-0 bg-ink-850">
                <tr className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.14em] text-txt-muted">
                  <th className="px-4 py-2 font-medium">Ward</th>
                  <th className="px-2 py-2 font-medium">Zone</th>
                  <th className="px-2 py-2 text-right font-medium">Reports</th>
                  <th className="px-2 py-2 text-right font-medium">Open</th>
                  <th className="px-2 py-2 text-right font-medium">Potholes</th>
                  <th className="px-2 py-2 text-right font-medium">Per lakh</th>
                  <th className="px-2 py-2 font-medium">Resolution</th>
                </tr>
              </thead>
              <tbody>
                {wardRows.map((ward) => (
                  <tr key={ward.ward} className="table-row">
                    <td className="px-4 py-2 text-[10.5px] text-txt-primary">{ward.ward}</td>
                    <td className="px-2 py-2 text-[9.5px] text-txt-muted">{ward.zone}</td>
                    <td className="px-2 py-2 text-right font-mono text-[10px] text-txt-primary">{number(ward.total)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[10px] text-gold">{number(ward.open)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[10px] text-txt-secondary">{number(ward.potholes)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[10px] text-txt-secondary">{ward.perLakh}</td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-1.5">
                        <ProgressBar value={ward.resolutionRate} tone={ward.resolutionRate >= 65 ? 'success' : ward.resolutionRate >= 45 ? 'warning' : 'danger'} className="w-16" />
                        <span className="font-mono text-[9px] text-txt-muted">{pct(ward.resolutionRate, 0)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel eyebrow="Departments" title="Work distribution" bodyClassName="p-4">
            <SimpleBars
              height={200}
              valueLabel="assigned"
              rows={(data?.departments ?? []).map((dept) => ({
                label: dept.department.replace('BBMP ', '').replace('Bengaluru ', ''),
                count: dept.assigned,
                color: '#A78BFA',
              }))}
            />
          </Panel>
          <Panel eyebrow="Reports" title="Generate" bodyClassName="p-4">
            <p className="text-[10.5px] leading-relaxed text-txt-secondary">
              Export the full complaint register as CSV, including coordinates, assignee and resolution time.
              Reports are generated server-side from live SQL.
            </p>
            <button type="button" className="btn-secondary mt-2 w-full text-[11px]" onClick={exportCsv}><Download size={13} /> Download register</button>
            <Link to="/admin" className="btn-ghost mt-1.5 w-full text-[11px]"><Users size={13} /> Admin command <ArrowUpRight size={11} /></Link>
            <div className="mt-2.5">
              <DemoBadge label="Demo dataset" />
            </div>
          </Panel>
        </div>
      </div>

      <Panel eyebrow="Data integrity" title="How these analytics were computed" bodyClassName="p-4">
        <div className="grid gap-3 text-[10.5px] leading-relaxed text-txt-secondary sm:grid-cols-3">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
            <p className="font-medium text-txt-primary">SQL aggregation</p>
            <p className="mt-0.5">Counts, averages and closure durations are computed in the Flask API over the live database.</p>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
            <p className="font-medium text-txt-primary">Demonstration records</p>
            <p className="mt-0.5">Records are seeded for Bengaluru wards; figures respond to the workflow actions you take.</p>
          </div>
          <div className="rounded-lg border border-gold/20 bg-gold/[0.04] p-2.5">
            <p className="font-medium text-gold">Simulated layers</p>
            <p className="mt-0.5">Transport, emergency and waste telemetry are simulated and excluded from official claims.</p>
          </div>
        </div>
        <p className="mt-2 flex items-center gap-1 text-[9.5px] text-txt-muted"><MapPin size={10} /> Hotspots are computed from complaint coordinates, not from external GIS layers.</p>
      </Panel>
    </div>
  )
}
