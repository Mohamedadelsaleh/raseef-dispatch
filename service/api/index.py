"""Raseef route solver.

A small, honest vehicle-routing service: nearest-neighbour construction with
capacity and time-window checks, then 2-opt local search on the visit order.
Pure Python on purpose - no numpy, no OR-Tools - so the function stays tiny and
cold starts in milliseconds. The web app owns persistence; this service only
answers "in what order, at what ETA, at what cost".

Endpoints
    POST /solve   plan one vehicle over a set of stops
    GET  /health  liveness plus solver metadata
    GET  /        API description
"""

from __future__ import annotations

import math
import platform
import time
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field

VERSION = "1.2.0"
EARTH_KM = 6371.0088
STARTED_AT = time.time()

app = FastAPI(title="Raseef route solver", version=VERSION)


class Depot(BaseModel):
    lat: float
    lng: float
    openMin: int = 0


class Vehicle(BaseModel):
    capacityKg: float = 40.0
    shiftStartMin: int = 480
    shiftEndMin: int = 1200


class StopIn(BaseModel):
    id: str
    lat: float
    lng: float
    windowStartMin: int
    windowEndMin: int
    serviceMinutes: int = 5
    weightKg: float = 1.0
    priority: Literal["standard", "express"] = "standard"


class SolveRequest(BaseModel):
    depot: Depot
    vehicle: Vehicle
    speedKmh: float = 22.0
    objective: Literal["distance", "time"] = "distance"
    maxLateMin: int = 45
    stops: list[StopIn] = Field(default_factory=list)


class SequenceStop(BaseModel):
    id: str
    seq: int
    etaMin: int
    kmFromPrev: float
    lateMin: int
    waitMin: int


class Unassigned(BaseModel):
    id: str
    reason: str


class Metrics(BaseModel):
    totalKm: float
    totalMin: int
    lateStops: int
    lateMinutes: int
    stops: int
    loadKg: float
    utilisationPct: float
    solverMs: int


class Improvement(BaseModel):
    constructionKm: float
    optimisedKm: float
    gainPct: float


class SolveResponse(BaseModel):
    sequence: list[SequenceStop]
    unassigned: list[Unassigned]
    metrics: Metrics
    improvement: Improvement
    solver: str = "nn+2opt"


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_KM * math.asin(math.sqrt(a))


def distance_matrix(depot: Depot, stops: list[StopIn]) -> list[list[float]]:
    nodes = [(depot.lat, depot.lng)] + [(s.lat, s.lng) for s in stops]
    n = len(nodes)
    matrix = [[0.0] * n for _ in range(n)]
    for i in range(n):
        for j in range(i + 1, n):
            d = haversine_km(nodes[i][0], nodes[i][1], nodes[j][0], nodes[j][1])
            matrix[i][j] = d
            matrix[j][i] = d
    return matrix


def simulate(
    order: list[int],
    matrix: list[list[float]],
    stops: list[StopIn],
    vehicle: Vehicle,
    speed_kmh: float,
    max_late_min: int,
    objective: str,
) -> dict | None:
    """Walk the visit order. Returns totals, or None when the order is infeasible."""
    clock = float(vehicle.shiftStartMin)
    load = 0.0
    total_km = 0.0
    late_stops = 0
    late_minutes = 0.0
    rows: list[dict] = []
    prev = 0

    for seq, idx in enumerate(order, start=1):
        stop = stops[idx - 1]
        leg = matrix[prev][idx]
        travel = leg / max(speed_kmh, 1.0) * 60.0
        arrive = clock + travel
        late = max(0.0, arrive - stop.windowEndMin)
        if late > max_late_min:
            return None
        load += stop.weightKg
        if load > vehicle.capacityKg + 1e-9:
            return None
        wait = max(0.0, stop.windowStartMin - arrive)
        start = arrive + wait
        depart = start + stop.serviceMinutes
        if depart > vehicle.shiftEndMin:
            return None
        rows.append(
            {
                "id": stop.id,
                "seq": seq,
                "etaMin": int(round(start)),
                "kmFromPrev": round(leg, 2),
                "lateMin": int(round(late)),
                "waitMin": int(round(wait)),
            }
        )
        total_km += leg
        if late > 0:
            late_stops += 1
            late_minutes += late
        clock = depart
        prev = idx

    back = matrix[prev][0]
    total_km += back
    clock += back / max(speed_kmh, 1.0) * 60.0
    total_min = clock - vehicle.shiftStartMin

    if objective == "time":
        cost = total_min * 0.35 + late_minutes * 2.0
    else:
        cost = total_km + late_minutes * 0.6

    return {
        "rows": rows,
        "totalKm": total_km,
        "totalMin": total_min,
        "lateStops": late_stops,
        "lateMinutes": late_minutes,
        "loadKg": load,
        "cost": cost,
        "returnMin": clock,
    }


def construct(
    matrix: list[list[float]],
    stops: list[StopIn],
    vehicle: Vehicle,
    speed_kmh: float,
    max_late_min: int,
    objective: str,
) -> list[int]:
    """Nearest-neighbour construction that respects capacity, windows and shift end."""
    remaining = set(range(1, len(stops) + 1))
    order: list[int] = []
    clock = float(vehicle.shiftStartMin)
    load = 0.0
    prev = 0

    while remaining:
        best: tuple[float, int, float, float, float] | None = None
        for idx in remaining:
            stop = stops[idx - 1]
            if load + stop.weightKg > vehicle.capacityKg + 1e-9:
                continue
            leg = matrix[prev][idx]
            travel = leg / max(speed_kmh, 1.0) * 60.0
            arrive = clock + travel
            late = max(0.0, arrive - stop.windowEndMin)
            if late > max_late_min:
                continue
            wait = max(0.0, stop.windowStartMin - arrive)
            depart = arrive + wait + stop.serviceMinutes
            if depart > vehicle.shiftEndMin:
                continue
            score = travel if objective == "time" else leg
            score += late * 0.8
            if stop.priority == "express":
                score -= 0.8
            if best is None or score < best[0]:
                best = (score, idx, travel, late, wait)

        if best is None:
            break
        _, idx, travel, late, wait = best
        stop = stops[idx - 1]
        clock = clock + travel + wait + stop.serviceMinutes
        load += stop.weightKg
        order.append(idx)
        remaining.discard(idx)
        prev = idx

    return order


def two_opt(
    order: list[int],
    matrix: list[list[float]],
    stops: list[StopIn],
    vehicle: Vehicle,
    speed_kmh: float,
    max_late_min: int,
    objective: str,
    max_rounds: int = 80,
) -> tuple[list[int], dict]:
    best = list(order)
    best_stats = simulate(best, matrix, stops, vehicle, speed_kmh, max_late_min, objective)
    if best_stats is None:
        return best, {"rows": [], "totalKm": 0.0, "totalMin": 0.0, "lateStops": 0, "lateMinutes": 0.0, "loadKg": 0.0, "cost": math.inf}

    improved = True
    rounds = 0
    while improved and rounds < max_rounds:
        improved = False
        rounds += 1
        for i in range(len(best) - 1):
            for k in range(i + 1, len(best)):
                candidate = best[:i] + list(reversed(best[i : k + 1])) + best[k + 1 :]
                stats = simulate(candidate, matrix, stops, vehicle, speed_kmh, max_late_min, objective)
                if stats is None:
                    continue
                if stats["cost"] < best_stats["cost"] - 1e-9:
                    best, best_stats = candidate, stats
                    improved = True
                    break
            if improved:
                break
    return best, best_stats


@app.get("/")
def root() -> dict:
    return {
        "service": "raseef-solver",
        "version": VERSION,
        "endpoints": {"solve": "POST /solve", "health": "GET /health"},
        "solver": "nearest-neighbour construction + 2-opt local search",
    }


@app.get("/health")
def health() -> dict:
    return {
        "ok": True,
        "solver": "nn+2opt",
        "version": VERSION,
        "python": platform.python_version(),
        "uptimeSec": int(time.time() - STARTED_AT),
    }


@app.post("/solve", response_model=SolveResponse)
def solve(request: SolveRequest) -> SolveResponse:
    started = time.perf_counter()
    stops = request.stops
    if not stops:
        return SolveResponse(
            sequence=[],
            unassigned=[],
            metrics=Metrics(
                totalKm=0.0,
                totalMin=0,
                lateStops=0,
                lateMinutes=0,
                stops=0,
                loadKg=0.0,
                utilisationPct=0.0,
                solverMs=int((time.perf_counter() - started) * 1000),
            ),
            improvement=Improvement(constructionKm=0.0, optimisedKm=0.0, gainPct=0.0),
        )

    matrix = distance_matrix(request.depot, stops)
    construction = construct(
        matrix, stops, request.vehicle, request.speedKmh, request.maxLateMin, request.objective
    )
    construction_stats = simulate(
        construction, matrix, stops, request.vehicle, request.speedKmh, request.maxLateMin, request.objective
    )
    order, stats = two_opt(
        construction, matrix, stops, request.vehicle, request.speedKmh, request.maxLateMin, request.objective
    )

    planned = set(order)
    load = stats["loadKg"]
    unassigned: list[Unassigned] = []
    for idx, stop in enumerate(stops, start=1):
        if idx in planned:
            continue
        reason = "capacity" if load + stop.weightKg > request.vehicle.capacityKg else "window"
        unassigned.append(Unassigned(id=stop.id, reason=reason))

    construction_km = construction_stats["totalKm"] if construction_stats else 0.0
    optimised_km = stats["totalKm"]
    gain = 0.0
    if construction_km > 0:
        gain = (construction_km - optimised_km) / construction_km * 100.0

    capacity = request.vehicle.capacityKg or 1.0
    return SolveResponse(
        sequence=[SequenceStop(**row) for row in stats["rows"]],
        unassigned=unassigned,
        metrics=Metrics(
            totalKm=round(optimised_km, 2),
            totalMin=int(round(stats["totalMin"])),
            lateStops=int(stats["lateStops"]),
            lateMinutes=int(round(stats["lateMinutes"])),
            stops=len(order),
            loadKg=round(load, 2),
            utilisationPct=round(min(100.0, load / capacity * 100.0), 1),
            solverMs=max(1, int((time.perf_counter() - started) * 1000)),
        ),
        improvement=Improvement(
            constructionKm=round(construction_km, 2),
            optimisedKm=round(optimised_km, 2),
            gainPct=round(gain, 1),
        ),
    )
