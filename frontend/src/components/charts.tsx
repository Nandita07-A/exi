import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line,
  Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import type { MixPoint, TrendPoint } from '../lib/types'
import { categoryMeta, dateShort, number, statusLabel } from '../lib/format'

const AXIS = { stroke: '#475569', fontSize: 10, fontFamily: 'Inter' }
const GRID = 'rgba(148,163,184,0.08)'

function TipBox({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; dataKey?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-white/10 bg-ink-850/95 px-3 py-2 text-[11px] shadow-xl backdrop-blur">
      {label && <p className="mb-1 font-semibold text-txt-primary">{dateShort(label) || label}</p>}
      {payload.map((entry, index) => (
        <div key={index} className="flex items-center gap-2 text-txt-secondary">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
          <span className="capitalize">{entry.name ?? entry.dataKey}</span>
          <span className="ml-auto font-mono text-txt-primary">{number(entry.value)}</span>
        </div>
      ))}
    </div>
  )
}

export function TrendChart({ data, height = 220, showAverage = true }: { data: TrendPoint[]; height?: number; showAverage?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00D4FF" stopOpacity={0.34} />
            <stop offset="100%" stopColor="#00D4FF" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tickFormatter={(value: string) => dateShort(value).split(' ')[0]} tick={AXIS} tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={42} />
        <Tooltip content={<TipBox />} cursor={{ stroke: 'rgba(0,212,255,0.25)', strokeWidth: 1 }} />
        <Area type="monotone" dataKey="submitted" name="Reported" stroke="#00D4FF" strokeWidth={2} fill="url(#trendFill)" dot={false} activeDot={{ r: 3, strokeWidth: 0 }} />
        <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#22C55E" strokeWidth={1.8} dot={false} strokeDasharray="4 3" />
        {showAverage && <Line type="monotone" dataKey="movingAvg" name="7-day avg" stroke="#F5A623" strokeWidth={1.2} dot={false} strokeOpacity={0.75} />}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function DonutChart({ data, centerLabel, centerValue, height = 200 }: {
  data: { name: string; value: number; color: string }[]
  centerLabel?: string; centerValue?: string | number; height?: number
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="92%" paddingAngle={2} stroke="none" cornerRadius={4}>
            {data.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
          </Pie>
          <Tooltip content={<TipBox />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-xl font-bold tracking-tight text-txt-primary">{centerValue ?? number(total)}</p>
          <p className="eyebrow mt-0.5">{centerLabel ?? 'Total'}</p>
        </div>
      </div>
    </div>
  )
}

export function CategoryBars({ data, height = 240 }: { data: MixPoint[]; height?: number }) {
  const rows = data.map((item) => ({
    label: categoryMeta(item.key ?? item.label).short,
    count: item.count,
    resolved: item.resolved ?? 0,
    color: categoryMeta(item.key ?? item.label).color,
  }))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 20, left: 6, bottom: 0 }} barCategoryGap={9}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="label" tick={{ ...AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={64} />
        <Tooltip content={<TipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
        <Bar dataKey="count" name="Reported" radius={[0, 4, 4, 0]} maxBarSize={14}>
          {rows.map((row) => <Cell key={row.label} fill={row.color} fillOpacity={0.85} />)}
        </Bar>
        <Bar dataKey="resolved" name="Resolved" radius={[0, 4, 4, 0]} maxBarSize={14} fill="rgba(148,163,184,0.22)" />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function WardBars({ data, height = 250 }: {
  data: { ward: string; total: number; resolved: number }[]; height?: number
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data.slice(0, 8)} margin={{ top: 4, right: 6, left: -22, bottom: 0 }} barCategoryGap={10}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="ward" tick={{ ...AXIS, fontSize: 9 }} tickLine={false} axisLine={false} interval={0} angle={-22} textAnchor="end" height={48} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={42} />
        <Tooltip content={<TipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
        <Bar dataKey="total" name="Reported" fill="rgba(0,212,255,0.55)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="resolved" name="Resolved" fill="#22C55E" fillOpacity={0.85} radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function StatusDonut({ data, height = 190 }: { data: MixPoint[]; height?: number }) {
  const palette: Record<string, string> = {
    submitted: '#94A3B8', verified: '#38BDF8', assigned: '#F5A623',
    in_progress: '#A78BFA', resolved: '#22C55E', rejected: '#EF4444',
  }
  return (
    <DonutChart
      height={height}
      centerLabel="complaints"
      data={data.filter((item) => item.count > 0).map((item) => ({
        name: statusLabel(item.status), value: item.count, color: palette[item.status ?? ''] ?? '#64748B',
      }))}
    />
  )
}

export function GaugeChart({ value, label, color = '#00D4FF', height = 150 }: {
  value: number; label: string; color?: string; height?: number
}) {
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart innerRadius="72%" outerRadius="100%" data={[{ value: Math.min(100, value) }]} startAngle={210} endAngle={-30}>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar dataKey="value" cornerRadius={10} fill={color} background={{ fill: 'rgba(148,163,184,0.10)' }} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-3 text-center">
        <p className="text-2xl font-bold text-txt-primary">{value.toFixed(value % 1 ? 1 : 0)}<span className="text-sm text-txt-muted">%</span></p>
        <p className="eyebrow mt-0.5">{label}</p>
      </div>
    </div>
  )
}

export function HeatLegend({ max }: { max: number }) {
  return (
    <div className="flex items-center gap-2 text-[10px] text-txt-muted">
      <span>Low</span>
      <div className="h-1.5 w-24 rounded-full" style={{ background: 'linear-gradient(90deg,#1e3a5f,#0891b2,#F5A623,#EF4444)' }} />
      <span>High ({max})</span>
    </div>
  )
}

export function SparkBars({ values, color = '#00D4FF' }: { values: number[]; color?: string }) {
  const max = Math.max(1, ...values)
  return (
    <div className="flex h-8 items-end gap-[2px]">
      {values.map((value, index) => (
        <span key={index} className="w-1 rounded-sm" style={{ height: `${Math.max(8, (value / max) * 100)}%`, background: color, opacity: 0.35 + (value / max) * 0.6 }} />
      ))}
    </div>
  )
}

export { Legend }

export function SimpleBars({ rows, height = 220, color = '#00D4FF', valueLabel = 'count' }: {
  rows: { label: string; count: number; color?: string }[]
  height?: number
  color?: string
  valueLabel?: string
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 28, left: 4, bottom: 0 }} barCategoryGap={8}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="label" tick={{ ...AXIS, fontSize: 10 }} tickLine={false} axisLine={false} width={92} />
        <Tooltip content={<TipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} formatter={(value) => [value, valueLabel]} />
        <Bar dataKey="count" name={valueLabel} radius={[0, 4, 4, 0]} maxBarSize={13}>
          {rows.map((row, index) => <Cell key={index} fill={row.color ?? color} fillOpacity={0.85} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
