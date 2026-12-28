"""Join on INE codes. Codes are text throughout, including the leading zeroes."""

from collections import defaultdict

# Autonomous community or city, then the INE province codes belonging to it.
GROUPS = {
    "01": "04 11 14 18 21 23 29 41",
    "02": "22 44 50",
    "03": "33",
    "04": "07",
    "05": "35 38",
    "06": "39",
    "07": "05 09 24 34 37 40 42 47 49",
    "08": "02 13 16 19 45",
    "09": "08 17 25 43",
    "10": "03 12 46",
    "11": "06 10",
    "12": "15 27 32 36",
    "13": "28",
    "14": "30",
    "15": "31",
    "16": "01 20 48",
    "17": "26",
    "18": "51",
    "19": "52",
}
REGION = {p: c for c, group in GROUPS.items() for p in group.split()}
assert sorted(REGION) == [f"{i:02}" for i in range(1, 53)]
INE = "https://www.ine.es/"
CREDIT = (
    "Instituto Nacional de Estadística · INE.ES. Selección de GeoMap a partir de tablas públicas."
)


def geography(db):
    files = [
        "dv-dat-catalog.json",
        "dv-cru-radar.json",
        "map-municipios.geojson",
        "cat-divisions-administratives-v2r2-municipis-50000-20260120.json",
        "map-comunidades.geojson",
        "map-provincias.geojson",
    ]
    db.source(
        "geography",
        "IGN · ICGC",
        "Términos municipales y comarcas",
        "BDDAE · ICGC v2r2 · códigos INE",
        "https://centrodedescargas.cnig.es/",
        "Límites adaptados del IGN, CC BY 4.0, scne.es, y del Institut Cartogràfic i Geològic de Catalunya. Generalización de GeoMap. Canarias, Ceuta y Melilla en recuadros. Sin valor administrativo. Mundo a partir de Natural Earth, dominio público, con proyección Equal Earth.",
        files,
    )
    catalog = db.json(files[0])
    radar = db.json(files[1])
    comarques = {}
    from .boundaries import cartography, features, world

    local = db.raw(files[3])
    for row in features(local):
        info = row["properties"]
        c, p = info["CODICOMAR"], info["CODIMUNI"][:5]
        assert p not in comarques and len(c) == 2
        comarques[p] = "C" + c
        name = info["NOMCOMAR"]
        db.zones["C" + c] = [name, "A09"]
    for item in catalog["ccaa"]:
        c = item["code"]
        if c != "00":
            db.zones["A" + c] = [item["name"], "ESP"]
    for item in catalog["provincias"]:
        p = item["code"]
        if p != "00":
            db.zones["P" + p] = [item["name"], "A" + REGION[p]]
    for p, item in sorted(radar["munis"].items()):
        assert len(p) == 5 and p[:2] == item[1] and "P" + p[:2] in db.zones
        db.zones["M" + p] = [item[0], "P" + p[:2]] + ([comarques[p]] if p in comarques else [])
    assert len(comarques) == 947 and set(comarques) <= radar["munis"].keys()
    assert len(radar["munis"]) == 8135
    world(db)
    cartography(
        db,
        features(db.raw(files[2])),
        features(local),
        features(db.raw(files[4])),
        features(db.raw(files[5])),
    )
    return radar


def counties(db, series, key, title, *, minimum=None):
    """Sum a comarca only if every municipality in the reference geography reported."""
    members = defaultdict(list)
    for area, zone in db.zones.items():
        if len(area) == 6 and area.startswith("M") and len(zone) == 3:
            members[zone[2]].append(area)
    spec = series.meta
    item = db.series(
        key,
        spec["topic"],
        title,
        spec["unit"],
        spec["source"],
        spec["code"] + " · suma municipal",
        "Cálculo de GeoMap con la delimitación comarcal de 2026. Solo se publica cuando todos los municipios de la comarca tienen dato. "
        + spec["note"],
        freq=spec["freq"],
        digits=spec["digits"],
        change=spec["change"],
        inputs=spec.get("inputs"),
    )
    for area, towns in sorted(members.items()):
        dates = set.intersection(*(set(series.rows.get(m, {})) for m in towns))
        for p in sorted(dates):
            if not minimum or p >= minimum:
                item.put(area, p, sum(series.rows[m][p] for m in towns), "i")
    return item


def population(db, radar):
    raw = "dv-cru-vaciado.json"
    d = db.json(raw)
    source = db.source(
        "padron",
        "INE",
        "Padrón municipal y Directorio Central de Empresas",
        "Copia de diciembre de 2026 · DatoVivo",
        INE,
        CREDIT,
        [raw],
    )
    pop = db.series(
        "town-pop",
        "people",
        "Población empadronada",
        "personas",
        source,
        "DPOP · cifras oficiales del padrón",
        "Habitantes inscritos a 1 de enero. El mapa mantiene el término actual del municipio. Las fusiones y segregaciones pueden producir saltos.",
        digits=0,
    )
    firms = db.series(
        "town-firms",
        "accounts",
        "Empresas activas",
        "empresas",
        source,
        "DIRCE · empresas por municipio",
        "Empresas con domicilio en el municipio. El cambio de definición de empresa activa en 2023 limita la comparación histórica.",
        digits=0,
        breaks=["2023"],
    )
    for code, (p_code, d_code, population, companies, *_) in sorted(d["munis"].items()):
        if code not in radar["munis"]:
            continue
        area = "M" + code
        assert p_code is None or p_code.startswith("DPOP")
        assert d_code is None or d_code.startswith("DIR")
        if population is not None:
            for year, value in zip(d["years"], population, strict=True):
                pop.put(area, year, value)
        if companies is not None:
            for year, value in zip(d["dirYears"], companies, strict=True):
                firms.put(area, year, value, "b" if str(year) == "2023" else "")
    counties(db, pop, "county-pop", "Población empadronada", minimum="2015")
    counties(db, firms, "county-firms", "Empresas activas", minimum="2023")
    return pop


def catalonia(db, pop):
    raw = "ml-municipis.json"
    d = db.json(raw)
    src = db.source(
        "idescat",
        "Idescat",
        "El municipi en xifres",
        d["fetchedAt"] + " · Cataluña",
        "https://www.idescat.cat/emex/",
        "Institut d’Estadística de Catalunya · El municipi en xifres. Extracto y traducción de GeoMap.",
        [raw],
    )
    gdp = db.series(
        "cat-gdp",
        "accounts",
        "PIB municipal por habitante",
        "€/hab.",
        src,
        "PIB per habitant",
        "Actividad productiva localizada en el municipio dividida por población. Se publica para una parte de los municipios. Los desplazamientos de trabajadores influyen en el cociente.",
        digits=0,
    )
    income = db.series(
        "cat-income",
        "living",
        "Renta familiar disponible bruta",
        "€/hab.",
        src,
        "RFDB per habitant",
        "Recursos disponibles de las familias residentes tras impuestos y transferencias, por habitante. Cobertura según el tamaño de población.",
        digits=0,
    )
    ist = db.series(
        "cat-ist",
        "living",
        "Índice socioeconómico territorial",
        "Cataluña = 100",
        src,
        "IST",
        "Índice sintético de situación laboral, educación, inmigración y renta. Cien representa el valor de referencia catalán.",
        digits=1,
        change="absolute",
    )
    density = db.series(
        "cat-density",
        "people",
        "Densidad municipal",
        "hab./km²",
        src,
        "Densitat",
        "Población municipal sobre la superficie de referencia del término.",
        digits=1,
    )
    ids = set()
    for town in d["municipalities"]:
        area = "M" + town["ine"]
        assert area not in ids and len(db.zones[area]) == 3 and area[1:] == town["id"][:5]
        ids.add(area)
        if town["population"] is not None:
            reported = pop.rows.get(area, {}).get(str(town["populationYear"]))
            assert reported is not None, area
        density.put(area, town["populationYear"], town["density"])
        gdp.put(area, town["pibYear"], town["pibPerCapita"])
        income.put(area, town["rfdbYear"], town["rfdbPerCapita"])
        ist.put(area, town["istYear"], town["ist"])
    assert len(ids) == 947


def ages(db):
    source = db.source(
        "ecp",
        "INE",
        "Estadística Continua de Población",
        "1 de enero de 2026 · copia de DatoVivo",
        INE,
        CREDIT,
        ["dv-viz-edades-provincias.json", "dv-viz-piramide.json"],
    )
    by_province = db.json("dv-viz-edades-provincias.json")
    historic = db.json("dv-viz-piramide.json")
    assert by_province["date"] == "2026-01-01"
    matrix = {}

    def bands(values):
        assert len(values) == 101 and all(isinstance(v, int) and v >= 0 for v in values)
        return [sum(values[i : i + 5]) for i in range(0, 101, 5)]

    for year, h, m in zip(historic["years"], historic["men"], historic["women"], strict=True):
        if 1990 <= year <= historic["obsLast"]:
            matrix.setdefault("ESP", {})[str(year)] = [bands(h), bands(m)]
    for code, data in by_province["ages"].items():
        if code == "00":
            continue
        matrix["P" + code] = {"2026": [bands(data["H"]), bands(data["M"])]}
    for reg, group in GROUPS.items():
        records = [matrix["P" + prov]["2026"] for prov in group.split()]
        pair = [
            [sum(col) for col in zip(*(rec[s] for rec in records), strict=True)] for s in (0, 1)
        ]
        matrix["A" + reg] = {"2026": pair}
    assert sum(map(sum, matrix["ESP"]["2026"])) == historic["obsTotalLast"]
    assert sum(sum(map(sum, matrix["P" + p]["2026"])) for p in REGION) == historic["obsTotalLast"]
    note = "Población a 1 de enero. GeoMap agrupa edades simples en tramos de cinco años y suma las provincias de cada comunidad. La última franja incluye 100 años o más. Se excluyen proyecciones."
    db.pyramids["spain"] = {
        "source": source,
        "bins": 21,
        "countries": len(matrix),
        "code": "ECP · sexo y edad a 1 de enero",
        "note": note,
    }
    db.table("ob-pyramid-spain", matrix)
    for ident, title, unit, precision, fn in [
        ("es-pop", "Población residente a 1 de enero", "personas", 0, lambda v, t: t),
        ("es-young", "Menores de 15 años", "%", 2, lambda v, t: sum(v[:3]) * 100 / t),
        ("es-seniors", "Población de 65 años o más", "%", 2, lambda v, t: sum(v[13:]) * 100 / t),
        ("es-old", "Población de 80 años o más", "%", 2, lambda v, t: sum(v[16:]) * 100 / t),
        (
            "es-age-ratio",
            "Mayores por cada cien menores",
            "por 100",
            1,
            lambda v, t: sum(v[13:]) * 100 / sum(v[:3]),
        ),
    ]:
        detail = (
            "Personas de 65 años o más por cada 100 menores de 15 años. "
            if ident == "es-age-ratio"
            else ""
        )
        item = db.series(
            ident,
            "people",
            title,
            unit,
            source,
            "ECP · sexo y edad",
            detail + note,
            digits=precision,
        )
        for area, data in sorted(matrix.items()):
            for p, pair in sorted(data.items()):
                values = [sum(col) for col in zip(*pair, strict=True)]
                item.put(
                    area,
                    p,
                    fn(values, sum(values)),
                    "i" if area.startswith("A") or ident != "es-pop" else "",
                )


def build(db):
    radar = geography(db)
    pop = population(db, radar)
    catalonia(db, pop)
    ages(db)
