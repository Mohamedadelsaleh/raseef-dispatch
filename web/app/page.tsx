import Link from 'next/link'
import { buildRouteAction } from '@/app/actions'
import { Kpi } from '@/components/kpi'
import { Plot } from '@/components/plot'
import { Reveal } from '@/components/reveal'
import { SetupNotice } from '@/components/setup-notice'
import { StatusChip } from '@/components/status-chip'
import { getBoard, type BoardData } from '@/lib/data'
import { dayLabel, km, stamp } from '@/lib/format'

export const dynamic = 'force-dynamic'

const ROUTE_COLORS = ['#C7401B', '#1F4FD8', '#2F6A4C', '#7B2D62', '#96650A']

export default async function DispatchPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { date } = await searchParams
  let board: BoardData
  try {
    board = await getBoard(date)
  } catch (err) {
    return (
      <SetupNotice
        title="The dispatch board needs its database"
        message={err instanceof Error ? err.message : String(err)}
      />
    )
  }
  if (!board.date) {
    return <SetupNotice title="No service day loaded" message="The routes collection is empty. Run the seed script to load a demo day." />
  }

  const depot = board.depot ?? { lat: 30.0626, lng: 31.2197 }
  const series = board.routes.map((card, index) => ({
    color: ROUTE_COLORS[index % ROUTE_COLORS.length],
    stops: card.points,
  }))
  const capacityByDriver = new Map(board.drivers.map((d) => [d._id, d]))

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="label">dispatch board</p>
          <h1 className="mt-1.5 text-[34px] font-semibold leading-none tracking-tightish md:text-[46px]">
            {dayLabel(board.date)}
          </h1>
          <p className="mt-2 max-w-lg font-mono text-[11px] leading-relaxed text-muted">
            {board.kpis.routes} routes · {board.kpis.stops} stops on the road · {board.kpis.unassigned} waiting in the tray
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {board.dates.map((d) => (
            <Link
              key={d}
              href={`/?date=${d}`}
              className={`chip ${d === board.date ? 'border-ink bg-ink text-paper' : 'border-line text-muted hover:border-ink hover:text-ink'}`}
            >
              {dayLabel(d)}
            </Link>
          ))}
        </div>
      </header>

      <section className="grid grid-cols-2 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="routes out" value={board.kpis.routes} hint={`${board.kpis.inFlight} rolling now`} />
        <Kpi label="stops" value={board.kpis.stops} hint={`${board.kpis.delivered} closed`} />
        <Kpi
          label="on time"
          value={board.kpis.onTimePct}
          decimals={0}
          suffix="%"
          tone={board.kpis.onTimePct !== null && board.kpis.onTimePct >= 85 ? 'ok' : 'accent'}
          hint="delivered inside window"
        />
        <Kpi label="late risk" value={board.kpis.lateRisk} tone={board.kpis.lateRisk > 0 ? 'bad' : 'ok'} hint="ETAs past window" />
        <Kpi label="planned km" value={board.kpis.km} decimals={1} hint="across the day" />
        <Kpi label="tray" value={board.kpis.unassigned} tone={board.kpis.unassigned > 4 ? 'accent' : 'ink'} hint="unassigned orders" />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Reveal className="panel">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <span className="label">plan view · schematic, no basemap</span>
              <span className="label">
                {board.kpis.stops} stops · {km(board.kpis.km)}
              </span>
            </div>
            <Plot depot={depot} series={series} height={370} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5">
              {board.routes.map((card, index) => (
                <span key={card.route._id} className="flex items-center gap-1.5 font-mono text-[10px] text-muted">
                  <span
                    className="inline-block h-2 w-2"
                    style={{ backgroundColor: ROUTE_COLORS[index % ROUTE_COLORS.length] }}
                  />
                  {card.route.code} · {card.driver?.name.split(' ')[0] ?? 'unassigned'}
                </span>
              ))}
            </div>
          </Reveal>

          <Reveal delay={0.05} className="panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="label">routes</span>
              <Link href="/orders" className="btn-quiet">
                order book
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse">
                <thead>
                  <tr>
                    <th className="th px-4 pt-2">route</th>
                    <th className="th px-2 pt-2">driver</th>
                    <th className="th px-2 pt-2 text-right">stops</th>
                    <th className="th px-2 pt-2 text-right">km</th>
                    <th className="th px-2 pt-2">progress</th>
                    <th className="th px-2 pt-2 text-right">late</th>
                    <th className="th px-2 pt-2">status</th>
                    <th className="th px-4 pt-2" />
                  </tr>
                </thead>
                <tbody>
                  {board.routes.map((card) => {
                    const done = card.stops ? (card.delivered / card.stops) * 100 : 0
                    return (
                      <tr key={card.route._id} className="transition-colors hover:bg-ink/[0.03]">
                        <td className="td px-4 font-semibold">{card.route.code}</td>
                        <td className="td px-2 font-sans text-[12px]">
                          {card.driver?.name ?? '—'}
                          <span className="ml-1 font-mono text-[10px] uppercase text-muted">
                            {card.driver?.vehicle}
                          </span>
                        </td>
                        <td className="td px-2 text-right">{card.stops}</td>
                        <td className="td px-2 text-right">{card.route.plan.totalKm.toFixed(1)}</td>
                        <td className="td px-2">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 bg-line/60">
                              <div className="h-full bg-ink" style={{ width: `${done}%` }} />
                            </div>
                            <span className="text-[10px] text-muted">
                              {card.delivered}/{card.stops}
                            </span>
                          </div>
                        </td>
                        <td className="td px-2 text-right">
                          {card.route.plan.lateStops > 0 ? (
                            <span className="text-bad">{card.route.plan.lateStops}</span>
                          ) : (
                            <span className="text-muted">0</span>
                          )}
                        </td>
                        <td className="td px-2">
                          <StatusChip status={card.route.status} />
                        </td>
                        <td className="td px-4 text-right">
                          <Link href={`/routes/${card.route._id}`} className="btn-quiet">
                            open
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Reveal>
        </div>

        <aside className="flex flex-col gap-6">
          <Reveal delay={0.1} className="panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="label">tray · {board.unassigned.length} unassigned</span>
              <Link href="/plan" className="btn-quiet">
                solver console
              </Link>
            </div>
            <form action={buildRouteAction} className="flex flex-col">
              <input type="hidden" name="date" value={board.date} />
              <ul className="max-h-[330px] divide-y divide-line/70 overflow-y-auto">
                {board.unassigned.length === 0 ? (
                  <li className="px-4 py-6 text-center font-mono text-[11px] text-muted">
                    tray is empty — every order has a route
                  </li>
                ) : null}
                {board.unassigned.map((order) => (
                  <li key={order._id} className="flex items-start gap-2.5 px-4 py-2.5">
                    <input
                      type="checkbox"
                      name="orderIds"
                      value={order._id}
                      defaultChecked
                      className="mt-1 h-3.5 w-3.5 accent-[#C7401B]"
                      aria-label={`select ${order.code}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/orders/${order._id}`} className="truncate font-mono text-[12px] font-medium link">
                          {order.code}
                        </Link>
                        <StatusChip status={order.priority} />
                      </div>
                      <p className="truncate font-sans text-[12px] text-ink">{order.customer}</p>
                      <p className="font-mono text-[10px] text-muted">
                        {order.area} · {order.windowStart}–{order.windowEnd} · {order.weightKg} kg
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2 border-t border-line px-4 py-3">
                <label className="label" htmlFor="driverId">
                  assign to driver
                </label>
                <select id="driverId" name="driverId" className="field" defaultValue={board.drivers[0]?._id}>
                  {board.drivers.map((driver) => (
                    <option key={driver._id} value={driver._id}>
                      {driver.name} · {driver.vehicle} · {driver.capacityKg} kg
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-accent mt-1" disabled={board.unassigned.length === 0}>
                  build route with solver
                </button>
                <p className="font-mono text-[10px] leading-relaxed text-muted">
                  POSTs the tray to the Python service, which returns a stop order, ETAs and distance.
                </p>
              </div>
            </form>
          </Reveal>

          <Reveal delay={0.15} className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">activity</span>
            </div>
            <ul className="divide-y divide-line/70">
              {board.events.map((event) => (
                <li key={event._id} className="px-4 py-2.5">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[10px] text-muted">{stamp(event.at)}</span>
                    <span className="font-mono text-[9px] uppercase tracking-label text-accent">{event.type}</span>
                  </div>
                  <p className="mt-0.5 font-sans text-[12px] leading-snug text-ink">{event.text}</p>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.2} className="panel">
            <div className="border-b border-line px-4 py-2.5">
              <span className="label">shift</span>
            </div>
            <div className="grid grid-cols-2 gap-y-3 px-4 py-3">
              {board.drivers.slice(0, 6).map((driver) => {
                const card = board.routes.find((r) => r.driver?._id === driver._id)
                return (
                  <div key={driver._id} className="flex flex-col">
                    <span className="font-sans text-[12px] text-ink">{driver.name}</span>
                    <span className="font-mono text-[10px] text-muted">
                      {driver.shiftStart}–{driver.shiftEnd} · {capacityByDriver.get(driver._id)?.capacityKg} kg
                    </span>
                    <span className="font-mono text-[10px] text-muted">
                      {card ? `${card.stops} stops planned` : 'no route today'}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="border-t border-line px-4 py-2">
              <Link href="/drivers" className="btn-quiet">
                driver roster
              </Link>
            </div>
          </Reveal>
        </aside>
      </div>
    </div>
  )
}
