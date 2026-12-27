"""Comprueba los dos cambios de sección preparados con ratón o con teclado."""
from pathlib import Path
from statistics import median
from math import ceil, isfinite
import argparse
import csv
import re
import json

EXPECTED = ('3af5cc1b85d1', 'c1f112539296')
SOURCE = Path(__file__).with_name('navegacion.json')


def percentile(numbers):
    return sorted(numbers)[ceil(len(numbers) * .75) - 1]


def trial():
    """Earlier build with a second wait versus the version with advance preparation."""
    with SOURCE.with_name('preparacion.csv').open(encoding='utf-8-sig', newline='') as feed:
        records = list(csv.DictReader(feed))
    assert len(records) == 64
    stream = iter(records)
    result = []
    for kind in ('Vite', 'HTML'):
        samples = {section: {'sin': [], 'con': []} for section in ('Relaciones', 'Comparar')}
        versions = {}
        for pair in range(1, 9):
            for order, flag in enumerate(('sin','con') if pair % 2 else ('con','sin'), 1):
                for name, group in samples.items():
                    row = next(stream)
                    assert (row['formato'], int(row['pareja']), int(row['orden'])) == (kind, pair, order)
                    assert (row['preparacion'], row['seccion']) == (flag, name)
                    assert row['gesto'] == ('teclado' if (pair - 1) % 4 < 2 else 'ratón')
                    assert row['espera_intermedia'] == ('no' if flag == 'con' else 'sí')
                    sha = row['sha256_html']
                    assert re.fullmatch('[a-f0-9]{64}', sha)
                    assert versions.setdefault(flag,sha) == sha
                    ms = float(row['dos_fotogramas_ms'])
                    assert 240 <= float(row['pausa_ms']) < 5000 and 0 < float(row['texto_ms']) <= ms < 30000
                    group[flag].append(ms)
        assert len(set(versions.values())) == 2
        for label, group in samples.items():
            a, b = group['sin'], group['con']
            result.append(dict(build=kind, section=label, before=percentile(a), after=percentile(b),
                               wins=sum(x > y for x,y in zip(a,b,strict=True))))
    assert sum(r['wins'] for r in result) == 32
    return result


def verify(file=SOURCE, *, display=True):
    pilot = trial()
    if display:
        print('  Prueba previa entre prototipos', pilot)
    data = json.loads(file.read_bytes())
    assert data['dwell'] == 240 and data['pairs'] == 8
    rows = data['samples']
    assert len(rows) == 32
    iterator = iter(rows)
    results = []
    for kind, title in [('desk', 'ZIP'), ('html', 'HTML')]:
        ordered = {revision: [] for revision in EXPECTED}
        for pair in range(1, 9):
            for order, revision in enumerate(EXPECTED if pair % 2 else EXPECTED[::-1], 1):
                row = next(iterator)
                assert (row['kind'], row['revision'], row['i'], row['order']) == (kind, revision, pair, order)
                assert row['method'] == ('focus' if (pair - 1) % 4 < 2 else 'hover')
                for k, label in [('first', 'Relaciones'), ('second', 'Comparar')]:
                    action = row[k]
                    assert action['label'] == label
                    assert type(action['pending']) is bool
                    assert data['dwell'] - 3 <= action['lead'] < 5000
                    assert 0 < action['first'] <= action['done'] and isfinite(action['done'])
                    assert isinstance(action['tables'], list)
                    if kind == 'html':
                        assert not action['tables']
                    for name, offset in action['tables']:
                        assert name.endswith('.bin') and type(offset) is int
                        if revision == EXPECTED[1]:
                            assert offset >= -1
                ordered[revision].append(row)
        for k, label in [('first', 'Atlas a Relaciones'), ('second', 'Relaciones a Comparar')]:
            before, after = [[r[k] for r in ordered[edition]] for edition in EXPECTED]
            diff = [b['done'] - a['done'] for a, b in zip(before, after, strict=True)]
            stats = dict(
                title=title, transition=label,
                old=percentile([r['done'] for r in before]),
                new=percentile([r['done'] for r in after]),
                median=round(median(diff), 1),
                wins=sum(v < 0 for v in diff),
                prior=sum(r['pending'] for r in before),
                pending=sum(r['pending'] for r in after),
            )
            if display:
                print('  ', stats)
            results.append(stats)
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lectura', type=Path, default=SOURCE)
    verify(parser.parse_args().lectura)
