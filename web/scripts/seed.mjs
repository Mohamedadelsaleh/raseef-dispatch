// Seeds a believable two-day courier operation into MongoDB.
// Routes are produced by the Python solver (nearest neighbour + 2-opt), so the
// seeded ETAs are the same numbers the running service would return.
import { MongoClient } from 'mongodb'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

function loadEnv() {
  try {
    const raw = readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    for (const line of raw.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const i = trimmed.indexOf('=')
      if (i === -1) continue
      const key = trimmed.slice(0, i)
      if (!process.env[key]) process.env[key] = trimmed.slice(i + 1)
    }
  } catch {}
}
loadEnv()

const URI = process.env.MONGODB_URI
const DB = process.env.MONGODB_DB || 'raseef'
const SOLVER = (process.env.SOLVER_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
if (!URI) {
  console.error('MONGODB_URI is not set')
  process.exit(1)
}

function mulberry32(seed) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20261208)
const pick = (arr) => arr[Math.floor(rand() * arr.length)]
const between = (a, b) => a + rand() * (b - a)
const round1 = (n) => Math.round(n * 10) / 10

const cairoDate = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(Date.now() + offsetDays * 86400000))
const TODAY = cairoDate(0)
const YESTERDAY = cairoDate(-1)
const OFFSET = '+02:00'
const isoAt = (date, minutes) =>
  `${date}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00${OFFSET}`

const DEPOT = { _id: 'dep-zamalek', name: 'Raseef Zamalek Hub', code: 'HUB-Z', lat: 30.0626, lng: 31.2197, city: 'Cairo' }

const AREAS = {
  Zamalek: { lat: 30.0606, lng: 31.2197, streets: ['Brazil St', 'Shagaret El Dorr St', '26th July St', 'Mohamed Mazhar St'] },
  'Garden City': { lat: 30.036, lng: 31.23, streets: ['Sharia 12', 'Qasr El Nil Ext.', 'Riyadh St'] },
  Downtown: { lat: 30.0459, lng: 31.24, streets: ['Talaat Harb St', 'Qasr El Nil St', 'Abdel Khalek Tharwat'] },
  Dokki: { lat: 30.038, lng: 31.211, streets: ['Tahrir St', 'Mossadak St', 'El Batal Ahmed Abdel Aziz'] },
  Mohandessin: { lat: 30.056, lng: 31.2, streets: ['Gameat El Dowal St', 'Shehab St', 'Batal Ahmed Abdel Aziz'] },
  Giza: { lat: 30.013, lng: 31.208, streets: ['El Haram St', 'Faisal St', 'Mariouteya Rd'] },
  Maadi: { lat: 29.96, lng: 31.26, streets: ['Road 9', 'Road 231', 'Corniche El Nil'] },
  Heliopolis: { lat: 30.09, lng: 31.33, streets: ['Baghdad St', 'Merghany St', 'El Thawra St'] },
  'Nasr City': { lat: 30.06, lng: 31.34, streets: ['Abbas El Akkad St', 'Makram Ebeid St', 'Mostafa El Nahas St'] },
}

const DRIVERS = [
  { _id: 'drv-karim', name: 'Karim Fouad', phone: '+20 100 441 2298', vehicle: 'van', capacityKg: 45, shiftStart: '08:00', shiftEnd: '18:00', zone: 'Zamalek', active: true },
  { _id: 'drv-hany', name: 'Hany Mostafa', phone: '+20 101 992 7710', vehicle: 'car', capacityKg: 30, shiftStart: '09:00', shiftEnd: '19:00', zone: 'Downtown', active: true },
  { _id: 'drv-tarek', name: 'Tarek Aziz', phone: '+20 102 330 5541', vehicle: 'van', capacityKg: 50, shiftStart: '08:00', shiftEnd: '20:00', zone: 'Maadi', active: true },
  { _id: 'drv-yasmine', name: 'Yasmine Adel', phone: '+20 106 118 6620', vehicle: 'car', capacityKg: 28, shiftStart: '09:30', shiftEnd: '19:30', zone: 'Heliopolis', active: true },
  { _id: 'drv-nour', name: 'Nour El Sayed', phone: '+20 109 774 1180', vehicle: 'bike', capacityKg: 12, shiftStart: '10:00', shiftEnd: '18:00', zone: 'Zamalek', active: true },
  { _id: 'drv-omar', name: 'Omar Zaki', phone: '+20 111 220 8873', vehicle: 'bike', capacityKg: 10, shiftStart: '10:00', shiftEnd: '18:00', zone: 'Downtown', active: true },
  { _id: 'drv-dina', name: 'Dina Sabry', phone: '+20 112 903 4417', vehicle: 'car', capacityKg: 26, shiftStart: '08:30', shiftEnd: '17:30', zone: 'Dokki', active: true },
  { _id: 'drv-sherif', name: 'Sherif Kamal', phone: '+20 115 550 9921', vehicle: 'van', capacityKg: 45, shiftStart: '12:00', shiftEnd: '22:00', zone: 'Nasr City', active: false },
]

const CUSTOMERS = [
  'Zamalek Books', 'Cairo Kitchen Co.', 'Nile Pharmacy', 'Maison Bakery', 'Roastery 26', 'Diwan Bookshop',
  'Abou El Sid Kitchen', 'Green Grocer Maadi', 'Studio 5 Print', 'Heliopolis Dental Lab', 'Alfa Optics',
  'Bikya Book Cafe', 'Nour Textiles', 'Sofra Catering', 'Matbakh El Beit', 'Gezira Sports', 'Osiris Printworks',
  'Kabana Furniture', 'Sahara Organics', 'Khan El Khalili Crafts', 'Boutique 12', 'Zahra Flowers', 'Cairo Cycles',
  'Midan Records', 'Tabla Kitchen', 'Sabil Water Co.', 'Nile Roasters', 'Hoda Ceramics', 'Ampersand Stationery',
  'Le Petit Four', 'Mashrabia Design', 'El Qahira Optics', 'Sobhy Cycles', 'Wadi Foods', 'Kawther Prints',
]

const WINDOWS = [
  [540, 720], [570, 750], [600, 780], [660, 840], [720, 900], [780, 960], [840, 1020],
]
const TRACK_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function trackingCode() {
  let out = ''
  for (let i = 0; i < 6; i += 1) out += TRACK_ALPHABET[Math.floor(rand() * TRACK_ALPHABET.length)]
  return out
}

function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
function toHHMM(min) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

let orderSeq = 1001
function makeOrder(area, opts = {}) {
  const geo = AREAS[area]
  const [ws, we] = opts.window ?? pick(WINDOWS)
  const express = rand() < 0.25
  const order = {
    _id: `ord-${randomUUID().slice(0, 8)}`,
    code: `RSF-${orderSeq++}`,
    customer: opts.customer ?? pick(CUSTOMERS),
    contact: `+20 1${Math.floor(between(0, 3))}${Math.floor(between(10000000, 99999999))}`,
    area,
    address: `${Math.floor(between(2, 96))} ${pick(geo.streets)}, ${rand() < 0.4 ? `flat ${Math.floor(between(1, 22))}` : 'ground floor'}`,
    lat: geo.lat + (rand() - 0.5) * 0.016,
    lng: geo.lng + (rand() - 0.5) * 0.016,
    windowStart: toHHMM(ws),
    windowEnd: toHHMM(we),
    serviceMinutes: express ? 3 : 5,
    weightKg: round1(opts.weight ?? between(1.5, 7.5)),
    priority: express ? 'express' : 'standard',
    status: 'pending',
    routeId: null,
    trackingCode: trackingCode(),
    createdAt: isoAt(opts.date ?? TODAY, Math.max(420, ws - Math.floor(between(45, 180)))),
    deliveredAt: null,
    note: rand() < 0.25 ? pick(['Call on arrival, gate 2', 'Ask for the back entrance', 'Leave with the doorman', 'Fragile, keep upright']) : null,
  }
  return order
}

async function solve(driver, orders) {
  const body = {
    depot: { lat: DEPOT.lat, lng: DEPOT.lng, openMin: toMin(driver.shiftStart) },
    vehicle: {
      capacityKg: driver.capacityKg,
      shiftStartMin: toMin(driver.shiftStart),
      shiftEndMin: toMin(driver.shiftEnd),
    },
    speedKmh: 22,
    objective: 'distance',
    stops: orders.map((o) => ({
      id: o._id,
      lat: o.lat,
      lng: o.lng,
      windowStartMin: toMin(o.windowStart),
      windowEndMin: toMin(o.windowEnd),
      serviceMinutes: o.serviceMinutes,
      weightKg: o.weightKg,
      priority: o.priority,
    })),
  }
  const res = await fetch(`${SOLVER}/solve`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`solver ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

async function main() {
  const client = new MongoClient(URI, { serverSelectionTimeoutMS: 10000 })
  await client.connect()
  const db = client.db(DB)
  console.log(`seeding ${DB} at ${SOLVER}`)

  await Promise.all(['depots', 'drivers', 'orders', 'routes', 'events'].map((c) => db.collection(c).deleteMany({})))

  await db.collection('depots').insertOne(DEPOT)
  await db.collection('drivers').insertMany(DRIVERS)

  const todayGroups = [
    { driver: 'drv-karim', areas: ['Zamalek', 'Zamalek', 'Garden City'], count: 7, status: 'active' },
    { driver: 'drv-hany', areas: ['Downtown', 'Dokki', 'Mohandessin'], count: 7, status: 'planned' },
    { driver: 'drv-tarek', areas: ['Maadi', 'Maadi', 'Giza'], count: 6, status: 'planned' },
    { driver: 'drv-yasmine', areas: ['Heliopolis', 'Nasr City', 'Heliopolis'], count: 6, status: 'planned' },
  ]
  const yesterdayGroups = [
    { driver: 'drv-dina', areas: ['Dokki', 'Mohandessin'], count: 6 },
    { driver: 'drv-karim', areas: ['Zamalek', 'Garden City'], count: 6 },
    { driver: 'drv-hany', areas: ['Downtown', 'Dokki'], count: 6 },
  ]

  const events = []
  const pushEvent = (at, type, text, routeId = null, orderId = null) =>
    events.push({ _id: `ev-${randomUUID().slice(0, 10)}`, at, type, text, routeId, orderId })

  const allOrders = []
  const routes = []
  let routeSeq = 1

  async function buildDay(date, groups, mode) {
    for (const group of groups) {
      const driver = DRIVERS.find((d) => d._id === group.driver)
      const orders = Array.from({ length: group.count ?? group.areas.length }, (_, i) =>
        makeOrder(group.areas[i % group.areas.length], {
          date,
          weight: mode === 'yesterday' ? between(1.5, 5) : between(2, 6),
        }),
      )
      const result = await solve(driver, orders)
      const planned = new Set(result.sequence.map((s) => s.id))
      const code = `RT-${date.slice(5).replace('-', '')}-${String(routeSeq++).padStart(2, '0')}`
      const routeId = `rt-${randomUUID().slice(0, 8)}`
      const stops = result.sequence.map((s) => ({
        orderId: s.id,
        seq: s.seq,
        etaMin: s.etaMin,
        kmFromPrev: s.kmFromPrev,
        lateMin: s.lateMin,
      }))
      const route = {
        _id: routeId,
        code,
        date,
        driverId: driver._id,
        depotId: DEPOT._id,
        status: mode === 'yesterday' ? 'done' : group.status,
        stops,
        plan: {
          totalKm: result.metrics.totalKm,
          totalMin: result.metrics.totalMin,
          lateStops: result.metrics.lateStops,
          lateMinutes: result.metrics.lateMinutes,
          gainPct: result.improvement.gainPct,
          solver: result.solver,
          solvedAt: isoAt(date, toMin(driver.shiftStart) - 25),
        },
        createdAt: isoAt(date, toMin(driver.shiftStart) - 25),
        updatedAt: isoAt(date, toMin(driver.shiftStart) - 20),
      }
      routes.push(route)
      pushEvent(
        route.createdAt,
        'route.planned',
        `${driver.name}: ${stops.length} stops, ${result.metrics.totalKm.toFixed(1)} km, ${result.metrics.lateStops} late — solved in ${result.metrics.solverMs} ms`,
        routeId,
      )

      for (const order of orders) {
        const stop = stops.find((s) => s.orderId === order._id)
        if (!planned.has(order._id)) {
          order.status = 'pending'
          allOrders.push(order)
          continue
        }
        order.routeId = routeId
        order.status = mode === 'yesterday' ? 'delivered' : 'assigned'
        if (mode === 'yesterday') {
          const drift = Math.floor(between(-6, 14))
          order.deliveredAt = isoAt(date, stop.etaMin + drift)
          if (rand() < 0.06) {
            order.status = 'failed'
            order.deliveredAt = null
            pushEvent(order.deliveredAt ?? isoAt(date, stop.etaMin), 'stop.failed', `${order.code} could not be delivered — customer unreachable`, routeId, order._id)
          } else {
            pushEvent(order.deliveredAt, 'stop.delivered', `${order.code} delivered to ${order.customer}`, routeId, order._id)
          }
        }
        allOrders.push(order)
      }
    }
  }

  await buildDay(YESTERDAY, yesterdayGroups, 'yesterday')
  await buildDay(TODAY, todayGroups, 'today')

  // today's tray: unassigned orders across the city
  const trayAreas = ['Zamalek', 'Downtown', 'Dokki', 'Maadi', 'Heliopolis', 'Nasr City', 'Giza', 'Mohandessin', 'Garden City', 'Zamalek']
  for (const area of trayAreas) {
    const order = makeOrder(area, { date: TODAY, weight: between(1, 9) })
    allOrders.push(order)
    pushEvent(order.createdAt, 'order.created', `${order.code} · ${order.customer} (${area}) booked for ${order.windowStart}–${order.windowEnd}`, null, order._id)
  }

  // the active route has already closed a couple of stops
  const activeRoute = routes.find((r) => r.status === 'active')
  if (activeRoute) {
    const closed = allOrders.filter((o) => o.routeId === activeRoute._id).slice(0, 2)
    for (const order of closed) {
      const stop = activeRoute.stops.find((s) => s.orderId === order._id)
      order.status = 'delivered'
      order.deliveredAt = isoAt(TODAY, stop.etaMin + Math.floor(between(-5, 6)))
      pushEvent(order.deliveredAt, 'stop.delivered', `${order.code} delivered to ${order.customer}`, activeRoute._id, order._id)
    }
    pushEvent(isoAt(TODAY, toMin('08:05')), 'route.status', `${activeRoute.code} → active`, activeRoute._id)
  }

  await db.collection('orders').insertMany(allOrders)
  await db.collection('routes').insertMany(routes)
  await db.collection('events').insertMany(events)

  const delivered = allOrders.filter((o) => o.status === 'delivered').length
  console.log(`orders ${allOrders.length} (${delivered} delivered), routes ${routes.length}, events ${events.length}`)
  console.log(`today ${TODAY}, yesterday ${YESTERDAY}`)
  await client.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
