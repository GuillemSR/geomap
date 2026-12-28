"""Comparative series with common definitions and explicitly selected dimensions."""

from collections import defaultdict
from datetime import date

from .engine import START, iso

EU_CREDIT = (
    "Unión Europea, Eurostat. Reutilización con indicación de la fuente y de los cambios. "
    "La selección y traducción de GeoMap no implican respaldo de Eurostat."
)
EU_URL = "https://ec.europa.eu/eurostat/databrowser/view/"


def european(db):
    # Leave observation-status letters attached to the individual reference periods.
    configs = [
        (
            "eh-nrg_ind_id.csv.gz",
            "nrg_ind_id",
            "energy",
            "A",
            [
                (
                    "eu-dependence",
                    "Dependencia energética",
                    "%",
                    {"siec": "TOTAL", "unit": "PC"},
                    "Importaciones netas respecto a energía bruta disponible. Incluye ajustes de existencias y búnkeres. Los países exportadores netos pueden registrar un valor negativo.",
                ),
                (
                    "eu-gas",
                    "Dependencia del gas natural",
                    "%",
                    {"siec": "G3000", "unit": "PC"},
                    "Importaciones menos exportaciones de gas sobre gas disponible. Un almacenamiento excepcional puede llevar la cifra por encima del 100 %.",
                ),
            ],
        ),
        (
            "eh-nrg_ind_ren.csv.gz",
            "nrg_ind_ren",
            "energy",
            "A",
            [
                (
                    "eu-renewable",
                    "Renovables en el consumo final bruto",
                    "%",
                    {"nrg_bal": "REN", "unit": "PC"},
                    "Cuota armonizada según la directiva europea sobre energías renovables. Incluye electricidad, calor y transporte.",
                )
            ],
        ),
        (
            "eh-ilc_mdes01.csv.gz",
            "ilc_mdes01",
            "living",
            "A",
            [
                (
                    "eu-heat",
                    "Hogares sin calefacción suficiente",
                    "% personas",
                    {"hhcomp": "TOTAL", "rskpovth": "TOTAL", "unit": "PC"},
                    "Población que declara no poder mantener la vivienda a temperatura adecuada en invierno. Encuesta EU-SILC.",
                )
            ],
        ),
        (
            "eh-prc_hicp_manr.csv.gz",
            "prc_hicp_manr",
            "prices",
            "M",
            [
                (
                    "eu-cpi",
                    "Índice armonizado de precios de consumo",
                    "%",
                    {"unit": "RCH_A", "coicop": "CP00"},
                    "Tasa interanual del índice armonizado de precios de consumo, clasificación anterior al cambio de 2026.",
                ),
                (
                    "eu-fuel",
                    "Electricidad, gas y otros combustibles",
                    "%",
                    {"unit": "RCH_A", "coicop": "CP045"},
                    "Variación interanual del IPCA de suministros energéticos de la vivienda.",
                ),
            ],
        ),
        (
            "est-ilc_di03_linear_2_0.csv",
            "ilc_di03",
            "living",
            "A",
            [
                (
                    "eu-median-pps",
                    "Renta mediana en poder de compra",
                    "PPA/año",
                    {"unit": "PPS", "statinfo": "MED_EI", "sex": "T", "age": "TOTAL"},
                    "Renta mediana por unidad de consumo en estándares de poder adquisitivo. El año es el de la encuesta.",
                )
            ],
        ),
        (
            "house-house_price_index_q.csv",
            "prc_hpi_q",
            "homes",
            "Q",
            [
                (
                    "eu-hpi",
                    "Precios de compraventa de vivienda",
                    "%",
                    {"purchase": "TOTAL", "unit": "RCH_A"},
                    "Variación interanual del índice de precios de compra de viviendas nuevas y usadas por hogares.",
                ),
                (
                    "eu-home-index",
                    "Índice de precios de vivienda",
                    "índice 2015 = 100",
                    {"purchase": "TOTAL", "unit": "I15_Q"},
                    "La base de cada país vale cien en 2015. Sirve para comparar evolución, sin expresar el precio del metro cuadrado.",
                ),
            ],
        ),
        (
            "house-overcrowding.csv",
            "ilc_lvho05a",
            "homes",
            "A",
            [
                (
                    "eu-crowding",
                    "Población en viviendas sobreocupadas",
                    "%",
                    {"age": "TOTAL", "sex": "T", "rskpovth": "TOTAL", "unit": "PC"},
                    "Personas en hogares con menos estancias de las necesarias según composición, edad y sexo. Encuesta EU-SILC.",
                )
            ],
        ),
    ]
    db.source(
        "eurostat",
        "Eurostat",
        "Data Browser · información armonizada",
        "Tablas europeas · cortes de 2026",
        "https://ec.europa.eu/eurostat/databrowser/",
        EU_CREDIT,
        [x[0] for x in configs],
    )
    for file, code, topic, freq, specs in configs:
        items = [
            (
                db.series(
                    key,
                    topic,
                    title,
                    unit,
                    "eurostat",
                    code + " · " + ", ".join(fields.values()),
                    note,
                    freq=freq,
                    digits=0 if unit in ("€/año", "PPA/año") else 2,
                    url=EU_URL + code + "/default/table?lang=en",
                    inputs=[file],
                ),
                fields,
            )
            for key, title, unit, fields, note in specs
        ]
        for row in db.csv(file):
            area = iso(row["geo"])
            if area not in db.countries and area != "EU27":
                continue
            assert row["freq"] == freq
            p = row.get("TIME_PERIOD", row.get("time"))
            v = row.get("OBS_VALUE", row.get("value"))
            if not v or v in ("NA", ":") or int(p[:4]) < START:
                continue
            flag = row.get("OBS_FLAG", row.get("flag", "")).replace(" ", "")
            if flag == "NA":
                flag = ""
            if row.get("CONF_STATUS") or set(flag) & set("cfz"):
                continue
            for item, fields in items:
                if all(row[k] == v0 for k, v0 in fields.items()):
                    item.put(area, p, v, flag)


def closing_rates(db):
    """Align the same month/quarter for an annual research table, preserving status flags."""
    for ident, key, title, suffix, description in [
        ("eu-fuel", "eu-fuel-dec", "Energía del hogar · diciembre", "-12", "el mes de diciembre"),
        ("eu-cpi", "eu-cpi-dec", "IPCA general · diciembre", "-12", "el mes de diciembre"),
        (
            "eu-hpi",
            "eu-hpi-q4",
            "Precio de vivienda · cuarto trimestre",
            "-Q4",
            "el cuarto trimestre",
        ),
    ]:
        original = db.items[ident]
        meta = original.meta
        detail = (
            meta["note"]
            + " Una observación por año. Se selecciona exactamente "
            + description
            + " y se omiten los años sin ese cierre. No es una media anual."
        )
        item = db.series(
            key,
            meta["topic"],
            title,
            meta["unit"],
            meta["source"],
            meta["code"] + " · " + suffix[1:],
            detail,
            digits=meta["digits"],
            change=meta["change"],
            url=meta["url"],
            inputs=meta["inputs"],
        )
        for area, values in original.rows.items():
            for period, v in values.items():
                if period.endswith(suffix):
                    item.put(area, period[:4], v, original.flags.get(area, {}).get(period, ""))


def bis(db):
    configs = [
        (
            "nominal",
            "Precios nominales de vivienda",
            "Valores corrientes de las compraventas de vivienda.",
        ),
        (
            "real",
            "Precios reales de vivienda",
            "Índice de vivienda deflactado con precios de consumo.",
        ),
    ]
    source = db.source(
        "bis",
        "BIS",
        "Selected residential property prices",
        "Índices trimestrales · copia de datasets/house-prices-global",
        "https://data.bis.org/topics/RPP",
        "Bank for International Settlements, Residential property prices. Selección para análisis estadístico. Consultar las restricciones y créditos originales antes de redistribuir.",
        ["bis-" + k + "_index.csv" for k, _, _ in configs],
    )
    for suffix, title, note in configs:
        file = "bis-" + suffix + "_index.csv"
        item = db.series(
            "bis-" + suffix,
            "homes",
            title,
            "índice 2010 = 100",
            source,
            "BIS WS_SPP · " + suffix,
            note
            + " La cobertura de inmuebles y las fuentes de transacciones difieren por país. Comparar trayectorias dentro de cada serie.",
            freq="Q",
            inputs=[file],
        )
        for row in db.csv(file):
            area = iso(row["country_code"])
            if area not in db.countries:
                continue
            dt = date.fromisoformat(row["date"])
            if dt.year < START:
                continue
            assert dt.month % 3 == 0
            item.put(area, f"{dt.year}-Q{dt.month // 3}", row["price"])


def taxation(db):
    file = "tax-tax_revenues_raw.csv"
    src = db.source(
        "oecd",
        "OCDE",
        "Global Revenue Statistics",
        "Administraciones públicas · copia de taxmetrics",
        "https://www.oecd.org/en/data/datasets/global-revenue-statistics-database.html",
        "OECD, Global Revenue Statistics Database. Indicadores nacionales en proporción al PIB. Ver condiciones de la OCDE antes de volver a publicar.",
        [file],
    )
    codes = {
        "T_1000": (
            "tax-oecd-income",
            "Renta, beneficios y ganancias de capital",
            "Recaudación sobre renta de personas físicas y jurídicas, beneficios y ganancias de capital.",
        ),
        "T_2000": (
            "tax-oecd-social",
            "Cotizaciones a la Seguridad Social",
            "Cotizaciones obligatorias a administraciones públicas clasificadas como tributos por la OCDE.",
        ),
        "T_4000": (
            "tax-oecd-property",
            "Impuestos sobre la propiedad",
            "Impuestos recurrentes o puntuales sobre el uso, la propiedad o la transmisión de patrimonio.",
        ),
        "T_5000": (
            "tax-oecd-products",
            "Impuestos sobre bienes y servicios",
            "Incluye impuestos generales al consumo y tributos específicos.",
        ),
    }
    series = {
        k: db.series(
            ident,
            "tax",
            title,
            "% PIB",
            src,
            k,
            note
            + " Recaudación del conjunto de las administraciones. El porcentaje mide ingresos sobre PIB y difiere del tipo impositivo legal.",
        )
        for k, (ident, title, note) in codes.items()
    }
    values = defaultdict(set)
    for row in db.csv(file):
        k = row["STANDARD_REVENUE"]
        area = iso(row["REF_AREA"])
        if k not in series or area not in db.countries:
            continue
        if (
            row["SECTOR"],
            row["MEASURE"],
            row["CTRY_SPECIFIC_REVENUE"],
            row["FREQ"],
            row["UNIT_MEASURE"],
        ) != ("S13", "TAX_REV", "_T", "A", "PT_B1GQ"):
            continue
        if row["value"] not in ("NA", "") and str(START) <= row["TIME_PERIOD"] <= "2025":
            values[k, area, row["TIME_PERIOD"]].add(float(row["value"]))
    for (k, area, period), alternatives in sorted(values.items()):
        if len(alternatives) == 1:
            series[k].put(area, period, next(iter(alternatives)))
        else:
            db.audit.append(
                {
                    "id": series[k].meta["id"],
                    "areas": [area],
                    "period": period,
                    "reason": "El extracto contiene cifras distintas con la misma clave. El valor se deja vacío.",
                }
            )


def build(db):
    european(db)
    closing_rates(db)
    bis(db)
    taxation(db)
