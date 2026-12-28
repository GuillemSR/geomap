"""Spanish domestic indicators, with explicit frequencies and no synthetic observations."""

import csv
import io
import json
import tarfile
from collections import defaultdict
from datetime import date

from .engine import HERE, START, VINTAGE

MS = "ms.tar.gz"
ORIGINS = {
    "ine": (
        "INE",
        "INEbase · economía y sociedad",
        "https://www.ine.es/",
        "Instituto Nacional de Estadística · INE.ES. Selección de series nacionales y autonómicas.",
    ),
    "bde": (
        "Banco de España",
        "Boletín estadístico e indicadores económicos",
        "https://www.bde.es/webbe/es/estadisticas/",
        "Banco de España, con los proveedores identificados en el Boletín estadístico. Comprueba el perímetro y las condiciones de reutilización de cada serie.",
    ),
    "ecb": (
        "BCE",
        "ECB Data Portal",
        "https://data.ecb.europa.eu/",
        "European Central Bank, ECB Data Portal. Datos publicados, adaptaciones de GeoMap.",
    ),
    "oilbulletin": (
        "Comisión Europea",
        "Weekly Oil Bulletin",
        "https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en",
        "Comisión Europea, Dirección General de Energía. Selección de España y medias de observaciones semanales calculadas por GeoMap.",
    ),
    "ree": (
        "Red Eléctrica",
        "Datos del sistema eléctrico",
        "https://www.ree.es/es/datos",
        "Red Eléctrica · REData. Consulta local, revisar condiciones de reutilización de la fuente.",
    ),
    "segsocial": (
        "Seguridad Social",
        "Afiliación al sistema de la Seguridad Social",
        "https://www.seg-social.es/wps/portal/wss/internet/EstadisticasPresupuestosEstudios/Estadisticas",
        "Estadísticas de la Tesorería General de la Seguridad Social.",
    ),
    "bel": (
        "Ministerio de Trabajo",
        "Boletín de Estadísticas Laborales",
        "https://www.mites.gob.es/estadisticas/bel/",
        "Ministerio de Trabajo y Economía Social, Boletín de Estadísticas Laborales.",
    ),
    "afiliacion": (
        "Seguridad Social",
        "Afiliación por provincias",
        "https://www.seg-social.es/wps/portal/wss/internet/EstadisticasPresupuestosEstudios/Estadisticas",
        "Tesorería General de la Seguridad Social.",
    ),
    "eurostat": (
        "Eurostat",
        "Eurostat · tablas de España",
        "https://ec.europa.eu/eurostat/databrowser/",
        "Unión Europea, Eurostat. Elaboración de GeoMap, no avalada por Eurostat.",
    ),
    "oecd": (
        "OCDE",
        "OECD Data Explorer · España",
        "https://data-explorer.oecd.org/",
        "OCDE · OECD Data Explorer. Respetar los derechos de terceros de cada indicador.",
    ),
}


class StatisticalExtract:
    """The archive is treated strictly as data; read selected members without extracting files."""

    def __init__(self, path):
        self.items = {}
        self.catalog = {}
        with tarfile.open(path, "r:gz") as archive:
            for info in archive:
                if not info.isfile():
                    continue
                key = info.name.split("/", 1)[-1]
                if key != "data/catalog.json" and not (
                    key.startswith("data/series/") and key.endswith(".csv")
                ):
                    continue
                assert info.size < 2_000_000 and "/../" not in key
                if key == "data/catalog.json":
                    self.catalog = json.loads(archive.extractfile(info).read())
                else:
                    name = key[12:-4]
                    assert name not in self.items
                    self.items[name] = archive.extractfile(info).read()
        assert self.catalog and self.items

    def info(self, key):
        d = self.catalog[key]
        assert d["status"] == "ok" and d["fetched_at"][:10] <= VINTAGE, key
        origin, series, params, multiplier = json.loads(d["signature"])
        return origin, series, params, multiplier

    def values(self, key):
        src = io.StringIO(self.items[key].decode("utf-8-sig"))
        rows = csv.DictReader(src)
        assert rows.fieldnames == ["date", "value"]
        data = {}
        for record in rows:
            p = record["date"]
            assert p not in data and p <= VINTAGE, (key, p)
            if record["value"]:
                data[p] = float(record["value"])
        assert (
            min(data) == self.catalog[key]["first_date"]
            and max(data) == self.catalog[key]["last_date"]
        ), key
        return data

    def observations(self, key, freq, transform=""):
        values = self.values(key)
        periods = defaultdict(list)
        for dt, value in values.items():
            stamp = date.fromisoformat(dt)
            if stamp.year < START:
                continue
            if freq == "A":
                p = dt[:4]
            elif freq == "Q":
                p = f"{dt[:4]}-Q{(stamp.month - 1) // 3 + 1}"
            elif freq == "M":
                p = dt[:7]
            else:
                raise ValueError(freq)
            periods[p].append(value)
        result = {}
        for p, cells in sorted(periods.items()):
            if transform == "weekly":
                if p >= VINTAGE[:7] or len(cells) < 4:
                    continue
                assert len(cells) <= 5, (key, p)
                result[p] = sum(cells) / len(cells)
            elif transform == "daily":
                if p >= VINTAGE[:7] or len(cells) < 16:
                    continue
                assert len(cells) <= 31
                result[p] = sum(cells) / len(cells)
            else:
                assert len(cells) == 1, (key, p, cells)
                result[p] = cells[0]
        if transform == "year":
            return {
                p: 100 * (v / result[prior] - 1)
                for p, v in result.items()
                if result.get(prior := str(int(p[:4]) - 1) + p[4:], 0) > 0
            }
        if transform == "quarter":
            assert freq == "Q"

            def lastq(p):
                return (
                    str(int(p[:4]) - 1) + "-Q4" if p.endswith("Q1") else p[:6] + str(int(p[6]) - 1)
                )

            return {
                p: 100 * (v / result[lastq(p)] - 1)
                for p, v in result.items()
                if result.get(lastq(p), 0) > 0
            }
        assert transform in ("", "weekly", "daily")
        return result


def es_source(db, provider):
    key = "es-" + provider
    if key not in db.sources:
        name, title, url, credit = ORIGINS[provider]
        db.source(
            key,
            name,
            title,
            "Macroscope Spain · copia de diciembre de 2026",
            url,
            credit + " Copia estadística versionada por EnriqueChueca93/macroscope-spain.",
            [MS],
        )
    return key


def macroscope(db, dictionary="national.psv"):
    extract = StatisticalExtract(db.raw(MS))
    section = None
    regional = {
        "es-unemployment": "unemployment",
        "es-cpi": "cpi",
        "es-gdp-index": "gdp_per_head",
        "es-hpi": "house_prices",
        "es-pension-avg": "pension_avg_reg",
        "es-pensions": "pensions_reg",
        "es-retirement-avg": "retirement_avg_reg",
    }
    for line in (HERE / dictionary).read_text(encoding="utf-8").splitlines():
        if line.startswith("["):
            section = line[1:-1]
        elif line and not line.startswith("#"):
            key, raw, provider, title, unit, freq, digits, change, op, coef, definition = (
                line.split("|")
            )
            org, ref, params, mult = extract.info(raw)
            assert org == provider and org in ORIGINS, (raw, org)
            values = extract.observations(raw, freq, op)
            code = str(ref) if ref else raw
            if params:
                code += " · " + ", ".join(f"{k}={v}" for k, v in sorted(params.items()))
            item = db.series(
                key,
                section,
                title,
                unit,
                es_source(db, org),
                code,
                definition,
                freq=freq,
                digits=int(digits),
                change=change or None,
                group=raw,
                breaks=["2021-Q1"]
                if key in {"es-unemployment", "es-employed", "es-temporary-rate"}
                else None,
            )
            item.meta["origin"] = (
                "data/series/"
                + raw
                + ".csv · "
                + extract.catalog[raw]["fetched_at"][:10]
                + " · factor de origen "
                + str(mult)
                + " · factor GeoMap "
                + (coef or "1")
            )
            if org == "ecb" and "/" in str(ref):
                item.meta["url"] = "https://data.ecb.europa.eu/data/datasets/" + str(ref).replace(
                    "/", "/" + str(ref).split("/")[0] + ".", 1
                )
            for period, v in values.items():
                item.put("ESP", period, v * float(coef or 1), "i" if op else "")
            if key not in regional:
                continue
            slugs = [
                "andalucia",
                "aragon",
                "asturias",
                "baleares",
                "canarias",
                "cantabria",
                "castilla_leon",
                "castilla_mancha",
                "cataluna",
                "valenciana",
                "extremadura",
                "galicia",
                "madrid",
                "murcia",
                "navarra",
                "pais_vasco",
                "rioja",
            ]
            # Ceuta and Melilla share a single line in the pensions tables. Never split the total.
            item.meta["codes"] = {"ESP": code}
            item.meta["note"] += (
                " Hay series diferenciadas para las 17 comunidades. Ceuta y Melilla quedan fuera de este desglose."
            )
            item.meta["origin"] = (
                "Macroscope Spain · data/series · "
                + regional[key]
                + " por comunidad · factor de conversión "
                + (coef or "1")
            )
            for number, slug in enumerate(slugs, 1):
                name = regional[key] + "_" + slug
                a = "A" + str(number).zfill(2)
                provider0, ref0, params0, scale = extract.info(name)
                assert provider0 == org and scale == mult, name
                suffix = (
                    " · " + ", ".join(f"{k}={v}" for k, v in sorted(params0.items()))
                    if params0
                    else ""
                )
                item.meta["codes"][a] = str(ref0) + suffix
                for p, v in extract.observations(name, freq, op).items():
                    item.put(a, p, v * float(coef or 1), "i" if op else "")


def reservoirs(db):
    file = "ot-embalses-historico.csv"
    src = db.source(
        "reservoirs",
        "MITECO",
        "Boletín hidrológico",
        "Archivo histórico · España",
        "https://www.miteco.gob.es/es/agua/temas/evaluacion-de-los-recursos-hidricos/boletin-hidrologico.html",
        "Ministerio para la Transición Ecológica y el Reto Demográfico. Elaboración mensual de GeoMap sobre la copia versionada por manuel-cerezo/opendata.",
        [file],
    )
    fill = db.series(
        "es-water",
        "climate",
        "Reserva hídrica embalsada",
        "% capacidad",
        src,
        "España (%)",
        "Porcentaje almacenado sobre capacidad de los embalses incluidos en el boletín. Último parte disponible de cada mes cerrado.",
        freq="M",
        digits=1,
    )
    amount = db.series(
        "es-reservoir",
        "climate",
        "Agua embalsada",
        "hm³",
        src,
        "España — Agua embalsada (hm³)",
        "Volumen comunicado en el último parte del mes cerrado. La capacidad del conjunto de embalses puede variar.",
        freq="M",
        digits=0,
    )
    latest = {}
    for row in db.csv(file, delimiter=";"):
        stamp = row["Fecha"]
        assert date.fromisoformat(stamp).isoformat() == stamp
        if stamp[:7] >= VINTAGE[:7] or stamp[:4] < str(START):
            continue
        if stamp > latest.get(stamp[:7], ("",))[0]:
            latest[stamp[:7]] = stamp, row
    for period, (stamp, row) in sorted(latest.items()):
        for item in (fill, amount):
            value = row[item.meta["code"]].strip().replace(",", ".")
            if value:
                item.put("ESP", period, float(value), "i")


def build(db):
    macroscope(db)
    reservoirs(db)
