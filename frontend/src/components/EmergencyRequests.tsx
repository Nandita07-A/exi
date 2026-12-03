import { Ambulance, ArrowRight, Flame, MapPin, Shield, TriangleAlert } from 'lucide-react'
import type { EmergencyRequest } from '../lib/types'
import { dateTime, relativeTime, statusLabel } from '../lib/format'
import { Badge } from './ui'

const ICONS: Record<string, React.ReactNode> = {
  medical: <Ambulance size={13} />,
  accident: <TriangleAlert size={13} />,
  fire: <Flame size={13} />,
  police: <Shield size={13} />,
  disaster: <TriangleAlert size={13} />,
}

const COLORS: Record<string, string> = {
  medical: '#22C55E', accident: '#F5A623', fire: '#EF4444', police: '#38BDF8', disaster: '#F5A623',
}

export default function SortableRequestList({ requests, isStaff, onAdvance }: {
  requests: EmergencyRequest[]
  isStaff: boolean
  onAdvance: (request: EmergencyRequest) => void
}) {
  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="w-full min-w-[760px] text-left">
        <thead>
          <tr className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.14em] text-txt-muted">
            <th className="py-2 pr-3 font-medium">Request</th>
            <th className="px-3 py-2 font-medium">Type</th>
            <th className="px-3 py-2 font-medium">Location</th>
            <th className="px-3 py-2 font-medium">Unit / ETA</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium">Raised</th>
            {isStaff && <th className="px-3 py-2 text-right font-medium">Action</th>}
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => {
            const next = request.status === 'dispatched' ? 'en route' : request.status === 'en_route' ? 'on scene' : 'close'
            return (
              <tr key={request.id} className="table-row">
                <td className="py-2.5 pr-3">
                  <p className="font-mono text-[10px] text-accent">{request.ref}</p>
                  <p className="mt-0.5 line-clamp-1 max-w-[220px] text-[10.5px] text-txt-secondary">{request.description ?? 'Emergency request'}</p>
                </td>
                <td className="px-3 py-2.5">
                  <span className="inline-flex items-center gap-1 text-[10.5px] capitalize" style={{ color: COLORS[request.type] ?? '#94A3B8' }}>
                    {ICONS[request.type]} {request.type}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <p className="flex items-center gap-1 text-[10px] text-txt-secondary"><MapPin size={9} /> {request.address ?? 'Pinned location'}</p>
                  <p className="font-mono text-[9px] text-txt-muted">{request.lat.toFixed(4)}, {request.lng.toFixed(4)}</p>
                </td>
                <td className="px-3 py-2.5">
                  <p className="font-mono text-[10px] text-txt-primary">{request.unit ?? '—'}</p>
                  <p className="text-[9px] text-txt-muted">{request.etaMin ? `ETA ${request.etaMin} min` : 'Awaiting unit'}</p>
                </td>
                <td className="px-3 py-2.5">
                  <Badge tone={request.status === 'closed' ? 'success' : request.status === 'open' ? 'danger' : request.status === 'on_scene' ? 'info' : 'warning'} dot>
                    {statusLabel(request.status)}
                  </Badge>
                </td>
                <td className="px-3 py-2.5 text-[9.5px] text-txt-muted">{relativeTime(request.createdAt)}</td>
                {isStaff && (
                  <td className="px-3 py-2.5 text-right">
                    {request.status !== 'closed' ? (
                      <button type="button" onClick={() => onAdvance(request)} className="inline-flex items-center gap-1 rounded border border-white/10 px-1.5 py-0.5 text-[9px] text-txt-secondary transition hover:border-accent/30 hover:text-accent">
                        {next} <ArrowRight size={9} />
                      </button>
                    ) : (
                      <span className="text-[9px] text-txt-muted">{request.resolvedAt ? dateTime(request.resolvedAt) : '—'}</span>
                    )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
