"""Direct Spanish observations and transparent, coverage-aware aggregates."""

from calendar import monthrange
from collections import defaultdict
from datetime import date

from .engine import VINTAGE
from .territory import counties


def power(db):
    years = range(2011, 2027)
    files = [f"re-{y}.csv" for y in years]
    src = db.source(
        "red",
        "Red Eléctrica",
        "Generación diaria por tecnología",
        "REData · copia de diciembre de 2026",
        "https://www.ree.es/es/datos/generacion",
        "Red Eléctrica, datos de generación. Extracción pública de JosebaDG/Pvpc-bridge. Agregación mensual por GeoMap. Revisar condiciones de reutilización antes de distribuir.",
        files,
    )
    items = {}
    for column, ident, label in [
        ("solar_fotovoltaica_mwh", "solar", "Solar fotovoltaica"),
        ("solar_termica_mwh", "thermal", "Solar térmica"),
        ("eolica_mwh", "wind", "Eólica"),
        ("hidraulica_mwh", "hydro", "Hidráulica"),
        ("nuclear_mwh", "nuclear", "Nuclear"),
        ("ciclo_combinado_mwh", "combined", "Ciclo combinado"),
        ("carbon_mwh", "coal", "Carbón"),
    ]:
        items[column] = db.series(
            "es-gen-" + ident,
            "energy",
            label + " · generación",
            "GWh",
            src,
            "REData · " + column,
            "Suma de generación diaria en MWh dividida entre mil. Solo se cierra un mes cuando hay dato de esta tecnología para cada día natural. Los huecos se conservan.",
            freq="M",
            digits=1,
        )
    for year, file in zip(years, files):
        months = defaultdict(dict)
        for row in db.csv(file):
            dt = date.fromisoformat(row["fecha"])
            assert dt.year == year and dt.day not in months[dt.month], (file, dt)
            months[dt.month][dt.day] = row
        for month, days in sorted(months.items()):
            period = f"{year}-{month:02}"
            if len(days) != monthrange(year, month)[1] or period >= VINTAGE[:7]:
                continue
            for key, series in items.items():
                values = [row.get(key) for row in days.values()]
                if any(v is None or v == "" for v in values):
                    continue
                total = sum(map(float, values)) / 1_000
                assert 0 <= total < 18_000, (key, total)
                series.put("ESP", period, total, "i")
    for item in items.values():
        assert len(item.rows["ESP"]) >= 24, item.meta


def unemployment(db):
    f = "dv-cru-radar.json"
    d = db.json(f)
    src = db.source(
        "sepe",
        "SEPE",
        "Paro registrado por municipios",
        "Noviembre de 2024 – octubre de 2026",
        "https://www.sepe.es/HomeSepe/que-es-el-sepe/estadisticas.html",
        "Servicio Público de Empleo Estatal, serie municipal. Copia estadística de DatoVivo.",
        [f],
    )
    item = db.series(
        "sepe",
        "work",
        "Paro registrado",
        "personas",
        src,
        "Paro registrado · fin de mes",
        "Demandantes inscritos que cumplen los criterios de paro registrado. Es un recuento administrativo. Se excluyen observaciones con reserva estadística.",
        freq="M",
        digits=0,
    )
    ps = d["months"]
    for code, record in sorted(d["munis"].items()):
        for p, v in zip(ps, record[3], strict=True):
            if v is not None and isinstance(v, int) and v >= 0:
                item.put("M" + code, p, v)
    for code, record in sorted(d["prov"].items()):
        for p, v in zip(ps, record["paro"], strict=True):
            item.put("P" + code, p, v)
    for p, v in zip(ps, d["es"]["paro"], strict=True):
        item.put("ESP", p, v)
    counties(db, item, "county-sepe", "Paro registrado")


def rental(db):
    file = "dv-cru-vivienda.json"
    d = db.json(file)
    src = db.source(
        "rent",
        "MIVAU · INE",
        "Atlas del alquiler y Atlas de distribución de renta de los hogares",
        "Año de referencia 2024 · copia de DatoVivo",
        "https://observatoriovivienda.transportes.gob.es/atlas-del-alquiler",
        "Ministerio de Vivienda y Agenda Urbana e Instituto Nacional de Estadística. Cruce municipal según el código INE. Cobertura limitada a municipios con información publicada en la copia.",
        [file],
    )
    assert d["rentYear"] == d["rentaYear"] == 2024
    price = db.series(
        "town-rent",
        "homes",
        "Alquiler mensual mediano",
        "€/mes",
        src,
        "Atlas del alquiler · mediana",
        "Renta mensual mediana de vivienda en alquiler según el registro publicado. Difiere de los precios anunciados en portales inmobiliarios.",
        digits=1,
    )
    household = db.series(
        "town-house-income",
        "living",
        "Renta neta media por hogar",
        "€/año",
        src,
        "ADRH · renta por hogar",
        "Renta neta anual media de los hogares del municipio en la selección con alquiler publicado.",
        digits=0,
    )
    income = db.series(
        "town-income",
        "living",
        "Renta neta media por persona",
        "€/año",
        src,
        "ADRH · renta por persona",
        "Renta neta anual por residente. La copia solo cubre la selección de municipios con datos del alquiler.",
        digits=0,
    )
    pressure = db.series(
        "town-rent-income",
        "homes",
        "Alquiler respecto a renta media",
        "%",
        src,
        "12 × mediana del alquiler / renta media por hogar",
        "Comparación orientativa de dos distribuciones. Se divide el alquiler mediano anualizado por la renta media de todos los hogares. El esfuerzo real de quienes alquilan requiere microdatos emparejados.",
        digits=1,
    )
    for code, name, province, median, q1, q3, surface, n, rh, rp, pop in d["munis"]:
        area = "M" + code
        if area not in db.zones:
            continue
        assert code[:2] == province and (median is None or 0 < median < 1e4)
        if all(v is not None for v in (median, q1, q3)):
            assert q1 <= median <= q3, (code, q1, median, q3)
        price.put(area, d["rentYear"], median)
        if rh is not None and rh > 0:
            household.put(area, d["rentaYear"], rh)
            if median is not None:
                pressure.put(area, d["rentYear"], 1200 * median / rh, "i")
        if rp is not None and rp > 0:
            income.put(area, d["rentaYear"], rp)


def build(db):
    power(db)
    unemployment(db)
    rental(db)
