"""Compile immutable, attributed local research tables for GeoMap."""

import argparse
from collections import defaultdict, Counter
import csv
from datetime import date
from decimal import Decimal
import gzip
from hashlib import sha256
import re
from math import cos, radians
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb
from shapely import Point, STRtree, box
from shapely.geometry import shape

from check_relations import SOURCES as RELATION_SOURCES
from infrastructure import arrivals, infrastructure
from market import market, market_vectors
from sources import CACHE, LOCK, PUBLIC, atomic, code, digest, encode, features, source
from verify import (
    check_edition,
    source_checks,
    MONTHLY,
    ENLARGEMENTS,
    ASSEMBLY,
    ENTRIES,
    CORRIDORS,
)

SINES = "WRI1023227"
POWER = "public/data/raw/energy/global_power_plant_database.csv"
NETWORKS = "public/data/processed/networks.json"
PORTS = "public/data/raw/ports/natural-earth-ports.geojson"
REGIONS = {
    "Asia": "Asia",
    "Africa": "África",
    "Europe": "Europa",
    "Oceania": "Oceanía",
    "South America": "Sudamérica",
    "North America": "Norteamérica",
    "Antarctica": "Antártida",
    "Seven seas (open ocean)": "Otros",
}
EU = set(
    "AT BE BG CY CZ DE DK EE EL ES FI FR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split()
)
# Limit to the three matches where we checked shared source IDs and units by hand.
MATCHES = {SINES, "WRI1023234", "WRI1006410"}
DETAIL_SHARDS = 32


def rows(name):
    with source(name).open(encoding="utf-8-sig", newline="") as src:
        yield from csv.DictReader(src)


def countries():
    data = {}
    geometries, codes = [], []
    for item in features("countries.geojson"):
        p = item["properties"]
        geom = shape(item["geometry"])
        iso = code(p)
        bounds = (
            max(geom.geoms, key=lambda g: g.area).bounds
            if geom.geom_type == "MultiPolygon"
            else geom.bounds
        )
        data[iso] = {
            "name": p["NAME_ES"],
            "iso2": p["ISO_A2_EH"],
            "region": REGIONS[p["CONTINENT"]],
            "lon": p["LABEL_X"],
            "lat": p["LABEL_Y"],
            "rank": p["LABELRANK"],
            "bounds": [round(x, 4) for x in bounds],
        }
        geometries.append(geom)
        codes.append(iso)
    data["GUF"] = dict(
        name="Guayana Francesa",
        iso2="GF",
        region="Sudamérica",
        rank=6,
        lon=-53.1,
        lat=3.9,
        bounds=[-54.7, 2.1, -51.6, 5.9],
    )
    return data, geometries, codes


def ports(geometries, codes):
    editorial = {int(r["ne_id"]): r for r in rows("fixtures/ports.csv")}
    tree = STRtree(geometries)
    result = []
    for item in features(PORTS):
        p = item["properties"]
        key, name = p["ne_id"], p["name"]
        x, y = item["geometry"]["coordinates"]
        point = Point(x, y)
        # Unique containment or a single plausible coastline within ~5 km.
        # This is intentionally conservative, especially at maritime borders.
        dx = 0.045 / max(0.1, cos(radians(y)))
        window = box(x - dx, y - 0.045, x + dx, y + 0.045)
        near = set(codes[i] for i in tree.query(window, predicate="intersects"))
        exact = set(codes[i] for i in tree.query(point, predicate="intersects"))
        country, method, evidence = "", "pending", ""
        if key in editorial:
            row = editorial.pop(key)
            country, name, evidence = row["iso3"], row["name"], row["evidence"]
            if country not in near:
                raise ValueError(f"Puerto fuera de la zona revisada: {name}")
            method = "reviewed"
        elif len(near) == 1:
            country = next(iter(near))
            method = "inside" if exact else "coast"
        result.append([f"NE_{key}", name, country, x, y, method, evidence, p["name"]])
    assert not editorial and len(result) == len(set(r[0] for r in result)) == 1081
    return result


def places():
    result = []
    for f in features("populated_places.geojson"):
        p = f["properties"]
        x, y = f["geometry"]["coordinates"]
        result.append(
            [
                f"NEPLACE_{p['NE_ID']}",
                p["NAME_ES"] or p["NAME"],
                code(p),
                round(x, 5),
                round(y, 5),
                p["SCALERANK"],
                p["NAME"],
            ]
        )
    return result


def networks():
    records = features(NETWORKS)
    lines = [f for f in records if f["geometry"]["type"] == "LineString"]
    terminals = [
        f["properties"]["networkId"]
        for f in records
        if f["geometry"]["type"] == "Point"
    ]
    assert len(lines) == 56 and Counter(terminals) == {
        f["properties"]["id"]: 2 for f in lines
    }
    # Positions and names only. The legacy script is not a source of observed flows.
    return [
        [
            f["properties"]["id"],
            f["properties"]["name"],
            f["properties"]["networkType"],
            f["geometry"]["coordinates"],
        ]
        for f in lines
    ]


def plants(out):
    db = duckdb.connect()
    db.read_csv(str(source(POWER)), all_varchar=True).create_view("raw")
    # Keep the weighted commissioning year in the underlying table, and bucket it
    # consistently with the original inventory in the interface.
    db.execute("""
        CREATE TABLE plants AS SELECT *, CAST(capacity_mw AS DOUBLE) AS mw,
        CAST(latitude AS DOUBLE) AS lat, CAST(longitude AS DOUBLE) AS lon,
        FLOOR(CAST(commissioning_year AS DOUBLE))::INT AS start_year
        FROM raw ORDER BY gppd_idnr
    """)
    assert db.sql("""SELECT count(*), count(distinct gppd_idnr), max(mw),
        count(*) FILTER (start_year=2019), count(*) FILTER (start_year IS NULL),
        count(*) FILTER (lat NOT BETWEEN -90 AND 90 OR lon NOT BETWEEN -180 AND 180 OR mw <= 0)
        FROM plants""").fetchone() == (34936, 34936, 22500, 585, 17489, 0)
    # Private analytical cache. Source URLs and unpublished columns stay outside the app.
    db.table("plants").to_parquet(str(CACHE / "energy.parquet"), compression="zstd")
    basic = db.sql("""SELECT gppd_idnr, name, country, lon, lat, primary_fuel, mw, start_year
                      FROM plants ORDER BY gppd_idnr""").fetchall()
    details = [{} for _ in range(DETAIL_SHARDS)]
    fields = [f"generation_gwh_{y}" for y in range(2013, 2020)]
    fields += [f"estimated_generation_gwh_{y}" for y in range(2013, 2018)]
    values = ", ".join(f"CAST({field} AS DOUBLE)" for field in fields)
    result = db.sql(f"""SELECT gppd_idnr, owner, source, year_of_capacity_data, generation_data_source,
                    commissioning_year, {values} FROM plants ORDER BY gppd_idnr""")
    for pos, (key, owner, provider, year, origin, exact, *gwh) in enumerate(
        result.fetchall()
    ):
        details[pos % DETAIL_SHARDS][key] = [
            owner,
            provider,
            year,
            origin,
            exact,
            gwh[:7],
            gwh[7:],
        ]
    for i, shard in enumerate(details):
        write(out, f"power-{i}", shard)
    db.close()
    return basic


def crosswalk(basic):
    identities = {item[0]: item for item in basic if item[0] in MATCHES}
    links = {}
    for r in rows("plants-pinned.csv"):
        if r["Country"] not in ("Portugal", "Spain"):
            continue
        for key in MATCHES.intersection(re.findall(r"WRI\d+", r["projectID"])):
            assert f"'GPD': {{'{key}'}}" in r["projectID"]
            assert (
                key not in links and abs(float(r["Capacity"]) - identities[key][6]) < 1
            )
            links[key] = {
                "row": int(r["id"]),
                "start": int(float(r["DateIn"])),
                "end": int(float(r["DateOut"])) if r["DateOut"] else None,
            }
    assert links.keys() == MATCHES and links[SINES] == {
        "row": 1650,
        "start": 1985,
        "end": 2021,
    }
    return links


def statistical_codes(catalogue):
    iso = {p["iso2"]: k for k, p in catalogue.items() if p["iso2"] != "-99"}
    # Resolve repeated Natural Earth codes to statistical countries, not offshore units.
    iso.update(
        UK="GBR",
        EL="GRC",
        EU27_2020="EU27",
        TOTAL="TOTAL",
        FR="FRA",
        AU="AUS",
        KZ="KAZ",
        BR="BRA",
    )
    return iso


def monthly_gas(catalogue):
    # G3000 includes G3200. Retain the source pair, never sum the two
    # products. A third integer preserves provisional flags per product.
    iso = statistical_codes(catalogue)
    reports = defaultdict(dict)
    codes = {}
    seen = set()
    for r in rows(MONTHLY):
        partner, reporter = r["partner"], r["reporter"]
        year, month = map(int, r["month"].split("-"))
        pos = (year - 2019) * 12 + month - 1
        product = ["G3000", "G3200"].index(r["product"])
        key = reporter, partner, pos, product
        if key in seen or not (1 <= month <= 12 and 0 <= pos < 84):
            raise ValueError(f"Mes duplicado o fuera de rango: {key}")
        seen.add(key)
        amount = Decimal(r["volume_mcm"]) * 1000
        if r["status"] not in ("p", "") or amount < 0 or int(amount) != amount:
            raise ValueError(f"Revisar el valor o el estado mensual: {key}")
        target = iso[reporter]
        origin = iso.get(partner, partner)
        if origin not in reports[target]:
            reports[target][origin] = [[None, None, 0] for _ in range(84)]
        codes[target] = reporter
        codes[origin] = partner
        row = reports[target][origin][pos]
        if row[product] is not None:
            raise ValueError(f"Conflicto de códigos en {target} y {origin}")
        row[product] = int(amount)
        if r["status"] == "p":
            row[2] |= 1 << product
    assert len(seen) == 137061
    # No absent row becomes zero. Publish the entire time line when a
    # reporter has a positive observation for at least one product.
    series = {
        k: {
            p: months
            for p, months in sorted(pairs.items())
            if p == "TOTAL" or any(row[0] or row[1] for row in months)
        }
        for k, pairs in sorted(reports.items())
    }
    available = set(series).union(*series.values())
    return {"series": series, "codes": {k: codes[k] for k in sorted(available)}}


def historic_union(reports, zeros):
    """Use the December roster for the whole year. Never prorate annual reports."""
    periods = {}
    for item in rows(ENLARGEMENTS):
        key = item["country"]
        assert key not in periods
        periods[key] = (
            date.fromisoformat(item["joined"]),
            date.fromisoformat(item["exit"]) if item["exit"] else date.max,
        )
    assert set(periods) == set(reports) - {"EU27"}
    timeline = {}
    membership = {}
    complete_zeroes = {}
    for number in range(1990, 2025):
        cut = date(number, 12, 31)
        year = str(number)
        members = sorted(k for k, (start, end) in periods.items() if start <= cut < end)
        membership[year] = members
        rows_for_year = [reports[k][year] for k in members]
        # Include a partner only if the underlying reports provide the cells.
        # NSP is a residual category. Check reconciliation for each reporter.
        totals = Counter()
        for cohort in rows_for_year:
            assert abs(sum(cohort.values()) - 2 * cohort["TOTAL"]) <= 1
            totals.update(cohort)
        assert all(
            key == "NSP"
            or all(key in reports[k][year] or key in zeros[k][year] for k in members)
            for key in totals
        ), (year, "Desglose de socios incompleto")
        timeline[year] = dict(sorted(totals.items()))
        complete_zeroes[year] = set.intersection(*(zeros[k][year] for k in members))
    active = set().union(*(row.keys() for row in timeline.values()))
    for year, row in timeline.items():
        for key in sorted(complete_zeroes[year] & active):
            row[key] = 0
    return timeline, membership


def gas(catalogue, baseline=False, historical=False):
    # Fixed EU membership. Store the source values in thousand m³ to retain every
    # published decimal during subtraction.
    iso = statistical_codes(catalogue)
    data = defaultdict(lambda: defaultdict(dict))
    source_codes = {}
    zeros = defaultdict(lambda: defaultdict(set))
    breaks = defaultdict(lambda: defaultdict(list))
    active = defaultdict(set)
    seen = set()
    selected = EU | {"EU27_2020"} | ({"UK"} if historical else set())
    for r in rows("nrg_ti_gas.csv"):
        origin, partner, year = r["geo"], r["partner"], r["TIME_PERIOD"]
        if origin not in selected:
            continue
        key = origin, partner, year
        if key in seen:
            raise ValueError(f"Observación repetida de Eurostat: {key}")
        seen.add(key)
        if r["OBS_FLAG"] not in ("", "b"):
            raise ValueError(f"Estado de Eurostat pendiente de revisión: {key}")
        if r["CONF_STATUS"] or not r["OBS_VALUE"]:
            continue
        assert (r["freq"], r["siec"], r["unit"]) == ("A", "G3000", "MIO_M3")
        n = Decimal(r["OBS_VALUE"]) * 1000
        assert n >= 0 and n == int(n)
        o, p = iso[origin], iso.get(partner, partner)
        if r["OBS_FLAG"] == "b":
            breaks[o][year].append(p)
        if partner != "TOTAL" and not n:
            zeros[o][year].add(p)
            continue
        if partner != "TOTAL":
            active[o].add(p)
        assert p not in data[o][year]
        source_codes[o], source_codes[p] = origin, partner
        data[o][year][p] = int(n)
    members = sorted(iso[c] for c in EU)
    assert set(members) == set(
        "AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE".split()
    )
    for o, timeline in data.items():
        for year, values in timeline.items():
            total = values["TOTAL"]
            assert abs(sum(values.values()) - 2 * total) <= 1, (o, year)
    assert data["ESP"]["2023"]["DZA"] == 10340177
    assert data["ESP"]["2023"]["TOTAL"] == 35261253
    result = {"series": data, "members": members, "codes": source_codes}
    if historical:
        union_series, membership = historic_union(data, zeros)
        result["membership"] = membership
    if not baseline:
        # Keep published zeroes for every partner ever observed with this
        # reporter. Absence of a key always means missing or outside this scope.
        for o, timeline in data.items():
            for year, values in timeline.items():
                for p in sorted(active[o] & zeros[o][year]):
                    if p in values:
                        raise ValueError(
                            f"Conflicto de códigos geográficos: {o}, {year}, {p}"
                        )
                    values[p] = 0
        result["breaks"] = breaks
    if historical:
        result["uk"] = data.pop("GBR")
        data["EUH"] = union_series
        source_codes["EUH"] = "GeoMap-UE"
    return result


def minerals():
    result = defaultdict(dict)
    for r in rows("fixtures/minerals.csv"):
        metal = r["commodity"]
        fields = ["mine_2024", "mine_2025", "refinery_2024", "refinery_2025"]
        obs = [int(r[k]) if r[k] != "" else None for k in fields]
        assert (metal == "copper") == (obs[2] is not None and obs[3] is not None)
        assert r["country"] not in result[metal]
        result[metal][r["country"]] = obs
    for metal, table in result.items():
        for j, value in enumerate(table["WORLD"]):
            if value is not None:
                total = sum(v[j] for key, v in table.items() if key != "WORLD")
                assert abs(total / value - 1) < 0.035, (metal, value, total)
    return result


def write(out, name, data):
    (out / f"{name}.bin").write_bytes(
        gzip.compress(encode(data), compresslevel=8, mtime=0)
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    history = parser.add_mutually_exclusive_group()
    history.add_argument(
        "--entries",
        action="store_true",
        help="Reconstruir la séptima edición con entradas ibéricas",
    )
    history.add_argument(
        "--assembly",
        action="store_true",
        help="Reconstruir la sexta edición con el historial de votación",
    )
    history.add_argument(
        "--relations",
        action="store_true",
        help="Reconstruir la quinta edición sin las estadísticas de voto",
    )
    history.add_argument(
        "--historical",
        action="store_true",
        help="Reconstruir la cuarta edición con la serie histórica europea",
    )
    history.add_argument(
        "--monthly",
        action="store_true",
        help="Reconstruir la tercera edición sin el bloque histórico",
    )
    history.add_argument(
        "--annual",
        action="store_true",
        help="Reconstruir la segunda edición, solo anual",
    )
    history.add_argument(
        "--baseline",
        action="store_true",
        help="Reconstruir la primera edición sin cambiar el puntero activo",
    )
    args = parser.parse_args()
    source_checks()
    directory = PUBLIC / "editions"
    directory.mkdir(exist_ok=True, parents=True)
    CACHE.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=CACHE) as temp:
        out = Path(temp)
        catalogue, shapes, keys = countries()
        harbours = ports(shapes, keys)
        base = plants(out)
        assert all(r[2] in catalogue for r in base)
        write(
            out,
            "catalogue",
            dict(
                countries=catalogue,
                plants=base,
                ports=harbours,
                networks=networks(),
                links=crosswalk(base),
                shards=DETAIL_SHARDS,
            ),
        )
        write(out, "places", places())
        historical = not (args.baseline or args.annual or args.monthly)
        gas_report = gas(catalogue, args.baseline, historical)
        write(out, "gas", gas_report)
        write(out, "minerals", minerals())
        monthly = not (args.baseline or args.annual)
        if monthly:
            write(out, "monthly", monthly_gas(catalogue))
        relations = historical and not args.historical
        assembly = relations and not args.relations
        entries = assembly and not args.assembly
        corridors = entries and not args.entries
        if corridors:
            (out / "corridors.bin").write_bytes(source(CORRIDORS).read_bytes())
        if entries:
            (out / "entries.bin").write_bytes(source(ENTRIES).read_bytes())
        if assembly:
            (out / "assembly.bin").write_bytes(source(ASSEMBLY).read_bytes())
        if relations:
            products, tables = market()
            areas = sorted(
                {
                    c
                    for years in tables.values()
                    for series in years.values()
                    for e, i, _ in series
                    for c in (e, i)
                }
            )
            write(out, "market", dict(products=products, areas=areas))
            if corridors:
                vectors = market_vectors(tables, areas, set(gas_report["members"]))
                for area, data in vectors.items():
                    write(out, "matrix-" + area, data)
            for key, years in tables.items():
                write(out, "trade-" + key, years)
            (out / "grid.bin").write_bytes(
                source("fixtures/electricity.json.gz").read_bytes()
            )
            capital, paths = infrastructure()
            write(out, "capital", capital)
            write(out, "paths", paths)
            write(out, "voyages", arrivals(capital["assets"]))
        files = {f.stem.split(".")[0]: digest(f) for f in sorted(out.glob("*.bin"))}
        manifest = {
            "schema": 1,
            "files": files,
            "sources": {
                name: LOCK[name]
                for name in (
                    POWER,
                    PORTS,
                    "plants-pinned.csv",
                    NETWORKS,
                    "countries.geojson",
                    "populated_places.geojson",
                    "fixtures/ports.csv",
                    "nrg_ti_gas.csv",
                    "fixtures/minerals.csv",
                    *sorted(n for n in LOCK if n.endswith(".pdf")),
                )
            },
        }
        if monthly:
            manifest["sources"][MONTHLY] = LOCK[MONTHLY]
        if historical:
            manifest["sources"][ENLARGEMENTS] = LOCK[ENLARGEMENTS]
        if relations:
            for name in sorted(RELATION_SOURCES):
                manifest["sources"][name] = LOCK[name]
        if assembly:
            manifest["sources"][ASSEMBLY] = LOCK[ASSEMBLY]
        if entries:
            manifest["sources"][ENTRIES] = LOCK[ENTRIES]
        if corridors:
            manifest["sources"][CORRIDORS] = LOCK[CORRIDORS]
        revision = sha256(encode(manifest)).hexdigest()[:12]
        manifest["revision"] = revision
        (out / "manifest.json").write_bytes(encode(manifest))
        check_edition(out, revision)
        # The pointer changes last. Previously published directories remain intact.
        for f in sorted(out.glob("*.bin")):
            dest = directory / revision / f.name
            if dest.exists() and digest(dest) != digest(f):
                raise ValueError(
                    f"No se puede cambiar una edición ya creada: {revision}"
                )
            atomic(dest, f.read_bytes())
        atomic(directory / revision / "manifest.json", encode(manifest))
        if corridors:
            atomic(directory / "current.json", encode(manifest))
        print(
            f"GeoMap · {revision} · {len(base):,} centrales, {len(harbours):,} puertos",
            Counter(r[5] for r in harbours),
        )


if __name__ == "__main__":
    main()
