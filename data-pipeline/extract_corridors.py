"""Reproduce the monthly corridor indicators. Requires duckdb 2.0.1 in an isolated env.

Source: ENTSOG TP [26-12-2026] https://transparency.entsog.eu/
GIE AGSI+ https://agsi.gie.eu/ and Eurostat gas balances via Supply-Demand-Flows.
Enagás bulletin via the AnderCortaTH12 archive (automated transcription).
Only a monthly selection is included. Do not mix with the Bruegel archive.
"""

import argparse
import csv
from collections import defaultdict
from calendar import monthrange
from datetime import date
import gzip
from math import isfinite, fsum
from pathlib import Path
from statistics import median

from sources import ROOT, atomic, digest, encode

MONITOR = (
    "LorenzoArbolino/gas_tightness_monitor/6f6fb930ead09065aa1dbb3b66deb5a6ccc5d774"
)
STORE = "yieldchaser/Supply-Demand-Flows/b1f4cf2c45201808850c03d26edba4d66cb56b0f"
SPAIN = "AnderCortaTH12/Enagas/8a7e91e37876bece5bec6fc8d32313a0a51cb3f1"
INPUTS = {
    "eurostat_gas.parquet": (
        STORE + "/data/curated/eurostat_gas.parquet",
        "470e296d16a983e65671fe316a54b6670e78aa46930222833bad7e8404caedc2",
    ),
    "bulletin.csv": (
        SPAIN + "/data/gas.csv",
        "08b7afa7459d8ffacf0747294df60edb2a4b5c034966d3b0be8ee171beafe9b4",
    ),
    "monitor.duckdb": (
        MONITOR + "/data/processed/gas_monitor.duckdb",
        "018287f93decd80e583cdbbfd88cc456b698185e43d84173667315d0551d8e9c",
    ),
    "entsog_border_points.csv": (
        MONITOR + "/data/reference/entsog_border_points.csv",
        "5d5d3180f0b556d56d32f04e82a381f338180e043f6d7364ab07643742e4e2ba",
    ),
    "gie_agsi.parquet": (
        STORE + "/data/curated/gie_agsi.parquet",
        "a7fad34e7049c7dba3c650f6e1dd828da5d62a542aeec206f998d268d4a7a865",
    ),
}
# Contextual facility matches only. A station, physical pipe, terminal train
# and commercial counterparty have different identities. Do not infer title.
# Use the offshore TransMed segment at the Tunisian–Italian border. The
# system record P0725 is neither a separate flow nor a parallel pipeline.
# Coordinates for gas points are approximate geographic anchors, not surveys.
POINTS = {
    "ITP-00093": ("Mazara del Vallo", "IT", "TN", "P6649", 12.59, 37.65),
    "ITP-00074": ("Gela", "IT", "LY", "P0439", 14.25, 37.07),
    "ITP-00136": ("Passo Gries", "IT", "CH", None, 8.34, 46.45),
    "LNG-00015": ("Cavarzere", "IT", "LNG", "G100002046600", 12.86, 45.09),
    "LNG-00004": ("Livorno", "IT", "LNG", "G100002047400", 10.02, 43.65),
    "LNG-00019": ("Panigaglia", "IT", "LNG", "G100002047600", 9.84, 44.07),
    "LNG-00069": ("Piombino", "IT", "LNG", "G100002109600", 10.55, 42.93),
    "LNG-00082": ("Rávena", "IT", "LNG", None, 12.34, 44.47),
    "ITP-00048": ("Almería", "ES", "DZ", "P2055", -2.35, 36.84),
    "ITP-00082": ("Tarifa", "ES", "MA", "P0453", -5.71, 36.07),
    "LNG-00012": ("Barcelona", "ES", "LNG", "G100002052200", 2.16, 41.32),
    "LNG-00013": ("Bilbao", "ES", "LNG", "G100002052400", -3.1, 43.36),
    "LNG-00016": ("El Musel", "ES", "LNG", "G100002052800", -5.71, 43.57),
    "LNG-00018": ("Huelva", "ES", "LNG", "G100002053200", -6.89, 37.18),
    "LNG-00021": ("Mugardos", "ES", "LNG", "G100002053400", -8.24, 43.46),
    "LNG-00022": ("Cartagena", "ES", "LNG", "G100002052600", -0.97, 37.56),
    "LNG-00023": ("Sagunto", "ES", "LNG", "G100002053600", -0.22, 39.64),
    "LNG-00026": ("Sines", "PT", "LNG", "G100002050000", -8.87, 37.94),
    "ITP-00045": ("Dunkerque", "FR", "NO", "P0692", 2.25, 51.05),
    "ITP-00039": ("Oltingue", "FR", "CH", None, 7.39, 47.49),
    "LNG-00003": ("Dunkerque GNL", "FR", "LNG", "G100002044600", 2.2, 51.04),
    "LNG-00024": ("Montoir-de-Bretagne", "FR", "LNG", "G100002045600", -2.13, 47.31),
    "LNG-00029": ("Fos · Tonkin y Cavaou", "FR", "LNG", None, 4.88, 43.43),
    "LNG-00071": ("Le Havre", "FR", "LNG", "G100002100800", 0.13, 49.47),
    "ITP-00061": ("Zeebrugge IZT", "BE", "UK", None, 3.19, 51.34),
    "ITP-00106": ("Zeebrugge ZPT", "BE", "NO", None, 3.24, 51.35),
    "LNG-00017": ("Zeebrugge GNL", "BE", "LNG", "G100002042600", 3.23, 51.35),
    "ITP-00160": ("Emden · EPT1", "NL", "NO", None, 7.15, 53.35),
    "LNG-00027": ("Gate · Róterdam", "NL", "LNG", "G100002049200", 4.05, 51.96),
    "LNG-00068": ("Eemshaven", "NL", "LNG", "G100002099700", 6.84, 53.45),
}
ISO = {
    "IT": "ITA",
    "ES": "ESP",
    "PT": "PRT",
    "BE": "BEL",
    "FR": "FRA",
    "NL": "NLD",
    "MA": "MAR",
    "DZ": "DZA",
    "TN": "TUN",
    "LY": "LBY",
    "CH": "CHE",
    "UK": "GBR",
    "NO": "NOR",
    "LNG": "LNG",
}
MONTHS = 70  # Jan 2021 – Oct 2026
LIMIT = date(2026, 10, 31)


def index(day):
    return 12 * (day.year - 2021) + day.month - 1


def best_week(daily):
    # Seven consecutive observed gas days, never bridge a gap or a month.
    # Choose the earliest window in a tie, before rounding to 1 MWh.
    intervals = (
        (fsum(daily[i] for i in range(day, day + 7)) / 7, day)
        for day in sorted(daily)
        if all(i in daily for i in range(day, day + 7))
    )
    best = max(intervals, key=lambda x: x[0], default=None)
    return (round(best[0], 3), best[1]) if best else (None, None)


def peak(week):
    return best_week(week)[0]


def monthly(daily):
    # Calendar flags only. The package does not contain daily source values.
    observed = sum(1 << (d - 1) for d in daily)
    zeros = sum(1 << (d - 1) for d, v in daily.items() if v == 0)
    value, start = best_week(daily)
    return [
        round(fsum(daily.values()), 3) if daily else None,
        len(daily),
        zeros.bit_count(),
        min(daily, default=None),
        max(daily, default=None),
        value,
        observed,
        zeros,
        start,
    ]


def record(where, day, value):
    if day.day in where or not isfinite(value) or value < 0:
        raise ValueError(f"Duplicado o medida no válida: {day}")
    where[day.day] = value


def flows(db, catalog):
    identities = {}
    with catalog.open(encoding="utf-8-sig", newline="") as src:
        for row in csv.DictReader(src):
            key = row["point_key"], row["operator_key"], row["direction"]
            if key in identities:
                raise ValueError(f"Identidad ambigua: {key}")
            identities[key] = row
    groups = defaultdict(lambda: defaultdict(dict))
    used = {}
    query = "select point_key, operator_key, direction, date, value_gwh from border_flows order by date"
    for key, operator, direction, day, volume in db.execute(query).fetchall():
        if key not in POINTS:
            continue
        _, zone, neighbor, *_ = POINTS[key]
        row = identities[key, operator, direction]
        if (row["eu_country"], row["counterpart"]) != (
            zone,
            neighbor,
        ) or used.setdefault(key, operator) != operator:
            raise ValueError(f"Punto o transportista distinto: {key}")
        if (
            direction not in ("entry", "exit")
            or not 0 <= index(day) < MONTHS
            or volume > 2500
        ):
            raise ValueError(f"Revisar el día de gas: {key} {day}")
        record(groups[key, direction][index(day)], day, volume)
    result = {}
    for key, (name, zone, neighbor, asset, lon, lat) in POINTS.items():
        row = identities[key, used[key], "entry"]
        data = {
            d: [monthly(groups[key, d][i]) for i in range(MONTHS)]
            for d in ("entry", "exit")
            if (key, d) in groups
        }
        if "entry" not in data:
            raise ValueError(key)
        result[key] = dict(
            name=name,
            country=ISO[zone],
            neighbor=ISO[neighbor],
            coord=[lon, lat],
            operator=used[key],
            operatorName=row["operator_label"],
            label=row["point_label"],
            asset=asset,
            **data,
        )
    return result


def stores(rows):
    # Native denominators only. Daily withdrawal is not a firm withdrawal limit.
    series = defaultdict(lambda: defaultdict(dict))
    for source, code, day, val, unit, region in rows:
        if region not in ("ES", "IT", "NL", "BE", "FR"):
            continue
        day = date.fromisoformat(day)
        if day > LIMIT:
            continue
        if source != "gie_agsi" or not 0 <= index(day) < MONTHS:
            raise ValueError(code)
        prefix = "gie_storage_" + region.lower() + "_"
        name = code.removeprefix(prefix)
        units = {"gas_in_storage": "TWh", "withdrawal": "GWh"}
        if name not in units:
            continue
        if not code.startswith(prefix) or unit != units[name]:
            raise ValueError(code)
        record(
            series[ISO[region], index(day)][name],
            day,
            val * 1000 if unit == "TWh" else val,
        )
    result = {}
    for region in ("ITA", "ESP", "FRA", "BEL", "NLD"):
        months = []
        for i in range(MONTHS):
            data = series[region, i]
            stock, draw = data["gas_in_storage"], data["withdrawal"]
            if (
                len(stock) != monthrange(2021 + i // 12, 1 + i % 12)[1]
                or stock.keys() != draw.keys()
            ):
                raise ValueError(f"Revisar coberturas: {region}/{i}")
            months.append(
                [
                    round(median(stock.values()), 3),
                    round(fsum(draw.values()) / len(draw), 3),
                    peak(draw),
                    len(stock),
                ]
            )
        result[region] = months
    return result


def consumption(rows):
    """Eurostat IC_OBS in TJ (GCV), already converted to TWh by the archive.

    A provisional or estimated month carries its status as a suffix on region.
    The frozen window includes no flagged observations in these five countries.
    Fail explicitly if a future archive introduces flags, gaps or changed units.
    """
    series = {code: [None] * MONTHS for code in ("IT", "ES", "NL", "BE", "FR")}
    for source, code, period, val, unit, region in rows:
        country = region.split(":")[0]
        if country not in series:
            continue
        i = index(date.fromisoformat(period + "-01"))
        if not 0 <= i < MONTHS:
            continue
        if (
            region != country
            or source != "eurostat_gas"
            or code != "eurostat_gas_consumption_" + country.lower()
            or unit != "TWh"
            or series[country][i] is not None
            or not isfinite(val)
            or val < 0
            or (val == 0 and (country, period) != ("ES", "2026-08"))
        ):
            raise ValueError(f"Consumo interior no comparable: {code} · {period}")
        # Preserve Spain's August 2026 zero for audit. The application rejects
        # any denominator containing this month instead of treating it as demand.
        series[country][i] = round(val * 1000, 1)
    if any(None in values for values in series.values()):
        raise ValueError("Mes ausente en nrg_cb_gasm")
    return {ISO[k]: v for k, v in series.items()}


def bulletin(rows):
    """Keep the original signed net and the TVB aggregate on separate bases."""
    measures = ["Almería", "Tarifa", "total", "contratada", "disponible"]
    months = [{} for _ in range(19)]  # 2025-01 to 2026-07, inclusive
    for row in rows:
        if row["agregacion"] != "mes":
            continue
        name = row["metrica_id"]
        capacity = name.startswith("tvb_capacidad_regasificacion_")
        if capacity:
            key = name.split("_")[-1]
        elif name == "conexion_internacional_saldo":
            key = row["dimension"]
        else:
            continue
        if key not in measures:
            continue
        i = index(date.fromisoformat(row["periodo"] + "-01")) - 48
        if not 0 <= i < len(months):
            continue
        month = months[i]
        value, page = float(row["valor"]), int(row["pagina"])
        if (
            key in month
            or row["fuente_doc"] != "boletin"
            or not isfinite(value)
            or not value.is_integer()
            or row["unidad"] != ("GWh/mes" if capacity else "GWh")
            or (
                capacity
                and (
                    page not in (15, 16) or month.get("page", page) != page or value < 0
                )
            )
            or (not capacity and page != 11)
        ):
            raise ValueError(f"Revisar el boletín de {row['periodo']}: {key}")
        month[key] = int(value)
        if capacity:
            month["page"] = page
    result = []
    for m in months:
        if len(m) != 6 or m["total"] != m["contratada"] + m["disponible"]:
            raise ValueError("Falta un dato o no cuadra la regasificación")
        result.append([m[k] for k in measures] + [m["page"]])
    return result


def extract(folder):
    import duckdb

    for name, (_, expected) in INPUTS.items():
        if digest(folder / name) != expected:
            raise ValueError(f"Versión de fuente no reconocida: {name}")
    with duckdb.connect(
        str(folder / "monitor.duckdb"),
        read_only=True,
        config={"enable_external_access": False, "threads": 1},
    ) as db:
        points = flows(db, folder / "entsog_border_points.csv")
    raw = duckdb.read_parquet(str(folder / "gie_agsi.parquet"))
    storage = stores(
        raw.project("source,series_id,period,value,unit,region").fetchall()
    )
    usage = duckdb.read_parquet(str(folder / "eurostat_gas.parquet"))
    demand = consumption(
        usage.project("source,series_id,period,value,unit,region").fetchall()
    )
    with (folder / "bulletin.csv").open(newline="", encoding="utf-8-sig") as src:
        regas = bulletin(csv.DictReader(src))
    return dict(points=points, storage=storage, demand=demand, regas=regas)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument(
        "--fetch",
        action="store_true",
        help="Descargar las cinco instantáneas verificadas",
    )
    options = parser.parse_args()
    if options.fetch:
        from urllib.request import urlopen

        options.folder.mkdir(parents=True, exist_ok=True)
        for name, (path, expected) in INPUTS.items():
            dest = options.folder / name
            if dest.exists():
                continue
            with urlopen(
                "https://raw.githubusercontent.com/" + path, timeout=90
            ) as response:
                data = response.read()
            from hashlib import sha256

            if sha256(data).hexdigest() != expected:
                raise ValueError(name)
            atomic(dest, data)
    result = extract(options.folder)
    out = ROOT / "fixtures/corridors.json.gz"
    atomic(out, gzip.compress(encode(result), compresslevel=9, mtime=0))
    print(digest(out), out.stat().st_size)
