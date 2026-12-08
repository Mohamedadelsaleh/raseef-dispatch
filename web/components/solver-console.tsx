'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'
import { applyPlanAction } from '@/app/actions'
import { Plot } from '@/components/plot'
import type { SolverResult } from '@/lib/types'

interface ConsoleOrder {
  id: string
  code: string
  customer: string
  area: string
  windowStart: string
  windowEnd: string
  weightKg: number
  priority: string
  lat: number
  lng: number
}

interface ConsoleDriver {
  id: string
  name: string
  vehicle: string
  capacityKg: number
  shiftStart: string
  shiftEnd: string
}

interface SolveResponse {
  ok: boolean
  error?: string
  roundTripMs?: number
  requestStops?: number
  result?: SolverResult
  stops?: {
    id: string
    seq: number
    etaMin: number
    lateMin: number
    kmFromPrev: number
    code: string
    customer: string
    area: string
    windowStart: string
    windowEnd: string
    weightKg: number
    lat: number
    lng: number
  }[]
  unassigned?: { id: string; reason: string; code: string; customer: string }[]
}

function hhmm(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function SolverConsole({
  drivers,
  orders,
  date,
  depot,
  health,
}: {
  drivers: ConsoleDriver[]
  orders: ConsoleOrder[]
  date: string
  depot: { name: string; lat: number; lng: number }
  health: { ok: boolean; detail: string }
}) {
  const router = useRouter()
  const [driverId, setDriverId] = useState(drivers[0]?.id ?? '')
  const [objective, setObjective] = useState<'distance' | 'time'>('distance')
  const [speed, setSpeed] = useState(22)
  const [selected, setSelected] = useState<string[]>(orders.slice(0, 10).map((o) => o.id))
  const [response, setResponse] = useState<SolveResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [pending, startTransition] = useTransition()

  const selectedOrders = useMemo(() => orders.filter((o) => selected.includes(o.id)), [orders, selected])
  const driver = drivers.find((d) => d.id === driverId) ?? null
  const loadKg = selectedOrders.reduce((sum, o) => sum + o.weightKg, 0)
  const overCapacity = driver ? loadKg > driver.capacityKg : false

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function run() {
    setRunning(true)
    setError(null)
    setResponse(null)
    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ driverId, orderIds: selected, objective, speedKmh: speed }),
      })
      const body = (await res.json()) as SolveResponse
      if (!body.ok) {
        setError(body.error ?? 'solver failed')
      } else {
        setResponse(body)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRunning(false)
    }
  }

  function apply() {
    if (!response?.result) return
    startTransition(async () => {
      const saved = await applyPlanAction({ driverId, date, objective, result: response.result as SolverResult })
      if (saved.ok && saved.routeId) {
        router.push(`/routes/${saved.routeId}`)
      } else {
        setError(saved.error ?? 'could not apply the plan')
      }
    })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <section className="panel flex flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <span className="label">inputs</span>
          <span className={`chip ${health.ok ? 'border-ok text-ok' : 'border-bad text-bad'}`}>
            {health.ok ? `solver ${health.detail}` : 'solver offline'}
          </span>
        </div>
        <div className="flex flex-col gap-4 px-4 py-4">
          <div className="flex flex-col gap-1">
            <label className="label" htmlFor="consoleDriver">
              driver
            </label>
            <select
              id="consoleDriver"
              className="field"
              value={driverId}
              onChange={(event) => setDriverId(event.target.value)}
            >
              {drivers.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name} · {option.vehicle} · {option.capacityKg} kg · {option.shiftStart}–{option.shiftEnd}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <span className="label">objective</span>
              <div className="flex">
                {(['distance', 'time'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setObjective(option)}
                    className={`flex-1 border px-2 py-1.5 font-mono text-[10px] uppercase tracking-label transition-colors ${
                      objective === option
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line text-muted hover:border-ink hover:text-ink'
                    }`}
                  >
                    {option === 'distance' ? 'shortest' : 'least late'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="label" htmlFor="speed">
                speed {speed} km/h
              </label>
              <input
                id="speed"
                type="range"
                min={12}
                max={40}
                step={2}
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
                className="mt-2 accent-[#C7401B]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="label">candidate stops · {selected.length} picked</span>
              <div className="flex gap-2">
                <button type="button" className="btn-quiet" onClick={() => setSelected(orders.map((o) => o.id))}>
                  all
                </button>
                <button type="button" className="btn-quiet" onClick={() => setSelected([])}>
                  none
                </button>
              </div>
            </div>
            <ul className="max-h-[300px] divide-y divide-line/70 overflow-y-auto border border-line">
              {orders.map((order) => {
                const on = selected.includes(order.id)
                return (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => toggle(order.id)}
                      className={`flex w-full items-start gap-2 px-3 py-2 text-left transition-colors ${on ? 'bg-ink/[0.04]' : 'hover:bg-ink/[0.02]'}`}
                    >
                      <span
                        className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center border ${on ? 'border-accent bg-accent' : 'border-line'}`}
                      >
                        {on ? <span className="h-1.5 w-1.5 bg-paper" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-[11px]">{order.code}</span>
                          <span className="font-mono text-[10px] text-muted">
                            {order.windowStart}–{order.windowEnd}
                          </span>
                        </span>
                        <span className="block truncate font-sans text-[12px]">{order.customer}</span>
                        <span className="block font-mono text-[10px] text-muted">
                          {order.area} · {order.weightKg} kg · {order.priority}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
              {orders.length === 0 ? (
                <li className="px-3 py-6 text-center font-mono text-[11px] text-muted">
                  tray is empty — log an order first
                </li>
              ) : null}
            </ul>
          </div>

          <div className="flex items-center justify-between border-t border-line pt-3">
            <span className={`font-mono text-[11px] ${overCapacity ? 'text-bad' : 'text-muted'}`}>
              load {loadKg} kg / {driver?.capacityKg ?? 0} kg
            </span>
            <button
              type="button"
              onClick={run}
              disabled={running || selected.length === 0 || !driverId}
              className="btn-accent"
            >
              {running ? 'solving…' : 'run solver'}
            </button>
          </div>
          {overCapacity ? (
            <p className="font-mono text-[10px] text-bad">
              Over capacity: the solver will drop stops it cannot load and list them as unassigned.
            </p>
          ) : null}
          {error ? <p className="font-mono text-[11px] text-bad">{error}</p> : null}
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <AnimatePresence mode="wait">
          {!response ? (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="panel flex min-h-[320px] flex-col items-center justify-center gap-3 px-6 py-10 text-center"
            >
              <p className="label">no proposal yet</p>
              <p className="max-w-sm font-mono text-[11px] leading-relaxed text-muted">
                Pick stops, choose an objective, run the solver. The Python service returns a sequence, ETAs and the
                distance it saved over the construction order. Nothing is written until you apply it.
              </p>
              <code className="border border-line px-2 py-1 font-mono text-[10px] text-muted">POST /solve</code>
            </motion.div>
          ) : (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col gap-6"
            >
              <div className="panel">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                  <span className="label">proposal · {response.stops?.length ?? 0} stops</span>
                  <span className="label">
                    round trip {response.roundTripMs ?? 0} ms · solver {response.result?.metrics.solverMs ?? 0} ms
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-y-4 px-4 py-4 sm:grid-cols-4">
                  {[
                    ['distance', `${response.result?.metrics.totalKm.toFixed(1)} km`],
                    ['run time', `${Math.floor((response.result?.metrics.totalMin ?? 0) / 60)}h ${(response.result?.metrics.totalMin ?? 0) % 60}m`],
                    ['late stops', String(response.result?.metrics.lateStops ?? 0)],
                    ['load', `${response.result?.metrics.loadKg ?? 0} kg · ${Math.round(response.result?.metrics.utilisationPct ?? 0)}%`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex flex-col gap-1">
                      <span className="label">{label}</span>
                      <span className="font-mono text-[18px] leading-none">{value}</span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-line px-4 py-2.5">
                  <p className="font-mono text-[10px] text-muted">
                    construction order {response.result?.improvement.constructionKm.toFixed(1)} km → 2-opt{' '}
                    {response.result?.improvement.optimisedKm.toFixed(1)} km ·{' '}
                    <span className="text-ok">{response.result?.improvement.gainPct.toFixed(1)}% saved</span>
                  </p>
                </div>
                <div className="border-t border-line">
                  <Plot
                    depot={depot}
                    series={[
                      {
                        color: '#C7401B',
                        stops: (response.stops ?? []).map((s) => ({ seq: s.seq, lat: s.lat, lng: s.lng, late: s.lateMin > 0 })),
                      },
                    ]}
                    height={280}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
                  <span className="font-mono text-[10px] text-muted">
                    applying writes the route and flips every stop to assigned in MongoDB
                  </span>
                  <button type="button" onClick={apply} disabled={pending} className="btn-accent">
                    {pending ? 'writing…' : 'apply plan'}
                  </button>
                </div>
              </div>

              <div className="panel">
                <div className="border-b border-line px-4 py-2.5">
                  <span className="label">sequence</span>
                </div>
                <ol className="divide-y divide-line/70">
                  {(response.stops ?? []).map((stop, index) => (
                    <motion.li
                      key={stop.id}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.03 * index, duration: 0.25 }}
                      className="flex items-start gap-3 px-4 py-2"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border border-ink font-mono text-[10px]">
                        {stop.seq}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="font-sans text-[12px]">{stop.customer}</span>
                          <span className="font-mono text-[11px]">
                            {hhmm(stop.etaMin)}
                            {stop.lateMin > 0 ? <span className="ml-1 text-bad">+{stop.lateMin}</span> : null}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-muted">
                          {stop.code} · {stop.area} · window {stop.windowStart}–{stop.windowEnd} ·{' '}
                          {stop.kmFromPrev.toFixed(1)} km leg
                        </p>
                      </div>
                    </motion.li>
                  ))}
                </ol>
                {(response.unassigned ?? []).length > 0 ? (
                  <div className="border-t border-line px-4 py-2.5">
                    <span className="label">unassigned</span>
                    <ul className="mt-1 space-y-1">
                      {(response.unassigned ?? []).map((u) => (
                        <li key={u.id} className="font-mono text-[11px] text-bad">
                          {u.code} · {u.customer} — {u.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  )
}
