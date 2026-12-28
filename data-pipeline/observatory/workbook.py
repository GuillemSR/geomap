"""Portable data companion for GeoMap. Generate locally from the selected statistical edition."""

import argparse
import json
import re
import sys
import unicodedata
from collections import Counter
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from observatory.inventory import DEFAULT, LABELS, LEVELS, get_level, group, reader

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / "dist-desktop" / "GeoMap-datos.xlsx"
CODES = (
    "growth-imf",
    "unemployment",
    "inflation-imf",
    "tax-ratio",
    "debt",
    "population",
    "life",
    "water-access",
    "credit",
    "energy-dependence",
    "greenhouse-pc",
    "current",
)
NAV = (
    "Comparar",
    "Cobertura",
    "España",
    "Histórico ES",
    "Países",
    "Internacional",
    "Territorios",
    "Municipios",
    "Diccionario",
    "Anual",
    "Fuentes",
)
YEARS = tuple(range(1990, 2026))
BASE = 2022
DARK = "#10383C"
GREEN = "#00685D"
BLUE = "#344F8E"
AMBER = "#8D420B"
INK = "#18313D"
MUTED = "#4E6570"
PAPER = "#F2F6F5"
WHITE = "#FFFFFF"
FOG = "#E1F2EC"
ALERT = "#FFF0D6"
DATA_ROW = 6


def col(idx):
    return chr(ord("A") + idx)


def order(text):
    return "".join(
        c for c in unicodedata.normalize("NFD", text.casefold()) if not unicodedata.combining(c)
    )


def delta(m, point):
    value, prev = point[1:3]
    change = m["change"]
    if prev is None:
        return None
    if change == "relative":
        return 100 * (value - prev) / prev if prev > 0 else None
    return value - prev


def unit(m):
    if m["change"] == "pp":
        return "pp"
    if m["change"] == "relative":
        return "%"
    return "puntos" if m["unit"].endswith(" = 100") else m["unit"]


def decimals(m, shift=False):
    if shift and m["change"] != "absolute":
        return max(1, min(3, m["digits"] or 2))
    return m["digits"]


def display(digits=0, signed=False):
    positive = "#,##0" + ("." + "0" * digits if digits else "")
    region = "[$-C0A]"
    return (
        region
        + ("+" if signed else "")
        + positive
        + ";"
        + region
        + "-"
        + positive
        + ";"
        + region
        + positive
    )


class Edition:
    def __init__(self, root):
        self.revision, self.table = reader(root)
        lock = json.loads((HERE / "editions.lock.json").read_bytes())
        if sha256((root / "current.json").read_bytes()).hexdigest() != lock.get(self.revision):
            raise ValueError("El libro requiere una edición del Observatorio registrada.")
        self.catalog = self.table("ob-catalog")
        self.latest = self.table("ob-latest-country")
        self.town_data = self.table("ob-latest-town")
        self.towns = self.table("ob-towns")
        self.zones = self.catalog["zones"]
        self.areas = dict(self.catalog["areas"])
        for k, r in json.loads((HERE / "area-names.json").read_bytes()).items():
            if k in self.areas:
                self.areas[k] = r["name"]
        assert len(set(self.areas.values())) == len(self.areas)
        self.countries = sorted(self.areas, key=lambda k: order(self.areas[k]))
        self.topics = self.catalog["topics"]
        self.all = sorted(
            self.catalog["indicators"],
            key=lambda m: (list(self.topics).index(m["topic"]), order(m["title"]), m["id"]),
        )
        self.by_id = {m["id"]: m for m in self.all}
        self.spanish = self.latest["ESP"]
        self.codes = [self.by_id[k] for k in CODES]
        assert [m["topic"] for m in self.codes] == list(self.topics)
        self.annual = {k: self.table("ob-s-" + k) for k in CODES}
        for m in self.codes:
            k = m["id"]
            t = self.annual[k]
            assert m["freq"] == "A" and not m.get("breaks")
            assert not any(
                c
                for flags in t.get("flags", {}).values()
                for c in flags.values()
                if not (c == "e" and k == "unemployment")
            )
        assert set(self.countries) <= self.latest.keys()
        self.cuts = {
            k: {int(y): i for i, y in enumerate(t["periods"])} for k, t in self.annual.items()
        }
        for k, t in self.annual.items():
            assert t["periods"][0] >= str(YEARS[0]) and t["periods"][-1] <= str(YEARS[-1]), k
        self.rows = {m["id"]: i for i, m in enumerate(self.all, DATA_ROW + 1)}

    def provider(self, m):
        return self.catalog["sources"][m["source"]]["provider"]

    def status(self, marks):
        return " · ".join(self.catalog["flags"][c] for c in marks)

    def number(self, k, a, y):
        t = self.annual[k]["values"].get(a)
        ix = self.cuts[k].get(y)
        return t[ix] if t and ix is not None else None

    def name(self, key):
        if key in self.towns:
            return self.towns[key][0]
        if key in self.zones:
            return self.zones[key][0]
        if key in self.areas:
            return self.areas[key]
        return self.catalog["aggregates"][key]


class Book:
    def __init__(self, wb, ed):
        self.wb, self.d = wb, ed
        self.sheets = {k: wb.add_worksheet(k) for k in NAV}
        wb.set_properties(
            {
                "title": "GeoMap 6 · Observatorio nacional",
                "author": "GeoMap",
                "comments": "Investigación local no comercial · " + ed.revision,
            }
        )
        wb.define_name("GeoPaises", "='Países'!$B$7:$B$" + str(len(ed.countries) + 6))
        self.style = lru_cache(maxsize=384)(self._format)
        self.body_counts = {}

    def _format(self, kind="", alt=0, number="", shade="", ink=""):
        spec = {
            "font_name": "Calibri",
            "font_size": 11,
            "font_color": ink or INK,
            "valign": "vcenter",
            "bg_color": shade or (PAPER if alt else WHITE),
        }
        if number:
            spec["num_format"] = number
        if kind == "top":
            spec.update(font_color="#A3EFCD", font_size=10, bg_color=DARK, bold=True, indent=1)
        if kind == "headline":
            spec.update(
                font_color=WHITE, bg_color=DARK, font_size=22, font_name="Georgia", indent=1
            )
        if kind == "desc":
            spec.update(font_color=MUTED, bg_color=PAPER, font_size=11, text_wrap=True, indent=1)
        if kind == "band":
            spec.update(
                bg_color=shade or GREEN, font_color=WHITE, bold=True, align="center", text_wrap=True
            )
        if kind in {"wide", "label", "url", "tag"}:
            spec.update(text_wrap=True)
        if kind == "label":
            spec.update(bold=True)
        if kind == "tag":
            spec.update(font_size=10, font_color=ink or MUTED)
        if kind in {"url", "index"}:
            spec.update(font_color=ink or GREEN, bold=True, underline=1)
        if kind == "index":
            spec.update(font_size=11, align="center")
        if kind == "pick":
            spec.update(
                bg_color=ALERT,
                font_color=AMBER,
                bold=True,
                align="center",
                text_wrap=True,
                font_size=13,
                bottom=2,
                bottom_color="#DD8F31",
            )
        if kind == "small":
            spec.update(font_size=10, text_wrap=True, font_color=ink or MUTED, align="center")
        if kind == "value":
            spec.update(bold=True, font_color=ink or GREEN, font_size=12)
        if kind in {"body", "wide", "tag", "label", "url", "value"}:
            spec.update(indent=1)
        if kind == "metric":
            spec.update(align="center", bold=True, font_color=ink or GREEN, font_size=16)
        if kind == "code":
            spec.update(
                font_name="Consolas", font_size=9, text_wrap=True, font_color=ink or MUTED, indent=1
            )
        if number and kind != "metric":
            spec.update(align="right")
        return self.wb.add_format(spec)

    def start(self, name, widths, title, note, visible=None, frozen=2):
        ws = self.sheets[name]
        visible = (visible or len(widths)) - 1
        ws.hide_gridlines(2)
        ws.set_zoom(85)
        ws.set_tab_color(GREEN if name in NAV[:4] else BLUE if name in NAV[4:8] else "#66837F")
        for idx, w in enumerate(widths):
            ws.set_column(idx, idx, w)
        ws.set_landscape()
        ws.set_paper(9)
        ws.set_margins(0.26, 0.26, 0.45, 0.5)
        ws.set_footer(
            "&LGeoMap 6   /   " + name + "&C" + self.d.revision + "&R&P   /   &N", {"margin": 0.19}
        )
        ws.fit_to_pages(1, 1)
        if name not in NAV[:2]:
            ws.repeat_rows(0, 5)
            ws.freeze_panes(DATA_ROW, frozen)
        ws.set_row(0, 21)
        ws.merge_range(
            0,
            0,
            0,
            visible,
            "GEOMAP     /     OBSERVATORIO NACIONAL          ·          "
            + self.d.catalog["vintage"]
            + "          ·          "
            + self.d.revision,
            self.style("top"),
        )
        ws.set_row(1, 39)
        ws.merge_range(1, 0, 1, visible, title, self.style("headline"))
        ws.set_row(2, 31)
        ws.merge_range(2, 0, 2, visible, note, self.style("desc"))
        return ws

    def link(self, ws, i, j, tab, title=None, row=1, style=None):
        ws.write_url(
            i, j, f"internal:'{tab}'!A{row}", style or self.style("index", shade=FOG), title or tab
        )

    def row(self, ws, i, entries, formats=None, height=None):
        if height:
            ws.set_row(i, height)
        formats = formats or {}
        for j, v in enumerate(entries):
            style = formats.get(j)
            if isinstance(style, str):
                style = self.style(style, i % 2)
            if not style:
                style = self.style("body", i % 2)
            ws.write(i, j, v, style)

    def table(self, tab, widths, title, note, columns, total, visible=8, frozen=2):
        ws = self.start(tab, widths, title, note, visible, frozen)
        assert len(columns) == len(widths)
        shade = BLUE if tab in NAV[4:8] else GREEN
        ws.set_row(3, 25)
        for j, k in enumerate(["Comparar", "Cobertura", "España", "Países", "Diccionario"]):
            if widths[j] >= 14:
                self.link(ws, 3, j, k)
        if visible >= 7:
            ws.merge_range(
                3,
                5,
                3,
                visible - 1,
                group(total) + " filas    ·    Filtra desde la cabecera",
                self.style("small", shade=FOG),
            )
        ws.set_row(4, 5)
        ws.set_row(5, 34)
        for j, k in enumerate(columns):
            ws.write(5, j, k, self.style("band", shade=shade))
        ws.autofilter(5, 0, 5 + total, len(columns) - 1)
        # Limit the print default to a labelled excerpt, without limiting filters or exports.
        excerpt = {
            "Diccionario": 6,
            "Fuentes": 5,
            "Países": 15,
            "Anual": 16,
            "Histórico ES": 13,
        }.get(tab, 12)
        ws.print_area(0, 0, DATA_ROW + excerpt - 1, visible - 1)
        ws.set_footer(
            "&LGeoMap 6   /   "
            + tab
            + "&CMuestra de impresión    ·    "
            + group(total)
            + " filas en la hoja&R&P   /   &N",
            {"margin": 0.19},
        )
        self.body_counts[tab] = total
        print("✓", tab, group(total))
        return ws

    def compare(self):
        ed = self.d
        visible = 8
        ws = self.start(
            "Comparar",
            [22, 38, 19, 23, 23, 16, 15, 19],
            "Dos países, un mismo año",
            "Elige año y territorios en las tres celdas doradas. Solo se comparan datos del año elegido. Pulsa un indicador para consultar su definición.",
            visible,
        )
        ws.activate()
        ws.set_zoom(88)
        ws.set_column(8, 9, 12, None, {"hidden": True})
        ws.set_selection("C5")
        ws.set_row(3, 19)
        for j, label in enumerate(["", "", "AÑO", "A   /   PRINCIPAL", "B   /   REFERENCIA"]):
            if label:
                ws.write(3, j, label, self.style("small", ink=AMBER))
        ws.set_row(4, 38)
        self.link(ws, 4, 0, "Cobertura", "Índice del libro")
        self.link(ws, 4, 1, "España", "Ver todas las series de España")
        ws.write(4, 2, BASE, self.style("pick"))
        ws.data_validation(
            "C5",
            {
                "validate": "list",
                "source": [str(y) for y in reversed(YEARS)],
                "error_title": "Año fuera del intervalo",
                "error_message": "Elige un año de la lista.",
            },
        )
        for j, country in enumerate(["ESP", "PRT"], 3):
            ws.write(4, j, ed.name(country), self.style("pick"))
        ws.data_validation(
            "D5:E5",
            {
                "validate": "list",
                "source": "=GeoPaises",
                "error_title": "Territorio desconocido",
                "error_message": "Elige un país o territorio de la lista.",
            },
        )
        end = 6 + len(YEARS) * len(ed.countries)
        ws.merge_range("F5:H5", "", self.style("small", shade=FOG))
        cache = sum(
            ed.number(k, "ESP", BASE) is not None and ed.number(k, "PRT", BASE) is not None
            for k in CODES
        )
        ws.write_formula(
            "F5",
            '=COUNT(F9:F20)&" de 12 comparables"',
            self.style("label", shade=FOG, ink=GREEN),
            f"{cache} de 12 comparables",
        )
        for j, country in enumerate(["ESP", "PRT"], 8):
            pos = ed.countries.index(country) * len(YEARS) + YEARS.index(BASE) + 1
            query = f'=IFERROR(MATCH({col(j - 5)}5&" · "&C5,Anual!$A$7:$A${end},0),0)'
            ws.write_formula(4, j, query, None, pos)
        ws.set_row(5, 6)
        ws.set_row(6, 23)
        ws.merge_range("A7:C7", "SELECCIÓN INTERNACIONAL   /   12 ÁREAS", self.style("top"))
        ws.merge_range("D7:E7", "MISMA SERIE Y PERIODO", self.style("band", shade=DARK))
        ws.merge_range("F7:H7", "DIFERENCIA    /    A MENOS B", self.style("band", shade=DARK))
        ws.set_row(7, 24)
        for j, text in enumerate(
            ["Área", "Indicador", "Unidad", "A", "B", "A − B", "Unidad Δ", "Fuente"]
        ):
            ws.write(7, j, text, self.style("band", shade=BLUE if j == 4 else GREEN))
        for idx, m in enumerate(ed.codes):
            i = 8 + idx
            alt = idx % 2
            key = m["id"]
            ws.set_row(i, 27)
            ws.write(i, 0, ed.topics[m["topic"]], self.style("tag", alt))
            self.link(ws, i, 1, "Diccionario", m["title"], ed.rows[key], self.style("url", alt))
            ws.write(i, 2, m["unit"], self.style("small", alt))
            raw = []
            for j, a in enumerate(("ESP", "PRT"), 3):
                n = ed.number(key, a, BASE)
                raw.append(n)
                c = col(3 + idx)
                ix = "$" + col(8 + j - 3) + "$5"
                value = f"INDEX(Anual!${c}$7:${c}${end},{ix})"
                formula = f'=IFERROR(IF(OR({ix}=0,ISBLANK({value})),"",{value}),"")'
                fmt = self.style("value", alt, display(m["digits"]), ink=GREEN if j == 3 else BLUE)
                ws.write_formula(i, j, formula, fmt, n if n is not None else "")
            gap = raw[0] - raw[1] if None not in raw else ""
            formula = f'=IF(COUNT(D{i + 1}:E{i + 1})=2,D{i + 1}-E{i + 1},"")'
            ws.write_formula(
                i, 5, formula, self.style("value", alt, display(m["digits"], True), ink=INK), gap
            )
            ws.write(
                i, 6, "pp" if m["unit"].startswith("%") else m["unit"], self.style("small", alt)
            )
            ws.write(i, 7, ed.provider(m), self.style("small", alt))
        ws.set_row(20, 7)
        ws.set_row(21, 27)
        ws.merge_range(
            "A22:H22",
            "Cada indicador conserva su unidad. Una celda vacía indica que falta el dato. Las diferencias entre porcentajes se expresan en puntos porcentuales (pp).",
            self.style("desc"),
        )
        ws.set_row(22, 27)
        ws.merge_range(
            "A23:H23",
            "El desempleo es una estimación armonizada de la OIT publicada por el Banco Mundial. La recaudación tributaria sigue la definición internacional del Banco Mundial.",
            self.style("desc"),
        )
        ws.set_row(23, 5)
        ws.set_row(24, 25)
        for j, k in enumerate(
            [
                "Países",
                "Internacional",
                "Territorios",
                "Municipios",
                "Histórico ES",
                "Anual",
                "Fuentes",
                "Diccionario",
            ]
        ):
            self.link(ws, 24, j, k)
        ws.print_area("A1:H25")

    def coverage(self):
        d = self.d
        ws = self.start(
            "Cobertura",
            [27, 16, 17, 14, 14, 16, 21, 24, 24],
            "Qué cubre el Observatorio",
            "Elige una hoja pulsando su nombre. Cada fila cuenta series distintas. La cobertura de España exige un dato a escala nacional.",
            9,
        )
        ws.set_row(3, 10)
        values = [
            ("SERIES", len(d.all)),
            ("PAÍSES Y TERRITORIOS", len(d.countries)),
            ("MUNICIPIOS", len(d.towns)),
            ("OBSERVACIONES DEL OBSERVATORIO", d.catalog["totals"]["observations"]),
        ]
        for j, (title, n) in enumerate(values):
            right = j * 2 + 1 if j < 3 else 8
            ws.merge_range(4, j * 2, 4, right, title, self.style("small", shade=FOG, ink=GREEN))
        ws.set_row(4, 20)
        ws.set_row(5, 25)
        for j, (_, n) in enumerate(values):
            right = j * 2 + 1 if j < 3 else 8
            ws.merge_range(5, j * 2, 5, right, n, self.style("metric", shade=FOG, number=display()))
        ws.set_row(6, 7)
        ws.set_row(7, 27)
        for j, text in enumerate(
            [
                "Área",
                "Series",
                "España",
                "Anuales",
                "Trimestrales",
                "Mensuales",
                "Observaciones",
                "Hoja",
                "Contenido",
            ]
        ):
            ws.write(7, j, text, self.style("band", shade=BLUE if j >= 7 else GREEN))
        actions = [
            "Dos países y un año",
            "Inventario general",
            "Último dato propio",
            "Todas las fechas",
            "Series por área",
            "Últimos valores",
            "Autonomías y más",
            "Por municipio",
            "Definiciones",
            "Base de Comparar",
            "Créditos y huellas",
        ]
        for i, (k, name) in enumerate(d.topics.items(), 8):
            ms = [m for m in d.all if m["topic"] == k]
            freq = Counter(m["freq"] for m in ms)
            amounts = [
                len(ms),
                sum(m["id"] in d.spanish for m in ms),
                freq["A"],
                freq["Q"],
                freq["M"],
                sum(m["count"] for m in ms),
            ]
            fmt = self.style("body", i % 2, display())
            self.row(ws, i, [name, *amounts], {0: "label", **{j: fmt for j in range(1, 7)}}, 25)
            if i - 8 < len(NAV):
                self.link(ws, i, 7, NAV[i - 8], style=self.style("url", i % 2, ink=BLUE))
                ws.write(i, 8, actions[i - 8], self.style("tag", i % 2))
        ws.conditional_format(
            "G9:G20",
            {
                "type": "data_bar",
                "bar_color": "#B4DED1",
                "bar_solid": True,
                "min_type": "num",
                "min_value": 0,
            },
        )
        ws.set_row(20, 10)
        for i, line in enumerate(
            [
                "El libro recoge todos los periodos de España, doce series anuales internacionales y los últimos datos de cada serie por territorio. Al imprimir se ofrece una muestra de cada tabla.",
                "El total de observaciones corresponde a la edición de GeoMap. Cada hoja indica su alcance. Los agregados europeos y mundiales están identificados en Internacional.",
                "Lee siempre periodo, unidad y estado. En las tasas se conserva el valor publicado. Por ejemplo, 7,5 en una fila con unidad % significa un 7,5 %.",
                "El cambio anual se compara con el mismo periodo de hace un año. Se omite si falta la base o hay una ruptura entre ambos puntos. Una variación relativa exige base positiva.",
                "Los códigos son claves de GeoMap. Las hojas se pueden filtrar desde el encabezado. Los enlaces a organismos requieren conexión. Uso local de investigación no comercial.",
            ],
            21,
        ):
            ws.set_row(i, 27)
            ws.merge_range(i, 0, i, 8, line, self.style("desc"))
        ws.print_area("A1:I26")

    def spanish(self):
        d = self.d
        cover = d.spanish
        ws = self.table(
            "España",
            [24, 45, 17, 20, 20, 17, 17, 13, 22, 22, 29, 25, 30],
            "España   /   Último dato nacional",
            "Cada fila utiliza su propio calendario. Compara el valor con el mismo periodo del año anterior. Pulsa el título para consultar la definición y el origen.",
            [
                "Área",
                "Indicador",
                "Periodo",
                "Valor",
                "Unidad",
                "Hace un año",
                "Δ anual",
                "Unidad Δ",
                "Estado",
                "Frecuencia",
                "Proveedor",
                "Serie",
                "Código original",
            ],
            len(cover),
            8,
        )
        history = []
        i = DATA_ROW
        for m in d.all:
            k = m["id"]
            t = d.table("ob-s-" + k)
            if k not in cover:
                assert "ESP" not in t["values"]
                continue
            flags = t.get("flags", {}).get("ESP", {})
            r = cover[k]
            pos = t["periods"].index(r[0])
            assert t["values"]["ESP"][pos] == r[1]
            note = d.status(r[3]) if len(r) > 3 else ""
            fmt = self.style("body", i % 2, display(m["digits"]))
            effect = self.style("body", i % 2, display(decimals(m, True), True))
            values = [
                d.topics[m["topic"]],
                m["title"],
                r[0],
                r[1],
                m["unit"],
                r[2],
                delta(m, r),
                unit(m),
                note,
                LABELS[m["freq"]],
                d.provider(m),
                k,
                m.get("codes", {}).get("ESP", m["code"]),
            ]
            self.row(
                ws,
                i,
                values,
                {
                    0: "tag",
                    2: "label",
                    3: self.style("value", i % 2, display(m["digits"])),
                    4: "wide",
                    5: fmt,
                    6: effect,
                    7: "tag",
                    8: "tag",
                    10: "wide",
                    11: "code",
                    12: "code",
                },
                34,
            )
            self.link(ws, i, 1, "Diccionario", m["title"], d.rows[k], self.style("url", i % 2))
            i += 1
            for period, v in zip(t["periods"], t["values"]["ESP"], strict=True):
                if v is not None:
                    history.append((k, period, v, flags.get(period, "")))
        assert i == len(cover) + DATA_ROW
        ws = self.table(
            "Histórico ES",
            [23, 46, 16, 21, 24, 21, 25, 27, 24, 33],
            "España   /   Todos los periodos",
            "Observaciones nacionales con valor. Filtra por serie, año, frecuencia o periodo. Los meses y trimestres conservan el código del calendario original.",
            [
                "Área",
                "Indicador",
                "Año",
                "Periodo",
                "Valor",
                "Unidad",
                "Estado",
                "Proveedor",
                "Frecuencia",
                "Serie",
            ],
            len(history),
            8,
        )
        for i, (k, period, v, marks) in enumerate(history, DATA_ROW):
            m = d.by_id[k]
            self.row(
                ws,
                i,
                [
                    d.topics[m["topic"]],
                    m["title"],
                    int(period[:4]),
                    period,
                    v,
                    m["unit"],
                    d.status(marks),
                    d.provider(m),
                    LABELS[m["freq"]],
                    k,
                ],
                {
                    0: "tag",
                    1: "wide",
                    4: self.style("value", i % 2, display(m["digits"])),
                    5: "wide",
                    6: "tag",
                    7: "wide",
                    9: "code",
                },
                30,
            )

    def countries(self):
        d = self.d
        ws = self.table(
            "Países",
            [16, 38, 19, 17, 17, 17, 17, 17] + [17] * 10,
            "Países y territorios   /   Cobertura por área",
            "Número de series con al menos una observación en la edición. El color refleja la cobertura de datos. Cada columna de área tiene su propia escala.",
            [
                "Clave",
                "Territorio",
                "Total",
                "Anuales",
                "Trimestrales",
                "Mensuales",
                *d.topics.values(),
            ],
            len(d.countries),
            9,
        )
        for i, a in enumerate(d.countries, DATA_ROW):
            data = d.latest[a]
            counts = Counter(d.by_id[k]["topic"] for k in data)
            dates = Counter(d.by_id[k]["freq"] for k in data)
            values = [
                a,
                d.name(a),
                len(data),
                dates["A"],
                dates["Q"],
                dates["M"],
                *[counts[k] for k in d.topics],
            ]
            assert sum(values[3:6]) == sum(values[6:]) == values[2]
            self.row(ws, i, values, {0: "code", 1: "label", 2: self.style("value", i % 2)}, 29)
        for j in range(6, 18):
            ws.conditional_format(
                6,
                j,
                5 + len(d.countries),
                j,
                {
                    "type": "2_color_scale",
                    "min_type": "num",
                    "min_value": 0,
                    "min_color": WHITE,
                    "max_color": "#91D4BC",
                },
            )

    def latest(self, world):
        d = self.d
        if world:
            title = "Internacional   /   Últimos datos y agregados"
            note = "Usa los filtros para localizar un país o una serie. Separa los agregados de los territorios. Para dos observaciones del mismo año utiliza Comparar."
            areas = d.countries + sorted(d.catalog["aggregates"])
            areas = [a for a in areas if a in d.latest]
            tab = "Internacional"
        else:
            title = "España   /   Últimos datos territoriales"
            note = "Incluye 19 comunidades y ciudades autónomas, 52 provincias, 43 comarcas catalanas y 8.135 municipios. La ficha de cada fila conserva su propia fecha."
            areas = sorted(d.zones) + sorted(d.towns)
            tab = "Territorios"
        total = sum(len(d.town_data[a] if a in d.town_data else d.latest[a]) for a in areas)
        ws = self.table(
            tab,
            [29, 17, 28, 44, 16, 21, 21, 23, 26, 27, 26, 17, 27, 30],
            title,
            note,
            [
                "Territorio",
                "Clave",
                "Nivel",
                "Indicador",
                "Periodo",
                "Valor",
                "Unidad",
                "Estado",
                "Área",
                "Ámbito superior",
                "Proveedor",
                "Frecuencia",
                "Serie",
                "Código original",
            ],
            total,
            7,
        )
        rank = {m["id"]: j for j, m in enumerate(d.all)}
        i = DATA_ROW
        for a in areas:
            data = d.town_data[a] if a in d.town_data else d.latest[a]
            parent = d.towns.get(a) or d.zones.get(a)
            for k in sorted(data, key=rank.get):
                m = d.by_id[k]
                record = data[k]
                marks = d.status(record[3]) if len(record) > 3 else ""
                key = m.get("codes", {}).get(a, m["code"])
                self.row(
                    ws,
                    i,
                    [
                        d.name(a),
                        a,
                        LEVELS[get_level(a)],
                        m["title"],
                        record[0],
                        record[1],
                        m["unit"],
                        marks,
                        d.topics[m["topic"]],
                        d.name(parent[1]) if parent else "",
                        d.provider(m),
                        LABELS[m["freq"]],
                        k,
                        key,
                    ],
                    {
                        0: "label",
                        1: "code",
                        2: "tag",
                        3: "wide",
                        5: self.style("value", i % 2, display(m["digits"])),
                        6: "wide",
                        7: "tag",
                        8: "tag",
                        9: "wide",
                        10: "wide",
                        12: "code",
                        13: "code",
                    },
                    32,
                )
                i += 1
        assert i == total + DATA_ROW

    def towns(self):
        d = self.d
        choices = [
            ("town-pop", "Habitantes"),
            ("sepe", "Paro registrado · personas"),
            ("town-firms", "Empresas activas"),
            ("town-income", "Renta por persona · €/año"),
            ("town-house-income", "Renta por hogar · €/año"),
            ("town-rent", "Alquiler · €/mes"),
            ("town-rent-income", "Alquiler / renta · %"),
            ("cat-gdp", "PIB · €/hab."),
            ("cat-income", "Renta disponible · €/hab."),
            ("cat-ist", "Índice IST · Cataluña = 100"),
            ("cat-density", "Densidad · hab./km²"),
        ]
        labels = ["Municipio", "Código INE", "Provincia", "Autonomía", "Comarca"]
        for n, (_, caption) in enumerate(choices, 1):
            labels.extend([caption, f"Periodo {n}"])
        ws = self.table(
            "Municipios",
            [35, 16, 28, 26, 24] + [22, 16] * len(choices),
            "España   /   Municipios",
            "Los códigos INE conservan los ceros iniciales. Cada valor lleva el periodo efectivo a su derecha. Los últimos cuatro indicadores solo tienen cobertura en Cataluña.",
            labels,
            len(d.towns),
            9,
        )
        ws.set_row(5, 43)
        for i, (a, town) in enumerate(sorted(d.towns.items()), DATA_ROW):
            name, parent = town[:2]
            p = d.zones[parent]
            data = d.town_data[a]
            row = [
                name,
                a[1:],
                p[0],
                d.name(p[1]),
                d.name(town[2]) if len(town) > 2 and town[2] else "",
            ]
            fmt = {0: "label", 1: "code", 2: "wide", 3: "wide", 4: "wide"}
            for k, _ in choices:
                point = data.get(k)
                if point:
                    fmt[len(row)] = self.style(
                        "body", i % 2, display(d.by_id[k]["digits"]), ink=GREEN
                    )
                    row.extend([point[1], point[0]])
                else:
                    row.extend([None, None])
            self.row(ws, i, row, fmt, 32)

    def dictionary(self):
        d = self.d
        ws = self.table(
            "Diccionario",
            [25, 41, 22, 17, 25, 66, 21, 21, 17, 17, 16, 16, 16, 16, 16, 16, 17, 31, 37, 43],
            "Diccionario   /   Indicadores y cobertura",
            "El proveedor enlaza a la publicación. La fecha inicial y final se refieren al conjunto de la serie. Desplázate a la derecha para revisar su cobertura y su código.",
            [
                "Clave",
                "Indicador",
                "Unidad",
                "Frecuencia",
                "Proveedor",
                "Definición",
                "Área",
                "Cambio anual",
                "Desde",
                "Hasta",
                "España",
                "Países",
                "Agregados",
                "Autonomías",
                "Provincias",
                "Comarcas",
                "Municipios",
                "Observaciones",
                "Código de origen",
                "Edición del proveedor",
            ],
            len(d.all),
            6,
        )
        for i, m in enumerate(d.all, DATA_ROW):
            k = m["id"]
            origin = d.catalog["sources"][m["source"]]
            values = [
                k,
                m["title"],
                m["unit"],
                LABELS[m["freq"]],
                origin["provider"],
                m["note"],
                d.topics[m["topic"]],
                unit(m),
                m["first"],
                m["last"],
                "Sí" if k in d.spanish else "No",
                *[m["ranges"].get(lev, [0])[0] for lev in LEVELS],
                m["count"],
                m["code"],
                origin["edition"],
            ]
            height = min(300, max(61, 17 * (1 + len(m["note"]) // 55)))
            self.row(
                ws,
                i,
                values,
                {
                    0: "code",
                    1: "label",
                    2: "wide",
                    4: "wide",
                    5: "wide",
                    6: "wide",
                    7: "wide",
                    17: self.style("body", i % 2, display()),
                    18: "code",
                    19: "wide",
                },
                height,
            )
            self.link_source(ws, i, 4, m.get("url") or origin["url"], origin["provider"])

    def link_source(self, ws, i, j, url, text):
        if url.startswith("https://"):
            ws.write_url(i, j, url, self.style("url", i % 2), text)

    def annual(self):
        d = self.d
        header = [
            "Enlace del comparador",
            "País o territorio",
            "Año",
            "PIB real · %",
            "Desempleo · %",
            "Inflación · %",
            "Tributos · % PIB",
            "Deuda · % PIB",
            "Habitantes",
            "Esperanza de vida · años",
            "Agua potable · %",
            "Crédito · % PIB",
            "Importación neta · % uso",
            "Emisiones · t CO₂e/hab.",
            "Cta. corriente · % PIB",
            "Clave",
        ]
        ws = self.table(
            "Anual",
            [25, 38, 12] + [19] * 12 + [14],
            "Comparar   /   Datos anuales de partida",
            "Una fila por país y año, con huecos cuando falta el dato. El desempleo es una estimación armonizada. Las claves de los indicadores están en los comentarios de sus columnas.",
            header,
            len(d.countries) * len(YEARS),
            10,
            3,
        )
        ws.set_column(0, 0, 24, None, {"hidden": True})
        ws.set_row(5, 47)
        for j, m in enumerate(d.codes, 3):
            ws.write_comment(
                5,
                j,
                m["id"] + " · " + m["title"] + " · " + d.provider(m) + "\n" + m["note"],
                {"author": "GeoMap", "width": 330, "height": 135},
            )
        i = DATA_ROW
        for a in d.countries:
            for y in YEARS:
                row = [
                    d.name(a) + " · " + str(y),
                    d.name(a),
                    y,
                    *[d.number(k, a, y) for k in CODES],
                    a,
                ]
                fmt = {1: "label", 15: "code"}
                for j, m in enumerate(d.codes, 3):
                    fmt[j] = self.style("body", i % 2, display(m["digits"]))
                self.row(ws, i, row, fmt, 23)
                i += 1

    def sources(self):
        d = self.d
        records = []
        for code, src in sorted(
            d.catalog["sources"].items(), key=lambda x: order(x[1]["provider"])
        ):
            for name in src["inputs"]:
                pin = d.catalog["pins"][name]
                records.append(
                    (
                        src["provider"],
                        src["title"],
                        src["edition"],
                        src["credit"],
                        name,
                        pin["bytes"],
                        pin["sha256"],
                        code,
                        src["url"],
                        pin["url"],
                    )
                )
        ws = self.table(
            "Fuentes",
            [24, 37, 33, 63, 29, 17, 42, 26],
            "Fuentes   /   Procedencia y atribución",
            "Pulsa en el proveedor para abrir la publicación o en el archivo para consultar la copia utilizada. Las huellas identifican los ficheros de entrada, que pueden servir a varias series.",
            [
                "Proveedor",
                "Tabla",
                "Edición de origen",
                "Crédito y condiciones",
                "Entrada",
                "Bytes",
                "SHA-256",
                "Clave interna",
            ],
            len(records),
            6,
        )
        for i, rec in enumerate(records, DATA_ROW):
            self.row(
                ws,
                i,
                rec[:8],
                {
                    0: "label",
                    1: "wide",
                    2: "wide",
                    3: "wide",
                    4: "wide",
                    5: self.style("body", i % 2, display()),
                    6: "code",
                    7: "code",
                },
                max(80, 17 * (1 + len(rec[3]) // 53)),
            )
            self.link_source(ws, i, 0, rec[8], rec[0])
            self.link_source(ws, i, 4, rec[9], rec[4])

    def build(self):
        self.compare()
        self.coverage()
        self.spanish()
        self.countries()
        self.latest(True)
        self.latest(False)
        self.towns()
        self.dictionary()
        self.annual()
        self.sources()


def build(output=OUTPUT):
    if not __debug__:
        raise SystemExit("Ejecuta Python sin -O para habilitar las comprobaciones.")
    try:
        import xlsxwriter
    except ImportError as exc:
        raise SystemExit(
            "Instala la dependencia opcional XlsxWriter==3.2.9 para generar el libro."
        ) from exc
    d = Edition(DEFAULT)
    output.parent.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=output.parent) as tmp:
        path = Path(tmp) / "GeoMap.xlsx"
        opts = {
            "constant_memory": False,
            "strings_to_formulas": False,
            "strings_to_urls": False,
            "tmpdir": tmp,
        }
        with xlsxwriter.Workbook(path, opts) as wb:
            book = Book(wb, d)
            book.build()
        with ZipFile(path) as file:
            if file.testzip():
                raise ValueError("El libro contiene un archivo dañado.")
            for n, tab in enumerate(NAV, 1):
                if tab in book.body_counts:
                    raw = file.read("xl/worksheets/sheet" + str(n) + ".xml")
                    nums = [int(x) for x in re.findall(b'<row r="([0-9]+)"', raw)]
                    assert [n for n in nums if n > DATA_ROW] == list(
                        range(DATA_ROW + 1, DATA_ROW + book.body_counts[tab] + 1)
                    ), (tab, nums[:10], nums[-1])
                elif tab == "Comparar":
                    raw = file.read("xl/worksheets/sheet1.xml")
                    assert b'<dataValidations count="2"' in raw and raw.count(b"<f>") == 39
        path.replace(output)
    print("✓", output, d.revision)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", type=Path, default=OUTPUT, help="Archivo XLSX de destino")
    build(cli.parse_args().out)
