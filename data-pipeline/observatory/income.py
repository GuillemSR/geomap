"""Purchasing power. Build from levels and complete calendars only."""

from math import isclose
from statistics import mean

from .spain import MS, StatisticalExtract, es_source, macroscope

REAL = {
    "es-earnings": ("es-earnings-real", "Coste salarial real por trabajador"),
    "es-ordinary": ("es-ordinary-real", "Coste salarial ordinario real"),
    "es-earnings-hour": ("es-hour-real", "Coste salarial real por hora efectiva"),
    "es-pension-year": ("es-pension-real", "Pensión contributiva media real"),
    "es-retirement-year": ("es-retirement-real", "Pensión de jubilación media real"),
    "es-disability-year": ("es-disability-real", "Pensión media real por incapacidad permanente"),
    "es-widow-year": ("es-widow-real", "Pensión media real de viudedad"),
}


def period_average(levels, period):
    if len(period) == 4:
        first, stop = 1, 13
    elif len(period) == 7 and period[4:6] == "-Q" and period[6] in "1234":
        stop = int(period[6]) * 3 + 1
        first = stop - 3
    else:
        raise ValueError(period)
    values = [levels.get(period[:4] + f"-{i:02}") for i in range(first, stop)]
    if not all(v is not None and v > 0 for v in values):
        return None
    return mean(values)


def real_values(db, source):
    prices = db.items["es-price-index"]
    for raw, (key, title) in REAL.items():
        money = db.items[raw]
        monthly = money.meta["unit"] == "€/mes"
        period = "tres meses del trimestre" if money.meta["freq"] == "Q" else "doce meses del año"
        label = (
            "Coste salarial bruto medio" if money.meta["topic"] == "work" else "Pensión bruta media"
        )
        note = f"{label} en euros de 2025. GeoMap divide el importe nominal por el IPC general medio de los {period} y multiplica por cien. Solo se calculan periodos completos. El resultado depende de la composición del colectivo."
        item = db.series(
            key,
            money.meta["topic"],
            title,
            "€ de 2025/mes" if monthly else "€ de 2025/h",
            "es-ine" if money.meta["topic"] == "work" else source,
            money.meta["code"] + " · IPC290751",
            note,
            freq=money.meta["freq"],
            origin=f"{money.meta['title']} ({raw}) · {prices.meta['title']} (es-price-index)",
        )
        for p, nominal in money.rows["ESP"].items():
            price = period_average(prices.rows["ESP"], p)
            if price is not None:
                item.put("ESP", p, 100 * nominal / price, "i")


def build(db):
    macroscope(db, "income-spain.psv")
    source = db.source(
        "es-pension-prices",
        "Ministerio de Trabajo e INE",
        "Boletín de Estadísticas Laborales e índice de precios de consumo",
        "Macroscope Spain · copia de diciembre de 2026",
        "https://www.mites.gob.es/estadisticas/bel/",
        "Ministerio de Trabajo y Economía Social, BEL. Instituto Nacional de Estadística, IPC. Copia estadística versionada por EnriqueChueca93/macroscope-spain. Cálculo de GeoMap.",
        [MS],
    )
    real_values(db, source)
    archive = StatisticalExtract(db.raw(MS))
    independent = archive.observations("real_wage", "Q")
    wage = db.items["es-earnings-real"].rows["ESP"]
    assert wage.keys() == independent.keys()
    for p, value in independent.items():
        assert isclose(wage[p], value, rel_tol=0, abs_tol=0.000001), p

    disposable = db.series(
        "eu-disposable",
        "living",
        "Renta bruta disponible real por habitante",
        "índice 2008 = 100",
        es_source(db, "eurostat"),
        "tepsr_wc310 · ES, EU27_2020",
        "Renta disponible bruta real de los hogares por habitante según Eurostat. Índice con base propia en 2008. Permite comparar el crecimiento acumulado de España y de la UE, sin equiparar el nivel de renta.",
        url="https://ec.europa.eu/eurostat/databrowser/view/tepsr_wc310/default/table",
    )
    for area, key in [("ESP", "gdhi_real_pc_es"), ("EU27", "gdhi_real_pc_eu")]:
        org, code, params, multiplier = archive.info(key)
        assert org == "eurostat" and code == "tepsr_wc310" and multiplier == 1
        assert params["geo"] == ("ES" if area == "ESP" else "EU27_2020")
        for p, value in archive.observations(key, "A").items():
            disposable.put(area, p, value)
        assert disposable.rows[area]["2008"] == 100

    # Constant international dollars, not market exchange rates. Aggregates
    # can differ in their country coverage and should not be divided here.
    item = db.series(
        "consumption-ppp-pc",
        "living",
        "Consumo de los hogares en paridad de compra por habitante",
        "$ int. 2021/hab.",
        "wdi",
        "NE.CON.PRVT.PP.KD · SP.POP.TOTL",
        "GeoMap divide el consumo final de los hogares y las instituciones sin fines de lucro a su servicio, en dólares internacionales de 2021, por la población del mismo país y año. Es una media por persona en el conjunto de la economía.",
        url="https://datos.bancomundial.org/indicador/NE.CON.PRVT.PP.KD",
        origin="Banco Mundial · Indicadores del Desarrollo Mundial",
    )
    population = db.items["population"].rows
    for area, rows in db.items["consumption-ppp"].rows.items():
        if area not in db.countries:
            continue
        for p, amount in rows.items():
            n = population.get(area, {}).get(p)
            if n is not None and n > 0:
                item.put(area, p, amount / n, "i")
