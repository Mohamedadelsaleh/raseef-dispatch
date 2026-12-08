import { getDb } from '@/lib/db'
import { hhmm, minutesOfDay, stamp } from '@/lib/format'
import type { DepotDoc, DriverDoc, EventDoc, OrderDoc, RouteDoc } from '@/lib/types'

export interface RouteCard {
  route: RouteDoc
  driver: DriverDoc | null
  stops: number
  delivered: number
  failed: number
  lateRisk: number
  points: { seq: number; lat: number; lng: number; late: boolean; status: string }[]
}

export interface BoardData {
  date: string
  dates: string[]
  routes: RouteCard[]
  unassigned: OrderDoc[]
  drivers: DriverDoc[]
  depot: DepotDoc | null
  events: EventDoc[]
  kpis: {
    routes: number
    stops: number
    delivered: number
    inFlight: number
    unassigned: number
    lateRisk: number
    km: number
    onTimePct: number | null
  }
}

export async function serviceDates(): Promise<string[]> {
  const db = await getDb()
  const dates = (await db.collection<RouteDoc>('routes').distinct('date')) as string[]
  return dates.sort().reverse()
}

export async function getBoard(requested?: string): Promise<BoardData> {
  const db = await getDb()
  const dates = await serviceDates()
  const date = requested && dates.includes(requested) ? requested : dates[0] ?? ''
  const routes = date
    ? await db.collection<RouteDoc>('routes').find({ date }).sort({ code: 1 }).toArray()
    : []
  const drivers = await db.collection<DriverDoc>('drivers').find({}).sort({ name: 1 }).toArray()
  const depot = await db.collection<DepotDoc>('depots').findOne({})
  const stopIds = routes.flatMap((r) => r.stops.map((s) => s.orderId))
  const routeOrders = stopIds.length
    ? await db.collection<OrderDoc>('orders').find({ _id: { $in: stopIds } }).toArray()
    : []
  const orderById = new Map(routeOrders.map((o) => [o._id, o]))
  const unassigned = await db
    .collection<OrderDoc>('orders')
    .find({ status: 'pending' })
    .sort({ windowStart: 1 })
    .toArray()
  const events = await db
    .collection<EventDoc>('events')
    .find({})
    .sort({ at: -1 })
    .limit(8)
    .toArray()

  const driverById = new Map(drivers.map((d) => [d._id, d]))
  const cards: RouteCard[] = routes.map((route) => {
    let delivered = 0
    let failed = 0
    let lateRisk = 0
    for (const stop of route.stops) {
      const order = orderById.get(stop.orderId)
      if (!order) continue
      if (order.status === 'delivered') delivered += 1
      if (order.status === 'failed') failed += 1
      if (order.status !== 'delivered' && order.status !== 'failed' && stop.etaMin > minutesOfDay(order.windowEnd)) {
        lateRisk += 1
      }
    }
    const points: RouteCard['points'] = []
    for (const stop of route.stops) {
      const order = orderById.get(stop.orderId)
      if (!order) continue
      points.push({
        seq: stop.seq,
        lat: order.lat,
        lng: order.lng,
        late:
          stop.lateMin > 0 ||
          (order.status !== 'delivered' && stop.etaMin > minutesOfDay(order.windowEnd)),
        status: order.status,
      })
    }
    return {
      route,
      driver: driverById.get(route.driverId) ?? null,
      stops: route.stops.length,
      delivered,
      failed,
      lateRisk,
      points,
    }
  })

  const deliveredOrders = routeOrders.filter((o) => o.status === 'delivered')
  const onTime = deliveredOrders.filter(
    (o) => o.deliveredAt !== null && stamp(o.deliveredAt) <= o.windowEnd,
  ).length

  return {
    date,
    dates,
    routes: cards,
    unassigned,
    drivers: drivers.filter((d) => d.active),
    depot,
    events,
    kpis: {
      routes: cards.length,
      stops: cards.reduce((sum, c) => sum + c.stops, 0),
      delivered: cards.reduce((sum, c) => sum + c.delivered, 0),
      inFlight: cards.filter((c) => c.route.status === 'active').length,
      unassigned: unassigned.length,
      lateRisk: cards.reduce((sum, c) => sum + c.lateRisk, 0),
      km: cards.reduce((sum, c) => sum + c.route.plan.totalKm, 0),
      onTimePct: deliveredOrders.length ? (onTime / deliveredOrders.length) * 100 : null,
    },
  }
}

export interface OrderFilter {
  status?: string
  area?: string
  q?: string
}

export async function getOrders(filter: OrderFilter = {}): Promise<{
  orders: OrderDoc[]
  areas: string[]
  counts: Record<string, number>
}> {
  const db = await getDb()
  const query: Record<string, unknown> = {}
  if (filter.status && filter.status !== 'all') query.status = filter.status
  if (filter.area && filter.area !== 'all') query.area = filter.area
  if (filter.q) {
    const rx = new RegExp(filter.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    query.$or = [{ code: rx }, { customer: rx }, { address: rx }, { area: rx }]
  }
  const orders = await db
    .collection<OrderDoc>('orders')
    .find(query)
    .sort({ createdAt: -1 })
    .limit(120)
    .toArray()
  const areas = (await db.collection<OrderDoc>('orders').distinct('area')) as string[]
  const all = await db.collection<OrderDoc>('orders').find({}, { projection: { status: 1 } }).toArray()
  const counts: Record<string, number> = { all: all.length }
  for (const o of all) counts[o.status] = (counts[o.status] ?? 0) + 1
  return { orders, areas: areas.sort(), counts }
}

export async function getOrder(id: string) {
  const db = await getDb()
  const order = await db.collection<OrderDoc>('orders').findOne({ _id: id })
  if (!order) return null
  const route = order.routeId
    ? await db.collection<RouteDoc>('routes').findOne({ _id: order.routeId })
    : null
  const driver = route
    ? await db.collection<DriverDoc>('drivers').findOne({ _id: route.driverId })
    : null
  const events = await db
    .collection<EventDoc>('events')
    .find({ orderId: id })
    .sort({ at: -1 })
    .limit(12)
    .toArray()
  const stop = route?.stops.find((s) => s.orderId === id) ?? null
  const openRoutes = await db
    .collection<RouteDoc>('routes')
    .find({ date: order.createdAt.slice(0, 10), status: { $ne: 'done' } })
    .toArray()
  const routes = await db.collection<RouteDoc>('routes').find({ status: { $ne: 'done' } }).sort({ date: -1 }).limit(12).toArray()
  const driverNames = await db.collection<DriverDoc>('drivers').find({}).toArray()
  const nameById = new Map(driverNames.map((d) => [d._id, d.name]))
  return {
    order,
    route,
    driver,
    stop,
    events,
    assignable: routes.map((r) => ({
      id: r._id,
      code: r.code,
      date: r.date,
      driver: nameById.get(r.driverId) ?? 'unassigned driver',
      stops: r.stops.length,
    })),
    openRouteCount: openRoutes.length,
  }
}

export async function getRouteDetail(id: string) {
  const db = await getDb()
  const route = await db.collection<RouteDoc>('routes').findOne({ _id: id })
  if (!route) return null
  const [driver, depot] = await Promise.all([
    db.collection<DriverDoc>('drivers').findOne({ _id: route.driverId }),
    db.collection<DepotDoc>('depots').findOne({ _id: route.depotId }),
  ])
  const orders = route.stops.length
    ? await db.collection<OrderDoc>('orders').find({ _id: { $in: route.stops.map((s) => s.orderId) } }).toArray()
    : []
  const byId = new Map(orders.map((o) => [o._id, o]))
  const stops = route.stops
    .map((stop) => ({ stop, order: byId.get(stop.orderId) ?? null }))
    .filter((row): row is { stop: (typeof route.stops)[number]; order: OrderDoc } => row.order !== null)
  const events = await db
    .collection<EventDoc>('events')
    .find({ routeId: id })
    .sort({ at: -1 })
    .limit(10)
    .toArray()
  const delivered = stops.filter((s) => s.order.status === 'delivered').length
  const failed = stops.filter((s) => s.order.status === 'failed').length
  return { route, driver, depot, stops, events, delivered, failed }
}

export interface DriverRow {
  driver: DriverDoc
  routes: number
  stops: number
  delivered: number
  km: number
  utilisationPct: number
  lateStops: number
}

export async function getDriversPage(date?: string) {
  const db = await getDb()
  const dates = await serviceDates()
  const day = date && dates.includes(date) ? date : dates[0] ?? ''
  const drivers = await db.collection<DriverDoc>('drivers').find({}).sort({ name: 1 }).toArray()
  const routes = await db.collection<RouteDoc>('routes').find({ date: day }).toArray()
  const stopIds = routes.flatMap((r) => r.stops.map((s) => s.orderId))
  const orders = stopIds.length
    ? await db.collection<OrderDoc>('orders').find({ _id: { $in: stopIds } }).toArray()
    : []
  const orderById = new Map(orders.map((o) => [o._id, o]))
  const rows: DriverRow[] = drivers.map((driver) => {
    const mine = routes.filter((r) => r.driverId === driver._id)
    const stopRows = mine.flatMap((r) => r.stops.map((s) => ({ stop: s, order: orderById.get(s.orderId) ?? null })))
    const load = stopRows.reduce((sum, r) => sum + (r.order?.weightKg ?? 0), 0)
    return {
      driver,
      routes: mine.length,
      stops: stopRows.length,
      delivered: stopRows.filter((r) => r.order?.status === 'delivered').length,
      km: mine.reduce((sum, r) => sum + r.plan.totalKm, 0),
      utilisationPct: driver.capacityKg > 0 ? (load / driver.capacityKg) * 100 : 0,
      lateStops: mine.reduce((sum, r) => sum + r.plan.lateStops, 0),
    }
  })
  return { date: day, dates, rows }
}

export interface DayStat {
  date: string
  routes: number
  stops: number
  delivered: number
  failed: number
  onTimePct: number | null
  km: number
  lateStops: number
}

export async function getInsights() {
  const db = await getDb()
  const routes = await db.collection<RouteDoc>('routes').find({}).toArray()
  const orders = await db.collection<OrderDoc>('orders').find({}).toArray()
  const orderById = new Map(orders.map((o) => [o._id, o]))
  const dates = Array.from(new Set(routes.map((r) => r.date))).sort()
  const byDay: DayStat[] = dates.map((date) => {
    const dayRoutes = routes.filter((r) => r.date === date)
    const stops = dayRoutes.flatMap((r) => r.stops.map((s) => orderById.get(s.orderId) ?? null)).filter(Boolean) as OrderDoc[]
    const delivered = stops.filter((o) => o.status === 'delivered')
    const onTime = delivered.filter((o) => o.deliveredAt && stamp(o.deliveredAt) <= o.windowEnd).length
    return {
      date,
      routes: dayRoutes.length,
      stops: stops.length,
      delivered: delivered.length,
      failed: stops.filter((o) => o.status === 'failed').length,
      onTimePct: delivered.length ? (onTime / delivered.length) * 100 : null,
      km: dayRoutes.reduce((sum, r) => sum + r.plan.totalKm, 0),
      lateStops: dayRoutes.reduce((sum, r) => sum + r.plan.lateStops, 0),
    }
  })
  const areaCount = new Map<string, { orders: number; delivered: number; late: number }>()
  for (const route of routes) {
    for (const stop of route.stops) {
      const order = orderById.get(stop.orderId)
      if (!order) continue
      const row = areaCount.get(order.area) ?? { orders: 0, delivered: 0, late: 0 }
      row.orders += 1
      if (order.status === 'delivered') row.delivered += 1
      if (stop.lateMin > 0) row.late += 1
      areaCount.set(order.area, row)
    }
  }
  const areas = Array.from(areaCount.entries())
    .map(([area, row]) => ({ area, ...row }))
    .sort((a, b) => b.orders - a.orders)
  const unassigned = orders.filter((o) => o.status === 'pending')
  const expressShare = orders.length
    ? (orders.filter((o) => o.priority === 'express').length / orders.length) * 100
    : 0
  const totalKm = routes.reduce((sum, r) => sum + r.plan.totalKm, 0)
  const totalStops = routes.reduce((sum, r) => sum + r.stops.length, 0)
  return {
    byDay,
    areas,
    totals: {
      orders: orders.length,
      routes: routes.length,
      stops: totalStops,
      km: totalKm,
      kmPerStop: totalStops ? totalKm / totalStops : 0,
      expressShare,
      unassigned: unassigned.length,
      avgGain:
        routes.filter((r) => r.plan.gainPct !== null).reduce((sum, r) => sum + (r.plan.gainPct ?? 0), 0) /
        Math.max(1, routes.filter((r) => r.plan.gainPct !== null).length),
    },
  }
}

export async function getTracking(code: string) {
  const db = await getDb()
  const order = await db.collection<OrderDoc>('orders').findOne({ trackingCode: code.toUpperCase() })
  if (!order) return null
  const route = order.routeId ? await db.collection<RouteDoc>('routes').findOne({ _id: order.routeId }) : null
  const driver = route ? await db.collection<DriverDoc>('drivers').findOne({ _id: route.driverId }) : null
  const stop = route?.stops.find((s) => s.orderId === order._id) ?? null
  const events = await db
    .collection<EventDoc>('events')
    .find({ orderId: order._id })
    .sort({ at: -1 })
    .limit(6)
    .toArray()
  const eta = stop ? `${hhmm(stop.etaMin - 6)}–${hhmm(stop.etaMin + 12)}` : null
  return { order, route, driver, stop, eta, events }
}
