'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getDb } from '@/lib/db'
import { minutesOfDay } from '@/lib/format'
import { optimiseRoute, persistPlan, planForDriver, toMetrics } from '@/lib/planning'
import type { DriverDoc, EventDoc, OrderDoc, OrderStatus, RouteDoc, SolverResult } from '@/lib/types'

function trackingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomUUID().replace(/-/g, '')
  let out = ''
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[parseInt(bytes.slice(i * 2, i * 2 + 2), 16) % alphabet.length]
  }
  return out
}

async function logEvent(type: string, text: string, ids: { routeId?: string; orderId?: string } = {}) {
  const db = await getDb()
  await db.collection<EventDoc>('events').insertOne({
    _id: `ev-${randomUUID().slice(0, 10)}`,
    at: new Date().toISOString(),
    type,
    text,
    routeId: ids.routeId ?? null,
    orderId: ids.orderId ?? null,
  })
}

function refreshAll(extra: string[] = []) {
  for (const path of ['/', '/orders', '/drivers', '/insights', '/plan', ...extra]) {
    revalidatePath(path)
  }
}

export async function createOrderAction(formData: FormData): Promise<void> {
  const db = await getDb()
  const customer = String(formData.get('customer') ?? '').trim()
  const area = String(formData.get('area') ?? '').trim()
  const address = String(formData.get('address') ?? '').trim()
  const contact = String(formData.get('contact') ?? '').trim()
  const windowStart = String(formData.get('windowStart') ?? '09:00')
  const windowEnd = String(formData.get('windowEnd') ?? '13:00')
  const weightKg = Number(formData.get('weightKg') ?? 3)
  const priority = String(formData.get('priority') ?? 'standard') === 'express' ? 'express' : 'standard'
  const note = String(formData.get('note') ?? '').trim()
  if (!customer || !area || !address) return
  if (minutesOfDay(windowEnd) <= minutesOfDay(windowStart)) return

  const coords = await db.collection<OrderDoc>('orders').find({ area }).limit(1).toArray()
  const anchor = coords[0] ?? { lat: 30.06, lng: 31.23 }
  const jitter = () => (Math.random() - 0.5) * 0.018
  const count = await db.collection<OrderDoc>('orders').countDocuments({})
  const order: OrderDoc = {
    _id: `ord-${randomUUID().slice(0, 8)}`,
    code: `RSF-${String(2000 + count).slice(-4)}`,
    customer,
    contact,
    area,
    address,
    lat: anchor.lat + jitter(),
    lng: anchor.lng + jitter(),
    windowStart,
    windowEnd,
    serviceMinutes: priority === 'express' ? 3 : 5,
    weightKg: Number.isFinite(weightKg) && weightKg > 0 ? weightKg : 3,
    priority,
    status: 'pending',
    routeId: null,
    trackingCode: trackingCode(),
    createdAt: new Date().toISOString(),
    deliveredAt: null,
    note: note || null,
  }
  await db.collection<OrderDoc>('orders').insertOne(order)
  await logEvent('order.created', `${order.code} · ${customer} (${area}) booked for ${windowStart}–${windowEnd}`, {
    orderId: order._id,
  })
  refreshAll([`/orders/${order._id}`, `/track/${order.trackingCode}`])
}

export async function assignOrderAction(formData: FormData): Promise<void> {
  const db = await getDb()
  const orderId = String(formData.get('orderId') ?? '')
  const routeId = String(formData.get('routeId') ?? '')
  if (!orderId || !routeId) return
  const route = await db.collection<RouteDoc>('routes').findOne({ _id: routeId })
  const order = await db.collection<OrderDoc>('orders').findOne({ _id: orderId })
  if (!route || !order) return
  const nextSeq = route.stops.reduce((max, s) => Math.max(max, s.seq), 0) + 1
  const etaMin = route.stops.length ? route.stops[route.stops.length - 1].etaMin + 18 : minutesOfDay(order.windowStart)
  await db.collection<RouteDoc>('routes').updateOne(
    { _id: routeId },
    {
      $push: { stops: { orderId, seq: nextSeq, etaMin, kmFromPrev: 0, lateMin: 0 } },
      $set: { updatedAt: new Date().toISOString() },
    },
  )
  await db.collection<OrderDoc>('orders').updateOne({ _id: orderId }, { $set: { routeId, status: 'assigned' } })
  await logEvent('order.assigned', `${order.code} appended to ${route.code} — re-optimise to seat it properly`, {
    routeId,
    orderId,
  })
  refreshAll([`/routes/${routeId}`, `/orders/${orderId}`])
}

export async function buildRouteAction(formData: FormData): Promise<void> {
  const driverId = String(formData.get('driverId') ?? '')
  const date = String(formData.get('date') ?? '')
  const orderIds = formData.getAll('orderIds').map(String).filter(Boolean)
  if (!driverId || !date || !orderIds.length) return
  const result = await planForDriver({ driverId, date, orderIds })
  refreshAll(result.ok ? [`/routes/${result.routeId}`] : [])
  if (result.ok) redirect(`/routes/${result.routeId}`)
}

export async function optimiseRouteAction(formData: FormData): Promise<void> {
  const routeId = String(formData.get('routeId') ?? '')
  const objective = String(formData.get('objective') ?? 'distance') === 'time' ? 'time' : 'distance'
  if (!routeId) return
  await optimiseRoute(routeId, { objective })
  refreshAll([`/routes/${routeId}`])
}

export async function setRouteStatusAction(formData: FormData): Promise<void> {
  const db = await getDb()
  const routeId = String(formData.get('routeId') ?? '')
  const status = String(formData.get('status') ?? '')
  if (!routeId || !['planned', 'active', 'done'].includes(status)) return
  const route = await db.collection<RouteDoc>('routes').findOne({ _id: routeId })
  if (!route) return
  await db.collection<RouteDoc>('routes').updateOne(
    { _id: routeId },
    { $set: { status: status as RouteDoc['status'], updatedAt: new Date().toISOString() } },
  )
  if (status === 'active') {
    await db.collection<OrderDoc>('orders').updateMany(
      { routeId, status: 'assigned' },
      { $set: { status: 'out' } },
    )
  }
  await logEvent('route.status', `${route.code} → ${status}`, { routeId })
  refreshAll([`/routes/${routeId}`])
}

export async function markStopAction(formData: FormData): Promise<void> {
  const db = await getDb()
  const routeId = String(formData.get('routeId') ?? '')
  const orderId = String(formData.get('orderId') ?? '')
  const outcome = String(formData.get('outcome') ?? 'delivered')
  if (!routeId || !orderId) return
  const status: OrderStatus = outcome === 'failed' ? 'failed' : 'delivered'
  const now = new Date().toISOString()
  await db.collection<OrderDoc>('orders').updateOne(
    { _id: orderId },
    { $set: { status, deliveredAt: status === 'delivered' ? now : null } },
  )
  const order = await db.collection<OrderDoc>('orders').findOne({ _id: orderId })
  await logEvent(
    `stop.${status}`,
    `${order?.code ?? orderId} marked ${status}${status === 'failed' ? ' (exception logged for the shift lead)' : ''}`,
    { routeId, orderId },
  )
  refreshAll([`/routes/${routeId}`, `/orders/${orderId}`])
}

export async function rescheduleWindowAction(formData: FormData): Promise<void> {
  const db = await getDb()
  const orderId = String(formData.get('orderId') ?? '')
  const windowStart = String(formData.get('windowStart') ?? '')
  const windowEnd = String(formData.get('windowEnd') ?? '')
  if (!orderId || !windowStart || !windowEnd) return
  if (minutesOfDay(windowEnd) <= minutesOfDay(windowStart)) return
  await db.collection<OrderDoc>('orders').updateOne({ _id: orderId }, { $set: { windowStart, windowEnd } })
  const order = await db.collection<OrderDoc>('orders').findOne({ _id: orderId })
  await logEvent('order.rescheduled', `${order?.code ?? orderId} window moved to ${windowStart}–${windowEnd}`, {
    orderId,
  })
  refreshAll([`/orders/${orderId}`])
}

export async function updateDriverAction(formData: FormData): Promise<void> {
  const db = await getDb()
  const driverId = String(formData.get('driverId') ?? '')
  const capacityKg = Number(formData.get('capacityKg') ?? 0)
  const shiftStart = String(formData.get('shiftStart') ?? '')
  const shiftEnd = String(formData.get('shiftEnd') ?? '')
  const active = formData.get('active') === 'on'
  if (!driverId || !shiftStart || !shiftEnd) return
  await db.collection<DriverDoc>('drivers').updateOne(
    { _id: driverId },
    {
      $set: {
        capacityKg: Number.isFinite(capacityKg) && capacityKg > 0 ? capacityKg : 30,
        shiftStart,
        shiftEnd,
        active,
      },
    },
  )
  const driver = await db.collection<DriverDoc>('drivers').findOne({ _id: driverId })
  await logEvent('driver.updated', `${driver?.name ?? driverId} shift ${shiftStart}–${shiftEnd}, ${capacityKg} kg capacity`)
  refreshAll()
}

export async function applyPlanAction(payload: {
  driverId: string
  date: string
  objective: 'distance' | 'time'
  result: SolverResult
}): Promise<{ ok: boolean; routeId?: string; error?: string }> {
  const db = await getDb()
  const depot = await db.collection('depots').findOne({})
  if (!depot) return { ok: false, error: 'no depot configured' }
  const driver = await db.collection<DriverDoc>('drivers').findOne({ _id: payload.driverId })
  if (!driver) return { ok: false, error: 'driver not found' }
  const metrics = toMetrics(payload.result)
  const saved = await persistPlan({
    driverId: payload.driverId,
    date: payload.date,
    sequence: payload.result.sequence,
    metrics,
    depotId: String(depot._id),
    note: `${driver.name}: plan applied from the solver console — ${payload.result.sequence.length} stops, ${metrics.totalKm.toFixed(1)} km, ${payload.result.metrics.solverMs} ms (${payload.objective})`,
  })
  if (!saved.ok) return { ok: false, error: saved.error }
  refreshAll([`/routes/${saved.routeId}`])
  return { ok: true, routeId: saved.routeId }
}
