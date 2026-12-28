"""Read the finished XLSX independently and compare numeric values with the selected edition."""

import argparse
import math
import sys
from pathlib import Path
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from observatory.workbook import (
    BASE,
    CODES,
    DEFAULT,
    NAV,
    OUTPUT,
    YEARS,
    Edition,
    delta,
)


def compare(actual, expected):
    if expected is None:
        assert actual == "", ("El hueco se ha rellenado", actual)
    else:
        assert isinstance(actual, (int, float)) and math.isclose(
            actual, expected, rel_tol=1e-14, abs_tol=1e-12
        ), (actual, expected)


def check(path):
    if not __debug__:
        raise SystemExit("Ejecuta Python sin -O para habilitar las comprobaciones.")
    from python_calamine import CalamineWorkbook

    d = Edition(DEFAULT)
    with ZipFile(path) as raw:
        assert raw.testzip() is None
        first = raw.read("xl/worksheets/sheet1.xml")
        assert b'<dataValidations count="2"' in first and first.count(b"<f>") == 39
        assert not any("vbaProject" in name or "externalLinks/" in name for name in raw.namelist())
    with CalamineWorkbook.from_path(path) as b:
        assert b.sheet_names == list(NAV)

        def rows(title):
            return b.get_sheet_by_name(title).to_python()[6:]

        panel = b.get_sheet_by_index(0).to_python()
        assert d.revision in panel[0][0]
        assert panel[4][2:5] == [BASE, "España", "Portugal"]
        for i, k in enumerate(CODES, 8):
            a, p = d.number(k, "ESP", BASE), d.number(k, "PRT", BASE)
            for x, y in zip(panel[i][3:6], (a, p, None if None in [a, p] else a - p), strict=True):
                compare(x, y)
        assert [r[1] for r in rows("Países")] == [d.name(k) for k in d.countries]
        assert [r[0] for r in rows("Diccionario")] == [m["id"] for m in d.all]
        shown = rows("España")
        assert len(shown) == len(d.spanish) == len({r[11] for r in shown})
        for row in shown:
            k = row[11]
            entry = d.spanish[k]
            assert row[2] == entry[0]
            compare(row[3], entry[1])
            compare(row[5], entry[2])
            compare(row[6], delta(d.by_id[k], entry))
        historic = {}
        for k in d.spanish:
            t = d.table("ob-s-" + k)
            for p, n in zip(t["periods"], t["values"]["ESP"], strict=True):
                if n is not None:
                    historic[k, p] = n
        for row in rows("Histórico ES"):
            compare(row[4], historic.pop((row[9], row[3])))
        assert not historic
        print("✓ Todos los valores y periodos nacionales de España")
        lookup = {**d.latest, **d.town_data}
        missing = {(a, k) for a, items in lookup.items() for k in items}
        count = len(missing)
        for tab in ("Internacional", "Territorios"):
            for row in rows(tab):
                a, k = row[1], row[12]
                missing.remove((a, k))
                item = lookup[a][k]
                assert row[0] == d.name(a) and row[4] == item[0]
                compare(row[5], item[1])
                assert row[6] == d.by_id[k]["unit"]
                assert row[7] == (d.status(item[3]) if len(item) > 3 else "")
        assert not missing
        print("✓", count, "últimas observaciones, incluidas las marcas y los agregados")
        keys = (
            "town-pop",
            "sepe",
            "town-firms",
            "town-income",
            "town-house-income",
            "town-rent",
            "town-rent-income",
            "cat-gdp",
            "cat-income",
            "cat-ist",
            "cat-density",
        )
        towns = set(d.towns)
        for row in rows("Municipios"):
            code = "M" + row[1]
            towns.remove(code)
            for j, k in enumerate(keys):
                rec = d.town_data[code].get(k)
                compare(row[5 + 2 * j], rec[1] if rec else None)
                assert row[6 + 2 * j] == (rec[0] if rec else "")
        assert not towns
        matrix = {(area, y) for area in d.countries for y in YEARS}
        for row in rows("Anual"):
            a, y = row[15], int(row[2])
            matrix.remove((a, y))
            assert row[0] == f"{d.name(a)} · {y}"
            for j, k in enumerate(CODES, 3):
                compare(row[j], d.number(k, a, y))
        assert not matrix
        print("✓ Datos municipales, matriz de comparación y selección inicial")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("xlsx", type=Path, nargs="?", default=OUTPUT)
    check(cli.parse_args().xlsx)
