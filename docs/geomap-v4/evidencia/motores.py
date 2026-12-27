"""Contrasta dos motores de mapa con los mismos filtros y resultados en el ZIP."""

import argparse
import csv
import json
from itertools import groupby
from math import ceil, isclose
from pathlib import Path
from statistics import median

from transicion import STEPS

DEFAULT = Path(__file__).with_suffix('.csv')
# Counts from the full 36,017-item catalogue, independent of browser timing.
EXPECTED = ['22.418', '15.906', '8.913', '4.315', '1.591', '1.119', '1.084', '36.017']


def extract(path):
    data = json.loads(path.read_bytes())
    assert len(data['samples']) == 12 and not data['events']
    for i, sample in enumerate(data['samples']):
        assert sample['index'] == 1 + i // 2
        series, start, drawn = sample['actions'], sample['t0'], sample['drawn']
        assert len(series) == 32 and drawn and sorted(drawn) == drawn
        assert drawn[0] >= start and drawn[-1] > start
        previous = start
        for item in series:
            times = [item[k] for k in ('start', 'event', 'update', 'end')]
            assert previous <= times[0] and sorted(times) == times
            assert isclose(times[-1] - times[0], item['duration'], abs_tol=0.01)
            previous = times[-1]
            yield dict(
                pareja=sample['index'], turno=1 + i % 2, motor=sample['engine'],
                cambio=item['i'], minimo_mw=item['q'], contador=item['count'],
                inicio_ms=f'{times[0] - start:.1f}', evento_ms=f'{times[1] - times[0]:.1f}',
                contador_ms=f'{times[2] - times[0]:.1f}', duracion_ms=f'{item["duration"]:.1f}',
                fin_serie_ms=f'{series[-1]["end"] - start:.1f}',
                ultimo_dibujo_ms=f'{drawn[-1] - start:.1f}',
            )


def stats(items):
    assert len(items) == 384
    groups = {'webgl': [], 'canvas': []}
    for i, row in enumerate(items):
        assert int(row['cambio']) == 1 + i % 32 and int(row['minimo_mw']) == STEPS[i % 8]
        assert int(row['pareja']) == 1 + i // 64 and int(row['turno']) == 1 + i // 32 % 2
        assert row['motor'] == ('canvas' if i // 32 % 4 in (1, 2) else 'webgl')
        assert row['contador'] == f'Ver {EXPECTED[i % 8]} resultados'
        assert 0 <= float(row['evento_ms']) <= float(row['contador_ms']) <= float(row['duracion_ms'])
        assert float(row['ultimo_dibujo_ms']) > 0
        groups[row['motor']].append(row)
    for name, rows in groups.items():
        assert len(rows) == 192
        durations = sorted(float(r['duracion_ms']) for r in rows)
        drawing, totals = [], []
        for _, seq in groupby(rows, key=lambda row: row['pareja']):
            cohort = list(seq)
            assert len(cohort) == 32
            assert len({(r['fin_serie_ms'], r['ultimo_dibujo_ms']) for r in cohort}) == 1
            previous = 0
            for row in cohort:
                assert float(row['inicio_ms']) + 0.11 >= previous
                previous = float(row['inicio_ms']) + float(row['duracion_ms'])
            total = float(cohort[0]['fin_serie_ms'])
            assert isclose(total, previous, abs_tol=0.11)
            totals.append(total)
            drawing.append(float(cohort[0]['ultimo_dibujo_ms']))
        assert len(totals) == 6
        yield dict(engine=name, p50=round(median(durations), 1),
                   p95=durations[ceil(0.95 * len(durations)) - 1], longest=durations[-1],
                   over=sum(d > 200 for d in durations), sequence=round(median(totals), 1),
                   last=round(median(drawing), 1))


def verify(path=DEFAULT):
    with path.open(encoding='utf-8-sig', newline='') as source:
        for summary in stats(list(csv.DictReader(source))):
            print('  ', summary)


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lectura', type=Path, help='JSON de filter.cjs --comparar-motores')
    parser.add_argument('--csv', type=Path, default=DEFAULT)
    args = parser.parse_args()
    if args.lectura:
        material = list(extract(args.lectura))
        list(stats(material))
        with args.csv.open('w', encoding='utf-8-sig', newline='') as output:
            writer = csv.DictWriter(output, fieldnames=material[0].keys(), lineterminator='\n')
            writer.writeheader()
            writer.writerows(material)
    verify(args.csv)
