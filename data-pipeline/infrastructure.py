"""Reconcile by source identity. Keep imputation, revision dates and gaps visible."""

from collections import defaultdict
from datetime import date
import math
import re
from urllib.parse import urlparse

import duckdb
from openpyxl import load_workbook
from shapely.geometry import shape

from sources import CACHE, code, features, source

UNKNOWN = {"unknown", "unknown entity", "-", "--", "n/a", "nan", "none"}


def text(value):
    if value is not None:
        clean = " ".join(str(value).split())
        if clean and clean.lower() not in UNKNOWN:
            return clean


def numeric(value):
    if isinstance(value, str) and re.fullmatch(
        r"[0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?", value.strip()
    ):
        value = value.replace(",", "")
    try:
        n = float(value)
        if math.isfinite(n):
            return round(n, 6)
    except (ValueError, TypeError):
        return None


def day(value):
    try:
        return date.fromisoformat(str(value)[:10]).isoformat()
    except ValueError:
        # Keep malformed source dates out of the timeline.
        return None


def column_names():
    book = {}
    for item in features("countries.geojson"):
        p = item["properties"]
        for col in ("NAME_EN", "ADMIN", "NAME", "NAME_LONG", "BRK_NAME"):
            book[p[col]] = code(p)
    # Two distinct typographical errors in the GEM country list.
    return {
        **book,
        "Guadeloupe": "GLP",
        "Martinique": "MTQ",
        "Joint Petroleum Development Area": "JPDA",
        "Türkiye": "TUR",
        "Kazkahstan": "KAZ",
        "Kazkakhstan": "KAZ",
    }


def identifiers(raw, book):
    if not raw:
        return []
    return list(dict.fromkeys(book[k.strip()] for k in raw.split(",") if k.strip()))


def sheet(book, title):
    rows = book[title].iter_rows(values_only=True)
    keys = next(rows)
    for i, row in enumerate(rows, start=2):
        yield i, dict(zip(keys, row, strict=True))


def read_book(name):
    return load_workbook(source(f"gem-{name}.xlsx"), read_only=True, data_only=True)


def wiki(url):
    if not url or urlparse(url).hostname not in ("www.gem.wiki", "gem.wiki"):
        return None
    return "https://www.gem.wiki" + urlparse(url).path


def coordinate(lon, lat):
    x, y = numeric(lon), numeric(lat)
    if x is not None and y is not None and abs(x) <= 180 and abs(y) <= 85 and (x or y):
        return [x, y]


def literal_owners(r, entities, line):
    # GGIT's parallel strings sometimes have different orders. Keep the printed
    # name and stake together; attach GEOT only for a unique ID + name + % match.
    ids = {}
    for raw in (r["Owner GEM Entity ID"] or "").split(";"):
        key, share = parse_stake(raw)
        if key in entities:
            ids.setdefault((entities[key][0], share), set()).add(key)
    result = []
    for j, raw in enumerate((r["Owner"] or "").split(";")):
        name, share = parse_stake(raw)
        if not name:
            continue
        follows = ids.get((name, share), set())
        target = next(iter(follows)) if len(follows) == 1 else None
        result.append([f"L{line}-{j}", target, share, False, name, None])
    return result


def parse_stake(raw):
    match = re.search(r"\s*\[\s*([0-9.]+)\s*%\s*\]\s*$", raw)
    if match:
        share = numeric(match[1])
        if share is not None and 0 <= share <= 100:
            return text(raw[: match.start()]), share
    return text(raw), None


def owners():
    doc = read_book("stakes")
    entities = {}
    for _, r in sheet(doc, "All Entities"):
        key = r["Entity ID"]
        entities[key] = [
            text(r["Full Name"]) or text(r["Name"]) or "Sin identificar",
            text(r["Entity Type"]),
            text(r["Registration Country"]),
            text(r["Headquarters Country"]),
        ]
    edges = defaultdict(list)
    for title in ("Asset Ownership", "Entity Ownership"):
        direct = title == "Asset Ownership"
        for i, r in sheet(doc, title):
            if direct and not str(r["Asset Type"]).endswith("Pipeline"):
                continue
            origin = r["Asset ID" if direct else "Subject Entity ID"]
            target = r["Immediate Owner Entity ID" if direct else "Interested Party ID"]
            stake = r["% Share of Ownership"]
            flag = r["Share Imputed?"]
            assert (
                target in entities
                and 0 <= stake <= 100
                and flag in ("imputed value", "known value, not imputed")
            )
            # External citations are inert text, never HTML or executable links.
            cite = text(r.get("Data Source URL"))
            edges[origin].append(
                [
                    ("D" if direct else "E") + str(i),
                    target,
                    stake,
                    flag == "imputed value",
                    None,
                    cite,
                ]
            )
    doc.close()
    return entities, edges


def assets(entities, edges):
    names = column_names()
    result = {}
    for kind in ("gas", "oil", "terminals"):
        doc = read_book(kind)
        terminal = kind == "terminals"
        for index, r in sheet(doc, "LNG Terminals" if terminal else "Pipelines"):
            key = r["UnitID" if terminal else "ProjectID"]
            assert key not in result
            name = text(r["TerminalName" if terminal else "PipelineName"])
            caption = text(r["UnitName" if terminal else "SegmentName"])
            countries = identifiers(
                r[
                    "Country/Area"
                    if terminal
                    else ("Countries" if kind == "oil" else "CountriesOrAreas")
                ],
                names,
            )
            if terminal:
                edges[key] = literal_owners(r, entities, index)
            unit = "Mtpa" if terminal else text(r["CapacityUnits"])
            capacity = (
                numeric(r["CapacityinMtpa" if terminal else "Capacity"])
                if unit
                else None
            )
            coord = coordinate(r.get("Longitude"), r.get("Latitude"))
            result[key] = dict(
                kind="lng" if terminal else kind,
                row=index,
                name=name or key,
                segment=caption,
                countries=countries,
                project=r.get("ProjectID"),
                status=text(r["Status"]),
                checked=day(r["LastUpdated"]),
                wiki=wiki(r["Wiki"]),
                capacity=capacity,
                unit=unit if capacity is not None else None,
                accuracy=text(r.get("Accuracy" if terminal else "RouteAccuracy")),
                coord=coord,
                length=numeric(r.get("LengthMergedKm")),
                operator=text(r.get("Operator")),
                role=text(r.get("FacilityType")),
                start=text(r.get("StartLocation")),
                end=text(r.get("EndLocation")),
                owner=text(r.get("Owner")),
                fuel=text(r.get("Fuel")),
            )
        doc.close()
    return result


def geometry(items):
    paths = {}
    for f in features("global-pipelines.geojson"):
        props = f["properties"]
        key = props["pipeline_id"]
        obj = items.get(key)
        if (
            not obj
            or obj["name"] != text(props["name"])
            or obj["accuracy"] == "no route"
        ):
            continue
        line = shape(f["geometry"])
        if line.is_empty or not line.is_valid:
            continue
        lines = line.geoms if line.geom_type == "MultiLineString" else [line]
        groups = []
        for part in lines:
            points = []
            for x, y, *_ in part.simplify(0.001).coords:
                p = [round(x, 5), round(y, 5)]
                if not points or p != points[-1]:
                    points.append(p)
            if len(points) > 1 and all(
                -180 <= x <= 180 and -85 <= y <= 85 for x, y in points
            ):
                groups.append(points)
        if groups:
            assert key not in paths
            paths[key] = groups
    return paths


def infrastructure():
    entities, edges = owners()
    items = assets(entities, edges)
    stack = list(items)
    graph = {}
    seen = set()
    while stack:
        node = stack.pop()
        if node in seen:
            continue
        seen.add(node)
        if edges.get(node):
            graph[node] = edges[node]
            stack.extend(edge[1] for edge in edges[node] if edge[1])
    relevant = {k: v for k, v in entities.items() if k in seen}
    plants = duckdb.read_parquet(str(CACHE / "energy.parquet"))
    labels = dict(
        plants.filter("owner is not null")
        .project("gppd_idnr, owner")
        .order("gppd_idnr")
        .fetchall()
    )
    return dict(assets=items, graph=graph, entities=relevant, labels=labels), geometry(
        items
    )


def distance(a, b):
    if not a or not b:
        return math.inf
    x, y, u, v = map(math.radians, [*a, *b])
    return 12742 * math.asin(
        math.sqrt(
            math.sin((y - v) / 2) ** 2
            + math.cos(y) * math.cos(v) * math.sin((x - u) / 2) ** 2
        )
    )


def arrivals(assets):
    ports = {}
    terminals = duckdb.read_parquet(str(source("global-assets_open.parquet")))
    for name, country, lon, lat in (
        terminals.filter(
            "source_version='v1-2026-04-01' and kind in ('lng_import','lng_export')"
        )
        .project("name,country_iso3,lon,lat")
        .order("country_iso3, name")
        .fetchall()
    ):
        ports[(country, name)] = coordinate(lon, lat)
    raw = duckdb.read_parquet(str(source("global-lng_voyage.parquet")))
    movements = (
        raw.filter(
            "voyage_type='export' and amount_cbm>0 and from_country_iso3!=to_country_iso3 and source_version='v1-2026-04-01'"
        )
        .project(
            "voyage_id, start_date, end_date, from_country_iso3, from_terminal, to_country_iso3, to_terminal, amount_cbm, confidence_score"
        )
        .order("end_date, voyage_id")
        .fetchall()
    )
    active = sorted(
        {(r[3], r[4]) for r in movements} | {(r[5], r[6]) for r in movements}
    )
    stations = []
    positions = {}
    by_name = defaultdict(list)
    for k, obj in assets.items():
        if obj["kind"] == "lng" and len(obj["countries"]) == 1:
            by_name[(obj["countries"][0], obj["name"])].append(k)
    for token in active:
        country, name = token
        coord = ports.get(token)
        units = [k for k in by_name[token] if distance(assets[k]["coord"], coord) <= 3]
        # Multiple units, even shafts at a single site, are not a unit-level call.
        if len({assets[k]["project"] for k in units}) != 1:
            units = []
        positions[token] = len(stations)
        stations.append(
            dict(country=country, name=name, coord=coord, units=sorted(units))
        )
    legs = []
    for uid, start, end, a, s, b, t, cubic, score in movements:
        legs.append(
            (
                uid,
                start.isoformat(),
                end.isoformat(),
                positions[a, s],
                positions[b, t],
                cubic,
                score,
            )
        )
    return dict(stations=stations, legs=legs)
