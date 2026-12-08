export type OrderStatus = 'pending' | 'assigned' | 'out' | 'delivered' | 'failed'
export type RouteStatus = 'planned' | 'active' | 'done'
export type Priority = 'standard' | 'express'
export type Vehicle = 'bike' | 'van' | 'car'

export interface Stop {
  orderId: string
  seq: number
  etaMin: number
  kmFromPrev: number
  lateMin: number
}

export interface PlanMetrics {
  totalKm: number
  totalMin: number
  lateStops: number
  lateMinutes: number
  gainPct: number | null
  solver: string
  solvedAt: string
}

export interface RouteDoc {
  _id: string
  code: string
  date: string
  driverId: string
  depotId: string
  status: RouteStatus
  stops: Stop[]
  plan: PlanMetrics
  createdAt: string
  updatedAt: string
}

export interface OrderDoc {
  _id: string
  code: string
  customer: string
  contact: string
  area: string
  address: string
  lat: number
  lng: number
  windowStart: string
  windowEnd: string
  serviceMinutes: number
  weightKg: number
  priority: Priority
  status: OrderStatus
  routeId: string | null
  trackingCode: string
  createdAt: string
  deliveredAt: string | null
  note: string | null
}

export interface DriverDoc {
  _id: string
  name: string
  phone: string
  vehicle: Vehicle
  capacityKg: number
  shiftStart: string
  shiftEnd: string
  zone: string
  active: boolean
}

export interface DepotDoc {
  _id: string
  name: string
  code: string
  lat: number
  lng: number
  city: string
}

export interface EventDoc {
  _id: string
  at: string
  type: string
  text: string
  routeId: string | null
  orderId: string | null
}

export interface SolverStopInput {
  id: string
  lat: number
  lng: number
  windowStartMin: number
  windowEndMin: number
  serviceMinutes: number
  weightKg: number
  priority: Priority
}

export interface SolverRequest {
  depot: { lat: number; lng: number; openMin: number }
  vehicle: { capacityKg: number; shiftStartMin: number; shiftEndMin: number }
  speedKmh: number
  objective: 'distance' | 'time'
  stops: SolverStopInput[]
}

export interface SolverSequenceStop {
  id: string
  seq: number
  etaMin: number
  kmFromPrev: number
  lateMin: number
  waitMin: number
}

export interface SolverResult {
  sequence: SolverSequenceStop[]
  unassigned: { id: string; reason: string }[]
  metrics: {
    totalKm: number
    totalMin: number
    lateStops: number
    lateMinutes: number
    stops: number
    loadKg: number
    utilisationPct: number
    solverMs: number
  }
  improvement: { constructionKm: number; optimisedKm: number; gainPct: number }
  solver: string
}
