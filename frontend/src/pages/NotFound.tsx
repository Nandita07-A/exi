import { Link } from 'react-router-dom'
import { ArrowLeft, Radar } from 'lucide-react'

export default function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="panel max-w-md p-8 text-center">
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
          <Radar size={22} />
        </span>
        <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-txt-muted">Error 404</p>
        <h1 className="mt-2 text-xl font-semibold">Sector not found</h1>
        <p className="mt-2 text-sm text-txt-secondary">This route is not part of the URBINIX command grid.</p>
        <Link to="/dashboard" className="btn-primary mt-6 inline-flex"><ArrowLeft size={15} /> Return to command centre</Link>
      </div>
    </div>
  )
}
