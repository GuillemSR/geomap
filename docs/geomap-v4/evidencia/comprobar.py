"""Recalcula los indicadores de VERIFICACION.md con Python 3.11+ sin instalar paquetes.

Ejecutar desde cualquier directorio. Lee solo los archivos de esta carpeta.
"""

import argparse
import csv
import hashlib
import json
from collections import Counter
from math import ceil, isclose
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent
OLD, NEW = '3af5cc1b85d1', 'c1f112539296'
FORMATS = ('desk', 'html')
ACTIONS = ('mat', 'hide', 'again', 'hideAgain', 'exposure', 'grid', 'lng', 'world', 'entries', 'capital', 'back')


MISSES = []


def threshold(label, value, limit):
    if value > limit:
        MISSES.append(f'{label} · {value:.1f} ms, objetivo ≤ {limit} ms')


def read(name):
    file = ROOT / name
    if name.endswith('.json'):
        return json.loads(file.read_text(encoding='utf-8'))
    with file.open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def percent(data, rate):
    return sorted(data)[ceil(len(data) * rate) - 1]


def show(label, before, after, rate=0.75):
    old, new = (percent(group, rate) if rate else median(group) for group in (before, after))
    change = f'{100 * (new - old) / old:+6.1f} %' if old else '       —'
    faster = sum(b < a for a, b in zip(before, after, strict=True))
    print(f'{label:<26}{old:>11.2f}{new:>11.2f} {change:>10} {faster:>7}/16')
    return new


def pairs():
    sessions = read('sesiones.csv')
    actions = read('acciones.csv')
    assert len(sessions) == 64 and len(actions) == 64 * len(ACTIONS)
    orders = {}
    timings = {}
    for row in sessions:
        key = (row['format'], row['version'], int(row['pair']))
        assert key not in orders
        orders[key] = row
    hashes = (OLD, NEW)
    for row in actions:
        key = (row['format'], row['version'], int(row['pair']))
        assert orders[key]['order'] == row['order']
        assert row['action'] in ACTIONS and (key, row['action']) not in timings
        timings[key, row['action']] = row
    for fmt in FORMATS:
        keys = [[(fmt, version, i) for i in range(1, 17)] for version in hashes]
        for j, group in enumerate(keys):
            for i, key in enumerate(group):
                assert int(orders[key]['order']) == 1 + (i + j) % 2

        def page(field):
            return [[float(orders[key][field]) for key in group] for group in keys]

        def action(name, field='ms'):
            return [[float(timings[key, name][field]) for key in group] for group in keys]

        print(f'\n{fmt:<26}{"Anterior":>11}{"GeoMap 4":>11}{"Δ":>11}{"menor":>10}')
        for field in ('cold_figures', 'cold_ready', 'reload_ready', 'cold_blocking'):
            show(field + ' · p75 ms', *page(field))
        for name in ACTIONS:
            result = show(name + ' · p75 ms', *action(name))
            if name == 'mat' and fmt == 'desk':
                threshold('Primera matriz del ZIP · p75', result, 450)
        for marker in ('start', 'mat', 'hide', 'end'):
            show(marker + ' · mediana MiB', *page(marker + '_heapMiB'), rate=None)
        if fmt == 'desk':
            for field in ('tables', 'encoded'):
                print('Matriz ·', field, '· v3 y v4', *(dict(Counter(group)) for group in action('mat',field)))
            assert set(action('mat','tables')[1]) == {2}
            assert set(action('mat','encoded')[1]) == {108449}


def budgets():
    measurements = read('investigacion.json')
    assert not measurements['errors'] and len(measurements['samples']) == 12
    print('\nInteracciones tras recargar Relaciones')
    for key, values in measurements['timings'].items():
        samples = [run[key]['ms'] for run in measurements['samples']]
        assert percent(samples, 0.75) == values['p75']
        print('  ', key, 'p75', values['p75'], 'ms')
    threshold('Primera matriz de investigación · p75', measurements['timings']['matrix']['p75'], 450)
    for run in measurements['samples']:
        assert sorted(run['matrix']['files']) == ['matrix-DZA.bin', 'matrix-ESP.bin']
        assert run['matrix']['bytes'] == 108449 and run['repeat']['bytes'] == 0

    for source in ['atlas', 'carga']:
        data = read(source + '.json')
        assert data['revision'] == (NEW if source == 'atlas' else 'synthetic')
        print('\nEnsayo de', source)
        for key, samples, rate, goal in [
            ('summary', [s['summary'] for s in data['cold']], 0.75, 2500),
            ('searchReady', [s['search'] for s in data['cold']], 0.75, 2500),
            ('map', [s['map'] for s in data['cold']], 0.75, 4000),
            ('search', data['search'], 0.95, 120),
            ('filter', data['filters'], 0.95, 200),
        ]:
            if len(samples) == 1:
                continue
            index = f'p{int(rate * 100)}'
            v = percent(samples, rate)
            assert isclose(v, data['metrics'][key][index], abs_tol=0.051)
            threshold(f'{source} · {key} · {index}', v, goal)
            print('  ', key, index, round(v,1), 'ms · máximo', round(max(samples),1), 'ms')
    from primera import verify as first_search
    first_search()
    from apertura import verify as startup
    startup()
    from navegacion import verify as navigation
    print('\nCambio de sección con el teclado y el ratón')
    navigation()
    from aportes import verify as contributions
    contributions()
    from escenarios import verify as cases
    cases()
    from entrega import verify as delivery
    delivery()
    from desglose import verify as breakdown
    breakdown()
    from transicion import verify as transitions
    print('\nCambio de Sines al mapa mundial')
    transitions()
    from cartografia import verify as isolate
    print('\nControl de la cartografía')
    isolate()
    from motores import verify as renderers
    print('\nWebGL y Canvas 2D con las mismas consultas')
    renderers()
    print('\nRéplicas con 100.000 centrales')
    from variacion import verify as repeat
    comparisons = read('variacion.json')
    assert comparisons['revision'] == NEW
    assert comparisons['runs'][0]['config'] == read('carga.json')['config']
    for row in repeat().values():
        threshold(row['label'] + ' · diez réplicas · p95 conjunto', row['p95'], row['limit'])
    for filename, engine in [('movimiento.json', 'SwiftShader'), ('movimiento-2d.json', 'Canvas 2D')]:
        moves = read(filename)
        assert moves['revision'] == NEW and engine in moves['renderer']
        assert len(moves['runs']) == moves['config']['cycles'] == 10
        assert list(range(1, 11)) == [s['cycle'] for s in moves['runs']]
        for run in moves['runs']:
            assert len(run['redrawsPerSecond']) == len(run['callbacksPerSecond']) == moves['config']['seconds'] == 30
            assert run['elapsed'] >= 30000 and run['distanceCssPixels'] > 0
            assert all(0 <= n <= m for n, m in zip(run['redrawsPerSecond'], run['callbacksPerSecond']))
            assert sum(run['redrawsPerSecond']) > 0 and run['jsHeapBytes'] > 0
        for key in ['RedrawsPerSecond', 'CallbacksPerSecond']:
            values = [x for item in moves['runs'] for x in item[key[0].lower()+key[1:]]]
            assert len(values) == 300 and median(values) == moves['median'+key]
        print('Redibujados/s en', engine, '· mediana', moves['medianRedrawsPerSecond'])
    retained = read('continuidad.json')
    assert not retained['errors']
    for fmt in FORMATS:
        rows = retained[fmt]
        assert len(rows) == 13
        print(fmt, '· memoria tras 0, 1, 6 y 12 ciclos · MiB', [rows[i]['heapMiB'] for i in (0,1,6,12)])


def history():
    editions = ROOT.parents[2] / 'apps' / 'atlas' / 'public' / 'editions'
    if not editions.exists():
        print('Sin copia del archivo histórico. Se omite la verificación de sus huellas.')
        return
    # Recreate the inventories from the edition, not from the report itself.
    from cobertura import content as coverage
    from fuentes import content as sources
    from calendario import content as monthly
    from boletin import content as bulletin
    from contraste import calculate, compare
    assert (ROOT / 'cobertura.csv').read_bytes() == coverage()
    assert (ROOT / 'fuentes.csv').read_bytes() == sources()
    assert (ROOT / 'calendario.csv').read_bytes() == monthly()
    assert (ROOT / 'boletin.csv').read_bytes() == bulletin()
    compare(ROOT / 'contraste.csv', calculate())
    print('\nInventarios verificados · 210 filas anuales, 2.450 meses, 19 boletines y 242 archivos de origen.')
    archive = read('historico.json')
    assert len(archive) == 7
    total = 0
    for revision, expected in archive.items():
        paths = sorted((editions / revision).iterdir())
        assert len(paths) == expected['files']
        total += len(paths)
        lines = [hashlib.sha256(p.read_bytes()).hexdigest() + '  ' + p.name + '\n' for p in paths]
        assert hashlib.sha256(''.join(lines).encode()).hexdigest() == expected['sha256']
    assert total == 594
    print('\nHistórico verificado ·',len(archive),'ediciones y',total,'archivos.')


def screens():
    audit = read('acceso.json')
    print('\nAcceso desde el teclado y el puntero')
    for version in ('v3','v4'):
        for fmt in FORMATS:
            run = audit[version][fmt]
            focused = sum(d['before'] == d['end'] for d in run['dialogs'])
            covered = [run[n]['centersCovered'] for n in ('scatter','log')]
            print('  ',version,fmt,'· foco restaurado',focused,'/ 10 · centros ocupados',covered)
            if version == 'v4':
                assert focused == 10 and covered == [0,0]
                assert run['keyboard']['unique'] == run['list'] == 27
                assert run['afterTrade']['market'] == 'ITA' and run['afterTrade']['year'] == '2024'
    print('\nRecorridos de escritorio')
    for label, series in read('pantallas.json').items():
        if 'states' in series:
            states = series['states']
            assert len(states) == 25 and len({s['name'] for s in states}) == 25
            assert not any(s['ax'] for s in states)
            assert not any(s['clipped'] for s in states)
            assert all(s['top'] <= series['width'] and s['height'] <= series['height'] for s in states)
            print('  ',label, len(states), 'estados · alertas de anchura',sum(bool(s['clipped']) for s in states))
        elif label == 'casos':
            steps = series['stats']
            assert len(steps) == 28 and not series['issues']
            expected = {'italia','espana','litio','mina','directa','red','alemania'}
            sizes = [(1280,720),(1366,768),(1536,960),(1920,1080)]
            for width, height in sizes:
                samples = [s for s in steps if (s['w'], s['h']) == (width, height)]
                assert {s['key'] for s in samples} == expected
                for s in samples:
                    hit = s['hit']
                    assert hit['page'] == hit['client'] == width
                    assert not s['errors'] and not hit['wide']
                    if s['key'] in ('italia','espana','litio'):
                        x, y, w, h = hit['cta']
                        assert x >= 0 and y >= 0 and x + w <= width and y + h <= height
            print('  ', label, '28 estados de los tres casos en cuatro resoluciones')
        elif label == 'recuperacion':
            tests = series['steps']
            assert len(tests) == len({s['id'] for s in tests}) == 11 and not series['errors']
            for scene in tests:
                gl, width, step = scene['id'].split('-')
                state = scene['state']
                assert not scene['ax'] and not state['overflow']
                assert state['width'] == [int(width)] * 2
                assert state['panel'][0] == state['panel'][1]
                if step == 'a':
                    assert gl == 'disabled' and state['alt'] == 'Usar mapa 2D'
                    assert state['canvas'] == [None, None]
                    continue
                assert state['canvas'][0] == state['canvas'][1] and state['canvas'][0] > 0
                expected = 'webgl' if gl == 'gl' and step == 'panel' else 'canvas'
                assert state['renderer'] == expected
                if step == 'world':
                    assert state['minimum'] == '500' and state['count'] == 'Ver 4.315 resultados'
                if step == 'b':
                    assert state['focus'] == 'CANVAS'
            print('  ', label, '11 estados con y sin WebGL en tres resoluciones')
        elif 'viewports' in series:
            assert set(series['viewports']) == {'800','1024','1280','1536'}
            assert not series['ax'] and not series['issues']
            assert not any(r['clipped'] for r in series['viewports'].values())
            print('  ',label,len(series['viewports']),'anchos')
        else:
            assert label == 'guidecheck' and not series['ax'] and not series['errors']
            assert not any(r['bad'] for r in series['stats'].values())
            print('  ',label,len(series['stats']),'anchos')


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--informe', action='store_true',
                        help='Comprueba la integridad del informe histórico. Enumera los objetivos de tiempo incumplidos sin interrumpir la generación de los documentos.')
    args = parser.parse_args()
    pairs()
    budgets()
    history()
    screens()
    from recorrido import verify
    verify()
    print('\nIntegridad de las muestras verificada.')
    if MISSES:
        print('Objetivos de tiempo incumplidos en las muestras archivadas')
        for message in MISSES:
            print('  ', message)
        if not args.informe:
            raise SystemExit(1)
    else:
        print('Se alcanzaron todos los objetivos de tiempo de las muestras archivadas.')
