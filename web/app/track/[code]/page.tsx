import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StatusChip } from '@/components/status-chip'
import { getTracking } from '@/lib/data'
import { hhmm, stamp } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function TrackPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const data = await getTracking(code)
  if (!data) notFound()
  const { order, route, driver, stop, eta, events } = data
  const statusCopy: Record<string, string> = {
    pending: 'We have your order. A courier will be assigned before your window opens.',
    assigned: 'Assigned to a courier and sequenced on a route.',
    out: 'On the road now.',
    delivered: 'Delivered.',
    failed: 'Attempted. Our team is in touch.',
  }

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-6 py-6">
      <div className="flex items-baseline justify-between border-b border-line pb-3">
        <span className="text-[15px] font-bold uppercase tracking-tightish">Raseef</span>
        <span className="label">tracking {order.trackingCode}</span>
      </div>

      <div className="panel">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="label">parcel for</p>
            <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-tightish">{order.customer}</h1>
            <p className="mt-1 font-mono text-[11px] text-muted">{order.address}</p>
          </div>
          <StatusChip status={order.status} />
        </div>
        <div className="px-5 py-4">
          <p className="font-sans text-[13px] leading-relaxed">{statusCopy[order.status]}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ['window', `${order.windowStart}–${order.windowEnd}`],
              ['eta', eta ?? '—'],
              ['courier', driver ? `${driver.name.split(' ')[0]} · ${driver.vehicle}` : 'assigning'],
              ['stop', stop ? `#${stop.seq} of ${route?.stops.length}` : '—'],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1">
                <dt className="label">{label}</dt>
                <dd className="font-mono text-[13px]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="border-t border-line px-5 py-3">
          <span className="font-mono text-[10px] text-muted">
            {order.status === 'delivered' && order.deliveredAt
              ? `delivered ${stamp(order.deliveredAt)}`
              : stop
                ? `planned arrival ${hhmm(stop.etaMin)} · ${stop.lateMin > 0 ? `${stop.lateMin} min past window` : 'inside window'}`
                : 'not yet sequenced'}
          </span>
        </div>
      </div>

      <div className="panel">
        <div className="border-b border-line px-5 py-2.5">
          <span className="label">history</span>
        </div>
        <ol className="divide-y divide-line/70">
          {events.map((event) => (
            <li key={event._id} className="flex gap-3 px-5 py-2.5">
              <span className="w-10 shrink-0 font-mono text-[10px] text-muted">{stamp(event.at)}</span>
              <p className="font-sans text-[12px] leading-snug">{event.text}</p>
            </li>
          ))}
          {events.length === 0 ? (
            <li className="px-5 py-6 font-mono text-[11px] text-muted">no updates yet</li>
          ) : null}
        </ol>
      </div>

      <p className="text-center font-mono text-[10px] text-muted">
        Tracking is read-only and public by design.{' '}
        <Link href="/" className="link">
          back to the dispatch board
        </Link>
      </p>
    </div>
  )
}
