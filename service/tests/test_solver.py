"""Solver tests. Run with: python -m pytest tests -q  (from the service root)."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest

MODULE_PATH = Path(__file__).resolve().parents[1] / "api" / "index.py"
spec = importlib.util.spec_from_file_location("raseef_solver", MODULE_PATH)
solver = importlib.util.module_from_spec(spec)
assert spec.loader is not None
sys.modules["raseef_solver"] = solver  # pydantic resolves string annotations through sys.modules
spec.loader.exec_module(solver)


def stop(idx: int, lat: float, lng: float, weight: float = 3.0, start: int = 540, end: int = 720) -> solver.StopIn:
    return solver.StopIn(
        id=f"ord-{idx}",
        lat=lat,
        lng=lng,
        windowStartMin=start,
        windowEndMin=end,
        serviceMinutes=5,
        weightKg=weight,
        priority="standard",
    )


def request(stops, capacity=40.0):
    return solver.SolveRequest(
        depot=solver.Depot(lat=30.0626, lng=31.2197, openMin=480),
        vehicle=solver.Vehicle(capacityKg=capacity, shiftStartMin=480, shiftEndMin=1200),
        speedKmh=22,
        objective="distance",
        stops=stops,
    )


def test_sequence_covers_every_feasible_stop():
    stops = [stop(i, 30.06 + i * 0.004, 31.22 + i * 0.005) for i in range(1, 6)]
    response = solver.solve(request(stops))
    ids = {s.id for s in response.sequence}
    assert ids | {u.id for u in response.unassigned} == {s.id for s in stops}
    assert response.metrics.stops == len(response.sequence)


def test_etas_are_monotonic_and_start_after_shift_open():
    stops = [stop(i, 30.06 + i * 0.006, 31.22 - i * 0.004) for i in range(1, 7)]
    response = solver.solve(request(stops))
    etas = [s.etaMin for s in response.sequence]
    assert etas == sorted(etas)
    assert etas[0] >= 480


def test_capacity_forces_unassigned_stops():
    stops = [stop(i, 30.06 + i * 0.004, 31.22 + i * 0.004, weight=12.0) for i in range(1, 5)]
    response = solver.solve(request(stops, capacity=20.0))
    assert response.metrics.loadKg <= 20.0
    assert any(u.reason == "capacity" for u in response.unassigned)


def test_two_opt_never_worse_than_construction():
    stops = [stop(i, 30.05 + (i % 3) * 0.02, 31.21 + (i % 4) * 0.03) for i in range(1, 9)]
    response = solver.solve(request(stops))
    assert response.improvement.optimisedKm <= response.improvement.constructionKm + 1e-6
    assert response.improvement.gainPct >= 0.0


def test_window_pressure_reports_late_stops_or_drops_them():
    stops = [stop(i, 30.06 + i * 0.01, 31.22 + i * 0.01, start=540, end=560) for i in range(1, 6)]
    response = solver.solve(request(stops))
    assert response.metrics.lateStops > 0 or response.unassigned
