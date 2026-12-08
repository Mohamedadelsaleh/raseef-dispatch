import Link from 'next/link'
import { notFound } from 'next/navigation'
import { markStopAction, optimiseRouteAction, setRouteStatusAction } from '@/app/actions'
import { Plot } from '@/components/plot'
import { Reveal } from '@/components/reveal'
import { StatusChip } from '@/components/status-chip'
import { getRouteDetail } from '@/lib/data'
import { dayLabel, hhmm, km, stamp } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function RoutePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await getRouteDetail(id)
  if (!data) notFound()
  const { route, driver, depot, stops, events, delivered, failed } = data
  const progress = route.stops.length ? (delivered / route.stops.length) * 100 : 0

  return (
    <div className="flex flex-col gap-7">
      <div className="flex items-center gap-2">
        <Link href="/" className="btn-quiet">
          ← dispatch
        </Link>
        <span className="label">/ {route.code}</span>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="label">
            {dayLabel(route.date)} · {depot?.name ?? 'hub'} · solved {stamp(route.plan.solvedAt)}
          </p>
          <h1 className="mt-1.5 text-[32px] font-semibold leading-none tracking-tightish md:text-[42px]">
            {route.code}
          </h1>
          <p className="mt-2 font-mono text-[11px] text-muted">
            {driver?.name ?? 'unassigned'} · {driver?.vehicle} · {driver?.shiftStart}–{driver?.shiftEnd} · capacity{' '}
            {driver?.capacityKg} kg
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusChip status={route.status} />
          <div className="flex gap-2">
            {route.status === 'planned' ? (
              <form action={setRouteStatusAction}>
                <input type="hidden" name="routeId" value={route._id} />
                <input type="hidden" name="status" value="active" />
                <button className="btn-accent" type="submit">
                  start route
                </button>
              </form>
            ) : null}
            {route.status === 'active' ? (
              <form action={setRouteStatusAction}>
                <input type="hidden" name="routeId" value={route._id} />
                <input type="hidden" name="status" value="done" />
                <button className="btn" type="submit">
                  close route
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['stops', String(route.stops.length), `${delivered} closed · ${failed} exceptions`],
          ['distance', km(route.plan.totalKm), `${(route.plan.totalKm / Math.max(1, route.stops.length)).toFixed(1)} km per stop`],
          ['run time', `${Math.floor(route.plan.totalMin / 60)}h ${route.plan.totalMin % 60}m`, 'depot to depot'],
          ['late stops', String(route.plan.lateStops), `${route.plan.lateMinutes} min over`],
          ['2-opt gain', route.plan.gainPct === null ? '—' : `${route.plan.gainPct.toFixed(1)}%`, 'vs construction order'],
          ['solver', route.plan.solver, 'python service'],
        ].map(([label, value, hint]) => (
          <div key={label} className="flex flex-col gap-1 border-l border-line pl-3 first:border-l-0 first:pl-0">
            <span className="label">{label}</span>
            <span className="font-mono text-[22px] leading-none tracking-tightish">{value}</span>
            <span className="font-mono text-[10px] text-muted">{hint}</span>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex flex-col gap-6">
          <Reveal className="panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="label">sequence</span>
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-20 bg-line/60">
                  <div className="h-full bg-ink" style={{ width: `${progress}%` }} />
                </div>
                <span className="font-mono text-[10px] text-muted">
                  {delivered}/{route.stops.length}
                </span>
              </div>
            </div>
            <ol className="divide-y divide-line/70">
              {stops.map(({ stop, order }) => (
                <li key={order._id} className="flex items-start gap-3 px-4 py-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border border-ink font-mono text-[10px]">
                    {stop.seq}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Link href={`/orders/${order._id}`} className="font-sans text-[13px] font-medium link">
                        {order.customer}
                      </Link>
                      <span className="font-mono text-[11px]">
                        {hhmm(stop.etaMin)}
                        {stop.lateMin > 0 ? <span className="ml-1 text-bad">+{stop.lateMin}</span> : null}
                      </span>
                    </div>
                    <p className="truncate font-mono text-[10px] text-muted">
                      {order.code} · {order.area} · {order.address} · window {order.windowStart}–{order.windowEnd} ·{' '}
                      {order.weightKg} kg
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <StatusChip status={order.status} />
                    {order.status !== 'delivered' && order.status !== 'failed' ? (
                      <>
                        <form action={markStopAction}>
                          <input type="hidden" name="routeId" value={route._id} />
                          <input type="hidden" name="orderId" value={order._id} />
                          <input type="hidden" name="outcome" value="delivered" />
                          <button className="btn-quiet" type="submit">
                            done
                          </button>
                        </form>
                        <form action={markStopAction}>
                          <input type="hidden" name="routeId" value={route._id} />
                          <input type="hidden" name="orderId" value={order._id} />
                          <input type="hidden" name="outcome" value="failed" />
                          <button className="btn-quiet text-bad decoration-bad/40" type="submit">
                            fail
                          </button>
                        </form>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </Reveal>

          <Reveal delay={0.05} className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">route log</span>
            </div>
            <ul className="divide-y divide-line/70">
              {events.map((event) => (
                <li key={event._id} className="flex gap-3 px-4 py-2">
                  <span className="w-10 shrink-0 font-mono text-[10px] text-muted">{stamp(event.at)}</span>
                  <p className="font-sans text-[12px] leading-snug">{event.text}</p>
                </li>
              ))}
              {events.length === 0 ? (
                <li className="px-4 py-6 font-mono text-[11px] text-muted">no log entries</li>
              ) : null}
            </ul>
          </Reveal>
        </div>

        <div className="flex flex-col gap-6">
          <Reveal delay={0.08} className="panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="label">plan view</span>
              <span className="label">schematic · no basemap</span>
            </div>
            <Plot
              depot={depot ?? { lat: 30.0626, lng: 31.2197 }}
              series={[
                {
                  color: '#C7401B',
                  stops: stops.map(({ stop, order }) => ({
                    seq: stop.seq,
                    lat: order.lat,
                    lng: order.lng,
                    late: stop.lateMin > 0,
                    status: order.status,
                  })),
                },
              ]}
              height={380}
              depotLabel={depot?.code ?? 'hub'}
            />
          </Reveal>

          <Reveal delay={0.12} className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">re-solve</span>
            </div>
            <form action={optimiseRouteAction} className="flex flex-col gap-3 px-4 py-4">
              <input type="hidden" name="routeId" value={route._id} />
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="objective">
                  objective
                </label>
                <select id="objective" name="objective" className="field" defaultValue="distance">
                  <option value="distance">shortest distance</option>
                  <option value="time">least lateness</option>
                </select>
              </div>
              <button className="btn-accent" type="submit">
                re-optimise with solver
              </button>
              <p className="font-mono text-[10px] leading-relaxed text-muted">
                Sends this route&apos;s stops to the Python service (nearest neighbour + 2-opt with capacity and window
                constraints), then rewrites the stop order and every ETA in MongoDB.
              </p>
            </form>
          </Reveal>
        </div>
      </div>
    </div>
  )
}
