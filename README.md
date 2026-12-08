# Raseef — last-mile dispatch for independent courier fleets

Raseef is a dispatch console for a small courier operator: orders land in a tray, the dispatcher builds a route,
a Python service decides the stop order and the ETAs, and the board tracks what is on the road. The customer-facing
tracking page is public and read-only.

**Live:** web app `__WEB_URL__` · route solver `__SOLVER_URL__`
**Stack:** Next.js 15 (App Router, server components, server actions, one route handler), TypeScript, MongoDB Atlas
(free M0 tier), Framer Motion, Tailwind, and a separate Python FastAPI service deployed as its own Vercel project.

---

## Why this shape

**The console, not a dashboard.** A dispatcher's job is a sequence of decisions: what is in the tray, who is free, what
order the stops go in, what to do when a stop slips. So the primary screen is a plan view plus the tray, not a wall of
KPI cards. Numbers exist to support a decision (which route is at risk, which driver is over capacity), never as the
subject.

**Python where it earns its place.** Route sequencing is the one part of this product that is genuinely an algorithm,
not a CRUD screen. It lives in its own FastAPI service (`service/`) with its own deployment, its own tests and its own
URL, and the Next.js server calls it over HTTP. If the service is down, the app says so and refuses to invent ETAs
(`lib/solver.ts` returns a typed failure and every caller surfaces it) instead of silently falling back to a fake
number.

**The solver is small and explainable.** Nearest-neighbour construction with capacity, time-window and shift-end
checks, then 2-opt local search on the visit order. Pure Python: no numpy, no OR-Tools, no ML. That is a deliberate
trade: the whole service cold-starts in milliseconds, the code fits in one file a reviewer can read, and the response
reports the distance it saved over the construction order so the improvement is auditable rather than claimed
(`POST /solve` returns `improvement.constructionKm`, `optimisedKm`, `gainPct`). A real fleet would want a proper
metaheuristic (LNS, or OR-Tools with a time budget) the moment stops per route pass ~40; at 6-8 stops per route 2-opt
converges in single-digit milliseconds, and saying so is more honest than pretending this is a research solver.

**MongoDB Atlas, free tier.** Documents map cleanly onto the domain: a route *is* an ordered list of stops with its own
plan metrics, and it is read as a unit on the route screen. Orders are written individually (intake, delivery outcome,
window change) and read by status and area. There is one small aggregation surface (`lib/data.ts: getInsights`) that
computes on-time rate and area volume at request time from the raw collections, so nothing on the insights page can
drift from the operational data.

**Writes are server actions.** Every mutation (log an order, append it to a route, re-optimise, start/close a route,
mark a stop delivered or failed, move a window, edit a driver's shift) is a server action that writes MongoDB, appends
an event to an append-only log, and revalidates the affected paths. The one route handler (`POST /api/solve`) exists
because the solver console needs a preview round trip that does *not* write anything: propose, compare, then apply.

**A visual language that is not another dashboard.** Paper and ink: warm off-white, hairline rules, no rounded cards,
no shadows, one vermilion accent, IBM Plex Mono for anything a machine produced (codes, ETAs, distances) and Archivo
for anything a human wrote. The map is a schematic plot on graph paper with distance rings and a scale bar, explicitly
labelled "no basemap" — it shows relative geometry and sequence, which is what a dispatcher reads, without pretending
to be a street map it does not have tiles for.

## Architecture

```
browser
  │  server components (reads)  +  server actions (writes)
  ▼
Next.js on Vercel  ──────────────►  MongoDB Atlas (M0)
  │   lib/data.ts    reads              orders · routes · drivers · depots · events
  │   app/actions.ts writes
  │   POST /api/solve (preview, no write)
  ▼
Python FastAPI service on Vercel  ──►  POST /solve   (sequence, ETAs, metrics, improvement)
  service/api/index.py                 GET  /health   (liveness + version)
```

Both Vercel projects deploy from this repo; the web project's root directory is `web/`, the solver's is `service/`.
The web project holds three env vars: `MONGODB_URI`, `MONGODB_DB`, `SOLVER_URL`.

## Screens

| Route | What it does | Reads / writes |
| --- | --- | --- |
| `/` | Dispatch board: plan view of the day, route table with progress, the unassigned tray, activity log, shift roster | reads routes/orders/events, builds a route |
| `/orders` | Order book with status and area filters, search, and the intake form | reads orders, writes a new order |
| `/orders/[id]` | One order: routing, stop ETA, timeline, window change, delivery outcome, public tracking link | reads + writes |
| `/routes/[id]` | Route sheet: sequenced stops with ETAs, plan view, re-optimise with an objective, start/close, per-stop outcome | reads + writes |
| `/drivers` | Fleet roster: capacity, shift, today's load and utilisation, inline shift edit | reads + writes |
| `/plan` | Solver console: pick a driver and stops, choose an objective, run the Python solver, compare, apply | route handler + server action |
| `/insights` | Operations read-out computed from the raw collections: service-day performance, volume by area | reads |
| `/track/[code]` | Public, read-only customer tracking page | reads |

## Data model

- `depots` — one hub (lat/lng, code)
- `drivers` — vehicle, capacity in kg, shift window, zone, active flag
- `orders` — customer, area, coordinates, delivery window, weight, priority, status (`pending → assigned → out →
  delivered | failed`), route reference, public tracking code
- `routes` — driver, date, status (`planned | active | done`), ordered stops (`seq`, `etaMin`, `kmFromPrev`, `lateMin`),
  plan metrics (`totalKm`, `totalMin`, `lateStops`, `gainPct`, solver version, solved-at)
- `events` — append-only operational log, also used for the order timeline and the public tracking history

## Local development

```bash
# 1. solver
cd service
pip install -r requirements.txt uvicorn
uvicorn api.index:app --port 8000        # http://127.0.0.1:8000/health

# 2. web
cd web
npm install
printf 'MONGODB_URI=...\nMONGODB_DB=raseef\nSOLVER_URL=http://127.0.0.1:8000\n' > .env.local
npm run seed                             # seeds a two-day demo operation, routes solved by the real solver
npm run dev
```

`npm run seed` calls the running solver for every seeded route, so the ETAs in the database are the same numbers the
service returns at request time. It writes to whichever `MONGODB_URI` it is given.

## Tests

```bash
cd service && python -m pytest tests -q     # 5 passed
```

The tests cover coverage of every feasible stop, monotonic ETAs, capacity forcing unassigned stops, 2-opt never
returning a worse plan than the construction order, and window pressure surfacing as lateness or a drop.

## What is honestly limited

- **Demo data.** One hub, eight drivers, ~50 orders over two service days, Cairo coordinates. No auth, no roles, no
  multi-tenant boundary: it is a single operator's console, and every visitor can write to it. That is a deliberate
  demo scope, not an oversight.
- **Schematic map.** The plot is a projection of real coordinates with distance rings, not a basemap. Tiles need an
  API key and a licence; a schematic answers the dispatcher's actual question (order and proximity) without either.
- **Travel time is a constant.** Distance ÷ 22 km/h, no traffic model, no time-of-day factor, no live traffic. The
  console exposes the speed as a knob so the assumption is visible instead of buried.
- **2-opt, not a solver.** Fine at this scale, and it reports its own improvement. It will not scale to 40+ stops per
  route.
- **No real-time push.** The board is server-rendered per request; a driver app would need a websocket or SSE channel
  and event-sourced stop updates.
