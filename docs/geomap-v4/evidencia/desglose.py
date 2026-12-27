"""Lee la ejecución instrumentada de las transiciones en Relaciones, separada del ensayo principal."""
import argparse
import json
from pathlib import Path
from statistics import median

DEFAULT = Path(__file__).with_suffix('.json')
REVISIONS = {'auditoria': '3af5cc1b85d1', 'actual': 'c1f112539296'}
SECTIONS = {'exposure': 'Dependencia', 'lng': 'GNL marítimo',
            'capital': 'Propiedad', 'back': 'Volver a Comercio'}


def diagnose(path=DEFAULT):
    record = json.loads(path.read_bytes())
    samples = record['samples']
    assert record['pairs'] == 6 and len(samples) == 12 and not record['errors']
    for i, sample in enumerate(samples):
        pair, order = divmod(i, 2)
        key = list(REVISIONS)[(pair + order) % 2]
        assert sample['pair'] == pair + 1 and sample['order'] == order + 1
        assert sample['key'] == key and sample['revision'] == REVISIONS[key]
        for section in SECTIONS:
            step = sample[section]
            assert 0 <= step['first'] <= step['target'] <= step['frame'] <= step['nextFrame']
            assert step['domCount'] > 0
            assert all(value >= 0 for value in step['engine'].values())
            for read in step['reads']:
                assert read['name'].endswith('.bin') and read['start'] >= 0
                assert read['headers'] is None or read['headers'] >= read['start']
                if read['end'] is not None:
                    assert read['end'] >= read['headers']
            for work in step['parses'] + step['contexts'] + step['disposals']:
                assert work['time'] >= 0 and work['duration'] >= 0
    for section, title in SECTIONS.items():
        for key in REVISIONS:
            group = [s[section] for s in samples if s['key'] == key]
            assert len(group) == 6
            def summary(field):
                return round(median(field(step) for step in group), 2)
            tables = [t for step in group for t in step['reads']]
            received = [t['end'] for t in tables if t['end'] is not None]
            yield dict(
                title=title, key=key, target=summary(lambda s: s['target']),
                frames=summary(lambda s: s['nextFrame'] - s['target']),
                script=summary(lambda s: s['engine']['ScriptDuration']),
                layout=summary(lambda s: s['engine']['LayoutDuration'] + s['engine']['RecalcStyleDuration']),
                context=summary(lambda s: sum(x['duration'] for x in s['contexts'])),
                release=summary(lambda s: sum(x['duration'] for x in s['disposals'])),
                created=sum(len(s['contexts']) for s in group),
                destroyed=sum(len(s['disposals']) for s in group),
                parse=summary(lambda s: sum(x['duration'] for x in s['parses'])),
                tables=sorted(set(t['name'] for t in tables)),
                ended=len(received), requested=len(tables),
                received=round(median(received), 2) if received else None,
                early=sum(any(t['end'] is not None and t['end'] <= step['target']
                              for t in step['reads']) for step in group),
            )


def verify(path=DEFAULT):
    print('\nRecorrido con instrumentación · medianas en ms')
    for row in diagnose(path):
        print('  ', row)


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('json', type=Path, nargs='?', default=DEFAULT)
    verify(parser.parse_args().json)
