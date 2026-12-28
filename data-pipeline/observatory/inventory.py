"""Generate the Spanish data guide from a sealed edition, without an external data request."""

import csv
import gzip
import json
import re
from argparse import ArgumentParser
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path

LABELS = {"A": "Anual", "Q": "Trimestral", "M": "Mensual"}
LEVELS = {
    "world": "Países y territorios",
    "aggregate": "Agregados",
    "region": "Comunidades y ciudades autónomas",
    "province": "Provincias",
    "county": "Comarcas",
    "town": "Municipios",
}
DEFAULT = Path(__file__).resolve().parents[2] / "apps/atlas/public/editions"


def get_level(area):
    if area in ("WLD", "EU27"):
        return "aggregate"
    if re.fullmatch("[A-Z]{3}", area):
        return "world"
    return {"A": "region", "P": "province", "C": "county", "M": "town"}[area[0]]


def summarize(dataset):
    periods = dataset["periods"]
    coverage = defaultdict(Counter)
    details = {}
    for area, series in dataset["values"].items():
        valid = [period for period, val in zip(periods, series, strict=True) if val is not None]
        level = get_level(area)
        coverage[level].update(valid)
        duration = periods.index(valid[-1]) - periods.index(valid[0]) + 1
        flags = dataset.get("flags", {}).get(area, {})
        details[area] = (
            level,
            valid[0],
            valid[-1],
            len(valid),
            duration - len(valid),
            flags.get(valid[-1], ""),
        )
    return coverage, details


def group(n):
    return f"{n:,}".replace(",", ".")


def safe(cell):
    if isinstance(cell, str) and cell.lstrip().startswith(("=", "+", "@", "-")):
        return "'" + cell
    return str(cell).replace(".", ",") if isinstance(cell, float) else cell


def csv_file(path, records):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream, delimiter=";")
        for r in records:
            writer.writerow(map(safe, r))


def reader(root, revision=None):
    if revision and not re.fullmatch("[0-9a-f]{12}", revision):
        raise ValueError("Identificador de edición incorrecto")
    path = root / revision / "manifest.json" if revision else root / "current.json"
    manifest = json.loads(path.read_bytes())
    revision = manifest["revision"]
    assert re.fullmatch("[0-9a-f]{12}", revision) and manifest["layer"] == "observatory"
    assert (root / revision / "manifest.json").read_bytes() == path.read_bytes()

    def table(key):
        if not re.fullmatch("ob-[a-z0-9-]+", key):
            raise ValueError(key)
        data = (root / revision / (key + ".bin")).read_bytes()
        if sha256(data).hexdigest() != manifest["files"][key]:
            raise ValueError("Los datos no coinciden con la edición · " + key)
        return json.loads(gzip.decompress(data))

    return revision, table


def inventory(root, out, revision=None):
    revision, table = reader(root, revision)
    c = table("ob-catalog")
    spanish = table("ob-latest-country")["ESP"]
    totals = c["totals"]
    rows = [
        [
            "Serie",
            "Área",
            "Indicador",
            "Unidad",
            "Frecuencia",
            "Proveedor",
            "Tabla",
            "Código original",
            "Primer periodo",
            "Último periodo",
            "Observaciones",
            "España · primer dato",
            "España · último dato",
            "España · valor",
            "España · estado",
            "España · huecos entre extremos",
            *LEVELS.values(),
            "Definición",
            "Edición del proveedor",
            "Origen",
            "Referencia",
            "GeoMap",
        ]
    ]
    levels = [
        [
            "Serie",
            "Indicador",
            "Unidad",
            "Nivel",
            "Territorios con algún dato",
            "Primer periodo",
            "Último periodo",
            "Territorios con dato en ese último periodo",
            "Periodo de mayor cobertura",
            "Territorios con dato en ese periodo",
            "Total de observaciones",
            "Huecos internos",
            "Proveedor",
            "GeoMap",
        ]
    ]
    topics = defaultdict(Counter)
    providers = defaultdict(Counter)
    counts = Counter()
    for m in c["indicators"]:
        key = m["id"]
        dataset = table("ob-s-" + key)
        source = c["sources"][m["source"]]
        provider = source["provider"]
        cover, stats = summarize(dataset)
        assert sum(info[3] for info in stats.values()) == m["count"]
        es = stats.get("ESP")
        if es:
            assert es[2] == spanish[key][0]
        rows.append(
            [
                key,
                c["topics"][m["topic"]],
                m["title"],
                m["unit"],
                LABELS[m["freq"]],
                provider,
                source["title"],
                m["code"],
                m["first"],
                m["last"],
                m["count"],
                es[1] if es else "",
                es[2] if es else "",
                spanish[key][1] if es else "",
                " · ".join(c["flags"][f] for f in es[5]) if es else "",
                es[4] if es else "",
                *[m["ranges"].get(lev, [0])[0] for lev in LEVELS],
                m["note"],
                source["edition"],
                m.get("origin", provider),
                m.get("url", source["url"]),
                revision,
            ]
        )
        for counter in (topics[m["topic"]], providers[provider], counts):
            counter.update(
                {
                    "series": 1,
                    "spain": int(es is not None),
                    "observations": m["count"],
                    m["freq"]: 1,
                }
            )
        for lev, dist in cover.items():
            n, start, end = m["ranges"][lev]
            assert min(dist) == start and max(dist) == end
            most = max(dist, key=lambda p: (dist[p], p))
            missing = sum(info[4] for info in stats.values() if info[0] == lev)
            levels.append(
                [
                    key,
                    m["title"],
                    m["unit"],
                    LEVELS[lev],
                    n,
                    start,
                    end,
                    dist[end],
                    most,
                    dist[most],
                    sum(dist.values()),
                    missing,
                    provider,
                    revision,
                ]
            )
    assert counts["observations"] == totals["observations"] and counts["spain"] == len(spanish)
    assert all(len(row) == len(rows[0]) for row in rows)
    assert all(len(row) == len(levels[0]) for row in levels)
    out.mkdir(parents=True, exist_ok=True)
    csv_file(out / "series.csv", rows)
    csv_file(out / "cobertura.csv", levels)
    text = [
        "# GeoMap 6.0 · Inventario del Observatorio nacional",
        "",
        f"Edición `{revision}` · corte {c['vintage']} · {group(counts['observations'])} observaciones.",
        "",
        (
            f"Hay **{group(counts['series'])} series**. España dispone de {group(counts['spain'])} a escala nacional. "
            f"El panel también cubre {group(totals['countries'])} países y territorios y {group(totals['towns'])} municipios españoles."
        ),
        "",
        (
            "Cada serie tiene su propio calendario. Un territorio cuenta para la cobertura si aporta al menos un dato. "
            "Los agregados se contabilizan aparte. Las distribuciones de edades no incrementan el recuento de las series."
        ),
        "",
        "## Por área",
        "",
        "| Área | Series | España nacional | Anuales | Trimestrales | Mensuales | Observaciones |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for topic, name in c["topics"].items():
        counter = topics[topic]
        text.append(
            "| "
            + name
            + " | "
            + " | ".join(
                group(counter[k]) for k in ("series", "spain", "A", "Q", "M", "observations")
            )
            + " |"
        )
    text.extend(
        [
            "",
            "## Por proveedor",
            "",
            "| Proveedor | Series | España nacional | Observaciones |",
            "|---|---:|---:|---:|",
        ]
    )
    for name, counter in sorted(providers.items(), key=lambda r: (-r[1]["series"], r[0])):
        text.append(
            "| "
            + name.replace("|", " / ")
            + " | "
            + " | ".join(group(counter[k]) for k in ("series", "spain", "observations"))
            + " |"
        )
    text.extend(
        [
            "",
            "## Tablas de detalle",
            "",
            "- [Series y cifras para España](series.csv) incluye la unidad, definición, proveedor, fecha y estado del último dato nacional.",
            (
                "- [Cobertura por nivel](cobertura.csv) distingue el último periodo del que tiene más observaciones simultáneas. "
                "Los huecos son celdas vacías entre el primer y el último dato de cada territorio. "
                "Una encuesta de periodicidad irregular también puede dejar huecos."
            ),
            "",
            "Ambos CSV usan UTF-8, separador de punto y coma y coma decimal. Los ceros se conservan.",
        ]
    )
    (out / "INVENTARIO.md").write_text("\n".join(text) + "\n", encoding="utf-8")
    print(revision, dict(counts), out)


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("--out", type=Path, required=True)
    cli.add_argument("--editions", type=Path, default=DEFAULT)
    cli.add_argument("--revision")
    opts = cli.parse_args()
    inventory(opts.editions, opts.out, opts.revision)
