"""Cross-country indicators. Keep survey results, national accounts and estimates separate."""

import csv
import io
import re
from collections import defaultdict
from zipfile import ZipFile

from .engine import HERE, START, iso


def dictionary(include_income=True):
    topic = None
    raw = (HERE / "global.psv").read_text(encoding="utf-8")
    if include_income:
        raw += "\n" + (HERE / "income-global.psv").read_text(encoding="utf-8")
    for line in raw.splitlines():
        if line.startswith("["):
            topic = line[1:-1]
        elif line and not line.startswith("#"):
            key, code, name, unit, digits, change, note = line.split("|")
            yield key, topic, code, name, unit, int(digits), change or None, note


def pyramid_counts(total, shares):
    """Integer estimates preserving the published total by sex (largest remainders)."""
    if len(shares) != 17 or not total or abs(sum(shares) - 100) > 0.02:
        return None
    assert min(shares) >= 0
    exact = [total * share / sum(shares) for share in shares]
    result = list(map(int, exact))
    order = sorted(range(17), key=lambda i: result[i] - exact[i])
    for i in order[: total - sum(result)]:
        result[i] += 1
    assert sum(result) == total
    return result


def wdi(db, include_income=True):
    name = "wdi.zip"
    key = db.source(
        "wdi",
        "Banco Mundial",
        "Indicadores del Desarrollo Mundial",
        "WDI · archivo de abril de 2026",
        "https://databank.worldbank.org/source/world-development-indicators",
        "Banco Mundial y productores de cada serie · CC BY 4.0. Selección, traducción y cálculos de GeoMap. Las magnitudes grandes pueden estar redondeadas en el archivo.",
        [name],
    )
    db.countries["CHI"] = "Islas del Canal"
    windows = [f"{i:02}{i + 4:02}" for i in range(0, 80, 5)] + ["80UP"]
    codes = {
        sex: ["SP.POP.TOTL." + sex + ".IN"] + [f"SP.POP.{age}.{sex}.5Y" for age in windows]
        for sex in ("MA", "FE")
    }
    age_codes = set().union(*codes.values())
    pyramid = defaultdict(dict)
    series = {}
    with ZipFile(db.raw(name)) as archive:

        def records(file):
            with (
                archive.open(file + ".csv") as raw,
                io.TextIOWrapper(raw, "utf-8-sig", newline="") as src,
            ):
                yield from csv.DictReader(src)

        economies = {d["Country Code"] for d in records("WDICountry") if d["Region"]}
        assert len(economies) == 217
        assert all(iso(k) in db.countries for k in economies)
        meta = {r["Series Code"]: r for r in records("WDISeries")}
        for ident, topic, code, title, unit, digits, change, note in dictionary(include_income):
            assert code in meta and code not in series, code
            info = meta[code]
            assert info["License Type"] == "CC BY-4.0", code
            item = db.series(
                ident,
                topic,
                title,
                unit,
                key,
                code,
                note,
                digits=digits,
                change=change,
                url="https://datos.bancomundial.org/indicador/" + code,
            )
            # Credit each statistical producer in the source panel and downloaded records.
            producers = [
                part.split(", uri:")[0].split(", publisher:")[0]
                for part in re.split(r";\s*\n", info["Source"])
            ]
            item.meta["origin"] = " · ".join(
                dict.fromkeys(" ".join(t.split()) for t in producers if t)
            )
            series[code] = item
        assert all(meta[c]["License Type"] == "CC BY-4.0" for c in age_codes)
        with (
            archive.open("WDICSV.csv") as raw,
            io.TextIOWrapper(raw, "utf-8-sig", newline="") as src,
        ):
            rows = csv.reader(src)
            header = next(rows)
            assert header[:4] == [
                "Country Name",
                "Country Code",
                "Indicator Name",
                "Indicator Code",
            ]
            periods = [
                (i, s) for i, s in enumerate(header) if s.isdigit() and START <= int(s) <= 2025
            ]
            for row in rows:
                _, country, _, code = row[:4]
                if country not in economies and country != "WLD":
                    continue
                area = iso(country)
                if code in age_codes:
                    pyramid[area][code] = {p: float(row[i]) for i, p in periods if row[i]}
                if code in series:
                    flag = "e" if "ILOEST" in series[code].meta["origin"] else ""
                    for i, p in periods:
                        if row[i]:
                            series[code].put(area, p, row[i], flag)
    for k, item in series.items():
        assert len(item.rows) > 20, k
    ages = {}
    for area, metrics in sorted(pyramid.items()):
        periods = set.intersection(*(set(metrics.get(k, {})) for k in age_codes))
        output = {}
        for p in sorted(periods):
            pair = []
            for group in codes.values():
                n, *shares = (metrics[k][p] for k in group)
                counts = pyramid_counts(round(n), shares)
                if counts:
                    pair.append(counts)
            if len(pair) == 2:
                output[p] = pair
        if output:
            ages[area] = output
    assert len(ages) >= 200
    db.pyramids["world"] = {
        "source": key,
        "code": "SP.POP.*.5Y · SP.POP.TOTL.*.IN",
        "note": "Estimación a mitad de año. GeoMap aplica la distribución por edad de cada sexo a su población y reparte el redondeo por restos mayores. La última franja agrupa 80 años o más.",
        "countries": len(ages),
        "bins": 17,
    }
    db.table("ob-pyramid-world", ages)


WEO = {
    "NGDPD": (
        "gdp-imf",
        "accounts",
        "PIB nominal en dólares",
        "mil M USD",
        "Valor corriente de la producción interior convertido a dólares.",
    ),
    "NGDP_RPCH": (
        "growth-imf",
        "accounts",
        "Crecimiento real del PIB",
        "%",
        "Tasa anual del PIB a precios constantes en moneda nacional.",
    ),
    "NGDPDPC": (
        "person-imf",
        "accounts",
        "PIB nominal por persona",
        "USD/hab.",
        "Producto interior bruto corriente dividido entre la población.",
    ),
    "NID_NGDP": (
        "invest-imf",
        "accounts",
        "Inversión total",
        "% PIB",
        "Formación bruta de capital, incluida la variación de inventarios.",
    ),
    "NGSD_NGDP": (
        "save-imf",
        "accounts",
        "Ahorro nacional bruto",
        "% PIB",
        "Ahorro de empresas, hogares y sector público en relación con el PIB.",
    ),
    "PCPIPCH": (
        "inflation-imf",
        "prices",
        "Inflación media anual",
        "%",
        "Cambio porcentual del índice medio de precios de consumo respecto al año anterior.",
    ),
    "PCPIEPCH": (
        "inflation-end",
        "prices",
        "Inflación al cierre del año",
        "%",
        "Variación del nivel de precios entre los cierres de dos ejercicios.",
    ),
    "LUR": (
        "unemployment-imf",
        "work",
        "Tasa de desempleo nacional",
        "%",
        "Población en paro sobre la población activa. La definición de las encuestas nacionales puede variar.",
    ),
    "LE": (
        "employed-imf",
        "work",
        "Personas ocupadas",
        "M personas",
        "Empleo en millones de personas según las definiciones nacionales.",
    ),
    "GGR_NGDP": (
        "gov-income",
        "public",
        "Ingresos públicos",
        "% PIB",
        "Ingresos del conjunto de las administraciones públicas, incluidas las cotizaciones sociales.",
    ),
    "GGX_NGDP": (
        "gov-expense",
        "public",
        "Gasto público",
        "% PIB",
        "Gasto total de las administraciones públicas, incluida la inversión.",
    ),
    "GGXCNL_NGDP": (
        "gov-balance",
        "public",
        "Saldo público",
        "% PIB",
        "Capacidad de financiación si es positivo y necesidad si es negativo. Incluye pagos de intereses.",
    ),
    "GGXONLB_NGDP": (
        "primary-balance",
        "public",
        "Saldo primario",
        "% PIB",
        "Saldo de las administraciones públicas descontando los intereses netos de la deuda.",
    ),
    "GGXWDG_NGDP": (
        "debt",
        "public",
        "Deuda pública bruta",
        "% PIB",
        "Pasivos brutos de las administraciones públicas. La cobertura de entidades e instrumentos puede variar por país.",
    ),
    "GGXWDN_NGDP": (
        "net-debt",
        "public",
        "Deuda pública neta",
        "% PIB",
        "Deuda bruta menos activos financieros correspondientes a instrumentos de deuda.",
    ),
    "BCA_NGDPD": (
        "current-imf",
        "external",
        "Saldo por cuenta corriente",
        "% PIB",
        "Bienes, servicios, renta primaria y secundaria netos del exterior.",
    ),
    "TX_RPCH": (
        "exports-change",
        "external",
        "Volumen de exportaciones",
        "%",
        "Variación real anual de las exportaciones de bienes y servicios.",
    ),
    "TM_RPCH": (
        "imports-change",
        "external",
        "Volumen de importaciones",
        "%",
        "Variación real anual de las importaciones de bienes y servicios.",
    ),
}


def imf(db):
    from python_calamine import CalamineWorkbook

    path = "imf-WEOOct2026all.xlsx"
    key = db.source(
        "weo",
        "FMI",
        "Perspectivas de la economía mundial",
        "WEO · octubre de 2026",
        "https://www.imf.org/en/Publications/WEO/weo-database/2026/October",
        "Fondo Monetario Internacional · World Economic Outlook Database, October 2026. Selección para investigación. Revisa las condiciones del FMI antes de redistribuir.",
        [path],
    )
    series = {
        code: db.series(
            ident,
            topic,
            title,
            unit,
            key,
            code,
            note + " Solo hasta el último ejercicio observado que declara el FMI para esa serie.",
            digits=0 if unit == "USD/hab." else 2,
        )
        for code, (ident, topic, title, unit, note) in WEO.items()
    }
    wb = CalamineWorkbook.from_path(str(db.raw(path)))
    assert "October 2026 WEO" in wb.sheet_names
    rows = wb.get_sheet_by_name("Countries").iter_rows()
    header = next(rows)
    assert header[15] == "LATEST_ACTUAL_ANNUAL_DATA" and header[4] == "INDICATOR.ID"
    cols = [
        (i, int(y))
        for i, y in enumerate(header)
        if isinstance(y, (int, float)) and START <= y <= 2025
    ]
    assert len(cols) == 2025 - START + 1
    outside_calendar = defaultdict(set)
    for row in rows:
        code = row[4]
        if code not in series or row[15] in ("", None):
            continue
        area = iso(row[2])
        if area not in db.countries:
            continue
        marker = str(row[15]).strip().removesuffix(".0")
        if not re.fullmatch(r"(19|20)\d{2}", marker):
            outside_calendar[series[code].meta["id"]].add(area)
            continue
        for i, year in cols:
            if year <= int(marker) and type(row[i]) in (int, float):
                series[code].put(area, year, row[i])
    for ident, areas in sorted(outside_calendar.items()):
        db.audit.append(
            {
                "id": ident,
                "areas": sorted(areas),
                "reason": "El último año observado no se identifica con un año natural. Se omite la serie de estos países para evitar mezclar ejercicios.",
            }
        )


def build(db, include_income=True):
    wdi(db, include_income)
    imf(db)
