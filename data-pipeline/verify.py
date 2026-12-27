"""Audit the deployable desktop app with Python's standard library only."""

import argparse
from collections import Counter
import gzip
from hashlib import sha256
import json
import re
from struct import unpack_from
from urllib.parse import urlparse

from check_relations import (
    FIXTURES,
    PRIOR,
    RELATION_TABLES,
    SOURCES as RELATION_SOURCES,
    check_relations,
    check_assembly,
    check_entries,
)
from sources import HERE, LOCK, PUBLIC, ROOT, digest, encode, validate_metadata

PILOT = "df88b09058db"
ANNUAL = "57accfeb4b97"
FIRST_MONTHLY = "21de7a577ada"
FIRST_RELATIONS = "29df327ac94b"
ASSEMBLY = "fixtures/assembly.json.gz"
FIRST_ASSEMBLY = "b4e9aa53c0fe"
ENTRIES = "fixtures/gas-entries.json.gz"
FIRST_ENTRIES = "3af5cc1b85d1"
CORRIDORS = "fixtures/corridors.json.gz"
MONTHLY = "nrg_ti_gasm.csv"
ENLARGEMENTS = "fixtures/eu-membership.csv"
PUBLIC_ASSETS = json.loads((HERE / "assets.lock.json").read_text())
ENERGY = "public/data/raw/energy/global_power_plant_database.csv"
FILES = {"catalogue", "places", "gas", "minerals"} | {f"power-{i}" for i in range(32)}
SOURCE_NAMES = {
    ENERGY,
    "public/data/raw/ports/natural-earth-ports.geojson",
    "public/data/processed/networks.json",
    "countries.geojson",
    "populated_places.geojson",
    "plants-pinned.csv",
    "nrg_ti_gas.csv",
    "fixtures/ports.csv",
    "fixtures/minerals.csv",
    "copper.pdf",
    "nickel.pdf",
    "cobalt.pdf",
    "rare-earths.pdf",
    "lithium.pdf",
}
NETWORK_TYPES = {"gas_pipeline", "oil_pipeline", "shipping_route"}


def require(test, message):
    if not test:
        raise ValueError(message)


def source_checks():
    for key, meta in LOCK.items():
        validate_metadata(key, meta)
        if "url" not in meta:
            require(
                key
                in SOURCE_NAMES
                | {ENLARGEMENTS, ASSEMBLY, ENTRIES, CORRIDORS}
                | FIXTURES
                and digest(ROOT / key) == meta["sha256"],
                f"Fuente local modificada: {key}",
            )


def check_cartography(base):
    for name, checksum in PUBLIC_ASSETS.items():
        path = base / name
        require(digest(path) == checksum, f"El activo ha cambiado: {name}")
        if path.suffix == ".pmtiles":
            with path.open("rb") as src:
                header = src.read(127)
            require(header[:8] == b"PMTiles\x03", f"Cabecera PMTiles inválida: {path}")
            offset, size = unpack_from("<QQ", header, 56)
            require(
                offset + size == path.stat().st_size and size > 0,
                f"Archivo PMTiles truncado: {path}",
            )
    metadata = json.loads((base / "cartography/sources.json").read_bytes())
    require(
        all(v == LOCK.get(k) for k, v in metadata.items()),
        "La cartografía no coincide con sus fuentes",
    )
    require(
        set(LOCK)
        == set(metadata)
        | SOURCE_NAMES
        | {MONTHLY, ENLARGEMENTS, ASSEMBLY, ENTRIES, CORRIDORS}
        | RELATION_SOURCES,
        "Existen archivos sin procedencia registrada",
    )


def check_catalogue(raw, places):
    require(
        set(raw) == {"plants", "ports", "countries", "links", "networks", "shards"},
        "Campos de catálogo no publicados",
    )
    plants, ports, lines, countries = (
        raw["plants"],
        raw["ports"],
        raw["networks"],
        raw["countries"],
    )
    require(
        len(plants) == 34936
        and len(ports) == 1081
        and len(places) == 7342
        and len(lines) == 56,
        "Recuento de entidades inesperado",
    )
    all_ids = [q[0] for group in (plants, ports, places, lines) for q in group]
    require(len(set(all_ids)) == len(all_ids), "Hay identificadores duplicados")
    require(
        all(re.fullmatch(r"[A-Za-z0-9_-]{1,60}", i) for i in all_ids),
        "ID no válido en enlaces",
    )
    require(
        all(len(p) == 8 and p[2] in countries and p[6] > 0 for p in plants),
        "Campos de central no válidos",
    )
    require(
        all(len(p) == 7 for p in places) and all(len(p) == 8 for p in ports),
        "Columnas de topónimos no previstas",
    )
    require(
        all(-180 <= r[3] <= 180 and -90 <= r[4] <= 90 for r in plants + ports + places),
        "Coordenadas fuera de rango",
    )
    counts = Counter(p[7] for p in plants)
    require(
        (counts[2019], counts[None], max(p[6] for p in plants)) == (585, 17489, 22500),
        "Regresión de WRI 1.3.0",
    )
    require(
        raw["shards"] == 32 and len(raw["links"]) == 3,
        "Fragmentos o vínculos incorrectos",
    )
    sines = next(item for item in plants if item[0] == "WRI1023227")
    require(
        sines[2:] == ["PRT", -8.8038, 37.9322, "Coal", 1296, 1986],
        "Revisar ficha WRI de Sines",
    )
    require(
        raw["links"][sines[0]] == {"row": 1650, "start": 1985, "end": 2021},
        "Revisar enlace PyPSA de Sines",
    )
    require(
        all(len(r) == 4 and r[2] in NETWORK_TYPES and len(r[3]) >= 2 for r in lines),
        "Hay extremos, flujos o campos de red no autorizados",
    )
    # The legacy lines unwrap at the dateline to keep consecutive vertices
    # close. Accept one adjacent world copy, never a jump across the page.
    require(
        all(
            len(pt) == 2 and -360 <= pt[0] <= 360 and -90 <= pt[1] <= 90
            for r in lines
            for pt in r[3]
        ),
        "Trayecto fuera del rango",
    )
    require(
        all(abs(a[0] - b[0]) < 180 for r in lines for a, b in zip(r[3], r[3][1:])),
        "Salto en el antimeridiano",
    )
    wrapped = {r[0] for r in lines if any(abs(x) > 180 for x, _ in r[3])}
    require(
        wrapped == {f"shipping_route-{i}" for i in [2, 3, 4, 5, 13]},
        "Revisar el cruce del antimeridiano",
    )
    require(
        Counter(p[5] for p in ports)
        == {"reviewed": 14, "coast": 421, "inside": 610, "pending": 36},
        "Asignación portuaria inesperada",
    )
    require(
        all((p[2] == "" if p[5] == "pending" else p[2] in countries) for p in ports),
        "Asignación territorial inválida",
    )
    for name, code in (
        ("Sines", "PRT"),
        ("Lisboa", "PRT"),
        ("Barcelona", "ESP"),
        ("Bilbao", "ESP"),
    ):
        require(
            any(p[1] == name and p[2] == code and p[5] == "reviewed" for p in ports),
            f"Falta revisión en {name}",
        )
    require(
        all(not p[6] or urlparse(p[6]).scheme == "https" for p in ports),
        "Enlace del puerto sin revisar",
    )


def check_historic_union(data):
    members, series = data["membership"], data["series"]
    require(
        set(data["uk"]) == set(map(str, range(1990, 2020))),
        "Cobertura británica inesperada",
    )
    require(
        data["codes"]["EUH"] == "GeoMap-UE",
        "El agregado calculado requiere código propio",
    )
    # Independent reference schedule at each year end.
    cohort = set("BEL DEU DNK ESP FRA GBR GRC IRL ITA LUX NLD PRT".split())
    accessions = {
        1995: "AUT FIN SWE",
        2004: "CYP CZE EST HUN LTU LVA MLT POL SVK SVN",
        2007: "BGR ROU",
        2013: "HRV",
    }
    for year in range(1990, 2025):
        if year in accessions:
            cohort.update(accessions[year].split())
        if year == 2020:
            cohort.remove("GBR")
        t = str(year)
        require(
            members[t] == sorted(cohort), f"Afiliación histórica incorrecta para {t}"
        )
        totals = Counter()
        for country in cohort:
            row = (data["uk"] if country == "GBR" else series[country])[t]
            totals.update(row)
        actual = series["EUH"][t]
        require(Counter(actual) == totals, f"El bloque histórico no concilia en {t}")
        if year >= 2020:
            require(
                # In 2022 the published EU aggregate is one thousand m³
                # below the sum of national totals. Preserve both figures.
                actual["TOTAL"] - series["EU27"][t]["TOTAL"]
                == (1 if year == 2022 else 0),
                f"Revisar el total europeo de {t}",
            )


def check_gas(data, baseline, historical=False):
    series, codes = data["series"], data["codes"]
    members = set(data["members"])
    require(
        len(members) == 27
        and set(series) == members | {"EU27"} | ({"EUH"} if historical else set()),
        "Composición UE-27 incorrecta",
    )
    require(
        codes["FRA"] == "FR" and codes["AUS"] == "AU" and codes["GBR"] == "UK",
        "Código geográfico ambiguo",
    )
    for reporter, timeline in series.items():
        require(
            set(map(int, timeline)) == set(range(1990, 2025)),
            f"Serie incompleta de {reporter}",
        )
        for year, row in timeline.items():
            require(
                all(k in codes and type(v) is int and v >= 0 for k, v in row.items()),
                f"Observación inválida: {reporter} {year}",
            )
            require(
                # France, Denmark and Czechia each have a positive residual
                # of one thousand m³ in 2024. The aggregate preserves all three.
                (
                    sum(row.values()) - 2 * row["TOTAL"] == 3
                    if reporter == "EUH" and year == "2024"
                    else abs(sum(row.values()) - 2 * row["TOTAL"]) <= 1
                ),
                f"Los socios no concilian: {reporter} {year}",
            )
    if historical:
        check_historic_union(data)
    es = series["ESP"]
    require(
        (es["2023"]["DZA"], es["2023"]["TOTAL"], es["2024"]["DZA"], es["2024"]["TOTAL"])
        == (10340177, 35261253, 11669922, 30166274),
        "Discrepancia con Eurostat en España",
    )
    if baseline:
        require("breaks" not in data, "Primera edición incompatible")
    else:
        require(
            data["breaks"]
            == {"BEL": {"2017": ["DNK", "FRA", "NLD", "NOR", "TOTAL", "GBR"]}},
            "Ruptura de serie extraviada",
        )
        require(
            any(v == 0 for y in es.values() for v in y.values()),
            "Se han perdido los ceros publicados",
        )


def check_minerals(data):
    require(
        set(data) == {"lithium", "copper", "cobalt", "nickel", "rare-earths"},
        "Minerales inesperados",
    )
    require(
        data["copper"]["CHL"] == [5510, 5300, 1940, 1700]
        and data["copper"]["PER"] == [2740, 2700, 385, 340],
        "Cobre sin conciliar",
    )
    for mineral, values in data.items():
        require(
            all(
                len(v) == 4
                and all(
                    (type(n) is int and n >= 0)
                    if j < 2 or mineral == "copper"
                    else n is None
                    for j, n in enumerate(v)
                )
                for v in values.values()
            ),
            f"Columnas de producción incorrectas: {mineral}",
        )
        for j, world in enumerate(values["WORLD"]):
            if world:
                computed = sum(v[j] for k, v in values.items() if k != "WORLD")
                require(
                    abs(computed / world - 1) < 0.035,
                    f"Revisar redondeo del agregado mundial: {mineral}",
                )


def check_monthly(data):
    series = data["series"]
    require(
        set(series) == {"ESP", "BEL", "FRA", "ITA", "NLD", "EU27"},
        "Declarantes mensuales inesperados",
    )
    require(
        data["codes"]["DZA"] == "DZ" and data["codes"]["ESP"] == "ES",
        "Códigos mensuales erróneos",
    )
    flags = 0
    conflicts = 0
    for reporter, partners in series.items():
        require(
            "TOTAL" in partners and "DZA" in partners,
            f"Falta una serie de control de {reporter}",
        )
        for key, months in partners.items():
            require(
                key in data["codes"] and len(months) == 84,
                "Serie mensual sin identificar",
            )
            for total, lng, flag in months:
                require(
                    all(n is None or type(n) is int and n >= 0 for n in [total, lng]),
                    "Volumen mensual inválido",
                )
                require(
                    type(flag) is int and 0 <= flag <= 3,
                    "Estado de revisión mensual inválido",
                )
                flags += flag.bit_count()
                if lng is not None and total is not None and lng > total:
                    conflicts += 1
    require(
        flags == 31 and conflicts == 2,
        "Revisar las observaciones provisionales e incoherencias entre productos",
    )
    for partner, expected in [
        ("DZA", (10418157, 1983733)),
        ("TOTAL", (35262751, 24647517)),
    ]:
        year = series["ESP"][partner][48:60]
        require(
            tuple(sum(r[i] for r in year) for i in [0, 1]) == expected,
            "Revisar las entradas en España de 2023",
        )
    require(
        sum(v[1] is None for v in series["ESP"]["DZA"][12:24]) == 5,
        "Se han perdido meses ausentes de 2020",
    )


def check_edition(folder, expected_revision=None):
    manifest = json.loads((folder / "manifest.json").read_bytes())
    revision = manifest.pop("revision")
    require(
        revision
        == (expected_revision or folder.name)
        == sha256(encode(manifest)).hexdigest()[:12],
        "Manifiesto de edición modificado",
    )
    if manifest.get("layer") == "observatory":
        from observatory.verify_edition import check

        return check(folder, manifest)
    monthly = revision not in (PILOT, ANNUAL)
    historical = monthly and revision != FIRST_MONTHLY
    relations = historical and revision != PRIOR
    assembly = relations and revision != FIRST_RELATIONS
    entries = assembly and revision != FIRST_ASSEMBLY
    corridors = entries and revision != FIRST_ENTRIES

    def table(name):
        blob = folder / f"{name}.bin"
        require(
            digest(blob) == manifest["files"].get(name), f"Huella incorrecta en {blob.name}"
        )
        return json.loads(gzip.decompress(blob.read_bytes()))

    matrix = set()
    if corridors:
        areas = table("market")["areas"]
        require(
            len(areas) == len(set(areas)) == 229
            and all(re.fullmatch(r"[A-Z]{3}|S19", code) for code in areas),
            "Registro de áreas comerciales incorrecto",
        )
        matrix = {"matrix-" + code for code in [*areas, "EU27"]}
    files = (
        FILES
        | ({"monthly"} if monthly else set())
        | (RELATION_TABLES if relations else set())
        | ({"assembly"} if assembly else set())
        | ({"entries"} if entries else set())
        | ({"corridors"} | matrix if corridors else set())
    )
    require(
        manifest["schema"] == 1 and set(manifest["files"]) == files,
        "Contrato de tablas incompleto",
    )
    require(
        set(manifest["sources"])
        == SOURCE_NAMES
        | ({MONTHLY} if monthly else set())
        | ({ENLARGEMENTS} if historical else set())
        | (RELATION_SOURCES if relations else set())
        | ({ASSEMBLY} if assembly else set())
        | ({ENTRIES} if entries else set())
        | ({CORRIDORS} if corridors else set()),
        "Fuente fuera del conjunto admitido",
    )
    require(
        all(v == LOCK.get(k) for k, v in manifest["sources"].items()),
        "El registro de fuentes cambió",
    )

    raw = table("catalogue")
    check_catalogue(raw, table("places"))
    check_gas(table("gas"), revision == PILOT, historical)
    check_minerals(table("minerals"))
    if monthly:
        check_monthly(table("monthly"))
    if relations:
        check_relations(table, raw)
    if assembly:
        require(
            manifest["files"]["assembly"] == LOCK[ASSEMBLY]["sha256"],
            "Cambió la tabla de coincidencias de voto",
        )
        check_assembly(table("assembly"))
    if entries:
        require(
            manifest["files"]["entries"] == LOCK[ENTRIES]["sha256"],
            "Cambió la tabla de puntos de entrada",
        )
        check_entries(table("entries"), table("capital")["assets"], table("paths"))
    if corridors:
        from check_corridors import check_corridors, check_matrix

        require(
            manifest["files"]["corridors"] == LOCK[CORRIDORS]["sha256"],
            "Cambió la tabla de corredores",
        )
        check_corridors(
            table("corridors"), table("capital")["assets"], table("entries")
        )
        check_matrix(table)
    for i in range(raw["shards"]):
        shard = table(f"power-{i}")
        require(
            set(shard) == {r[0] for r in raw["plants"][i :: raw["shards"]]},
            f"Correspondencia incorrecta de filas en power-{i}",
        )
        require(
            all(
                len(d) == 7 and len(d[5]) == 7 and len(d[6]) == 5
                for d in shard.values()
            ),
            f"Columnas de energía no admitidas en power-{i}",
        )
    print(
        f"✓ {revision} · {len(files)} tablas, 34.936 centrales, 1.081 puertos, 56 redes, gas y 5 minerales"
    )
    return files


def check_bundle(base, compiled=False):
    source_checks()
    check_cartography(base)
    folder = base / "editions"
    pointer = (folder / "current.json").read_bytes()
    active = json.loads(pointer)["revision"]
    require(re.fullmatch(r"[a-f0-9]{12}", active), "Revisión de datos inválida")
    require(
        (folder / active / "manifest.json").read_bytes() == pointer,
        "El puntero no coincide con su edición",
    )
    allowed = set(PUBLIC_ASSETS) | {"editions/current.json"}
    for sub in folder.iterdir():
        if not sub.is_dir():
            continue
        require(
            not sub.is_symlink() and re.fullmatch(r"[a-f0-9]{12}", sub.name),
            "Carpeta de datos desconocida",
        )
        files = check_edition(sub)
        allowed.add(f"editions/{sub.name}/manifest.json")
        allowed.update(f"editions/{sub.name}/{k}.bin" for k in files)
    if compiled:
        allowed.update({"index.html", "licenses.md"})
        for file in (base / "assets").iterdir():
            require(
                re.fullmatch(r"[\w.-]+-[\w-]{8}\.(?:js|css|woff2)", file.name),
                f"Revisar el paquete {file.name}",
            )
            allowed.add("assets/" + file.name)
        require(
            (base / "licenses.md").stat().st_size > 100,
            "Faltan las licencias del código",
        )
        require(
            (base / "editions/current.json").read_bytes()
            == (PUBLIC / "editions/current.json").read_bytes(),
            "Compilación obsoleta",
        )
    files = set()
    for path in base.rglob("*"):
        require(not path.is_symlink(), f"Enlace simbólico no permitido: {path}")
        if path.is_file():
            files.add(path.relative_to(base).as_posix())
    require(
        files == allowed,
        f"Archivos fuera del contrato de publicación: {sorted(files ^ allowed)}",
    )
    print(
        f"✓ {base.name} · edición activa {active}, {len(files)} archivos admitidos y {len(LOCK)} fuentes registradas"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dist",
        action="store_true",
        help="Comprobar la salida de Vite en vez de public",
    )
    options = parser.parse_args()
    check_bundle(PUBLIC.parent / "dist" if options.dist else PUBLIC, options.dist)
