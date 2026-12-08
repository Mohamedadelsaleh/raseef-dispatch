import Link from 'next/link'
import { SolverConsole } from '@/components/solver-console'
import { SetupNotice } from '@/components/setup-notice'
import { getBoard, getDriversPage, getOrders } from '@/lib/data'
import { dayLabel } from '@/lib/format'
import { solverHealth } from '@/lib/solver'

export const dynamic = 'force-dynamic'

export default async function PlanPage() {
  let driversPage
  let tray
  let board
  let health
  try {
    ;[driversPage, tray, board, health] = await Promise.all([
      getDriversPage(),
      getOrders({ status: 'pending' }),
      getBoard(),
      solverHealth(),
    ])
  } catch (err) {
    return (
      <SetupNotice
        title="The planner needs its database"
        message={err instanceof Error ? err.message : String(err)}
      />
    )
  }

  const drivers = driversPage.rows
    .filter((row) => row.driver.active)
    .map((row) => ({
      id: row.driver._id,
      name: row.driver.name,
      vehicle: row.driver.vehicle,
      capacityKg: row.driver.capacityKg,
      shiftStart: row.driver.shiftStart,
      shiftEnd: row.driver.shiftEnd,
    }))

  const orders = tray.orders.map((order) => ({
    id: order._id,
    code: order.code,
    customer: order.customer,
    area: order.area,
    windowStart: order.windowStart,
    windowEnd: order.windowEnd,
    weightKg: order.weightKg,
    priority: order.priority,
    lat: order.lat,
    lng: order.lng,
  }))

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="label">planner</p>
          <h1 className="mt-1.5 text-[32px] font-semibold leading-none tracking-tightish md:text-[42px]">
            Solver console
          </h1>
          <p className="mt-2 max-w-xl font-mono text-[11px] leading-relaxed text-muted">
            {dayLabel(board.date)} · {orders.length} orders in the tray · proposals come from the Python service, nothing
            is written until you apply
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className={`chip ${health.ok ? 'border-ok text-ok' : 'border-bad text-bad'}`}>
            {health.ok ? 'python service online' : 'python service offline'}
          </span>
          <span className="font-mono text-[10px] text-muted">{health.detail}</span>
          <Link href="/insights" className="btn-quiet">
            insights →
          </Link>
        </div>
      </header>

      <SolverConsole
        drivers={drivers}
        orders={orders}
        date={board.date}
        depot={{
          name: board.depot?.code ?? 'HUB',
          lat: board.depot?.lat ?? 30.0626,
          lng: board.depot?.lng ?? 31.2197,
        }}
        health={{ ok: health.ok, detail: health.detail }}
      />
    </div>
  )
}
