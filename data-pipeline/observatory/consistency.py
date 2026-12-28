"""Independent reconciliations on the encoded tables, with publication precision."""

from collections import Counter, defaultdict
from math import isclose


def amounts(table):
    for area, values in table["values"].items():
        for period, value in zip(table["periods"], values, strict=True):
            if value is not None:
                yield (area, period), value


def join(tables):
    # This is deliberately an inner join, including actual zeroes.
    shared = set.intersection(*(set(tab) for tab in tables))
    for key in sorted(shared):
        yield key, tuple(t[key] for t in tables)


def relation(scope, data, calculate, tolerance):
    count = 0
    for key, vector in join(data):
        expected = calculate(*vector[:-1])
        if not isclose(expected, vector[-1], abs_tol=tolerance, rel_tol=1e-10):
            raise ValueError(f"{scope} · {key} · esperado {expected}, recibido {vector[-1]}")
        count += 1
    if not count:
        raise ValueError(f"Faltan periodos comunes para comprobar {scope}")
    return count


def check_pyramid(c, read):
    cubes = read("ob-pyramid-spain")
    single = {
        key: dict(amounts(read("ob-s-" + key)))
        for key in ("es-pop", "es-young", "es-seniors", "es-old", "es-age-ratio")
    }
    provinces = defaultdict(list)
    for code, (_, parent) in c["zones"].items():
        if code.startswith("P"):
            provinces[parent].append(code)
    assert len(provinces) == 19 and sum(map(len, provinces.values())) == 52
    n = 0
    for area, records in cubes.items():
        for year, pair in records.items():
            bands = [a + b for a, b in zip(*pair, strict=True)]
            total = sum(bands)
            young = sum(bands[:3])
            seniors = sum(bands[13:])
            old = sum(bands[16:])
            assert 0 < young < total and 0 <= old <= seniors <= total - young
            expected = {
                "es-pop": total,
                "es-young": 100 * young / total,
                "es-seniors": 100 * seniors / total,
                "es-old": 100 * old / total,
                "es-age-ratio": 100 * seniors / young,
            }
            for series, value in expected.items():
                actual = single[series][area, year]
                assert isclose(
                    actual, value, abs_tol=0.051 if series == "es-age-ratio" else 0.0051
                ), (series, area, year, value, actual)
            if area in provinces:
                for sex in (0, 1):
                    aggregate = [
                        sum(row)
                        for row in zip(*(cubes[p][year][sex] for p in provinces[area]), strict=True)
                    ]
                    assert aggregate == pair[sex], (area, year, sex)
            n += 1
    assert all(len(tab) == n for tab in single.values())
    return n


def check_counties(towns, municipal, comarcal, begin):
    members = defaultdict(list)
    for area, zone in towns.items():
        if len(zone) == 3:
            members[zone[2]].append(area)
    published = dict(amounts(comarcal))
    n = 0
    for county, ids in members.items():
        for idx, period in enumerate(municipal["periods"]):
            if period < begin:
                continue
            cells = [municipal["values"][a][idx] if a in municipal["values"] else None for a in ids]
            actual = published.get((county, period))
            if None in cells:
                assert actual is None, (county, period, "agregación parcial")
            else:
                assert actual == sum(cells), (county, period, "suma")
                n += 1
    assert n == len(published)
    return n


def check_income(metrics, read, result):
    from .income import REAL

    def get(key):
        return dict(amounts(read("ob-s-" + key)))

    for metric in metrics:
        if not metric.startswith("es-price-"):
            continue
        prices = get(metric)
        base = [v for (k, p), v in prices.items() if k == "ESP" and p.startswith("2025")]
        assert len(base) == (4 if metric == "es-price-purchase" else 12), metric
        assert min(prices.values()) > 0 and abs(sum(base) / len(base) - 100) < 0.001
        result["bases de precios"] += 1
    for series, change in (
        ("es-price-index", "es-cpi"),
        ("es-price-core", "es-core"),
        ("es-price-energy", "es-cpi-energy"),
        ("es-price-goods", "es-cpi-goods"),
        ("es-price-purchase", "es-hpi"),
    ):
        prices = get(series)
        annual = get(change)
        for (area, p), value in prices.items():
            previous = prices.get((area, str(int(p[:4]) - 1) + p[4:]))
            if previous is not None:
                rate = annual[area, p]
                assert abs(100 * (value / previous - 1) - rate) < 0.051, (series, p, value, rate)
                result["tasas de precios"] += 1

    # Derive groups from month identifiers, independently from the producer's calendar.
    prices = get("es-price-index")
    for nominal, (real, _) in REAL.items():
        by_period = defaultdict(list)
        count = 3 if metrics[nominal]["freq"] == "Q" else 12
        for (_, month), v in prices.items():
            key = month[:4] + (f"-Q{(int(month[5:]) + 2) // 3}" if count == 3 else "")
            by_period[key].append(v)
        available = get(real)
        used = 0
        for (area, p), amount in get(nominal).items():
            if len(by_period[p]) != count:
                assert (area, p) not in available, (nominal, p)
                continue
            assert isclose(
                available[area, p] * sum(by_period[p]), amount * count * 100, rel_tol=1e-10
            )
            used += 1
        assert used == len(available) and used > 0
        result["importes reales"] += used
    published = get("consumption-ppp-pc")
    consumption, population = get("consumption-ppp"), get("population")
    expected = {
        key for key, (total, n) in join((consumption, population)) if key[0] != "WLD" and n > 0
    }
    assert published.keys() == expected
    for k, v in published.items():
        assert isclose(v * population[k], consumption[k], rel_tol=1e-10)
    result["consumo por persona"] = len(expected)


def check_relations(c, towns, read):
    metrics = {m["id"]: m for m in c["indicators"]}
    result = Counter()
    result["pirámides"] = check_pyramid(c, read)
    if "es-price-index" in metrics:
        check_income(metrics, read, result)
    for a, b, first in (
        ("town-pop", "county-pop", "2015"),
        ("town-firms", "county-firms", "2023"),
        ("sepe", "county-sepe", "1900"),
    ):
        if a in metrics or b in metrics:
            assert {a, b} <= metrics.keys()
            result["sumas comarcales"] += check_counties(
                towns, read("ob-s-" + a), read("ob-s-" + b), first
            )

    def test(name, ids, method, tolerance, unit=None):
        numbers = [metrics[k] for k in ids]
        assert len({m["freq"] for m in numbers}) == 1
        if unit:
            assert all(m["unit"] == unit for m in numbers)
        datasets = [dict(amounts(read("ob-s-" + m["id"]))) for m in numbers]
        result[name] += relation(name, datasets, method, tolerance)

    for base, key, suffix in (
        ("eu-hpi", "eu-hpi-q4", "-Q4"),
        ("eu-fuel", "eu-fuel-dec", "-12"),
        ("eu-cpi", "eu-cpi-dec", "-12"),
    ):
        if key in metrics:
            full = read("ob-s-" + base)
            sample = read("ob-s-" + key)
            expected = {
                (area, p[:4]): value for (area, p), value in amounts(full) if p.endswith(suffix)
            }
            assert expected and dict(amounts(sample)) == expected
            for area, year in expected:
                assert sample.get("flags", {}).get(area, {}).get(year) == full.get("flags", {}).get(
                    area, {}
                ).get(year + suffix)
            result["tasas de cierre"] += len(expected)
    if "town-rent-income" in metrics:
        test(
            "alquiler y renta",
            ["town-rent", "town-house-income", "town-rent-income"],
            lambda rent, income: 1200 * rent / income,
            0.07,
        )
    for suffix, unit, precision in [("", "% PIB", 0.151), ("-eur", "M€", 0.16)]:
        keys = ["es-" + field + suffix for field in ("revenue", "spending", "balance")]
        if all(k in metrics for k in keys):
            test("saldo de las AAPP", keys, lambda income, cost: income - cost, precision, unit)
    if "es-tax" in metrics:
        test(
            "capítulos AEAT",
            ["es-tax-direct", "es-tax-indirect", "es-tax-fees", "es-tax"],
            lambda direct, indirect, other: direct + indirect + other,
            0.001,
            "M€",
        )
    # Cross-check the national feeds against the separate territorial extracts.
    # This verifies the mapping of all 17 autonomous communities and the units.
    for source, regional in (("es-cpi", "es-cpi-reg"), ("es-unemployment", "epa-unemployment")):
        if source not in metrics or regional not in metrics:
            continue
        a, b = [dict(amounts(read("ob-s-" + key))) for key in (source, regional)]
        covered = set()
        for (area, p), (u, v) in join((a, b)):
            assert abs(u - v) < 0.00001, (source, area, p, u, v)
            covered.add(area)
            result["contrastes territoriales del INE"] += 1
        assert {f"A{i:02}" for i in range(1, 18)} <= covered
    if "es-growth" in metrics and "es-volume" in metrics:
        # Use the same vintage and exact quarter of the preceding year.
        levels = dict(amounts(read("ob-s-es-volume")))
        rates = dict(amounts(read("ob-s-es-growth")))
        for key, rate in rates.items():
            area, period = key
            base = levels[area, str(int(period[:4]) - 1) + period[4:]]
            expected = 100 * (levels[key] - base) / base
            assert base > 0 and abs(rate - expected) < 0.05, (period, expected, rate)
            result["PIB real"] += 1
    return dict(result)
