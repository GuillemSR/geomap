"""Indicadores de la consulta directa durante la apertura del Atlas."""

import csv
import json
from math import ceil
from pathlib import Path

BUILDS = {'auditoria': '3af5cc1b85d1', 'actual': 'c1f112539296'}
READINGS = {
    'summary': 'Apertura de la ficha del puerto',
    'input': 'Introducción de la consulta',
    'wait': 'Desde la entrada hasta la respuesta',
    'frame': 'Desde la apertura hasta la respuesta',
    'map': 'Desde la apertura hasta el mapa',
}


def stats(data):
    assert data['pairs'] == 12 and len(data['samples']) == 24
    assert not data['errors'] and data['query'] == 'WRI1023227'
    assert data['network'] == dict(offline=False, latency=60, downloadThroughput=2500000, uploadThroughput=625000)
    groups = {name: [] for name in BUILDS}
    for i, sample in enumerate(data['samples']):
        pair, position = divmod(i, 2)
        name = list(BUILDS)[(position + pair) % 2]
        assert sample['pair'] == pair + 1 and sample['order'] == position + 1
        assert sample['build'] == name and sample['revision'] == BUILDS[name]
        assert 0 < sample['summary'] <= sample['input'] <= sample['result'] <= sample['frame']
        assert sample['wait'] == sample['frame'] - sample['input']
        assert all(isinstance(sample[key], int) and sample[key] > 0 for key in READINGS)
        groups[name].append(sample)

    for key, label in READINGS.items():
        before, after = ([x[key] for x in group] for group in groups.values())
        def rank(values, rate):
            return sorted(values)[ceil(len(values) * rate) - 1]
        yield dict(key=key, label=label, before=rank(before, .75), after=rank(after, .75),
                   wins=sum(b < a for a, b in zip(before, after, strict=True)),
                   maximum=max(after), median=rank(after, .5))


def pilot():
    path = Path(__file__).with_name('arranque.csv')
    with path.open(encoding='utf-8', newline='') as handle:
        rows = list(csv.DictReader(handle))
    assert len(rows) == 24
    labels = ['sin_anticipar', 'anticipada']
    for i, row in enumerate(rows):
        pair, position = divmod(i, 2)
        assert int(row['par']) == pair + 1 and int(row['orden']) == position + 1
        assert row['variante'] == labels[(position + pair) % 2]
        assert int(row['teclado_ms']) == int(row['respuesta_ms']) - int(row['escribir_ms'])
        assert int(row['abrir_ms']) == int(row['casos_ms']) - int(row['foco_ms'])
        assert max(int(row[key]) for key in ('mapa_ms', 'respuesta_ms')) <= int(row['ambos_ms'])
        assert 0 < int(row['peticion_manifest_ms']) <= int(row['peticion_catalogo_ms']) <= int(row['ficha_ms'])
    print('\nEnsayo previo · p75 en ms de las dos variantes, antes de la entrega final')
    for field in ('ficha', 'casos', 'respuesta', 'mapa', 'ambos'):
        p75 = [sorted(int(row[field + '_ms']) for row in rows if row['variante'] == name)[8] for name in labels]
        print('  ', field, *p75)
        if field == 'mapa':
            assert p75 == [4892, 4209]


def verify():
    pilot()
    measures = json.loads(Path(__file__).with_suffix('.json').read_bytes())
    print('\nPrimera búsqueda · p75 anterior, actual y parejas con menor tiempo')
    for row in stats(measures):
        print(f"  {row['label']:<43} {row['before']:>4} ms {row['after']:>4} ms {row['wins']:>2}/12")


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    verify()
