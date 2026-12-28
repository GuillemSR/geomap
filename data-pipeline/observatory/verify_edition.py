"""Cross-table, period, origin and level checks. No optional dependencies or network."""

import gzip
import json
import math
import re
from collections import Counter, defaultdict
from hashlib import sha256

from sources import digest, encode

from .engine import (
    AGGREGATES,
    EU,
    FLAGS,
    PARENT,
    TOPICS,
    all_periods,
    level,
    load_pins,
    regular,
    validate_pin,
    year_before,
)


def check(folder, manifest):
    previous = folder.parent / PARENT / "manifest.json"
    parent = json.loads(previous.read_bytes())
    r = parent.pop("revision")
    assert manifest["parent"] == r == PARENT == sha256(encode(parent)).hexdigest()[:12]
    assert manifest["schema"] == 1 and manifest["sources"] == parent["sources"]
    assert manifest["layer"] == "observatory"
    assert set(manifest) == {"schema", "sources", "parent", "layer", "files"}
    assert all(manifest["files"].get(k) == v for k, v in parent["files"].items())
    wanted = set(manifest["files"]) - set(parent["files"])
    assert all(k.startswith("ob-") for k in wanted)
    assert {f.stem for f in folder.glob("*.bin")} == manifest["files"].keys()
    for key, expected in parent["files"].items():
        assert digest(folder / (key + ".bin")) == expected, key
    read = set()

    def packet(key):
        assert key in wanted and re.fullmatch("ob-[a-z0-9-]+", key)
        path = folder / (key + ".bin")
        assert digest(path) == manifest["files"][key], key
        read.add(key)
        return path.read_bytes()

    def table(key):
        return json.loads(gzip.decompress(packet(key)))

    if "ob-directory" in wanted:
        atlas = json.loads(gzip.decompress((folder / "catalogue.bin").read_bytes()))
        assert table("ob-directory") == atlas["countries"]
    c = table("ob-catalog")
    assert c["topics"] == TOPICS and set(c["eu"]) == EU and c["flags"] == FLAGS
    assert c["aggregates"] == AGGREGATES and c["parent"] == PARENT
    pins = load_pins()
    from . import merchandise

    if merchandise.TABLE in wanted:
        merchandise.verify(table(merchandise.TABLE), packet, previous.parent)
    else:
        # The first Observatory download predates the complete HS22 profiles.
        for key in (merchandise.TEXT, merchandise.NEXUS):
            pins.pop(key, None)
    assert c["version"] == "6.0" and c["pins"] == pins
    for name, pin in c["pins"].items():
        validate_pin(name, pin)
    pins = set()
    for src in c["sources"].values():
        assert src["url"].startswith("https://") and src["credit"].strip()
        assert src["title"] and src["provider"] and src["edition"]
        pins.update(src["inputs"])
    assert pins == set(c["pins"])
    zones = c["zones"]
    towns = table("ob-towns")
    assert len(towns) == 8135 and "M08019" in towns and "M28079" in towns
    assert Counter(map(level, zones)) == {"region": 19, "province": 52, "county": 43}
    assert sum(len(a) == 3 for a in towns.values()) == 947
    for area, (name, parent, *county) in towns.items():
        assert (
            re.fullmatch(r"M\d{5}", area) and name and parent == "P" + area[1:3] and parent in zones
        )
        if county:
            assert len(county) == 1 and level(county[0]) == "county" and county[0] in zones
    assert len(c["areas"]) >= 217 and EU <= c["areas"].keys()
    known = set(c["areas"]) | set(AGGREGATES) | set(zones) | set(towns)
    small = table("ob-latest-country")
    large = table("ob-latest-town")
    assert large.keys() <= towns.keys() and set(small).isdisjoint(towns)
    rows = {**small, **large}
    ids = set()
    count = nrows = 0
    for m in c["indicators"]:
        key = m["id"]
        assert key not in ids and re.fullmatch("[a-z][a-z0-9-]{1,39}", key)
        ids.add(key)
        assert m["topic"] in TOPICS and m["source"] in c["sources"] and m["note"] and m["code"]
        assert m["unit"] and 0 <= m["digits"] <= 6 and m["change"] in ("pp", "absolute", "relative")
        assert set(m.get("inputs", [])) <= set(c["sources"][m["source"]]["inputs"])
        data = table("ob-s-" + key)
        ps = data["periods"]
        flags = data.get("flags", {})
        assert ps == all_periods(m["first"], m["last"], m["freq"]), key
        assert ps and all(regular(p, m["freq"]) for p in ps)
        assert set(flags) <= data["values"].keys() <= known
        if "codes" in m:
            codes = m["codes"]
            assert codes.keys() == data["values"].keys() and codes["ESP"] == m["code"], key
            assert all(isinstance(code, str) and code.strip() for code in codes.values())
            assert set(codes) == {"ESP"} | {f"A{i:02}" for i in range(1, 18)}, key
        ranges = defaultdict(list)
        measured = 0
        for area, values in data["values"].items():
            assert len(values) == len(ps)
            valid = {p: n for p, n in zip(ps, values) if n is not None}
            assert valid and all(
                type(v) in (float, int) and math.isfinite(v) for v in valid.values()
            )
            assert flags.get(area, {}).keys() <= valid.keys()
            for v in flags.get(area, {}).values():
                assert v and set(v) <= FLAGS.keys() and not set(v) & set("fcz")
            last = max(valid)
            ranges[level(area)].append((min(valid), last))
            annual = year_before(last)
            ruptures = set(m.get("breaks", [])) | {
                p for p, v in flags.get(area, {}).items() if "b" in v
            }
            previous = None if any(annual < p <= last for p in ruptures) else valid.get(annual)
            expected = [last, valid[last], previous]
            if last in flags.get(area, {}):
                expected.append(flags[area][last])
            assert rows[area][key] == expected, (area, key)
            nrows += 1
            measured += len(valid)
        assert m["ranges"] == {
            k: [len(l), min(a for a, b in l), max(b for a, b in l)] for k, l in ranges.items()
        }
        assert m["count"] == measured
        count += measured
    assert sum(map(len, rows.values())) == nrows
    assert count == c["totals"]["observations"]
    assert {m["topic"] for m in c["indicators"]} == TOPICS.keys()
    for kind, meta in c["pyramids"].items():
        data = table("ob-pyramid-" + kind)
        assert len(data) == meta["countries"] and data.keys() <= known
        assert meta["source"] in c["sources"]
        for area, records in data.items():
            for p, pair in records.items():
                assert regular(p) and p <= "2026" and len(pair) == 2
                assert all(len(sex) == meta["bins"] for sex in pair)
                assert all(isinstance(n, int) and n >= 0 for sex in pair for n in sex)
                total = sum(map(sum, pair))
                assert total > 0
                if kind == "spain" and p == "2026":
                    assert total == rows[area]["es-pop"][1]
    shapes = table("ob-map")
    assert set().union(*(set(shapes[k]) for k in ("region", "county", "province"))) == zones.keys()
    district_ids = set()

    def boundaries(items):
        for key, (path, extent, point) in items.items():
            assert path.startswith("M") and re.fullmatch(r"[MZ.\- ,0-9]+", path)
            assert len(extent) == 4 and len(point) == 2
            assert all(math.isfinite(x) for x in extent + point)

    for k in ("region", "county", "province"):
        boundaries(shapes[k])
    for key in shapes["province"]:
        local = table("ob-map-" + key.lower())
        assert all(towns[k][1] == key for k in local)
        district_ids.update(local)
        boundaries(local)
    assert district_ids | set(shapes["missing"]) == towns.keys()
    world = table("ob-map-world")["world"]
    assert "ESP" in world and len(world) > 160
    boundaries(world)
    from .consistency import check_relations

    checks = check_relations(c, towns, table)
    assert wanted == read, wanted ^ read
    print("  Identidades verificadas", checks)
    print(
        f"✓ {folder.name} · Observatorio · {len(ids)} series, {count} observaciones, {len(towns)} municipios"
    )
    return set(manifest["files"])
