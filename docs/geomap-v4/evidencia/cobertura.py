"""Inventario anual de los registros mensuales de ENTSOG incluidos en la edición 4."""
import calendar
import csv
import gzip
import hashlib
import io
import json
from decimal import Decimal
from pathlib import Path

BASE = Path(__file__).resolve().parent
REVISION = "c1f112539296"
ARCHIVE = BASE.parents[2] / "apps" / "atlas" / "public" / "editions" / REVISION
COUNTRIES = {
    "BEL": "Bélgica",
    "ESP": "España",
    "FRA": "Francia",
    "ITA": "Italia",
    "NLD": "Países Bajos",
    "PRT": "Portugal",
}
FIRST = 2021


def inventory():
    manifest = json.loads((ARCHIVE / "manifest.json").read_text(encoding="utf-8"))
    data = (ARCHIVE / "corridors.bin").read_bytes()
    if hashlib.sha256(data).hexdigest() != manifest["files"]["corridors"]:
        raise ValueError("La tabla no coincide con la edición.")
    points = json.loads(gzip.decompress(data), parse_float=Decimal)["points"]
    for iso, country in COUNTRIES.items():
        local = sorted(
            ((p["name"], k, p) for k, p in points.items() if p["country"] == iso)
        )
        for name, key, point in local:
            for field, side in [("entry", "Entrada"), ("exit", "Salida")]:
                if field not in point:
                    continue
                for year in range(FIRST, 2027):
                    rows = point[field][(year - FIRST) * 12 : (year - FIRST + 1) * 12]
                    days = [calendar.monthrange(year, m + 1)[1] for m in range(12)]
                    observed = sum(row[1] for row in rows)
                    zeros = sum(row[2] for row in rows)
                    valid = [i + 1 for i, row in enumerate(rows) if row[1] == days[i]]
                    coverage = sum(days[:len(rows)])
                    total = sum(row[0] for row in rows if row[0] is not None)
                    assert 0 <= zeros <= observed <= coverage <= sum(days)
                    yield {
                        "pais": country,
                        "iso": iso,
                        "punto": name,
                        "id_entsog": key,
                        "red_vecina_o_gnl": "GNL" if point["neighbor"] == "LNG" else point["neighbor"],
                        "sentido": side,
                        "operador": point["operatorName"],
                        "id_operador": point["operator"],
                        "activo_gem": point.get("asset") or "",
                        "anio": year,
                        "dias_del_anio": sum(days),
                        "dias_en_archivo": coverage,
                        "dias_medidos": observed,
                        "dias_a_cero": zeros,
                        "dias_sin_medida": coverage - observed,
                        "dias_fuera_del_archivo": sum(days) - coverage,
                        "meses_integros": len(valid),
                        "lista_meses_integros": "|".join(f"{n:02}" for n in valid),
                        "gwh_medidos": f"{total:.3f}" if observed else "",
                        "simulacion_anual": "Sí" if field == "entry" and observed == sum(days) else "No",
                        "edicion": REVISION,
                        "fuente": "Source: ENTSOG TP [26-12-2026] · copia de Lorenzo Arbolino",
                    }


def content():
    rows = list(inventory())
    assert len(rows) == 210
    assert len({(r["id_entsog"], r["sentido"], r["anio"]) for r in rows}) == 210
    assert sum(r["dias_medidos"] for r in rows) == 65287
    assert sum(r["dias_a_cero"] for r in rows) == 9604
    assert all(r["simulacion_anual"] == "No" for r in rows if r["anio"] == 2026 or r["sentido"] == "Salida")
    text = io.StringIO(newline="")
    writer = csv.DictWriter(text, fieldnames=rows[0].keys(), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return text.getvalue().encode("utf-8-sig")


if __name__ == "__main__":
    out = BASE / "cobertura.csv"
    out.write_bytes(content())
    print(out.name, "· 35 series, 6 años, 210 filas")
    for year in range(FIRST, 2027):
        sample = [r for r in inventory() if r["anio"] == year]
        print(
            year,
            "· entradas completas",
            sum(r["simulacion_anual"] == "Sí" for r in sample),
            "· días con medida",
            sum(r["dias_medidos"] for r in sample),
        )

