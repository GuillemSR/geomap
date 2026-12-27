"""Repite las mediciones de GeoMap en modo de solo lectura y escribe JSON en stdout."""

import argparse
import csv
import gzip
import hashlib
import json
import math
import re
import tempfile
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "public" / "data"
COUNTRIES = DATA / "lookups" / "countries.json"
NETWORK = DATA / "processed" / "networks.json"
WRI = DATA / "raw/energy/global-power-plants.json"
MINES = DATA / "raw/mines/global-mines.json"
PORTS = DATA / "raw/ports/global-ports.json"
EXTERNAL = {
    "plants.csv": (
        "PyPSA/powerplantmatching/4832b83fb64b91c29b1ff179c8e6302666721e55/powerplants.csv",
        "ceccce02edd33813216a264fe6c8e3281ce2249435a259c1b1a1b729ce4f3d78",
    ),
    "locode2025.csv": (
        "datasets/un-locode/70455a2848875847ea68cbe3babeba79321a4834/data/code-list.csv",
        "faf5b41bd21667b16bacc1bd2149115529ed27091cb3015144cef90fb4396159",
    ),
    "countries.geojson": (
        "nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson",
        "239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255",
    ),
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def profile(rows):
    return {
        "filas": len(rows),
        "ids": len({r["id"] for r in rows}),
        "ubicaciones_distintas": len({(r["latitude"], r["longitude"]) for r in rows}),
        "fuera_de_rango": sum(
            not (-90 <= r["latitude"] <= 90 and -180 <= r["longitude"] <= 180)
            for r in rows
        ),
        "sin_valor": {k: sum(r.get(k) in (None, "") for r in rows) for k in rows[0]},
    }


def baseline():
    power, mines, ports = [read(f)["data"] for f in (WRI, MINES, PORTS)]
    network = read(NETWORK)["features"]
    counts = Counter(
        (r["geometry"]["type"], r["properties"]["networkType"]) for r in network
    )
    lines = [r["properties"] for r in network if r["geometry"]["type"] == "LineString"]
    terminals = [r["properties"] for r in network if r["geometry"]["type"] == "Point"]
    ends = Counter((r["networkId"], r["terminalType"]) for r in terminals)
    countries = read(COUNTRIES)["countries"]
    # Reproduce las claves de DataNormalizer.buildCountriesLookup en esta edición.
    lookup = {
        str(r[k]).lower()
        for r in countries
        for k in ("name", "name_es", "code", "code3")
        if r.get(k)
    }
    lookup.update(["united states of america", "uk", "united kingdom"])
    files = [f.read_bytes() for f in (COUNTRIES, WRI, MINES, PORTS, NETWORK)]
    known = sum(r["commissioningYear"] == 2019 for r in power)
    missing = sum(r["commissioningYear"] is None for r in power)
    with WRI.with_name("global_power_plant_database.csv").open(
        encoding="utf-8", newline=""
    ) as raw:
        capacity_years = Counter(
            r["year_of_capacity_data"] for r in csv.DictReader(raw)
        )
    result = {
        "bytes_json": sum(len(f) for f in files),
        "bytes_gzip_6": sum(len(gzip.compress(f, 6, mtime=0)) for f in files),
        "puntos": len(power + mines + ports),
        "energia": profile(power),
        "mineria": profile(mines),
        "puertos": profile(ports),
        "pais_sin_resolver": {
            name: sum(r["country"].strip().lower() not in lookup for r in rows)
            for name, rows in [
                ("energia", power),
                ("mineria", mines),
                ("puertos", ports),
            ]
        },
        "confianza_mineria": Counter(r["confidence"] for r in mines),
        "tipos_mineria": Counter(r["assetType"] for r in mines),
        "empresas_wri_no_vacias_distintas": len(
            {r["owner"] for r in power if r["owner"]}
        ),
        "potencia_max_mw": max(r["capacityMw"] for r in power),
        "potencia_superior_a_10000": sum(r["capacityMw"] > 10000 for r in power),
        "fecha_de_potencia_csv": capacity_years,
        "inicio_2019": {
            "con_fecha": known,
            "sin_fecha": missing,
            "si_se_admiten_nulos": known + missing,
        },
        "puertos_UNK": sum(r["country"] == "UNK" for r in ports),
        "puertos_PRT": sum(r["country"] == "PRT" for r in ports),
        "puertos_testigo": {
            r["name"]: r["country"]
            for r in ports
            if r["name"]
            in (
                "Barcelona",
                "Lisboa",
                "Bilbao",
                "Sines",
                "Singapore",
                "Rotterdam",
                "Leixoes",
                "Porto",
            )
        },
        "redes": {f"{g}/{t}": n for (g, t), n in counts.items()},
        "lineas": len(lines),
        "extremos": len(terminals),
        "lineas_con_par_de_extremos": sum(
            all(ends[r["id"], side] == 1 for side in ("origin", "destination"))
            for r in lines
        ),
        "wri_por_pais": {},
        "cobre_principal": {},
    }
    for country in ("Chile", "Peru"):
        subset = [
            r
            for r in mines
            if r["country"] == country and r["primaryCommodity"] == "copper"
        ]
        result["cobre_principal"][country] = {
            "filas": len(subset),
            "solo_mina": sum(r["assetType"] == "Mine" for r in subset),
            "incluye_mina": sum("Mine" in r["assetType"].split(";") for r in subset),
            "confianza": Counter(r["confidence"] for r in subset),
        }
    for country in ("ESP", "PRT"):
        subset = [r for r in power if r["country"] == country]
        result["wri_por_pais"][country] = {
            "filas": len(subset),
            "MW_por_combustible_primario": {
                fuel: round(
                    math.fsum(
                        r["capacityMw"] for r in subset if r["primaryFuel"] == fuel
                    ),
                    3,
                )
                for fuel in sorted({r["primaryFuel"] for r in subset})
            },
        }
    return result


def distance(lat, lon, lat2, lon2):
    a, b, u, v = map(math.radians, (lat, lon, lat2, lon2))
    h = (
        math.sin((a - u) / 2) ** 2
        + math.cos(a) * math.cos(u) * math.sin((b - v) / 2) ** 2
    )
    return 12742 * math.asin(math.sqrt(min(1, h)))


def normalized(text):
    return "".join(
        ch for ch in unicodedata.normalize("NFKD", text.lower()) if ch.isalnum()
    )


def port_check(folder):
    from shapely import STRtree, Point
    from shapely.geometry import shape

    features = read(folder / "countries.geojson")["features"]
    tree = STRtree([shape(f["geometry"]) for f in features])
    countries = {
        r["code"]: r["code3"] for r in read(COUNTRIES)["countries"] if r.get("code3")
    }
    index = defaultdict(list)
    with (folder / "locode2025.csv").open(encoding="utf-8", newline="") as file:
        for r in csv.DictReader(file):
            if (
                not r["Function"].startswith("1")
                or r["Change"] == "X"
                or r["Country"] not in countries
            ):
                continue
            m = re.fullmatch(r"(\d\d)(\d\d)(N|S) (\d{3})(\d\d)(E|W)", r["Coordinates"])
            if not m:
                continue
            a, b, s, c, e, t = m.groups()
            lat = (int(a) + int(b) / 60) * (-1 if s == "S" else 1)
            lon = (int(c) + int(e) / 60) * (-1 if t == "W" else 1)
            for name in {normalized(r["NameWoDiacritics"]), normalized(r["Name"])}:
                index[name].append(
                    (lat, lon, r["Country"] + r["Location"], countries[r["Country"]])
                )
    stats = Counter()
    ports = read(PORTS)["data"]
    for port in ports:
        pt = Point(port["longitude"], port["latitude"])
        hits = {
            features[i]["properties"]["ADM0_A3"]
            for i in tree.query(pt, predicate="intersects")
        }
        stats["sin_poligono"] += not hits
        candidates = [
            (distance(lat, lon, pt.y, pt.x), code, country)
            for lat, lon, code, country in index[normalized(port["name"])]
        ]
        for km in (5, 10, 20):
            prefix = f"{km}km_"
            matches = {code: cn for d, code, cn in candidates if d <= km}
            if len(matches) != 1:
                continue
            stats[prefix + "codigo_unico"] += 1
            if hits != set(matches.values()):
                continue
            stats[prefix + "coinciden_referencias"] += 1
            if port["country"] not in hits:
                stats[prefix + "discrepa_o_falta"] += 1
                stats[prefix + "falta"] += port["country"] == "UNK"
    station = next(r for r in read(WRI)["data"] if r["id"] == "WRI1023227")
    port = next(r for r in ports if r["id"] == "NE_1730088897")
    stats["sines_km_entre_puntos"] = round(
        distance(
            port["latitude"],
            port["longitude"],
            station["latitude"],
            station["longitude"],
        ),
        2,
    )
    return stats


def power_check(folder):
    with (folder / "plants.csv").open(encoding="utf-8", newline="") as file:
        countries = Counter()
        dates = Counter()
        linked = Counter()
        sines = []
        for r in csv.DictReader(file):
            c = r["Country"]
            countries[c] += 1
            if r["DateIn"]:
                dates[c] += 1
            if "'GPD'" in r["projectID"]:
                linked[c] += 1
            if "WRI1023227" in r["projectID"]:
                sines.append(
                    {
                        k: r[k]
                        for k in (
                            "Name",
                            "Country",
                            "Fueltype",
                            "Capacity",
                            "DateIn",
                            "DateOut",
                        )
                    }
                )
    return {
        "registros": sum(countries.values()),
        "paises": len(countries),
        "detalle": {
            c: {
                "filas": countries[c],
                "con_fecha_inicio": dates[c],
                "mencion_GPD": linked[c],
            }
            for c in ("Spain", "Portugal", "Germany")
        },
        "WRI1023227": sines,
    }


def size_check():
    import duckdb

    db = duckdb.connect()
    db.sql("SET threads=2")
    db.execute(
        """CREATE TABLE a AS SELECT unnest(data, recursive:=true)
                  FROM read_json_auto(?,maximum_object_size=50000000,sample_size=-1)""",
        [str(WRI)],
    )
    rows = read(WRI)["data"]
    result = {}
    with tempfile.TemporaryDirectory() as output:
        for scope in ("global", "ES_PT"):
            selected = (
                rows
                if scope == "global"
                else [r for r in rows if r["country"] in ("PRT", "ESP")]
            )
            query = (
                "SELECT * FROM a"
                if scope == "global"
                else "SELECT * FROM a WHERE country IN ('PRT','ESP')"
            )
            path = Path(output) / (scope + ".parquet")
            db.sql(query).write_parquet(str(path), compression="zstd")
            db.read_parquet(str(path)).create_view("snapshot", replace=True)
            for left, right in [
                (query, "SELECT * FROM snapshot"),
                ("SELECT * FROM snapshot", query),
            ]:
                if db.sql(f"({left}) EXCEPT ALL ({right})").fetchone() is not None:
                    raise ValueError(
                        f"El archivo Parquet ha cambiado el contenido de {scope}"
                    )
            raw = json.dumps(
                selected, separators=(",", ":"), ensure_ascii=False
            ).encode()
            result[scope] = {
                "filas": len(selected),
                "json_compacto": len(raw),
                "json_gzip_6": len(gzip.compress(raw, 6, mtime=0)),
                "parquet_zstd": path.stat().st_size,
            }
    db.close()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--externos", type=Path, help="Carpeta con los tres archivos para el contraste"
    )
    parser.add_argument(
        "--formatos", action="store_true", help="Comparación de tamaños con DuckDB"
    )
    parser.add_argument(
        "--urls",
        action="store_true",
        help="Lista de referencias externas sin descargarlas",
    )
    args = parser.parse_args()
    if args.urls:
        for name, (url, digest) in EXTERNAL.items():
            print(name, "https://raw.githubusercontent.com/" + url, digest)
        return
    results = {"local": baseline()}
    if args.externos:
        for name, (_, digest) in EXTERNAL.items():
            if (
                hashlib.sha256((args.externos / name).read_bytes()).hexdigest()
                != digest
            ):
                raise ValueError("Edición distinta del archivo " + name)
        results["contraste_puertos"] = port_check(args.externos)
        results["contraste_pypsa"] = power_check(args.externos)
    if args.formatos:
        results["formatos_en_bytes"] = size_check()
    print(json.dumps(results, ensure_ascii=False, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
