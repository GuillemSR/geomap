"""Structured INE Tempus extracts. Require identified dimensions in every selected series."""

import re
import unicodedata
from collections import Counter

from .territory import CREDIT


def norm(name):
    result = "".join(
        c
        for c in unicodedata.normalize("NFD", str(name).strip().lower())
        if unicodedata.category(c) != "Mn"
    )
    return " ".join(result.strip(". ").split())


def dimensions(row):
    return {
        norm(m["T3_Variable"]): (norm(m["Nombre"]), str(m["Codigo"]).strip())
        for m in row["MetaData"]
    }


def location(dims):
    for name, (label, code) in dims.items():
        if "provincia" in name:
            assert len(code) in (1, 2) and code.isdigit(), (name, label, code)
            return "P" + code.zfill(2)
        if "comunidad" in name or "autonoma" in name:
            assert len(code) in (1, 2) and code.isdigit(), (name, label, code)
            return "A" + code.zfill(2)
    if "total nacional" in dims or any(v[0] == "total nacional" for v in dims.values()):
        return "ESP"
    return None


def period(obs, freq):
    y = str(obs["Anyo"])
    if freq == "A":
        return y
    text = str(obs.get("T3_Periodo", "")).upper()
    if freq == "Q":
        m = re.fullmatch(r"(?:T|Q)([1-4])", text) or re.fullmatch(r"([1-4])T", text)
        if m:
            return y + "-Q" + m[1]
        q = int(obs["FK_Periodo"]) - 18
        assert 1 <= q <= 4, obs
        return y + "-Q" + str(q)
    if freq == "M":
        m = re.fullmatch(r"M(0?[1-9]|1[0-2])", text)
        n = int(m[1]) if m else int(obs["FK_Periodo"])
        assert 1 <= n <= 12, obs
        return f"{y}-{n:02}"
    raise ValueError(freq)


def emit(result, area, row, limit="", cut=None):
    if not area:
        return
    for obs in row["Data"]:
        value = obs.get("Valor")
        if value is None or obs.get("Secreto") or obs.get("Confidencial"):
            continue
        p = period(obs, result.meta["freq"])
        if limit and p > limit:
            continue
        status = norm(obs.get("T3_TipoDato", ""))
        if "prevision" in status or "proyeccion" in status:
            continue
        flag = "p" if "provisional" in status or "avance" in status else ""
        if p == cut:
            flag += "b"
        result.put(area, p, value, flag)


def epa(db):
    national_and_provinces = "ic-bie-epa_tasas_actividad_paro_empleo_provincia_sexo_trimestral.json"
    files = {
        "paro": (
            "65336",
            "unemployment",
            "Tasa de paro",
            "Personas en paro sobre la población activa.",
        ),
        "actividad": (
            "65300",
            "activity",
            "Tasa de actividad",
            "Personas activas sobre la población de 16 años o más.",
        ),
        "empleo": (
            "65310",
            "employment",
            "Tasa de empleo",
            "Ocupados sobre la población de 16 años o más.",
        ),
    }
    regional = {
        k: "ic-bie-epa_tasa_" + k + "_nacionalidad_sexo_ccaa_trimestral.json" for k in files
    }
    src = db.source(
        "epa",
        "INE · EPA",
        "Encuesta de Población Activa",
        "Tablas 65349, 65336, 65300 y 65310 · corte de 2025",
        "https://www.ine.es/jaxiT3/Tabla.htm?t=65349",
        CREDIT + " Archivos Tempus conservados por icarrillomartos/analisis-espana-2018-2025.",
        [national_and_provinces, *regional.values()],
    )
    sexes = {
        "ambos sexos": ("", ""),
        "hombres": ("-m", " · hombres"),
        "mujeres": ("-f", " · mujeres"),
    }
    items = {}
    for kind, (table, ident, title, method) in files.items():
        for name, (suffix, label) in sexes.items():
            items[kind, name] = db.series(
                "epa-" + ident + suffix,
                "work",
                title + label,
                "%",
                src,
                "EPA · 65349 y " + table,
                method
                + " La EPA parte de 16 años. El cambio de base poblacional en 2021 afecta a las comparaciones interanuales. Las estimaciones provinciales tienen más error muestral.",
                url="https://www.ine.es/jaxiT3/Tabla.htm?t=" + table,
                inputs=[national_and_provinces, regional[kind]],
                freq="Q",
                digits=2,
                breaks=["2021-Q1"],
            )
    for kind, f in [("", national_and_provinces), *regional.items()]:
        for row in db.json(f):
            dims = dimensions(row)
            area = location(dims)
            if not area or (kind and area == "ESP"):
                continue
            if area != "ESP":
                assert area in db.zones, area
            sex = dims.get("sexo", ("",))[0]
            if sex not in sexes:
                continue
            if any(
                "nacionalidad" in k and not lab.startswith("total") for k, (lab, _) in dims.items()
            ):
                continue
            measure = kind or next((k for k in files if "tasa de " + k in norm(row["Nombre"])), "")
            if not measure:
                continue
            emit(items[measure, sex], area, row, cut="2021-Q1")
    for item in items.values():
        assert "ESP" in item.rows and len(item.rows) == 72, (
            item.meta["id"],
            Counter(k[0] for k in item.rows),
        )
        assert all(0 <= v <= 100 for row in item.rows.values() for v in row.values())


def ipc(db):
    file = "ic-bie-ipc_tasa_variacion_general_ccaa_mensual.json"
    src = db.source(
        "ipc",
        "INE",
        "Índice de precios de consumo · base 2021",
        "Serie histórica · 2018–2025",
        "https://www.ine.es/jaxiT3/Tabla.htm?t=50917",
        CREDIT + " Archivo Tempus publicado por icarrillomartos/analisis-espana-2018-2025.",
        [file],
    )
    item = db.series(
        "es-cpi-reg",
        "prices",
        "Inflación por comunidad",
        "%",
        src,
        "IPC · 50917",
        "Variación del índice general en doce meses. La tabla histórica acaba en diciembre de 2025 por el cambio de base. Se mantiene separada de las series posteriores.",
        freq="M",
        digits=1,
    )
    for row in db.json(file):
        area = location(dimensions(row))
        desc = norm(row["Nombre"])
        if area and "anual" in desc and "acumul" not in desc:
            emit(item, area, row, limit="2025-12")
    assert len(item.rows) >= 19


def build(db):
    epa(db)
    ipc(db)
