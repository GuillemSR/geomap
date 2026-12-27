"""Contraste numérico del cliente con una segunda implementación del balance.

La referencia de Python parte del extracto de origen y del calendario gregoriano.
El cliente TypeScript recibe su tabla de publicación. No se comparten resultados
intermedios, máximos, puntuaciones de calidad ni tablas de días calculadas.
"""

import argparse
from calendar import monthrange
from collections import defaultdict
import gzip
from itertools import accumulate
import json
from math import fsum, isclose, inf
from pathlib import Path
from statistics import median

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
METRICS = PROJECT / 'test-results' / 'mediciones'
FIELDS = ['meses', 'anuales', 'incompletas', 'salidas', 'perfiles', 'dias',
          'con_tvb', 'sin_reservas', 'sin_consumo']
EPSILON = 1e-7
DAYS = [monthrange(2021 + m // 12, 1 + m % 12)[1] for m in range(72)]


def months(year, month):
    first = 12 * (year - 2021)
    return [first + month - 1] if month else list(range(first, first + 12))


def lookup(series, i):
    return series[i] if series and 0 <= i < len(series) else None


def monthly(series, i):
    return lookup(series, i) or (None, 0)


def measure(series, period):
    sample = [monthly(series, i) for i in period]
    days = sum(m[1] for m in sample)
    volume = fsum(m[0] for m in sample if m[0] is not None) if days else None
    return days, volume


def integral(series, period):
    values = [monthly(series, i) for i in period]
    if all(m[1] == DAYS[i] for m, i in zip(values, period, strict=True)):
        return fsum(m[0] for m in values)
    return None


def equals(row, expected, location):
    assert len(row) == len(expected), location
    for i, (actual, wanted) in enumerate(zip(row, expected, strict=True)):
        if wanted is None or actual is None:
            assert actual is wanted, (location, i, actual, wanted)
        else:
            assert isclose(actual, wanted, abs_tol=EPSILON, rel_tol=0), (location, i, actual, wanted)


def bounds(data, period, country, days):
    reported = [lookup(data['demand'].get(country), i) for i in period]
    national = fsum(reported) / days if all(v and v > 0 for v in reported) else None
    storage = [lookup(data['storage'].get(country), i) for i in period]
    reserve, rate = None, 0
    if all(v and v[3] == DAYS[i] for v, i in zip(storage, period, strict=True)):
        reserve = median(v[0] for v in storage)
        baseline = fsum(v[1] * v[3] for v in storage) / days
        rate = max(0, max(v[2] for v in storage) - baseline)
    capacity = None
    if country == 'ESP':
        reported = [lookup(data['regas'], i - 48) for i in period]
        if all(reported):
            capacity = fsum(v[4] for v in reported) / days
    return national, reserve, rate, capacity


def route_bounds(points, selected, period, days, capacity, access):
    # Compare each route with its own baseline. A negative change in a
    # delivery still counts. Increasing all LNG routes costs one shared budget.
    baseline = {code: integral(points[code]['entry'], period) / days for code in selected}
    capped = access is not None and capacity is not None and any(
        points[code]['neighbor'] == 'LNG' for code in selected
    )
    limits = [0]
    joint = [0]
    for i in range(max(period[-1] - 11, 0), period[-1] + 1):
        flows = {code: integral(points[code]['entry'], [i]) for code in selected}
        if None in flows.values():
            continue
        change = {code: flow / DAYS[i] - baseline[code] for code, flow in flows.items()}
        joint.append(fsum(change.values()))
        if capped:
            pipe = fsum(delta for code, delta in change.items() if points[code]['neighbor'] != 'LNG')
            limits.append(min(joint[-1], pipe + capacity * access / 100))
    return max(joint), max(limits) if capped else None


def evaluate(profile, test, key, points, zone, period, volume, days, limits, label):
    national, reserve, rate, capacity = limits
    peers = sorted(set(zone) - {key})
    rules = {'todas': peers, 'alternas': peers[1::2], 'ninguna': []}
    selected = [k for k in rules[profile['rutas']] if integral(points[k]['entry'], period) is not None]
    assert selected == test['active'], (label, selected, test['active'])
    margin, cap = route_bounds(points, selected, period, days, capacity, profile['lngAccess'])
    limit = margin * profile['reroute'] / 100
    for bound in [cap, profile['firmLimit']]:
        if bound is not None:
            limit = min(limit, bound)
    stock = (reserve or 0) * profile['stock'] / 100
    length = profile['duration']
    loss = volume * profile['loss'] / (100 * days)
    saving = min(loss, profile['demand'], national if national is not None else inf)
    demand = national * length if national is not None else None
    equals([test[k] for k in ('margin', 'limit', 'cap', 'stock', 'draw', 'consumption')],
           [margin, limit, cap, stock, rate, demand], label)
    assert len(test['days']) == length

    # Compare the incremental algorithm with a cap on cumulative requests.
    fraction = [min(1, t / max(1, profile['ramp'])) for t in range(1, length + 1)]
    other = [min(loss - saving, limit * part) for part in fraction]
    requests = [min(rate, max(0, loss - saving - supply)) for supply in other]
    cum = [0] + [min(stock, v) for v in accumulate(requests)]
    uncovered = []
    for i, supply in enumerate(other):
        withdrawal = cum[i + 1] - cum[i]
        pending = max(0, loss - saving - supply - withdrawal)
        uncovered.append(pending)
        values = [loss, saving, supply, withdrawal, pending, stock - cum[i + 1]]
        equals(test['days'][i], values, (label, 'día', i + 1))
        assert all(v >= -EPSILON for v in test['days'][i])
        assert isclose(fsum(test['days'][i][1:5]), loss, rel_tol=0, abs_tol=EPSILON)
    total = fsum(uncovered)
    first = next((i + 1 for i, v in enumerate(uncovered) if v > 1e-8), None)
    exhausted = next((i for i in range(1, length + 1) if stock and stock - cum[i] < 1e-8), None)
    assert first == test['first'] and exhausted == test['exhausted'], (label, first, exhausted)
    equivalents = [loss * length, saving * length, fsum(other), cum[-1], total, stock - cum[-1],
                   total / demand if demand else None, 1 - total / (loss * length) if loss else None]
    equals(test['totals'], equivalents, (label, 'total'))
    assert len(test['weeks']) == (length + 6) // 7
    for week, fields in enumerate(test['weeks']):
        start = week * 7
        equals(fields, [start + 1, min(length, start + 7), fsum(uncovered[start:start + 7])],
               (label, 'semana', week + 1))
    return cap is not None


def compare(path):
    data = json.loads(gzip.decompress((PROJECT / 'fixtures' / 'corridors.json.gz').read_bytes()))
    profiles = json.loads((HERE / 'perfiles.json').read_bytes())
    points = data['points']
    result = defaultdict(lambda: dict.fromkeys(FIELDS, 0))
    with gzip.open(path, 'rt', encoding='utf-8') as stream:
        for key in sorted(points):
            station = points[key]
            country = station['country']
            sample = result[country]
            zone = {k for k, s in points.items() if s['country'] == country}
            for direction in (['entry', 'exit'] if station.get('exit') else ['entry']):
                for year in range(2021, 2027):
                    for month in range(11 if year == 2026 else 13):
                        label = (key, direction, year, month)
                        row = json.loads(next(stream))
                        assert label == (row['point'], row['direction'], row['flowYear'], row['flowMonth'])
                        period = months(year, month)
                        observed, volume = measure(station[direction], period)
                        days = sum(DAYS[i] for i in period)
                        baseline = fsum(integral(points[p].get(direction), period) or 0 for p in zone)
                        share = volume / baseline if observed == days and baseline else None
                        entry = integral(station['entry'], period)
                        exit_flow = integral(station.get('exit'), period)
                        net = entry - exit_flow if None not in [entry, exit_flow] else None
                        equals([row['days'], row['value'], row['share'], row['net']],
                               [observed, volume, share, net], label)
                        if direction == 'exit' or observed != days:
                            assert not row['tests'], label
                            sample['salidas' if direction == 'exit' else 'incompletas'] += 1
                            continue
                        sample['meses' if month else 'anuales'] += 1
                        limits = bounds(data, period, country, days)
                        sample['sin_consumo'] += limits[0] is None
                        sample['sin_reservas'] += limits[1] is None
                        for profile, test in zip(profiles, row['tests'], strict=True):
                            case = (*label, profile['nombre'])
                            capped = evaluate(profile, test, key, points, zone, period, volume, days, limits, case)
                            sample['perfiles'] += 1
                            sample['dias'] += profile['duration']
                            sample['con_tvb'] += int(capped)
        assert not stream.read().strip()
    return dict(sorted(result.items()))


def verify(result=None):
    if result is None:
        result = json.loads((HERE / 'escenarios.json').read_bytes())
    assert sorted(result) == ['BEL', 'ESP', 'FRA', 'ITA', 'NLD', 'PRT']
    profiles = json.loads((HERE / 'perfiles.json').read_bytes())
    assert len(profiles) == 6 and len({p['nombre'] for p in profiles}) == 6
    for country, row in result.items():
        assert set(row) == set(FIELDS)
        assert all(isinstance(v, int) and v >= 0 for v in row.values())
        n = row['meses'] + row['anuales']
        assert row['perfiles'] == n * len(profiles)
        assert row['dias'] == n * sum(p['duration'] for p in profiles)
        assert 0 <= row['sin_consumo'] <= n and 0 <= row['sin_reservas'] <= n
        assert (row['con_tvb'] > 0) == (country == 'ESP')
        if country == 'PRT':
            assert row['sin_reservas'] == row['sin_consumo'] == n
    summary = {k: sum(row[k] for row in result.values()) for k in FIELDS}
    assert [summary[k] for k in FIELDS[:6]] == [1781, 120, 379, 380, 11406, 610221]
    print('Contraste de escenarios ·', summary)
    return result


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lectura', type=Path, help='Salida de medir/escenarios.mjs')
    parser.add_argument('--guardar', type=Path, help='Escribir el resumen en otro archivo')
    args = parser.parse_args()
    if args.lectura:
        result = verify(compare(args.lectura))
        if args.guardar:
            args.guardar.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        else:
            assert result == json.loads((HERE / 'escenarios.json').read_bytes()), 'Cambió el alcance publicado'
    else:
        verify()
