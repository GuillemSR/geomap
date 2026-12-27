"""Reduce el ensayo de filtros a 384 acciones sin trazas locales del navegador."""

import argparse
from collections import Counter
import csv
import json
from pathlib import Path
from statistics import median
from math import ceil, isclose

BASE = Path(__file__).resolve().parent
STEPS = [10, 25, 100, 500, 2000, 5000, 10000, 0]


def rows(raw):
    assert not raw['events'] and len(raw['samples']) == 12
    for i, session in enumerate(raw['samples']):
        order = 1 + i % 2
        expected = 0 if i % 4 in (0, 3) else 2400
        assert session['index'] == i//2 + 1 and session['wait'] == expected
        assert len(session['actions']) == 32
        for action in session['actions']:
            times = [action[k] for k in ('start','event','update','end')]
            assert sorted(times) == times and isclose(times[3]-times[0], action['duration'], abs_tol=0.01)
            yield dict(
                pareja=session['index'], turno=order, pausa_ms=expected, cambio=action['i'],
                minimo_mw=action['q'], evento_ms=f'{times[1]-times[0]:.1f}',
                contador_ms=f'{times[2]-times[0]:.1f}', duracion_ms=f'{times[3]-times[0]:.1f}'
            )


def stats(items):
    assert len(items) == 384
    counts = Counter()
    for i, item in enumerate(items):
        assert int(item['cambio']) == 1 + i % 32 and int(item['minimo_mw']) == STEPS[i % 8]
        assert int(item['pareja']) == 1 + i // 64 and int(item['turno']) == 1 + i//32 % 2
        assert int(item['pausa_ms']) == (0 if i//32 % 4 in (0, 3) else 2400)
        assert 0 <= float(item['evento_ms']) <= float(item['contador_ms']) <= float(item['duracion_ms'])
        counts[int(item['pausa_ms'])] += 1
    assert counts == {0:192, 2400:192}
    for pause in (0,2400):
        group = [r for r in items if int(r['pausa_ms']) == pause]
        times = sorted(float(r['duracion_ms']) for r in group)
        last = sorted(float(r['duracion_ms']) for r in group if int(r['cambio']) > 8)
        yield {
            'wait': pause, 'count': len(group), 'median': median(times),
            'p95': times[ceil(0.95 * len(times))-1], 'max': times[-1],
            'late': last[ceil(0.95 * len(last))-1],
            'over': sum(ms > 200 for ms in times)
        }


def verify():
    with (BASE / 'transicion.csv').open(newline='',encoding='utf-8-sig') as file:
        for group in stats(list(csv.DictReader(file))):
            print('  ',group['wait'],'ms de pausa ·',group['count'],'cambios · p95',group['p95'],
                  'ms ·',group['over'],'por encima de 200 ms · máximo',group['max'],'ms')


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, help='filter.json generado por medir/filter.cjs')
    parser.add_argument('output', type=Path, nargs='?', default=Path('transicion.csv'))
    args = parser.parse_args()
    items = list(rows(json.loads(args.input.read_bytes())))
    for result in stats(items):
        print(result)
    with args.output.open('w',newline='',encoding='utf-8-sig') as file:
        writer=csv.DictWriter(file,fieldnames=items[0].keys(),lineterminator='\n')
        writer.writeheader()
        writer.writerows(items)

