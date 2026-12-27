"""Revisa las diez réplicas completas del ensayo sintético y resume la dispersión."""

import argparse
import json
import re
from math import ceil, isfinite
from pathlib import Path
from statistics import median

BASE = Path(__file__).resolve().parent
LIMITS = {'search': 120, 'filters': 200}


def rank(values, rate=.95):
    return sorted(values)[ceil(len(values) * rate) - 1]


def validate(run):
    params = run['config']
    assert run['revision'] == 'synthetic'
    assert (params['openings'], params['interactions'], params['syntheticPlantCount']) == (1, 100, 100000)
    assert params['network']['latency'] == 60 and params['network']['downloadThroughput'] == 2500000
    assert len(run['cold']) == 1 and not run['cold'][0]['inactive']
    for key in LIMITS:
        values = run[key]
        saved = run['metrics']['filter' if key == 'filters' else key]
        assert saved['count'] == len(values) == 100
        assert all(isinstance(v, (int, float)) and isfinite(v) and v >= 0 for v in values)
        for label, rate in [('median', .5), ('p75', .75), ('p95', .95), ('max', 1)]:
            assert rank(values, rate) == saved[label], (run['date'], key, label)


def stats(file=BASE / 'variacion.json'):
    data = json.loads(file.read_text(encoding='utf-8'))
    assert re.fullmatch('[a-f0-9]{12}', data['revision'])
    assert re.fullmatch('[a-f0-9]{64}', data['pageSha256'])
    runs = data['runs']
    assert len(runs) == 10
    dates = [s['date'] for s in runs]
    assert sorted(set(dates)) == dates
    for run in runs:
        validate(run)
        for key in ('config', 'renderer', 'host'):
            assert run[key] == runs[0][key], (run['date'], key)
    # The first out-of-budget run is kept separately from both the ordinary
    # workload and the ten new runs. This avoids counting any action twice.
    if 'previous' in data:
        prior = data['previous']
        validate(prior)
        assert prior['date'] < dates[0] and prior['config'] == runs[0]['config']
    result = {}
    for key, limit in LIMITS.items():
        series = [r[key] for r in runs]
        values = [ms for one in series for ms in one]
        p95 = [rank(one) for one in series]
        result[key] = dict(
            label='Búsquedas' if key == 'search' else 'Filtros de potencia',
            limit=limit,
            p95=rank(values),
            median=median(p95),
            maximum=max(values),
            over=sum(v > limit for v in values),
            met=sum(v <= limit for v in p95),
            first=sum(v > limit for one in series for v in one[:8]),
            later=rank([v for one in series for v in one[8:]]),
            sessions=p95,
        )
    return result


def verify(file=BASE / 'variacion.json'):
    rows = stats(file)
    for row in rows.values():
        print(f"{row['label']} · diez sesiones de 100 acciones · p95 en ms", row['sessions'])
        print(f"  p95 conjunto {row['p95']} ms · {row['met']}/10 con p95 ≤ {row['limit']} ms · "
              f"{row['over']}/1.000 acciones por encima del límite")
        print(f"  {row['first']}/80 exceden el límite en el primer bloque · "
              f"p95 de las otras 920 acciones {row['later']} ms")
    return rows


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lectura', type=Path, default=BASE / 'variacion.json')
    verify(parser.parse_args().lectura)

