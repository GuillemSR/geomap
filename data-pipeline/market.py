"""Preserve directed whole-dollar observations and each BACI nomenclature."""

from collections import defaultdict
import gzip
import json

import duckdb

from sources import digest, source

YEARS = [2022, 2023, 2024]


def clean(iso):
    # The atlas follows Natural Earth's ADM0_A3. HS92 mirror resolves 490 as TWN.
    # Return it to its original statistical label; never locate it at a centroid.
    return {"SSD": "SDS", "TWN": "S19"}.get(iso, iso)


def unpack(heading, index, keep):
    """Nexus HS22 packs exporter, importer and six LE dollar lanes by HS6/year."""
    path = source(f"baci-{heading}.bin")
    assert digest(path) == index["files"][heading]
    raw = gzip.decompress(path.read_bytes())
    areas = [clean(x) for x in index["areas"]]
    n, rem = divmod(len(raw), 8)
    assert rem == 0
    start = 0
    for code, counts in sorted(index["counts"].items()):
        if not code.startswith(heading):
            continue
        for year, count in zip(YEARS, counts, strict=True):
            if code in keep:
                for i in range(start, start + count):
                    usd = int.from_bytes(raw[2 * n + i :: n], "little")
                    yield code, year, areas[raw[i]], areas[raw[n + i]], usd
            start += count
    assert start == n


def market():
    index = json.loads(source("baci-index.json").read_bytes())
    assert index["years"] == YEARS and index["schema"] == 1
    selected = json.loads(source("fixtures/products.json").read_bytes())
    definitions = source("baci-hs22.json")
    assert digest(definitions) == index["dictionary"]
    names = json.loads(definitions.read_bytes())
    products = {
        "ALL": ["Todas las mercancías", "Agregados", "5.606 códigos HS22"],
        "GAS": ["Gas natural · gaseoso y GNL", "Agregados", "271111 + 271121"],
        **{k: [*v, names[k]] for k, v in selected.items()},
        "H2709": ["Petróleo crudo", "Histórico HS92", "2709"],
        "H271111": ["Gas natural licuado (GNL)", "Histórico HS92", "271111"],
    }
    tables = {k: defaultdict(list) for k in products}
    for year in YEARS:
        data = json.loads(source(f"baci-flows-{year}.json").read_bytes())
        tables["ALL"][year] = [
            (clean(e), clean(i), usd)
            for e, buyers in data.items()
            for i, usd in buyers.items()
        ]
    combined = defaultdict(int)
    for heading in sorted({k[:4] for k in selected}):
        for code, year, seller, buyer, usd in unpack(heading, index, selected):
            tables[code][year].append((seller, buyer, usd))
            if code in ("271111", "271121"):
                combined[year, seller, buyer] += usd
    for (year, e, i), usd in combined.items():
        tables["GAS"][year].append((e, i, usd))
    history = duckdb.read_parquet(str(source("global-trade_flow.parquet")))
    for year, hs, exporter, importer, amount in history.project(
        "year,hs_code,exporter_iso3,importer_iso3,value_usd"
    ).fetchall():
        assert abs(round(amount) - amount) < 0.00001
        tables["H" + hs][year].append((clean(exporter), clean(importer), round(amount)))
    for table in tables.values():
        for row in table.values():
            row.sort()
    return products, tables


def market_vectors(tables, areas, members):
    """Two verified endpoint files per query, regardless of year or direction.

    The first slot holds all goods. Each of the next 100 holds a single
    sorted HS22 code. A slot contains [sales, purchases] and each lane is
    an alternating list of counterpart index and whole USD. EU27 is a
    separate query endpoint. It never occurs alongside countries in a lane.
    """
    codes = {key: i for i, key in enumerate(areas)}
    products = ["ALL"] + sorted(key for key in tables if key.isdigit())
    result = {
        key: {year: [[[], []] for _ in products] for year in YEARS}
        for key in [*areas, "EU27"]
    }
    for slot, product in enumerate(products):
        for year in YEARS:
            union = [defaultdict(int), defaultdict(int)]
            for seller, buyer, amount in tables[product][year]:
                result[seller][year][slot][0].extend((codes[buyer], amount))
                result[buyer][year][slot][1].extend((codes[seller], amount))
                if seller in members and buyer not in members:
                    union[0][codes[buyer]] += amount
                if buyer in members and seller not in members:
                    union[1][codes[seller]] += amount
            for lane, totals in enumerate(union):
                result["EU27"][year][slot][lane] = [
                    n for pair in sorted(totals.items()) for n in pair
                ]
    return result

