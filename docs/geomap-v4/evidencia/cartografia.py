"""Cuantifica el efecto de entregar teselas durante los primeros cambios de potencia."""

import argparse
import csv
import json
from itertools import groupby
from math import ceil, isclose
from pathlib import Path
from statistics import median

from transicion import STEPS

DEFAULT = Path(__file__).with_suffix('.csv')


def extract(path):
    data = json.loads(path.read_bytes())
    assert len(data['samples']) == 12 and not data['events']
    for i, sample in enumerate(data['samples']):
        assert sample['index'] == 1 + i // 2 and sample['held'] == (i % 4 in (1, 2))
        series = sample['actions']
        assert len(series) == 32
        end = series[-1]['end']
        reads = sample['responses']
        assert reads
        for read in reads:
            assert read['name'].endswith('.pmtiles')
            assert read['start'] <= read['headers'] <= read['released']
        during = sum(read['released'] <= end for read in reads)
        if sample['held']:
            assert not during
        else:
            assert during > 0
        for item in series:
            times = [item[k] for k in ('start', 'event', 'update', 'end')]
            assert sorted(times) == times and isclose(times[3]-times[0], item['duration'], abs_tol=0.01)
            yield dict(
                pareja=sample['index'], turno=1 + i % 2, entrega='posterior' if sample['held'] else 'normal',
                entregas_durante_serie=during, cambio=item['i'], minimo_mw=item['q'],
                contador=item['count'], evento_ms=f'{times[1]-times[0]:.1f}',
                contador_ms=f'{times[2]-times[0]:.1f}', duracion_ms=f'{times[3]-times[0]:.1f}'
            )


def stats(items):
    assert len(items) == 384
    groups = {'normal': [], 'posterior': []}
    sizes = {}
    for i, item in enumerate(items):
        assert int(item['cambio']) == 1 + i % 32 and int(item['minimo_mw']) == STEPS[i % 8]
        assert int(item['pareja']) == 1 + i // 64 and int(item['turno']) == 1 + i//32 % 2
        delayed = item['entrega'] == 'posterior'
        assert delayed == (i // 32 % 4 in (1, 2))
        assert int(item['entregas_durante_serie']) >= 0
        assert (int(item['entregas_durante_serie']) == 0) == delayed
        assert item['contador'] and sizes.setdefault(item['minimo_mw'], item['contador']) == item['contador']
        assert 0 <= float(item['evento_ms']) <= float(item['contador_ms']) <= float(item['duracion_ms'])
        groups[item['entrega']].append(item)
    assert len(set(sizes.values())) == 8
    for name, rows in groups.items():
        assert len(rows) == 192
        durations = sorted(float(r['duracion_ms']) for r in rows)

        def p95(f):
            return round(sorted(f(r) for r in rows)[ceil(0.95 * len(rows)) - 1], 1)

        totals = [sum(float(r['duracion_ms']) for r in series) for _, series in
                  groupby(rows, key=lambda row: row['pareja'])]
        yield dict(
            delivery=name, event=p95(lambda r: float(r['evento_ms'])),
            after=p95(lambda r: float(r['duracion_ms']) - float(r['evento_ms'])),
            p95=p95(lambda r: float(r['duracion_ms'])), longest=durations[-1],
            over=sum(x > 200 for x in durations), sequence=round(median(totals), 1),
        )


def verify(path=DEFAULT):
    with path.open(encoding='utf-8-sig', newline='') as source:
        for summary in stats(list(csv.DictReader(source))):
            print('  ', summary)


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lectura', type=Path, help='JSON de filter.cjs --aislar-cartografia')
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
