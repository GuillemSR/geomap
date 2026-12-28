"""BACI HS22. Restore the complete graph, keep integer USD and derive user-facing market profiles."""

import gzip
import io
import json
from collections import defaultdict
from hashlib import sha256
from zipfile import ZipFile

from sources import LOCK, atomic, source

from .engine import BASE, EU
from .hs_labels import nomenclature

YEARS = [2022, 2023, 2024]
NEXUS = "hs22.zip"
TEXT = "ligie-hs22.txt"
TABLE = "ob-hs22"
MISSING_HHI = 65535
LANES = 16


def iso(code):
    return {"SSD": "SDS", "TWN": "S19"}.get(code, code)


def groups(index):
    heads = defaultdict(list)
    for code, counts in sorted(index["counts"].items()):
        if sum(counts):
            heads[code[:4]].append((code, counts))
    return heads


def canonical(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":")).encode() + b"\n"


def check_dictionary(index, descriptions):
    for key, content in [("index", index), ("hs22", descriptions)]:
        assert sha256(canonical(content)).hexdigest() == LOCK[f"baci-{key}.json"]["sha256"]
    assert index["years"] == YEARS and index["schema"] == 1
    assert index["dictionary"] == LOCK["baci-hs22.json"]["sha256"]
    assert index["counts"].keys() == descriptions.keys()
    assert len(set(map(iso, index["areas"]))) == len(index["areas"]) == 227
    assert len(index["files"]) == 1228
    assert groups(index).keys() == index["files"].keys()
    assert {k for k, v in index["counts"].items() if not sum(v)} == {"710820", "711890", "999999"}


def profile(cube, slot, areas, seller, buyer, amounts, eu, s19):
    """Two lanes of statistics per country. EU is an extra viewpoint, never an extra transaction.
    Missing/undisclosed trade has zero *records*. A recorded amount is always strictly positive.
    Values and largest-partner amounts use 48-bit integers, as do the original product packets.
    """
    import numpy as np

    n = len(areas)
    for direction, (own, opposite) in enumerate(((buyer, seller), (seller, buyer))):
        external = eu[own] & ~eu[opposite]
        other = np.flatnonzero(external)
        partners, inv = np.unique(opposite[other], return_inverse=True)
        us = np.zeros(len(partners), dtype=np.int64)
        np.add.at(us, inv, amounts[other])
        a = np.concatenate((own, np.full(len(us), n, dtype=np.int32)))
        b = np.concatenate((opposite, partners))
        usd = np.concatenate((amounts, us))
        total = np.bincount(a, usd, minlength=n + 1).astype(np.int64)
        count = np.bincount(a, minlength=n + 1)
        high = np.zeros(n + 1, dtype=np.int64)
        np.maximum.at(high, a, usd)
        argmax = np.full(n + 1, 255, dtype=np.uint8)
        largest = usd == high[a]
        np.minimum.at(argmax, a[largest], b[largest])
        hhi = np.rint(np.bincount(a, (usd / total[a]) ** 2, minlength=n + 1) * 10000).astype(
            np.int32
        )
        hhi[a[b == s19]] = MISSING_HHI
        hhi[s19] = MISSING_HHI
        hhi[count == 0] = MISSING_HHI
        assert np.all(total < 2**48) and np.all(count < 255)
        x = cube[:, :, slot * 2 + direction]
        for j in range(6):
            x[:, j] = (total >> (8 * j)) & 255
            x[:, 7 + j] = (high >> (8 * j)) & 255
        x[:, 6] = argmax
        x[:, 13] = count
        x[:, 14] = hhi & 255
        x[:, 15] = hhi >> 8


def packet(db, key, payload):
    name = "ob-hs-" + key
    assert name not in db.tables
    db.tables.add(name)
    atomic(db.root / (name + ".bin"), payload)


def build(db):
    import numpy as np

    db.source(
        "baci22",
        "CEPII · BACI",
        "Comercio internacional por producto HS22",
        "BACI V202601 · 30/01/2026",
        "https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37",
        "Gaulier y Zignago (2010), CEPII WP 2010-23. Licencia abierta Etalab 2.0. HS22 vía Supply Chain Nexus. Elaboración de GeoMap en dólares corrientes.",
        [NEXUS],
    )
    db.source(
        "hs-es",
        "Secretaría de Economía de México",
        "LIGIE · séptima enmienda del Sistema Armonizado",
        "Versión unificada · texto de referencia",
        "https://www.snice.gob.mx/",
        "Apoyo a la búsqueda en español. Texto legal de referencia reproducido en el archivo de Leg-ship-it. La definición de cada operación procede de BACI. Se excluyen aranceles y desgloses nacionales.",
        [TEXT],
    )
    file = db.raw(NEXUS)
    with ZipFile(file) as z:
        prefix = next(k for k in z.namelist() if k.endswith("/frontend/public/data/"))

        def read(name):
            item = z.getinfo(prefix + name)
            if item.file_size > 2000000:
                raise ValueError(f"Tamaño inesperado · {name}")
            return z.read(item)

        index = json.loads(read("products/index.json"))
        descriptions = json.loads(read("hs22.json"))
        check_dictionary(index, descriptions)
        curated = json.loads(source("fixtures/products.json").read_bytes())
        labels = nomenclature(db.raw(TEXT), index, curated)
        areas = list(map(iso, index["areas"]))
        count = len(areas)
        eu = np.array([country in EU for country in areas])
        assert eu.sum() == 27
        s19 = areas.index("S19")
        heads = groups(index)
        sectors = sorted(k for k, v in index["counts"].items() if sum(v))
        assert len(sectors) == 5606
        matrix = np.zeros((count + 1, LANES, len(sectors) * 6), dtype=np.uint8)
        combined = np.zeros((3, count, count), dtype=np.int64)
        values = {}
        slot = 0
        for heading, products in heads.items():
            raw = read("products/" + heading + ".bin")
            assert sha256(raw).hexdigest() == index["files"][heading]
            packet(db, "p-" + heading, raw)
            lanes = np.frombuffer(gzip.decompress(raw), dtype=np.uint8).reshape((8, -1))
            assert int(lanes[:2].max()) < count and np.all(lanes[0] != lanes[1])
            amounts = np.zeros(lanes.shape[1], dtype=np.int64)
            for lane in reversed(lanes[2:]):
                amounts *= 256
                amounts += lane
            assert np.all(amounts > 0)
            start = 0
            for code, counts in products:
                assert sectors[slot // 3] == code
                values[code] = []
                if code in curated:
                    check = json.loads(
                        gzip.decompress((BASE / ("trade-" + code + ".bin")).read_bytes())
                    )
                for year, size in enumerate(counts):
                    end = start + size
                    seller, buyer = lanes[:2, start:end]
                    usd = amounts[start:end]
                    pairs = seller.astype(np.int32) * count + buyer
                    assert np.unique(pairs).size == size, (code, year)
                    combined[year, seller, buyer] += usd
                    if code in curated:
                        assert (
                            sorted(
                                [areas[a], areas[b], int(v)]
                                for a, b, v in zip(seller, buyer, usd, strict=True)
                            )
                            == check[str(YEARS[year])]
                        ), code
                    values[code].append(int(usd.sum()))
                    profile(matrix, slot, areas, seller, buyer, usd, eu, s19)
                    start = end
                    slot += 1
            assert start == lanes.shape[1]
    expected = json.loads(gzip.decompress((BASE / "trade-ALL.bin").read_bytes()))
    assert slot == 3 * len(sectors)
    for year, rows in zip(YEARS, combined, strict=True):
        actual = sorted(
            [areas[a], areas[b], int(rows[a, b])] for a, b in zip(*np.nonzero(rows), strict=True)
        )
        assert actual == expected[str(year)], year
    for area, stats in zip(areas + ["EU27"], matrix, strict=True):
        out = io.BytesIO()
        with gzip.GzipFile(fileobj=out, mode="wb", mtime=0, compresslevel=7) as f:
            f.write(stats.tobytes())
        packet(db, "m-" + area.lower(), out.getvalue())
    totals = [int(a.sum()) for a in combined]
    db.table(
        TABLE,
        dict(
            index=index,
            descriptions=descriptions,
            values=values,
            totals=totals,
            areas=areas,
            years=YEARS,
            format=1,
            **labels,
        ),
    )
    print(
        "BACI · productos",
        len(values),
        " · operaciones",
        sum(map(sum, index["counts"].values())),
        "· USD",
        totals,
    )


def verify(c, packet_bytes, previous):
    """Offline independent checks, including every market, year and six-digit total."""
    from operator import add

    idx = c["index"]
    check_dictionary(idx, c["descriptions"])
    assert c["areas"] == list(map(iso, idx["areas"])) and c["years"] == YEARS and c["format"] == 1
    assert c["headings"].keys() == idx["files"].keys()
    assert c["chapters"].keys() == {k[:2] for k in c["headings"]} and len(c["chapters"]) == 96
    codes = sorted(k for k, v in idx["counts"].items() if sum(v))
    assert len(codes) == 5606 and set(codes) == c["values"].keys()
    assert (c["labels"].keys() | c["aliases"].keys()) <= set(codes)
    assert all(
        len(t) == 3 and all(type(v) is int and v > 0 for v in t) for t in c["values"].values()
    )
    n = 0
    for heading, products in groups(idx).items():
        raw = packet_bytes("ob-hs-p-" + heading)
        assert sha256(raw).hexdigest() == idx["files"][heading]
        size = sum(sum(counts) for _, counts in products)
        assert len(gzip.decompress(raw)) == size * 8
        n += size
    assert n == 33900195
    all_goods = json.loads(gzip.decompress((previous / "trade-ALL.bin").read_bytes()))
    expected = defaultdict(lambda: [0] * 6)
    for year in range(len(YEARS)):
        rows = all_goods[str(YEARS[year])]
        assert sum(v for _, _, v in rows) == c["totals"][year]
        for seller, buyer, usd in rows:
            expected[buyer][2 * year] += usd
            expected[seller][2 * year + 1] += usd
            if (seller in EU) != (buyer in EU):
                expected["EU27"][2 * year + int(seller in EU)] += usd
    slots = len(codes) * 6
    world = [0] * slots
    for area in c["areas"] + ["EU27"]:
        raw = gzip.decompress(packet_bytes("ob-hs-m-" + area.lower()))
        assert len(raw) == LANES * slots
        lanes = [raw[i * slots : (i + 1) * slots] for i in range(LANES)]
        assert set(lanes[6]) <= set(range(len(c["areas"]))) | {255}
        assert max(lanes[13]) < len(c["areas"])
        sums = list(map(int.from_bytes, zip(*lanes[5::-1], strict=True)))
        assert [sum(sums[i::6]) for i in range(6)] == expected[area], area
        if area != "EU27":
            world = list(map(add, world, sums))
    for pos, code in enumerate(codes):
        assert (
            world[pos * 6 : pos * 6 + 6 : 2]
            == world[pos * 6 + 1 : pos * 6 + 6 : 2]
            == c["values"][code]
        ), code
    print(
        f"  BACI · {len(codes)} productos · {n} registros · {len(c['areas'])} mercados y UE-27 reconciliados"
    )
