"""Compara la primera apertura y la recarga del Atlas en dos ZIP locales."""
import argparse
import csv
import json
from pathlib import Path
from statistics import median

DEFAULT = Path(__file__).with_suffix('.csv')
VERSIONS = {'before': '3af5cc1b85d1', 'after': 'c1f112539296'}
STATES = {'cold': 'Inicial', 'reload': 'Recarga'}
METRICS = (
    ('ficha_ms', 'figures', 'Ficha y buscador'),
    ('mapa_ms', 'map', 'Mapa'),
    ('listo_ms', 'ready', 'Vista preparada'),
    ('bloqueo_ms', 'blocking', 'Bloqueo acumulado'),
    ('peticiones', 'requests', 'Recursos registrados'),
    ('transferencia_bytes', 'transfer', 'Bytes transferidos'),
)


def convert(source, output):
    result = json.loads(source.read_bytes())
    assert result['pairs'] == 12 and len(result['order']) == 12 and not result['errors']
    rows = []
    for pair, order in enumerate(result['order']):
        for i, key in enumerate(order):
            sample = result['series'][key][pair]
            assert sample['i'] == pair
            for state in STATES:
                measurement = sample[state]
                assert VERSIONS[key] in measurement['revision']
                assert measurement['blocking'] == sum(max(0, d - 50) for d in measurement['tasks'])
                assert measurement['requests'] == len(measurement['resources'])
                assert measurement['transfer'] == sum(r[2] for r in measurement['resources'])
                row = dict(par=pair + 1, orden=i + 1, edicion=VERSIONS[key], acceso=state)
                for name, field, _ in METRICS:
                    row[name] = round(measurement[field], 3)
                rows.append(row)
    list(stats(rows))
    with output.open('w', newline='', encoding='utf-8') as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys(), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def stats(rows):
    assert len(rows) == 48
    for i, row in enumerate(rows):
        pair, other = divmod(i, 4)
        order, state = divmod(other, 2)
        assert int(row['par']) == pair + 1 and int(row['orden']) == order + 1
        assert row['edicion'] == list(VERSIONS.values())[(order + pair) % 2]
        assert row['acceso'] == list(STATES)[state]
        assert all(float(row[name]) >= 0 for name, _, _ in METRICS)
        assert 0 < float(row['ficha_ms']) <= float(row['listo_ms'])
        assert 0 < float(row['mapa_ms']) <= float(row['listo_ms'])
        assert int(row['peticiones']) > 0
    for state, title in STATES.items():
        for name, _, label in METRICS:
            old, new = (
                [float(r[name]) for r in rows if r['edicion'] == edition and r['acceso'] == state]
                for edition in VERSIONS.values()
            )
            # p75 por versión, mediana de las DOCE diferencias dentro de cada pareja.
            differences = [b - a for a, b in zip(old, new, strict=True)]
            yield dict(state=title, name=name, label=label, old=sorted(old)[8], new=sorted(new)[8],
                       delta=median(differences), wins=sum(v < 0 for v in differences))


def results(path=DEFAULT):
    with path.open(encoding='utf-8', newline='') as file:
        return list(stats(list(csv.DictReader(file))))


def verify(path=DEFAULT):
    print('\nAtlas local sin límite de red · p75 anterior, actual y mediana de cambios por pareja')
    for item in results(path):
        print('  ', item['state'], item['name'], item['old'], item['new'], round(item['delta'], 3))


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('json', type=Path, nargs='?', help='Resultados de paired.cjs con INITIAL=atlas')
    parser.add_argument('csv', type=Path, nargs='?', help='Destino de las mediciones resumidas')
    args = parser.parse_args()
    if args.json and args.csv:
        convert(args.json, args.csv)
    elif args.csv or args.json:
        parser.error('Indica las dos rutas para convertir o ninguna para verificar el archivo original.')
    verify(args.csv or DEFAULT)
