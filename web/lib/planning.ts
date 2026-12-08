import { randomUUID } from 'node:crypto'
import { getDb } from '@/lib/db'
import { minutesOfDay, stamp } from '@/lib/format'
import { callSolver } from '@/lib/solver'
import type {
  DepotDoc,
  EventDoc,
  DriverDoc,
  OrderDoc,
  PlanMetrics,
  RouteDoc,
  SolverRequest,
  SolverResult,
  SolverSequenceStop,
  Stop,
} from '@/lib/types'

export const MAX_LATE_MIN = 45

export function solverRequest(
  driver: DriverDoc,
  depot: DepotDoc,
  orders: OrderDoc[],
  opts: { objective?: 'distance' | 'time'; speedKmh?: number } = {},
): SolverRequest {
  return {
    depot: { lat: depot.lat, lng: depot.lng, openMin: minutesOfDay(driver.shiftStart) },
    vehicle: {
      capacityKg: driver.capacityKg,
      shiftStartMin: minutesOfDay(driver.shiftStart),
      shiftEndMin: minutesOfDay(driver.shiftEnd),
    },
    speedKmh: opts.speedKmh ?? 22,
    objective: opts.objective ?? 'distance',
    stops: orders.map((o) => ({
      id: o._id,
      lat: o.lat,
      lng: o.lng,
      windowStartMin: minutesOfDay(o.windowStart),
      windowEndMin: minutesOfDay(o.windowEnd),
      serviceMinutes: o.serviceMinutes,
      weightKg: o.weightKg,
      priority: o.priority,
    })),
  }
}

export function toStops(sequence: SolverSequenceStop[]): Stop[] {
  return sequence.map((s) => ({
    orderId: s.id,
    seq: s.seq,
    etaMin: s.etaMin,
    kmFromPrev: s.kmFromPrev,
    lateMin: s.lateMin,
  }))
}

export function toMetrics(result: SolverResult): PlanMetrics {
  return {
    totalKm: result.metrics.totalKm,
    totalMin: result.metrics.totalMin,
    lateStops: result.metrics.lateStops,
    lateMinutes: result.metrics.lateMinutes,
    gainPct: result.improvement?.gainPct ?? null,
    solver: result.solver ?? 'nn+2opt',
    solvedAt: new Date().toISOString(),
  }
}

async function nextRouteCode(date: string): Promise<string> {
  const db = await getDb()
  const count = await db.collection<RouteDoc>('routes').countDocuments({ date })
  const compact = date.slice(5).replace('-', '')
  return `RT-${compact}-${String(count + 1).padStart(2, '0')}`
}

export async function persistPlan(input: {
  driverId: string
  date: string
  sequence: SolverSequenceStop[]
  metrics: PlanMetrics
  depotId: string
  routeId?: string
  note: string
}): Promise<{ ok: true; routeId: string; code: string } | { ok: false; error: string }> {
  const db = await getDb()
  const now = new Date().toISOString()
  const stops = toStops(input.sequence)
  if (!stops.length) return { ok: false, error: 'the plan has no stops' }

  let routeId = input.routeId
  let code = ''
  if (routeId) {
    const existing = await db.collection<RouteDoc>('routes').findOne({ _id: routeId })
    if (!existing) return { ok: false, error: 'route not found' }
    code = existing.code
    await db.collection<RouteDoc>('routes').updateOne(
      { _id: routeId },
      { $set: { stops, plan: input.metrics, driverId: input.driverId, updatedAt: now } },
    )
  } else {
    code = await nextRouteCode(input.date)
    routeId = `rt-${randomUUID().slice(0, 8)}`
    const doc: RouteDoc = {
      _id: routeId,
      code,
      date: input.date,
      driverId: input.driverId,
      depotId: input.depotId,
      status: 'planned',
      stops,
      plan: input.metrics,
      createdAt: now,
      updatedAt: now,
    }
    await db.collection<RouteDoc>('routes').insertOne(doc)
  }

  const orderIds = stops.map((s) => s.orderId)
  await db.collection<OrderDoc>('orders').updateMany(
    { _id: { $in: orderIds } },
    { $set: { routeId, status: 'assigned' } },
  )
  await db.collection<OrderDoc>('orders').updateMany(
    { routeId, _id: { $nin: orderIds }, status: { $in: ['assigned', 'out'] } },
    { $set: { routeId: null, status: 'pending' } },
  )
  await db.collection<EventDoc>('events').insertOne({
    _id: `ev-${randomUUID().slice(0, 10)}`,
    at: now,
    type: 'route.planned',
    text: input.note,
    routeId,
    orderId: null,
  })
  return { ok: true, routeId, code }
}

export async function planForDriver(input: {
  driverId: string
  date: string
  orderIds: string[]
  objective?: 'distance' | 'time'
  speedKmh?: number
}): Promise<{ ok: true; routeId: string; code: string; metrics: PlanMetrics } | { ok: false; error: string }> {
  const db = await getDb()
  const [driver, depot] = await Promise.all([
    db.collection<DriverDoc>('drivers').findOne({ _id: input.driverId }),
    db.collection<DepotDoc>('depots').findOne({}),
  ])
  if (!driver) return { ok: false, error: 'driver not found' }
  if (!depot) return { ok: false, error: 'no depot configured' }
  const orders = await db
    .collection<OrderDoc>('orders')
    .find({ _id: { $in: input.orderIds } })
    .toArray()
  if (!orders.length) return { ok: false, error: 'no orders selected' }
  const outcome = await callSolver(solverRequest(driver, depot, orders, input))
  if (!outcome.ok) return { ok: false, error: outcome.error }
  const metrics = toMetrics(outcome.result)
  const saved = await persistPlan({
    driverId: input.driverId,
    date: input.date,
    sequence: outcome.result.sequence,
    metrics,
    depotId: depot._id,
    note: `${driver.name}: ${outcome.result.sequence.length} stops, ${metrics.totalKm.toFixed(1)} km, ${metrics.lateStops} late — solved in ${outcome.result.metrics.solverMs} ms`,
  })
  if (!saved.ok) return saved
  return { ok: true, routeId: saved.routeId, code: saved.code, metrics }
}

export async function optimiseRoute(
  routeId: string,
  opts: { objective?: 'distance' | 'time'; speedKmh?: number } = {},
): Promise<{ ok: true; metrics: PlanMetrics } | { ok: false; error: string }> {
  const db = await getDb()
  const route = await db.collection<RouteDoc>('routes').findOne({ _id: routeId })
  if (!route) return { ok: false, error: 'route not found' }
  const [driver, depot] = await Promise.all([
    db.collection<DriverDoc>('drivers').findOne({ _id: route.driverId }),
    db.collection<DepotDoc>('depots').findOne({ _id: route.depotId }),
  ])
  if (!driver || !depot) return { ok: false, error: 'route is missing a driver or depot' }
  const orders = await db
    .collection<OrderDoc>('orders')
    .find({ _id: { $in: route.stops.map((s) => s.orderId) } })
    .toArray()
  if (!orders.length) return { ok: false, error: 'route has no orders' }
  const outcome = await callSolver(solverRequest(driver, depot, orders, opts))
  if (!outcome.ok) return { ok: false, error: outcome.error }
  const metrics = toMetrics(outcome.result)
  const before = route.plan.totalKm
  const saved = await persistPlan({
    driverId: route.driverId,
    date: route.date,
    sequence: outcome.result.sequence,
    metrics,
    depotId: route.depotId,
    routeId,
    note: `${route.code} re-optimised: ${before.toFixed(1)} km → ${metrics.totalKm.toFixed(1)} km (${(outcome.result.improvement?.gainPct ?? 0).toFixed(1)}% under construction order)`,
  })
  if (!saved.ok) return saved
  return { ok: true, metrics }
}

export async function routeSummaryLine(routeId: string): Promise<string> {
  const db = await getDb()
  const route = await db.collection<RouteDoc>('routes').findOne({ _id: routeId })
  if (!route) return 'route removed'
  return `${route.code} · ${route.stops.length} stops · ${route.plan.totalKm.toFixed(1)} km · solved ${stamp(route.plan.solvedAt)}`
}
