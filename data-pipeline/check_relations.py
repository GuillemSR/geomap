"""Cross-table controls for the relations edition, independent of the importers."""

from collections import Counter
from datetime import date
import json

from sources import ROOT

PRIOR = "6ebcfb533035"
PRODUCTS = json.loads((ROOT / "fixtures/products.json").read_bytes())
CODES = set(PRODUCTS) | {"GAS", "ALL", "H2709", "H271111"}
RELATION_TABLES = {"market", "grid", "voyages", "capital", "paths"} | {
    "trade-" + key for key in CODES
}
FIXTURES = {"fixtures/electricity.json.gz", "fixtures/products.json"}
SOURCES = (
    FIXTURES
    | {
        "baci-hs22.json",
        "baci-index.json",
        "global-assets_open.parquet",
        "global-lng_voyage.parquet",
        "global-trade_flow.parquet",
        "global-pipelines.geojson",
        "gem-gas.xlsx",
        "gem-oil.xlsx",
        "gem-stakes.xlsx",
        "gem-terminals.xlsx",
    }
    | {"baci-" + code[:4] + ".bin" for code in PRODUCTS}
    | {f"baci-flows-{y}.json" for y in range(2022, 2025)}
)
WORLD = {
    2022: (27594, 24238481089816),
    2023: (30121, 22954965564348),
    2024: (28909, 22944492970774),
}


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def check_trade(table):
    market = table("market")
    require(
        set(market["products"]) == CODES and len(PRODUCTS) == 100,
        "Catálogo de comercio incompleto",
    )
    for code, (name, group) in PRODUCTS.items():
        require(
            market["products"][code][:2] == [name, group], "Producto sin identificar"
        )
    all_countries = set()
    gases = Counter()
    observations = 0
    for code in sorted(CODES):
        years = table("trade-" + code)
        expected = range(1995 if code.startswith("H") else 2022, 2025)
        require(set(years) == {str(i) for i in expected}, "Años BACI incompletos")
        for year, rows in years.items():
            observations += len(rows)
            require(
                len({(e, i) for e, i, _ in rows}) == len(rows),
                "El mismo par figura dos veces",
            )
            require(
                all(e != i and type(v) is int and v > 0 for e, i, v in rows),
                "Valor de comercio no válido",
            )
            all_countries.update(item for e, i, _ in rows for item in (e, i))
            if code == "ALL":
                require(
                    (len(rows), sum(r[2] for r in rows)) == WORLD[int(year)],
                    "El comercio mundial no cuadra",
                )
            if code in ("GAS", "271111", "271121"):
                for e, i, v in rows:
                    gases[year, e, i] += v if code == "GAS" else -v
            if code == "GAS" and year == "2023":
                require(
                    sum(v for e, i, v in rows if e == "DZA" and i == "ESP")
                    == 4617981947
                    and sum(v for e, i, v in rows if i == "ESP") == 14090360664
                    and sum(v for e, i, v in rows if e == "DZA") == 22967018476,
                    "El control España–Argelia ha fallado",
                )
    require(
        set(market["areas"]) == all_countries
        and "S19" in all_countries
        and "TWN" not in all_countries,
        "Geografías BACI ambiguas",
    )
    require(
        observations == 607528 and not any(gases.values()),
        "Partidas incompletas o gas mal agregado",
    )


def check_grid(grid):
    require(
        grid["start"] == "2022-01-01"
        and Counter(grid["hours"]) == {23: 4, 24: 1453, 25: 4},
        "Calendario eléctrico incorrecto",
    )
    require(
        len(grid["links"]) == 44
        and all("GB" not in k and k[:2] < k[2:] for k in grid["links"]),
        "Cobertura eléctrica no admitida",
    )
    count = 0
    for values in grid["links"].values():
        require(len(values) == 1461, "Fechas desalineadas")
        for v in values:
            if v is not None:
                count += 1
                require(
                    len(v) == 4
                    and all(type(x) is int and x >= 0 for x in v)
                    and set(v[1::2]) <= {15, 30, 60},
                    "Intervalos o potencia no válidos",
                )
    require(count == 64061, "Pares diarios incompletos")
    spain = grid["links"]["ESPT"][365:730]
    hours = grid["hours"][365:730]
    require(
        all(spain)
        and [sum(v[j] * h for v, h in zip(spain, hours)) for j in (0, 2)]
        == [12300914, 2051040]
        and grid["links"]["ESFR"].count(None) == 3,
        "Error de sentido o cobertura en los intercambios",
    )


def check_ais(voyages, assets):
    points = voyages["stations"]
    movements = voyages["legs"]
    require(
        len(movements) == len({r[0] for r in movements}) == 8570,
        "Viajes de GNL repetidos o ausentes",
    )
    total = Counter()
    for terminal in points:
        sites = {assets[id]["project"] for id in terminal["units"]}
        require(
            len(sites) <= 1
            and all(
                assets[id]["kind"] == "lng"
                and terminal["name"] == assets[id]["name"]
                and terminal["country"] in assets[id]["countries"]
                for id in terminal["units"]
            ),
            "Unidad de GNL no acreditada",
        )
    for _, start, end, origin, dest, cbm, score in movements:
        a, b = points[origin]["country"], points[dest]["country"]
        require(
            a != b
            and 1 <= score <= 5
            and cbm > 0
            and date(2020, 1, 1)
            <= date.fromisoformat(start)
            <= date.fromisoformat(end)
            < date(2025, 1, 1),
            "Movimiento no admitido",
        )
        total[a, b, end[:4]] += cbm
    require(
        total["DZA", "ESP", "2023"] == 2970475, "Error de unidad o calendario del GNL"
    )


def check_capital(raw, capital, paths):
    assets, graph, entities, labels = (
        capital[name] for name in ("assets", "graph", "entities", "labels")
    )
    require(
        Counter(o["kind"] for o in assets.values())
        == {"gas": 4246, "oil": 1874, "lng": 1206},
        "Inventario GEM incompleto",
    )
    require(
        len(labels) == 20868 and set(labels) <= {r[0] for r in raw["plants"]},
        "Titulares de centrales inválidos",
    )
    require(
        len(paths) == 3870
        and "P2055" in paths
        and all(assets[k]["kind"] != "lng" for k in paths),
        "Trazado sin código GEM",
    )
    require(
        all(
            lines
            and all(
                len(line) > 1
                and all(-180 <= x <= 180 and -85 <= y <= 85 for x, y in line)
                for line in lines
            )
            for lines in paths.values()
        ),
        "Geometría de conducto inválida",
    )
    ids = set()
    counts = Counter()
    for key, edges in graph.items():
        require(key in assets or key in entities, "Referencia desconocida")
        for ref, target, stake, imputed, literal, _ in edges:
            require(
                ref not in ids
                and (stake is None or 0 <= stake <= 100)
                and (
                    target in entities
                    or (literal and key.startswith("G") and target is None)
                ),
                "Participación sin identificar o mal formada",
            )
            require(
                not (literal and target) or entities[target][0] == literal,
                "Conflicto de nombres en GNL",
            )
            ids.add(ref)
            counts[ref[0]] += 1
            if imputed:
                counts["estimated" + ref[0]] += 1
    require(
        counts["D"] == 6679
        and counts["estimatedD"] == 781
        and counts["L"] == 1788
        and counts["E"] == 3131
        and len(entities) == 2801,
        "Faltan relaciones de titularidad",
    )
    require(
        [(r[1], r[2], r[3]) for r in graph["P2055"]]
        == [("E100000000003", 51, False), ("E100000000978", 49, False)],
        "Revísese la titularidad de Medgaz",
    )


def check_relations(table, raw):
    check_trade(table)
    check_grid(table("grid"))
    capital = table("capital")
    check_capital(raw, capital, table("paths"))
    check_ais(table("voyages"), capital["assets"])


def check_assembly(data):
    """Only symmetric annual counts may be distributed with this release."""
    require(
        set(data) == {"countries", "years"},
        "El resumen de voto no puede incluir registros nominales",
    )
    codes = data["countries"]
    require(
        len(codes) == 193
        and sorted(set(codes)) == codes
        and all(len(code) == 3 and code.isalpha() and code.isupper() for code in codes),
        "Países de la Asamblea General no válidos",
    )
    require(
        "SDS" in codes and "S19" not in codes,
        "Existe un territorio estadístico sin escaño propio",
    )
    totals = {"2022": 89, "2023": 88, "2024": 95}
    require(data["years"].keys() == totals.keys(), "Años de votación incompletos")
    for key, n in totals.items():
        cohort = data["years"][key]
        require(
            set(cohort) == {"total", "pairs"} and cohort["total"] == n,
            "Total de votaciones incorrecto",
        )
        pairs = cohort["pairs"]
        require(
            len(pairs) == 18528
            and all(
                len(row) == 6
                and all(type(x) is int and x >= 0 for x in row)
                and sum(row) == n
                for row in pairs
            ),
            "Recuentos de voto inválidos",
        )
    from itertools import combinations

    sample = dict(
        zip(combinations(codes, 2), data["years"]["2023"]["pairs"], strict=True)
    )
    require(
        sample["DZA", "ESP"] == [40, 0, 24, 0, 24, 0]
        and sample["ESP", "PRT"] == [53, 19, 0, 11, 5, 0]
        and sample["CHN", "USA"] == [12, 1, 52, 1, 21, 1],
        "No cuadran los pares de referencia",
    )


def check_entries(data, assets, paths):
    from calendar import monthrange
    from extract_entries import POINTS, COUNTRIES, SPAIN

    points = data["points"]
    require(set(points) == set(POINTS), "Puntos de entrada sin revisar")
    count = conflicts = 0
    for code, p in points.items():
        key = p["asset"]
        country, _, operator = COUNTRIES.get(code, SPAIN)
        pipeline = code.startswith("ITP")
        require(
            (p["name"], key) == POINTS[code]
            and p["country"] == country
            and p["operator"] == operator
            and country in assets[key]["countries"]
            and assets[key]["kind"] == ("gas" if pipeline else "lng"),
            "Enlace con GEM no reconocido",
        )
        if pipeline:
            ref = {"ITP-00048": [-2.34911, 36.84278], "ITP-00082": [-5.7062, 36.06788]}[
                code
            ]
            require(paths[key][-1][-1] == ref, "Revisar el extremo ibérico del trazado")
        else:
            require(assets[key]["coord"], "Terminal sin coordenadas")
        require(len(p["months"]) == 87, "Meses de gas fuera de cobertura")
        for i, (kwh, days, zeros, bad, first, last) in enumerate(p["months"]):
            limit = monthrange(2016 + i // 12, 1 + i % 12)[1]
            require(
                all(type(v) is int for v in (days, zeros, bad))
                and 0 <= zeros <= days
                and bad >= 0
                and days + bad <= limit,
                "Días de gas incoherentes",
            )
            if days:
                require(
                    type(kwh) is int
                    and 0 <= kwh <= 3_000_000_000 * (days - zeros)
                    and (kwh == 0) == (days == zeros)
                    and 1 <= first <= last <= limit
                    and days <= last - first + 1,
                    "Agregado de entrada no válido",
                )
            else:
                require(
                    kwh is first is last is None, "Un hueco de cobertura no es un cero"
                )
            count += days
            conflicts += bad
    require(count == 21104 and conflicts == 7, "Revisar la cobertura de las entradas")
    almeria = points["ITP-00048"]["months"]
    for rows, total, n in [
        (almeria[72:84], 103_020_759_346, 365),
        (almeria[84:], 21_811_914_362, 86),
    ]:
        require(
            sum(x[0] for x in rows) == total and sum(x[1] for x in rows) == n,
            "Revisar la serie de Almería",
        )
    require(
        almeria[-1][-1] == 27 and points["LNG-00026"]["months"][-1][-1] == 29,
        "Último día no reconocido",
    )
