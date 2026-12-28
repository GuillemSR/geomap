"""EU public and regional accounts, decoded by dimension, never by display order."""

from math import prod

from .engine import START, iso
from .international import EU_CREDIT, EU_URL

NUTS2 = {
    "ES11": "12",
    "ES12": "03",
    "ES13": "06",
    "ES21": "16",
    "ES22": "15",
    "ES23": "17",
    "ES24": "02",
    "ES30": "13",
    "ES41": "07",
    "ES42": "08",
    "ES43": "11",
    "ES51": "09",
    "ES52": "10",
    "ES53": "04",
    "ES61": "01",
    "ES62": "14",
    "ES63": "18",
    "ES64": "19",
    "ES70": "05",
}
COFOG = {
    "GF01": ("general", "Servicios públicos generales"),
    "GF02": ("defence", "Defensa"),
    "GF03": ("security", "Orden público y seguridad"),
    "GF04": ("economy", "Asuntos económicos"),
    "GF05": ("environment", "Protección del medio ambiente"),
    "GF06": ("housing", "Vivienda y servicios comunitarios"),
    "GF07": ("health", "Salud"),
    "GF08": ("culture", "Ocio, cultura y religión"),
    "GF09": ("education", "Educación"),
    "GF10": ("protection", "Protección social"),
}


def jsonstat(cube):
    """JSON-stat 2.0 has a row-major value vector. Absent sparse indices are unpublished."""
    assert cube["class"] == "dataset" and cube["version"] == "2.0" and cube["source"] == "ESTAT"
    axes = cube["id"]
    sizes = cube["size"]
    assert len(set(axes)) == len(axes) == len(sizes)
    labels = []
    for axis, size in zip(axes, sizes):
        code = cube["dimension"][axis]["category"]["index"]
        if isinstance(code, list):
            assert len(code) == size
            labels.append(code)
        else:
            assert sorted(code.values()) == list(range(size))
            labels.append(sorted(code, key=code.get))
    length = prod(sizes)
    values = cube["value"]
    statuses = cube.get("status", {})
    for k, value in values.items() if isinstance(values, dict) else enumerate(values):
        index = int(k)
        assert 0 <= index < length
        if value is None:
            continue
        flag = statuses.get(str(k), "") if isinstance(statuses, dict) else statuses[index]
        flag = (flag or "").replace(" ", "")
        if set(flag) & set("fcz"):
            continue
        record = {}
        for i in reversed(range(len(axes))):
            index, offset = divmod(index, sizes[i])
            record[axes[i]] = labels[i][offset]
        assert index == 0
        if record.get("freq") == "A" and START <= int(record["time"]) <= 2025:
            yield record, value, flag


def functions(db):
    filename = "fis-eurostat_cofog_compact.csv"
    src = db.source(
        "cofog",
        "Eurostat",
        "Gasto por función de las administraciones públicas",
        "COFOG · tabla gov_10a_exp",
        EU_URL + "gov_10a_exp/default/table?lang=en",
        EU_CREDIT + " Copia de los diez grupos principales en yangjoru/si507-government-spending.",
        [filename],
    )
    definitions = [
        (
            "amount",
            "MIO_EUR",
            "M€",
            "Gasto público de todas las administraciones en millones de euros corrientes.",
        ),
        (
            "share",
            "PC_GDP",
            "% PIB",
            "Porcentaje del PIB asignado al gasto público en esta función.",
        ),
    ]
    metrics = {}
    for row in db.csv(filename):
        if (row["sector"], row["na_item"]) != ("S13", "TE"):
            continue
        category = row["cofog99"]
        period = row["TIME_PERIOD"]
        area = iso(row["geo"])
        if area not in db.countries and area != "EU27":
            continue
        if category not in COFOG or not row["OBS_VALUE"] or int(period) < START:
            continue
        if set(row.get("OBS_FLAG", "")) & set("fzc"):
            continue
        part, title = COFOG[category]
        for kind, unit, display, description in definitions:
            if row["unit"] != unit:
                continue
            key = f"cofog-{part}-{kind}"
            if key not in metrics:
                metrics[key] = db.series(
                    key,
                    "public",
                    "Gasto · " + title,
                    display,
                    src,
                    f"gov_10a_exp · {category} · S13 · TE · {unit}",
                    description
                    + " Clasificación COFOG. Se contabiliza el gasto ejecutado por finalidad, con las reglas de contabilidad nacional.",
                    digits=1 if kind == "amount" else 2,
                )
            metrics[key].put(area, period, row["OBS_VALUE"], row.get("OBS_FLAG", ""))
    assert len(metrics) >= 10
    for series in metrics.values():
        assert "ESP" in series.rows, series.meta["id"]


def national(db):
    specs = {
        "gov_10a_main": {
            "TR": (
                "es-revenue",
                "Ingresos de las administraciones",
                "Ingresos consolidados del sector público según contabilidad nacional.",
            ),
            "TE": (
                "es-spending",
                "Gasto de las administraciones",
                "Gasto total consolidado de las administraciones. Difiere de los créditos presupuestarios autorizados.",
            ),
            "B9": (
                "es-balance",
                "Saldo público",
                "Capacidad de financiación con signo positivo o necesidad de financiación con signo negativo.",
            ),
            "D41PAY": (
                "es-interest",
                "Intereses pagados",
                "Intereses devengados por las administraciones públicas.",
            ),
            "D1PAY": (
                "es-compensation",
                "Remuneración de empleados públicos",
                "Gasto de las administraciones públicas en salarios y cotizaciones del empleador.",
            ),
            "P51G": (
                "es-public-inv",
                "Inversión pública en capital fijo",
                "Formación bruta de capital fijo del sector de las administraciones públicas.",
            ),
            "D62PAY": (
                "es-benefits",
                "Prestaciones sociales monetarias",
                "Prestaciones sociales distintas de las transferencias sociales en especie.",
            ),
            "D61REC": (
                "es-contributions",
                "Cotizaciones sociales netas",
                "Cotizaciones sociales contabilizadas como recurso de las administraciones públicas.",
            ),
        },
        "gov_10dd_edpt1": {
            "GD": (
                "es-debt",
                "Deuda pública de Maastricht",
                "Deuda bruta consolidada del conjunto de las administraciones públicas a valor nominal al cierre del ejercicio.",
            ),
        },
        "nama_10_gdp": {
            "B1GQ": (
                "es-gdp",
                "PIB nominal de España",
                "Producto interior bruto de España a precios de mercado corrientes.",
            ),
        },
        "nama_10r_2gdp_ccaa": {
            "B1GQ": (
                "reg-gdp",
                "PIB regional",
                "Producto interior bruto regional a precios de mercado corrientes según Eurostat. Nivel NUTS 2.",
            ),
        },
    }
    for dataset, mapper in specs.items():
        file = "eg-" + dataset + ".json"
        cube = db.json(file)
        table = dataset.removesuffix("_ccaa")
        key = "eu-" + dataset
        src = db.source(
            key,
            "Eurostat",
            cube["label"],
            table + " · " + cube["updated"][:10],
            EU_URL + table + "/default/table?lang=en",
            EU_CREDIT
            + " Copia JSON-stat publicada por AlvaroMB74/analisis-cuentas-publicas-espana.",
            [file],
        )
        metrics = {}
        for rec, value, flag in jsonstat(cube):
            if rec.get("sector", "S13") != "S13":
                continue
            geo = rec["geo"]
            if dataset.endswith("_ccaa"):
                if geo not in NUTS2:
                    continue
                area = "A" + NUTS2[geo]
            else:
                if geo != "ES":
                    continue
                area = "ESP"
            concept = rec.get("na_item", "B1GQ")
            if concept not in mapper:
                continue
            ident, title, method = mapper[concept]
            unit = rec["unit"]
            if unit in ("CP_MEUR", "MIO_EUR"):
                display = "M€"
                if concept not in ("B1GQ",):
                    ident += "-eur"
            elif unit == "PC_GDP":
                display = "% PIB"
            elif unit == "EUR_HAB" and ident == "reg-gdp":
                ident += "-pc"
                title += " por habitante"
                display = "€/hab."
            else:
                continue
            if ident not in metrics:
                topic = (
                    "accounts" if concept == "B1GQ" else "tax" if concept == "D61REC" else "public"
                )
                metrics[ident] = db.series(
                    ident,
                    topic,
                    title,
                    display,
                    src,
                    f"{table} · {concept} · {unit}",
                    method,
                    digits=0 if display == "€/hab." else 1,
                    change="absolute" if display == "M€" and concept == "B9" else None,
                )
            metrics[ident].put(area, rec["time"], value, flag)
        assert metrics, dataset


def build(db):
    functions(db)
    national(db)
