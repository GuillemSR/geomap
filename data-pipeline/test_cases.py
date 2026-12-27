"""Reproduce the four exported, annual 90-day balances outside the web client.

The cases exercise real source aggregates and the analyst's public inputs.
This is a numerical cross-check, not a validation of contractual capacity.
"""

from calendar import monthrange
import csv
import gzip
from itertools import permutations
import json
from math import fsum
from pathlib import Path
from statistics import median, mean
from unittest import TestCase

ROOT = Path(__file__).resolve().parents[1]
GUIDE = ROOT / "docs" / "geomap-v4"
FLOW = json.loads(gzip.decompress((ROOT / "fixtures/corridors.json.gz").read_bytes()))
POINTS = FLOW["points"]


def case(name, n):
    book = json.loads((GUIDE / f"{name}.json").read_bytes())
    return book["entries"][n - 1]


def calculate(query):
    """Annual reference for these examples, using only complete point-years."""
    year, key = query["flowYear"], query["point"]
    country = POINTS[key]["country"]
    offset = 12 * (year - 2021)
    months = range(offset, offset + 12)
    days = [monthrange(year, month)[1] for month in range(1, 13)]
    annual = sum(days)
    routes = {}
    for code, station in POINTS.items():
        if station["country"] != country or code in query["restricted"]:
            continue
        readings = [station["entry"][i] for i in months]
        if [r[1] for r in readings] == days:
            routes[code] = [r[0] for r in readings]

    gas = fsum(routes.pop(key))
    lost = gas * query["loss"] / (100 * annual)
    # Work with monthly increments against each point's own daily mean.
    change = {}
    for code, values in routes.items():
        base = fsum(values) / annual
        change[code] = [v / d - base for v, d in zip(values, days, strict=True)]
    terminal = {p for p in routes if POINTS[p]["neighbor"] == "LNG"}
    joint = [fsum(delta[j] for delta in change.values()) for j in range(12)]
    other = [fsum(change[p][j] for p in set(routes) - terminal) for j in range(12)]
    margin = max(0, *joint)
    limit = margin * query["reroute"] / 100
    if query["lngAccess"] is not None:
        # In these two Spanish cases TVB covers the twelve months of 2025.
        if (country, year) != ("ESP", 2025):
            raise ValueError("El ejemplo del TVB exige la referencia española de 2025")
        room = sum(v[4] for v in FLOW["regas"][:12])
        budget = room / annual * query["lngAccess"] / 100
        mixed = [min(whole, pipe + budget) for whole, pipe in zip(joint, other, strict=True)]
        limit = min(limit, max(0, *mixed))
    if query["firmLimit"] is not None:
        limit = min(limit, query["firmLimit"])

    stocks = [FLOW["storage"][country][i] for i in months]
    stock = median(v[0] for v in stocks)
    daily = fsum(v[1] * v[3] for v in stocks) / annual
    rate = max(0, max(v[2] for v in stocks) - daily)
    left = stock * query["stock"] / 100
    use = fsum(FLOW["demand"][country][i] for i in months) / annual
    saved = min(query["demand"], use, lost)
    result = []
    for i in range(1, query["duration"] + 1):
        replacement = min(lost - saved, limit * min(i / max(query["ramp"], 1), 1))
        draw = min(rate, left, lost - saved - replacement)
        left -= draw
        result.append(
            {
                "interrumpido_gwh": lost,
                "ahorro_gwh": saved,
                "sustitucion_gwh": replacement,
                "extraccion_gwh": draw,
                "reserva_asignada_restante_gwh": left,
                "sin_cubrir_gwh": max(0, lost - saved - replacement - draw),
                "gwh_periodo": gas,
                "margen_gwh_dia": margin,
                "limite_final_gwh_dia": limit,
                "consumo_referencia_horizonte_gwh": use * query["duration"],
            }
        )
    return result, set(routes)


def total(query):
    values, _ = calculate(query)
    return fsum(r["sin_cubrir_gwh"] for r in values)


class Balances(TestCase):
    def compare(self, name, n, filename, expected):
        item = case(name, n)
        query = item["scene"]["relations"]
        self.assertTrue(query["simulation"])
        self.assertEqual(query["flowMonth"], 0)
        self.assertEqual(query["direction"], "entry")
        values, routes = calculate(query)
        with (GUIDE / "balances" / filename).open(encoding="utf-8-sig", newline="") as src:
            rows = list(csv.DictReader(src))
        self.assertEqual(len(rows), 90)
        self.assertEqual(round(total(query), 2), expected)
        for day, (row, projected) in enumerate(zip(rows, values, strict=True), 1):
            self.assertEqual(int(row["dia"]), day)
            self.assertEqual(int(row["semana"]), (day - 1) // 7 + 1)
            self.assertEqual(row["edicion"], item["revision"])
            self.assertEqual(row["punto"], query["point"])
            self.assertEqual(row["unidad"], "GWh")
            self.assertEqual(set(row["puntos_incluidos"].split("|")), routes)
            for column, value in projected.items():
                self.assertAlmostEqual(float(row[column]), value, delta=1e-7, msg=column)
        for percent in (0, 100):
            column = f"sin_cubrir_dia_con_sustitucion_{percent}_gwh"
            alternate, _ = calculate(dict(query, reroute=percent))
            for row, projected in zip(rows, alternate, strict=True):
                self.assertAlmostEqual(
                    float(row[column]), projected["sin_cubrir_gwh"], delta=1e-7, msg=column
                )

    def test_mazara_csv(self):
        self.compare("mediterraneo", 6, "mazara-a.csv", 46642.40)
        self.compare("mediterraneo", 7, "mazara-b.csv", 38086.22)

    def test_almeria_csv(self):
        self.compare("almeria", 5, "almeria-a.csv", 23093.19)
        self.compare("almeria", 6, "almeria-b.csv", 25460.32)

    def test_average_over_all_six_change_orders(self):
        a, b = [case("mediterraneo", i)["scene"]["relations"] for i in (6, 7)]
        parts = {k: [] for k in a if a[k] != b[k]}
        for order in permutations(parts):
            current = a.copy()
            for key in order:
                before = total(current)
                current[key] = b[key]
                parts[key].append(total(current) - before)
        self.assertEqual(
            {k: round(mean(p), 2) for k, p in parts.items()},
            {"demand": -4500, "ramp": -127.60, "reroute": -3928.59},
        )
        self.assertAlmostEqual(sum(mean(p) for p in parts.values()), total(b) - total(a))

