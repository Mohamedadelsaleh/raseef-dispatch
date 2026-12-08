import Link from 'next/link'
import { notFound } from 'next/navigation'
import { assignOrderAction, markStopAction, rescheduleWindowAction } from '@/app/actions'
import { Reveal } from '@/components/reveal'
import { StatusChip } from '@/components/status-chip'
import { getOrder } from '@/lib/data'
import { dayLabel, hhmm, stamp } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await getOrder(id)
  if (!data) notFound()
  const { order, route, driver, stop, events, assignable } = data

  return (
    <div className="flex flex-col gap-7">
      <div className="flex items-center gap-2">
        <Link href="/orders" className="btn-quiet">
          ← order book
        </Link>
        <span className="label">/ {order.code}</span>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="label">
            {order.area} · logged {stamp(order.createdAt)}
          </p>
          <h1 className="mt-1.5 text-[30px] font-semibold leading-none tracking-tightish md:text-[40px]">
            {order.customer}
          </h1>
          <p className="mt-2 font-mono text-[11px] text-muted">
            {order.address} · window {order.windowStart}–{order.windowEnd} · {order.weightKg} kg · {order.serviceMinutes} min on site
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusChip status={order.status} />
          <StatusChip status={order.priority} />
          <Link href={`/track/${order.trackingCode}`} className="btn-quiet">
            customer view →
          </Link>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Reveal className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">routing</span>
            </div>
            {route ? (
              <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
                <div>
                  <p className="label">route</p>
                  <Link href={`/routes/${route._id}`} className="font-mono text-[13px] link">
                    {route.code}
                  </Link>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    {dayLabel(route.date)} · {route.status}
                  </p>
                </div>
                <div>
                  <p className="label">driver</p>
                  <p className="font-sans text-[13px]">{driver?.name ?? '—'}</p>
                  <p className="font-mono text-[11px] text-muted">
                    {driver?.vehicle} · {driver?.phone}
                  </p>
                </div>
                <div>
                  <p className="label">stop</p>
                  <p className="font-mono text-[13px]">
                    #{stop?.seq ?? '—'} · ETA {stop ? hhmm(stop.etaMin) : '—'}
                  </p>
                  <p className="font-mono text-[11px] text-muted">
                    {stop && stop.lateMin > 0 ? `${stop.lateMin} min past window` : 'inside window'}
                  </p>
                </div>
                <div>
                  <p className="label">distance from previous</p>
                  <p className="font-mono text-[13px]">{stop ? `${stop.kmFromPrev.toFixed(1)} km` : '—'}</p>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-line pt-3 sm:col-span-2">
                  {order.status !== 'delivered' && order.status !== 'failed' ? (
                    <>
                      <form action={markStopAction}>
                        <input type="hidden" name="routeId" value={route._id} />
                        <input type="hidden" name="orderId" value={order._id} />
                        <input type="hidden" name="outcome" value="delivered" />
                        <button className="btn" type="submit">
                          mark delivered
                        </button>
                      </form>
                      <form action={markStopAction}>
                        <input type="hidden" name="routeId" value={route._id} />
                        <input type="hidden" name="orderId" value={order._id} />
                        <input type="hidden" name="outcome" value="failed" />
                        <button className="btn" type="submit">
                          log exception
                        </button>
                      </form>
                    </>
                  ) : (
                    <span className="font-mono text-[11px] text-muted">
                      closed {order.deliveredAt ? stamp(order.deliveredAt) : 'as an exception'}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 px-4 py-4">
                <p className="font-mono text-[11px] text-muted">
                  This order is still in the tray. Append it to a route, then re-optimise that route to seat it by ETA.
                </p>
                <form action={assignOrderAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="orderId" value={order._id} />
                  <div className="flex min-w-[240px] flex-1 flex-col gap-1">
                    <label className="label" htmlFor="routeId">
                      open routes
                    </label>
                    <select id="routeId" name="routeId" className="field" defaultValue={assignable[0]?.id}>
                      {assignable.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.code} · {dayLabel(option.date)} · {option.driver} · {option.stops} stops
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="submit" className="btn-accent">
                    append to route
                  </button>
                </form>
              </div>
            )}
          </Reveal>

          <Reveal delay={0.05} className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">timeline</span>
            </div>
            <ol className="divide-y divide-line/70">
              {events.map((event) => (
                <li key={event._id} className="flex gap-3 px-4 py-2.5">
                  <span className="mt-0.5 w-10 shrink-0 font-mono text-[10px] text-muted">{stamp(event.at)}</span>
                  <div>
                    <span className="font-mono text-[9px] uppercase tracking-label text-accent">{event.type}</span>
                    <p className="font-sans text-[12px] leading-snug">{event.text}</p>
                  </div>
                </li>
              ))}
              {events.length === 0 ? (
                <li className="px-4 py-6 font-mono text-[11px] text-muted">no events recorded yet</li>
              ) : null}
            </ol>
          </Reveal>
        </div>

        <aside className="flex flex-col gap-6">
          <Reveal delay={0.1} className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">delivery window</span>
            </div>
            <form action={rescheduleWindowAction} className="flex flex-col gap-3 px-4 py-4">
              <input type="hidden" name="orderId" value={order._id} />
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="label" htmlFor="windowStart">
                    from
                  </label>
                  <input id="windowStart" name="windowStart" type="time" defaultValue={order.windowStart} className="field" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="label" htmlFor="windowEnd">
                    to
                  </label>
                  <input id="windowEnd" name="windowEnd" type="time" defaultValue={order.windowEnd} className="field" />
                </div>
              </div>
              <button className="btn" type="submit">
                move window
              </button>
            </form>
          </Reveal>

          <Reveal delay={0.15} className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">customer</span>
            </div>
            <dl className="divide-y divide-line/70">
              {[
                ['contact', order.contact || '—'],
                ['tracking', order.trackingCode],
                ['coordinates', `${order.lat.toFixed(4)}, ${order.lng.toFixed(4)}`],
                ['note', order.note ?? '—'],
              ].map(([key, value]) => (
                <div key={key} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <dt className="label pt-0.5">{key}</dt>
                  <dd className="max-w-[60%] break-words text-right font-mono text-[11px]">{value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </aside>
      </div>
    </div>
  )
}
