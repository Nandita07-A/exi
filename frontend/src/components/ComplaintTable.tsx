import { ArrowUpRight, MapPin } from 'lucide-react'
import type { Complaint } from '../lib/types'
import { categoryMeta, relativeTime, severityMeta, statusMeta } from '../lib/format'
import { CategoryIcon, EmptyState, LoadingBlock } from './ui'

export default function ComplaintTable({ items, loading, onSelect, compact = false, emptyHint }: {
  items: Complaint[]
  loading?: boolean
  onSelect?: (complaint: Complaint) => void
  compact?: boolean
  emptyHint?: string
}) {
  if (loading) return <LoadingBlock rows={compact ? 4 : 6} />
  if (!items.length) {
    return <EmptyState title="No complaints match these filters" description={emptyHint ?? 'Try a different ward, status or search term.'} />
  }

  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <thead>
          <tr className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.14em] text-txt-muted">
            <th className="pb-2 pr-3 font-medium">Complaint</th>
            <th className="px-3 pb-2 font-medium">Category</th>
            {!compact && <th className="px-3 pb-2 font-medium">Ward</th>}
            <th className="px-3 pb-2 font-medium">Severity</th>
            <th className="px-3 pb-2 font-medium">Status</th>
            <th className="px-3 pb-2 text-right font-medium">Age</th>
            <th className="w-6 pb-2" />
          </tr>
        </thead>
        <tbody>
          {items.map((complaint) => {
            const sev = severityMeta(complaint.severity)
            const status = statusMeta(complaint.status)
            return (
              <tr
                key={complaint.id}
                onClick={() => onSelect?.(complaint)}
                className={`table-row group ${onSelect ? 'cursor-pointer' : ''}`}
              >
                <td className="py-2.5 pr-3">
                  <p className="line-clamp-1 max-w-[280px] text-[12px] font-medium text-txt-primary group-hover:text-accent">{complaint.title}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px] text-txt-muted">
                    {complaint.ref}
                    <span className="text-txt-muted/50">·</span>
                    <span className="inline-flex items-center gap-0.5"><MapPin size={8} /> {complaint.ward ?? '—'}</span>
                  </p>
                </td>
                <td className="px-3 py-2.5">
                  <span className="inline-flex items-center gap-1 text-[10.5px]" style={{ color: categoryMeta(complaint.category).color }}>
                    <CategoryIcon category={complaint.category} size={11} /> {categoryMeta(complaint.category).short}
                  </span>
                </td>
                {!compact && (
                  <td className="px-3 py-2.5 text-[11px] text-txt-secondary">{complaint.ward ?? '—'}</td>
                )}
                <td className="px-3 py-2.5">
                  <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] font-medium ${sev.bg} ${sev.text}`}>
                    <span className="h-1 w-1 rounded-full" style={{ background: sev.color }} /> {sev.label}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <span className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${status.text}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} /> {status.label}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right text-[10px] text-txt-muted">{relativeTime(complaint.createdAt)}</td>
                <td className="py-2.5 pl-1 text-txt-muted opacity-0 transition group-hover:opacity-100">
                  <ArrowUpRight size={12} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
