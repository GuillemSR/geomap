"""Comparación de las 17 tareas de la auditoría con el ZIP y el HTML publicados.

La verificación usa solo la biblioteca estándar. Para preparar las capturas a
partir de las originales se necesita ImageMagick con WebP sin pérdida.
"""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from zipfile import ZipFile

BASE = Path(__file__).resolve().parent
PROJECT = BASE.parents[2]
FILES = BASE / 'recorrido'
MANIFEST = BASE / 'recorrido.json'
AUDIT = '10fb6d4e61c9eadb2bf3a5a2dd62d0a780a9450f7c75a80ed68a8f9d284632cf'
LABELS = ('puerto comparar volumen comercio escenario votos propiedad flujo fuente '
          'cuaderno portatil gnl mundo italia mensual total contraste').split()


def digest(content):
    return hashlib.sha256(content).hexdigest()


def convert(content, label, size):
    def run(*options, data):
        return subprocess.run(['convert', *options], input=data, capture_output=True, check=True).stdout

    image = run('png:-', '-strip', '-define', 'webp:lossless=true', 'webp:-', data=content)
    original = run('png:-', '-depth', '8', 'rgba:-', data=content)
    decoded = run('webp:-', '-depth', '8', 'rgba:-', data=image)
    assert len(original) == size * 4 and original == decoded
    (FILES / label).write_bytes(image)
    return {'png': digest(content), 'rgba': digest(decoded), 'webp': digest(image)}


def prepare(archive, measurements):
    if digest(archive.read_bytes()) != AUDIT:
        raise ValueError('Se necesita el paquete de evidencias de la auditoría de diciembre de 2026.')
    FILES.mkdir(exist_ok=True)
    view = []
    with ZipFile(archive) as source:
        for suffix in ('desk', 'html'):
            group = json.loads((measurements / f'recorrido-{suffix}.json').read_bytes())
            assert group['errors'] == []
            for item in group['steps']:
                number = len(view) + 1
                index = f'{number:02d}-{LABELS[number - 1]}'
                assert index == item['index'] and not item['violations']
                prior = json.loads(source.read('notes/' + index + '.json'))
                assert prior['build'] == suffix
                width, height = prior['width'], prior['height']
                assert width == item['width'] == item['pageWidth'] and height == item['height']
                frame = {'id': index, 'delivery': suffix, 'width': width, 'height': height}
                for key, meta, content in (
                    ('antes', prior, source.read('shots/' + index + '.png')),
                    ('ahora', item, (measurements / 'recorrido' / (index + '.png')).read_bytes()),
                ):
                    small = meta['small']
                    frame[key] = {
                        **convert(content, index + '-' + key + '.webp', width * height),
                        **meta['sizes'], 'controls': meta['controls'],
                        'small': len(small) if isinstance(small, list) else small,
                    }
                frame['ahora']['cajas'] = item['boxes']
                frame['alertas'] = item['violations']
                view.append(frame)
                print(index, width, height, '· imágenes idénticas a los originales en RGBA')
    assert len(view) == len(LABELS)
    result = {'audit': AUDIT, 'versions': ['3af5cc1b85d1', 'c1f112539296'], 'view': view}
    MANIFEST.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def verify():
    manifest = json.loads(MANIFEST.read_bytes())
    assert manifest['audit'] == AUDIT and manifest['versions'] == ['3af5cc1b85d1', 'c1f112539296']
    views = manifest['view']
    assert len(views) == 17
    expected = [(1366, 768)] * 11 + [(1280, 720), (1920, 1080)] + [(1440, 900)] * 4
    for number, (item, (width, height)) in enumerate(zip(views, expected), start=1):
        index = f'{number:02d}-{LABELS[number - 1]}'
        assert index == item['id'] and item['alertas'] == []
        assert item['delivery'] == ('desk' if number <= 10 else 'html')
        assert (width, height) == (item['width'], item['height'])
        for key in ('antes', 'ahora'):
            row = item[key]
            assert 0 <= row['lt12'] <= row['lt13'] <= row['texts']
            assert 0 <= row['small'] <= row['controls']
            if key == 'ahora':
                assert len(row['cajas']) == row['small']
                for box in row['cajas']:
                    assert box['category'] == 'checkbox' and min(box['box']) < 24
                    assert min(box['wider']) >= 24 and not box['inactive']
            assert all(re.fullmatch('[a-f0-9]{64}', row[fmt]) for fmt in ('png', 'webp', 'rgba'))
            encoded = (FILES / (index + '-' + key + '.webp')).read_bytes()
            assert digest(encoded) == row['webp']
            assert encoded[:4] == b'RIFF' and encoded[8:16] == b'WEBPVP8L'
            assert encoded[20] == 47
            info = int.from_bytes(encoded[21:25], 'little')
            assert 1 + (info & 16383) == width and 1 + ((info >> 14) & 16383) == height
    print('Recorrido contrastado · 17 tareas, 34 capturas y cuatro tamaños de escritorio.')
    return views


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preparar', type=Path, help='Ruta a GeoMap-evidencias.zip de la auditoría.')
    parser.add_argument('--mediciones', type=Path, default=PROJECT / 'test-results' / 'mediciones')
    args = parser.parse_args()
    if args.preparar:
        prepare(args.preparar, args.mediciones)
    verify()
