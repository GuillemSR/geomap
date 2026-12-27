"""Comprueba la copia descargada por tamaño y SHA-256 sin abrir su contenido.

Desde el directorio del proyecto se pueden comprobar las dos aplicaciones con
python3 docs/geomap-v4/evidencia/entrega.py dist-desktop/GeoMap.{zip,html}
Las huellas se refieren a los archivos de entrega, antes de personalizarlos.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
NAMES = ['investigacion.zip', 'investigacion.html', 'guia-investigacion.pdf',
         'mediterraneo.json', 'almeria.json', 'informe-mediterraneo.html',
         'informe-almeria.html', 'prueba-de-uso.html', 'cobertura.csv',
         'calendario.csv', 'fuentes.csv', 'boletin.csv', 'contraste.csv',
         'baterias.json', 'informe-baterias.html', 'redes.csv', 'aportes.csv']


def digest(path):
    with path.open('rb') as binary:
        return hashlib.file_digest(binary, 'sha256').hexdigest()


def inventory():
    data = json.loads((ROOT / 'entrega.json').read_bytes())
    assert data['edicion'] == 'c1f112539296' and data['version'] == '4.0.0'
    current, earlier = data['actual'], data['provisional']
    assert [r['nombre'] for r in current] == ['GeoMap-' + name for name in NAMES]
    assert [r['nombre'] for r in earlier] == [r['nombre'] for r in current[:3]]
    all_files = current + earlier
    assert len({r['sha256'] for r in all_files}) == len(all_files)
    for row in all_files:
        assert re.fullmatch('[a-f0-9]{64}', row['sha256'])
        assert isinstance(row['bytes'], int) and row['bytes'] > 0
    return data


def verify():
    data = inventory()
    for row in data['actual']:
        name = row['nombre'][len('GeoMap-'):]
        if name.endswith('.csv'):
            path = ROOT / name
        elif name.startswith(('almeria.', 'mediterraneo.', 'baterias.', 'informe-')):
            path = ROOT.parent / name
        else:
            continue
        assert path.stat().st_size == row['bytes'] and digest(path) == row['sha256'], name
    print('Huellas · 17 archivos de entrega y 3 versiones provisionales. Trece copias de ejemplo cotejadas.')


def check(path, data):
    try:
        if not path.is_file():
            raise ValueError('Selecciona un archivo.')
        size = path.stat().st_size
        pool = [(key, r) for key in ('actual', 'provisional') for r in data[key] if r['bytes'] == size]
        if not pool:
            raise ValueError(f'Tamaño sin referencia, {size} bytes.')
        value = digest(path)
        for key, row in pool:
            if row['sha256'] == value:
                print(path, '·', key, '·', row['nombre'], '·', value)
                return key == 'actual'
        raise ValueError(f'Contenido distinto. SHA-256 local {value}')
    except (OSError, ValueError) as error:
        print(path, '·', error, file=sys.stderr)
        return False


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archivos', type=Path, nargs='*')
    args = parser.parse_args()
    if args.archivos:
        data = inventory()
        outcomes = [check(path, data) for path in args.archivos]
        raise SystemExit(0 if all(outcomes) else 1)
    verify()
