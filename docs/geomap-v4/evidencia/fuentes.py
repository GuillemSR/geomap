"""Inventario de archivos fijados para la entrega 4.0, sin solicitudes de red.

Se usan los créditos del registro. La etiqueta internal designa una preparación
local y no sustituye las condiciones de uso de los datos de terceros.
"""

import csv
import hashlib
import io
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlparse

BASE = Path(__file__).resolve().parent
REPO = BASE.parents[2]
sys.path.insert(0, str(REPO / 'data-pipeline'))
from extract_corridors import INPUTS
from sources import LOCK

MANIFEST = json.loads((REPO / 'apps/atlas/public/editions/c1f112539296/manifest.json').read_bytes())
CREDITS = {
    'monitor.duckdb': (
        'Source: ENTSOG TP [26-12-2026]. Flujos físicos vía Lorenzo Arbolino.',
        'Selección por operador, sentido y día gasista. El intermediario conserva el máximo.',
    ),
    'entsog_border_points.csv': (
        'Source: ENTSOG TP [26-12-2026]. Registro de puntos vía Lorenzo Arbolino.',
        'Identificación de punto y operador. Las posiciones del mapa son aproximadas.',
    ),
    'gie_agsi.parquet': (
        'GIE AGSI+ vía Supply-Demand-Flows.',
        'Inventario y extracción. La disponibilidad para el usuario depende de sus contratos.',
    ),
    'eurostat_gas.parquet': (
        'Eurostat nrg_cb_gasm IC_OBS, CC BY 4.0. Archivo de Supply-Demand-Flows.',
        'Consumo interior observado convertido a GWh. Cero de España en agosto de 2026 pendiente de revisión.',
    ),
    'bulletin.csv': (
        'Enagás, Boletín Estadístico del Gas. Transcripción de AnderCortaTH12.',
        'Transcripción automática. Comprobar saldos y capacidades de TVB en los boletines originales.',
    ),
}


def records():
    assert len(LOCK) == 237 and len(MANIFEST['sources']) == 107
    assert set(MANIFEST['sources']) <= set(LOCK) and INPUTS.keys() == CREDITS.keys()
    for name in sorted(LOCK):
        meta = LOCK[name]
        active = name in MANIFEST['sources']
        if active:
            assert MANIFEST['sources'][name]['sha256'] == meta['sha256']
        file = REPO / name
        raw = meta.get('url', '')
        if not raw:
            assert file.is_file() and hashlib.sha256(file.read_bytes()).hexdigest() == meta['sha256']
        note = ''
        if meta['license'] == 'internal':
            note = 'Preparación local. Consultar las condiciones de cada proveedor antes de redistribuir.'
        if meta.get('archiveNotice'):
            note = 'El registro incluye además un aviso sobre el archivo intermedio.'
        yield {
            'registro': 'sources.lock.json',
            'archivo': name,
            'uso': 'Manifiesto de la edición' if active else 'Registro complementario',
            'origen': 'Remoto' if raw else 'Incluido en el código fuente',
            'credito': meta['credit'],
            'etiqueta_de_origen': meta['license'],
            'observacion': note,
            'url_archivo': raw,
            'sha256': meta['sha256'],
        }
    for name, (path, fingerprint) in sorted(INPUTS.items()):
        author, note = CREDITS[name]
        yield {
            'registro': 'extract_corridors.py',
            'archivo': name,
            'uso': 'Generación de fixtures/corridors.json.gz',
            'origen': 'Remoto',
            'credito': author,
            'etiqueta_de_origen': 'CC-BY-4.0' if name == 'eurostat_gas.parquet' else 'Ver proveedor',
            'observacion': note,
            'url_archivo': 'https://raw.githubusercontent.com/' + path,
            'sha256': fingerprint,
        }


def content():
    rows = list(records())
    assert len(rows) == len({row['archivo'] for row in rows}) == 242
    out = io.StringIO(newline='')
    writer = csv.DictWriter(out, fieldnames=rows[0].keys(), lineterminator='\n')
    writer.writeheader()
    for row in rows:
        assert re.fullmatch('[a-f0-9]{64}', row['sha256'])
        if row['url_archivo']:
            url = urlparse(row['url_archivo'])
            assert url.scheme == 'https' and url.netloc == 'raw.githubusercontent.com'
            assert not url.query and not url.fragment
        assert not any(val.lstrip().startswith(('=', '+', '-', '@')) for val in row.values())
        writer.writerow(row)
    return out.getvalue().encode('utf-8-sig')


if __name__ == '__main__':
    dest = BASE / 'fuentes.csv'
    dest.write_bytes(content())
    print(dest.name, '· 237 archivos y 5 entradas de la extracción de corredores')

