"""Annual AEAT receipts and effective rates. Bind cells to their headings and years."""

import math
import re

from .regional import norm

CASH = [
    ("total", 42, "Total Ingresos Tributarios", "Ingresos tributarios totales"),
    ("direct", 15, "Capítulo I. Impuestos Directos", "Impuestos directos"),
    ("indirect", 36, "Capítulo II. Impuestos Indirectos", "Impuestos indirectos"),
    ("fees", 40, "Capítulo III. Tasas y otros Ingresos", "Tasas y otros ingresos"),
    ("irpf", 9, "Impuesto sobre la Renta de las Personas Físicas", "Recaudación por IRPF"),
    ("profits", 10, "Impuesto sobre Sociedades", "Impuesto sobre sociedades"),
    ("nonresident", 11, "Impuesto sobre la Renta de No Residentes", "Renta de no residentes"),
    ("environment", 12, "Fiscalidad Medioambiental", "Fiscalidad medioambiental directa"),
    ("vat", 17, "Impuesto sobre el Valor Añadido", "Recaudación por IVA"),
    ("special", 19, "Impuestos Especiales (1)", "Impuestos especiales"),
    ("fuels", 23, "Hidrocarburos", "Impuesto sobre hidrocarburos"),
    ("tobacco", 24, "Labores del Tabaco", "Impuesto sobre el tabaco"),
    ("coal", 26, "Carbón", "Impuesto sobre el carbón"),
    ("plastic", 27, "Envases de Plástico No Reutilizables", "Impuesto sobre envases de plástico"),
    ("electricity", 28, "Electricidad", "Impuesto sobre la electricidad"),
    ("customs", 30, "Impuesto sobre Tráfico Exterior", "Tráfico exterior"),
    ("insurance", 31, "Impuesto sobre las Primas de Seguros", "Impuesto sobre primas de seguros"),
    ("transactions", 32, "Impuesto sobre Transacciones Financieras", "Transacciones financieras"),
    ("digital", 33, "Impuesto sobre Servicios Digitales", "Servicios digitales"),
]
RATES = [
    ("joint", 26, "Total renta y gasto", "Tipo efectivo agregado sobre renta y gasto"),
    ("income", 28, "Rentas brutas de los hogares", "Tipo efectivo sobre las rentas de los hogares"),
    (
        "companies",
        29,
        "Base imponible Sociedades consolidada",
        "Tipo efectivo de sociedades sobre la base consolidada",
    ),
    ("vat", 31, "Gasto final sujeto a IVA", "Tipo efectivo del IVA sobre gasto final sujeto"),
]


def observations(rows, definitions):
    assert norm(rows[2][1]).startswith("millones de euros")
    years = []
    # Columns after AG include percent variations instead of currency amounts.
    for year, col in zip(range(1995, 2026), range(2, 33), strict=True):
        match = re.fullmatch(r"(\d{4})(?:\.0)?(\s*\(p\))?", str(rows[5][col]).strip())
        assert match and int(match[1]) == year, (year, col, rows[5][col])
        years.append((str(year), col, "p" if match[2] else ""))
    for name, line, expected, title in definitions:
        row = rows[line - 1]
        assert norm(row[1]) == norm(expected), (line, row[1], expected)
        for period, col, flag in years:
            value = row[col]
            if value is None or value in ("", "-", ".."):
                continue
            assert type(value) in (float, int) and math.isfinite(value), (name, period, value)
            yield name, period, value, flag


def build(db):
    from python_calamine import CalamineWorkbook

    f = "aeat25.xlsx"
    workbook = CalamineWorkbook.from_path(str(db.raw(f)))
    src = db.source(
        "aeat",
        "AEAT",
        "Informe anual de recaudación tributaria",
        "Ejercicio 2025 · cuadros estadísticos",
        "https://sede.agenciatributaria.gob.es/Sede/datosabiertos/catalogo/hacienda/Informes_anuales_de_Recaudacion_Tributaria.shtml",
        "Agencia Estatal de Administración Tributaria · IART 2025. Copia del libro estadístico difundida por sernalab/fiscal-espana-2018.",
        [f],
    )
    for key, definitions in (("0", CASH), ("1.3", RATES)):
        rows = workbook.get_sheet_by_name(key).to_python(skip_empty_area=False)
        rates = key == "1.3"
        if rates:
            assert norm(rows[24][1]) == "tipos efectivos (%)"
        else:
            assert norm(rows[1][1]) == "ingresos tributarios totales. resumen"
        series = {}
        for name, line, label, title in definitions:
            if rates:
                ident = "es-effective-" + name
                note = "Tipo efectivo según el cuadro 1.3 de la AEAT. Relaciona el impuesto devengado con la base económica indicada. Difiere del tipo legal y de la recaudación de caja. Se conservan las marcas provisionales de la fuente."
            else:
                ident = "es-tax" if name == "total" else "es-tax-" + name
                note = "Ingresos tributarios netos gestionados por la AEAT en millones de euros corrientes. Criterio de caja. Los conceptos están incluidos en sus capítulos. La cobertura difiere del conjunto de las administraciones."
                if name == "special":
                    note += " La cesión del impuesto sobre medios de transporte a las comunidades modifica la cobertura histórica."
            series[name] = db.series(
                ident,
                "tax",
                title,
                "%" if rates else "M€",
                src,
                f"IART · cuadro {key} · fila {line} · {label}",
                note,
                digits=2
                if rates
                else (1 if name in ("coal", "digital", "transactions", "plastic") else 0),
            )
        for name, p, v, flag in observations(rows, definitions):
            series[name].put("ESP", p, v, flag)
        if not rates:
            for p, total in series["total"].rows["ESP"].items():
                subtotal = sum(series[s].rows["ESP"][p] for s in ("direct", "indirect", "fees"))
                assert math.isclose(total, subtotal, abs_tol=0.005), (p, total, subtotal)
            assert math.isclose(series["total"].rows["ESP"]["2025"], 325355.829, abs_tol=0.001)
