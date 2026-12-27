"""Contrasta dos sentidos, los 104 productos y doce combinaciones de mercados.

El cálculo parte de importes enteros por par comercial en la edición de GeoMap.
No usa los índices de lectura rápida ni la implementación de la aplicación.
"""

import argparse
import csv
import gzip
import hashlib
import io
import json
from collections import Counter, defaultdict
from math import fsum, isclose
from pathlib import Path

BASE = Path(__file__).resolve().parent
REVISION = 'c1f112539296'
DATA = BASE.parents[2] / 'apps/atlas/public/editions' / REVISION
EU = set('AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'.split())
PROFILES = json.loads((BASE / 'redes-perfiles.json').read_text(encoding='utf-8'))
# First party is always the importer in this selection. The complete validation
# includes the other direction, historical classifications and partner groups.
EXAMPLES = {
    ('ESP', 'CHN'): {'850760', '854143'},
    ('EU27', 'CHN'): {'850760', '854143'},
    ('CHN', 'CHL'): {'283691', '260300'},
    ('ITA', 'DZA'): {'GAS', '271121', '271111'},
    ('USA', 'CHN'): {'850760'},
}


def table(name, files):
    raw = (DATA / f'{name}.bin').read_bytes()
    if hashlib.sha256(raw).hexdigest() != files[name]:
        raise ValueError(f'Huella distinta en {name}')
    return json.loads(gzip.decompress(raw))


def ledgers(edges, bloc):
    # Consolidate sellers and buyers once. For purchases read columns, for
    # sales read rows. Each entry is one ordered pair of different markets.
    sales, purchases = defaultdict(Counter), defaultdict(Counter)
    for seller, buyer, dollars in edges:
        assert isinstance(dollars, int) and dollars > 0
        if bloc:
            if seller in EU:
                seller = 'EU27'
            if buyer in EU:
                buyer = 'EU27'
        if seller != buyer:
            sales[seller][buyer] += dollars
            purchases[buyer][seller] += dollars
    return dict(sales), dict(purchases)


def calculate(ledger, opposite, market, group):
    peer = group[0]
    own = ledger.get(market, {})
    total = sum(own.values()) or None
    other = sum(opposite.get(peer, {}).values()) or None
    amount = own.get(peer)
    base = sum(own[key] for key in group) if all(key in own for key in group) else None
    comparable = total and market != 'S19' and 'S19' not in own
    outside = {k: v for k, v in own.items() if k not in group}
    rest = sum(outside.values())
    published = {}
    segments = {}
    observed = 0
    count = 0
    if 'S19' not in group and market != 'S19':
        for k, value in outside.items():
            if k not in ledger or k == 'S19':
                continue
            observed += value
            trades = ledger[k]
            parts = [trades[p] for p in group if p in trades]
            if parts:
                for code in group:
                    if code in trades:
                        segments[k, code] = (value, total, trades[code], sum(trades.values()))
                count += len(parts)
                published[k] = (value / total) * (sum(parts) / sum(trades.values()))
    leading = min(published, key=lambda k: (-published[k], -outside[k], k), default=None)
    weighted = fsum(published.values()) if published else None
    coverage = observed / rest if rest and 'S19' not in group and market != 'S19' else None
    if weighted is not None:
        assert 0 < weighted <= observed / total + 1e-12
    return segments, dict(
        amount=amount, total=total, other=other,
        share=amount / total if amount else None,
        reciprocal=amount / other if amount else None,
        reverse=opposite.get(market, {}).get(peer),
        hhi=10000 * sum(v * v for v in own.values()) / (total * total) if comparable else None,
        top3=sum(sorted(own.values(), reverse=True)[:3]) / total if comparable else None,
        base=base, gap=(base * 2 / 5) if base else None,
        rest=rest, observed=observed, coverage=coverage, weighted=weighted,
        residual=(weighted * 2 / 5) if weighted else None,
        paths=len(published), count=count, via=leading, weight=published.get(leading),
    )


def contrast(before, after):
    """Average two substitution orders, once for each side of a common path."""
    if not before or not after:
        return dict.fromkeys(['nCommon','nA','nB','onlyA','onlyB','first','second','change'])
    def path(x, y):
        return 100 * x[0] * y[2] / (x[1] * y[3])
    both = before.keys() & after.keys()
    left = before.keys() - after.keys()
    right = after.keys() - before.keys()
    fixed = fsum(path(before[i], before[i]) for i in both)
    final = fsum(path(after[i], after[i]) for i in both)
    switch_first = fsum(path(after[i], before[i]) for i in both)
    switch_second = fsum(path(before[i], after[i]) for i in both)
    first = .5 * ((switch_first - fixed) + (final - switch_second))
    second = .5 * ((switch_second - fixed) + (final - switch_first))
    only_a = -fsum(path(before[i], before[i]) for i in left)
    only_b = fsum(path(after[i], after[i]) for i in right)
    change = fsum(path(v, v) for v in after.values()) - fsum(path(v, v) for v in before.values())
    assert isclose(first + second + only_a + only_b, change, abs_tol=1e-11)
    return dict(nCommon=len(both), nA=len(left), nB=len(right), onlyA=only_a, onlyB=only_b,
                first=first, second=second, change=change)


def compare(trial, reference):
    assert set(trial) == set(reference)
    for field, value in reference.items():
        seen = trial[field]
        if isinstance(value, float):
            same = type(seen) in (float, int) and isclose(value, seen, rel_tol=1e-12, abs_tol=1e-11)
        else:
            same = seen == value
        if not same:
            name = tuple(reference[k] for k in ('product', 'year', 'side', 'market', 'group'))
            raise ValueError(f'{name} · {field} · aplicación {seen}, referencia {value}')


def example(r):
    def percent(key):
        value = r[key]
        return f'{100 * value:.8f}' if value is not None else ''
    return {
        'producto': r['product'],
        'clasificacion': 'HS22',
        'año': r['year'],
        'importador': r['market'],
        'exportador': r['group'][0],
        'valor_bilateral_usd': r['amount'],
        'importaciones_usd': r['total'],
        'exportaciones_usd': r['other'],
        'cuota_directa_en_importaciones_pct': percent('share'),
        'cuota_reciproca_en_exportaciones_pct': percent('reciprocal'),
        'hhi_importador_10000': f"{r['hhi']:.6f}" if r['hhi'] is not None else '',
        'conexiones_publicadas': r['count'],
        'intermedio_mayor_aporte': r['via'],
        'aporte_del_intermedio_pp': percent('weight'),
        'indicador_indirecto_pct': percent('weighted'),
        'otros_socios_importaciones_usd': r['rest'],
        'otros_socios_con_base_usd': r['observed'],
        'cobertura_de_otros_socios_pct': percent('coverage'),
        'fuente': 'CEPII, BACI V202601. Gaulier y Zignago (2010), CEPII WP 2010-23. HS22 vía Supply Chain Nexus.',
        'edicion': REVISION,
    }



def verify(file=None, write=False):
    manifest = json.loads((DATA / 'manifest.json').read_bytes())
    assert manifest['revision'] == REVISION and len(EU) == 27 and len(PROFILES) == 12
    files = manifest['files']
    products = sorted(table('market', files)['products'])
    assert len(products) == 104
    sample = []
    summary = Counter()
    batteries = {}
    if file:
        trial = json.loads(gzip.decompress(file.read_bytes()))
        assert trial['revision'] == REVISION and len(trial['output']) == 8784
        observed = iter(trial['output'])
    for product in products:
        series = table('trade-' + product, files)
        periods = sorted(int(k) for k in series)
        assert periods == list(range(1995 if product.startswith('H') else 2022, 2025))
        previous = {}
        for year in periods:
            edges = series[str(year)]
            data = [ledgers(edges, bloc) for bloc in (False, True)]
            summary['series_anuales'] += 1
            for side in ('imports', 'exports'):
                for market, *group in PROFILES:
                    bloc = market == 'EU27' or 'EU27' in group
                    sales, purchases = data[bloc]
                    ledger, opposite = (purchases, sales) if side == 'imports' else (sales, purchases)
                    links, values = calculate(ledger, opposite, market, group)
                    assert len(links) == values['count']
                    if side == 'imports' and product == '850760' and market == 'ESP' and group == ['CHN']:
                        batteries[year] = links
                    key = (side, market, *group)
                    values.update(contrast(previous.get(key), links))
                    previous[key] = links
                    if values['change'] is not None:
                        summary['redes_comparadas'] += 1
                        summary['pares_comunes'] += values['nCommon']
                        summary['pares_solo_a'] += values['nA']
                        summary['pares_solo_b'] += values['nB']
                    record = dict(product=product, year=year, side=side, market=market, group=group, **values)
                    if file:
                        compare(next(observed), record)
                    summary['consultas'] += 1
                    summary['con_bloque'] += int(bloc)
                    summary['varios_socios'] += int(len(group) > 1)
                    summary['sin_par_directo'] += int(record['amount'] is None)
                    summary['con_hhi'] += int(record['hhi'] is not None)
                    summary['con_red'] += int(record['weighted'] is not None)
                    summary['conexiones_incluidas'] += record['count']
                    if side == 'imports' and product in EXAMPLES.get((market, *group), set()):
                        sample.append(example(record))
    assert summary['consultas'] == 8784 and len(sample) == 30
    if file:
        assert next(observed, None) is None
    sample.sort(key=lambda r: (r['producto'], r['importador'], r['año']))
    out = io.StringIO(newline='')
    writer = csv.DictWriter(out, fieldnames=list(sample[0]), lineterminator='\n')
    writer.writeheader()
    writer.writerows(sample)
    docs = {
        'redes.csv': out.getvalue().encode('utf-8-sig'),
        'redes.json': (json.dumps(dict(edicion=REVISION, productos=len(products), **summary),
                                  ensure_ascii=False, indent=2) + '\n').encode('utf-8'),
    }
    for name, content in docs.items():
        path = BASE / name
        if write:
            path.write_bytes(content)
        if path.read_bytes() != content:
            raise ValueError(f'La copia de {name} difiere del recálculo.')
    from aportes import verify as check_exports
    check_exports(batteries)
    print('Coincidencia con la aplicación' if file else 'Recálculo de las tablas de comercio', dict(summary))
    return sample


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lectura', type=Path, help='Salida de medir/redes.mjs')
    parser.add_argument('--escribir', action='store_true', help='Regenera la selección y sus totales después de comprobar el cliente')
    args = parser.parse_args()
    if args.escribir and not args.lectura:
        parser.error('Para regenerar las tablas hay que proporcionar --lectura.')
    verify(args.lectura, args.escribir)
