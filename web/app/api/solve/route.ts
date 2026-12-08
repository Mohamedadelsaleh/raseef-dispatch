import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { solverRequest } from '@/lib/planning'
import { callSolver, solverHealth } from '@/lib/solver'
import type { DepotDoc, DriverDoc, OrderDoc } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET() {
  const health = await solverHealth()
  return NextResponse.json(health, { status: health.ok ? 200 : 503 })
}

export async function POST(request: Request) {
  let body: { driverId?: string; orderIds?: string[]; objective?: string; speedKmh?: number }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 })
  }
  const driverId = String(body.driverId ?? '')
  const orderIds = Array.isArray(body.orderIds) ? body.orderIds.map(String).slice(0, 60) : []
  const objective = body.objective === 'time' ? 'time' : 'distance'
  const speedKmh = Number(body.speedKmh) > 5 ? Number(body.speedKmh) : 22
  if (!driverId || orderIds.length === 0) {
    return NextResponse.json({ ok: false, error: 'driverId and at least one order are required' }, { status: 400 })
  }

  const db = await getDb()
  const [driver, depot] = await Promise.all([
    db.collection<DriverDoc>('drivers').findOne({ _id: driverId }),
    db.collection<DepotDoc>('depots').findOne({}),
  ])
  if (!driver || !depot) {
    return NextResponse.json({ ok: false, error: 'driver or depot not found' }, { status: 404 })
  }
  const orders = await db.collection<OrderDoc>('orders').find({ _id: { $in: orderIds } }).toArray()
  if (!orders.length) {
    return NextResponse.json({ ok: false, error: 'none of those orders exist' }, { status: 404 })
  }

  const payload = solverRequest(driver, depot, orders, { objective, speedKmh })
  const outcome = await callSolver(payload)
  if (!outcome.ok) {
    return NextResponse.json({ ok: false, error: outcome.error }, { status: 502 })
  }
  const byId = new Map(orders.map((o) => [o._id, o]))
  return NextResponse.json({
    ok: true,
    driver: { id: driver._id, name: driver.name, vehicle: driver.vehicle, capacityKg: driver.capacityKg },
    depot: { name: depot.name, code: depot.code, lat: depot.lat, lng: depot.lng },
    objective,
    speedKmh,
    roundTripMs: outcome.ms,
    requestStops: payload.stops.length,
    result: outcome.result,
    stops: outcome.result.sequence.map((s) => {
      const order = byId.get(s.id)
      return {
        id: s.id,
        seq: s.seq,
        etaMin: s.etaMin,
        lateMin: s.lateMin,
        kmFromPrev: s.kmFromPrev,
        code: order?.code ?? s.id,
        customer: order?.customer ?? '',
        area: order?.area ?? '',
        windowStart: order?.windowStart ?? '',
        windowEnd: order?.windowEnd ?? '',
        weightKg: order?.weightKg ?? 0,
        lat: order?.lat ?? depot.lat,
        lng: order?.lng ?? depot.lng,
      }
    }),
    unassigned: outcome.result.unassigned.map((u) => {
      const order = byId.get(u.id)
      return { id: u.id, reason: u.reason, code: order?.code ?? u.id, customer: order?.customer ?? '' }
    }),
  })
}
