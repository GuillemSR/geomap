"""Annual electricity balances and primary energy. Preserve levels and original signs."""

import math

from .engine import START, VINTAGE, iso

CSV = "owid-energy.csv"
BOOK = "owid-energy-codebook.csv"
# id, series in upstream CSV, label, unit, decimals, meaning
GENERATION = [
    ("fossil", "fossil", "Fósiles"),
    ("coal", "coal", "Carbón"),
    ("gas", "gas", "Gas natural"),
    ("oil", "oil", "Petróleo"),
    ("nuclear", "nuclear", "Nuclear"),
    ("hydro", "hydro", "Hidráulica"),
    ("wind", "wind", "Eólica"),
    ("solar", "solar", "Solar"),
    ("renew", "renewables", "Renovables"),
    ("bio", "biofuel", "Bioenergía"),
]
SPEC = (
    [
        (
            "generated",
            "electricity_generation",
            "Generación eléctrica",
            "TWh",
            2,
            "Electricidad producida en el territorio durante el año. No mide la potencia instalada.",
        ),
        (
            "demand",
            "electricity_demand",
            "Demanda de electricidad",
            "TWh",
            2,
            "Generación eléctrica más importaciones netas. Puede incluir pérdidas de red y consumos propios.",
        ),
        (
            "net",
            "net_elec_imports",
            "Importaciones netas de electricidad",
            "TWh",
            2,
            "Importaciones de electricidad menos exportaciones. El signo negativo indica un saldo exportador. El saldo anual omite intercambios en sentidos opuestos.",
        ),
        (
            "net-share",
            "net_elec_imports_share_demand",
            "Saldo eléctrico sobre demanda",
            "% demanda",
            2,
            "Saldo importador eléctrico como porcentaje de la demanda. Una cifra negativa indica un saldo exportador.",
        ),
        (
            "clean-share",
            "low_carbon_share_elec",
            "Electricidad baja en carbono",
            "% generación",
            2,
            "Cuota conjunta de nuclear y renovables en la electricidad producida. La generación de origen fósil con captura de carbono queda fuera de esta agrupación.",
        ),
        (
            "renew-share",
            "renewables_share_elec",
            "Electricidad renovable",
            "% generación",
            2,
            "Cuota de renovables en la producción eléctrica, incluida la hidráulica. No equivale al porcentaje de renovables en el consumo final de energía.",
        ),
        (
            "intensity",
            "carbon_intensity_elec",
            "Intensidad de carbono de la electricidad",
            "g CO₂e/kWh",
            1,
            "Emisiones de gases de efecto invernadero por unidad de electricidad generada. La mezcla de electricidad que se consume puede incluir importaciones.",
        ),
        (
            "primary",
            "primary_energy_consumption",
            "Consumo de energía primaria",
            "TWh",
            1,
            "Energía primaria por el método de sustitución. La equivalencia de nuclear y renovables utiliza supuestos de eficiencia. No sumar esta serie al consumo eléctrico.",
        ),
    ]
    + [
        (
            ident,
            field + "_electricity",
            "Generación eléctrica · " + name,
            "TWh",
            2,
            "Electricidad producida a partir de "
            + name.lower()
            + ". El desglose depende de la cobertura tecnológica del país en cada año.",
        )
        for ident, field, name in GENERATION
    ]
    + [
        (
            "source-" + ident,
            field + "_production",
            "Producción primaria · " + name,
            "TWh",
            1,
            "Contenido energético de la producción de "
            + name.lower()
            + ". Se expresa en unidades de energía, antes de su transformación y con independencia del destino comercial.",
        )
        for ident, field, name in GENERATION
        if ident in ("oil", "gas", "coal")
    ]
)


def balance_gap(generation, net, demand):
    """Allow independent rounding of three inputs to hundredths of a TWh."""
    return abs(generation + net - demand) > max(0.016, abs(demand) * 1e-6)


def build(db):
    catalog = list(db.csv(BOOK))
    column = next(k for k in ("column", "Column", "variable") if k in catalog[0])
    meta = {r[column]: r for r in catalog}
    src = db.source(
        "owid-energy",
        "Our World in Data",
        "Energy Data · electricidad y energía primaria",
        "Series anuales · archivo de diciembre de 2026",
        "https://github.com/owid/energy-data",
        "Our World in Data y los productores que se identifican en cada serie. Pueden existir cambios de proveedor a lo largo de la serie. Consultar el diccionario y los permisos de cada productor antes de redistribuir.",
        [CSV, BOOK],
    )
    series = {}
    for key, code, title, unit, note_digits, note in SPEC:
        spec = meta[code]
        origin = spec.get("source") or spec.get("Source")
        raw_unit = spec.get("unit") or spec.get("Unit")
        assert origin and raw_unit, (code, spec)
        expected = "%" if unit.startswith("%") else "g" if key == "intensity" else "TWh"
        assert expected.lower() in raw_unit.lower(), (code, raw_unit, expected)
        absolute = "absolute" if key == "net" else None
        series[code] = db.series(
            "power-" + key,
            "energy",
            title,
            unit,
            src,
            code,
            note,
            change=absolute,
            digits=note_digits,
            origin=" ".join(origin.split()) + " · " + raw_unit,
        )
    seen = set()
    for row in db.csv(CSV):
        area = iso(row["iso_code"])
        if not area or area not in db.countries:
            continue
        year = int(row["year"])
        if not START <= year < int(VINTAGE[:4]):
            continue
        assert (area, year) not in seen, (area, year)
        seen.add((area, year))
        for code, item in series.items():
            raw = row[code]
            if raw != "":
                value = float(raw)
                assert math.isfinite(value)
                item.put(area, year, value)
    for code, item in series.items():
        assert len(item.rows) > 30 and item.rows.get("ESP"), code
    generation = series["electricity_generation"].rows
    net = series["net_elec_imports"].rows
    demand = series["electricity_demand"].rows
    # Distinct coverage can leave a residual. Keep the published levels and surface it.
    gaps = {}
    for area in sorted(set(generation) & set(net) & set(demand)):
        for period in sorted(set(generation[area]) & set(net[area]) & set(demand[area])):
            if balance_gap(generation[area][period], net[area][period], demand[area][period]):
                gaps.setdefault(period, []).append(area)
    for period, areas in sorted(gaps.items()):
        db.audit.append(
            {
                "id": "power-demand",
                "areas": areas,
                "period": period,
                "reason": "La demanda publicada difiere de la suma de generación y saldo importador más allá del redondeo. Se conservan las tres cifras de origen y se muestra la diferencia.",
            }
        )
