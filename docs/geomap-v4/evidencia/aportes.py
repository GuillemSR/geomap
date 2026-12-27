"""Verifica las 78 conexiones del cuaderno de baterías y las 30 lecturas por valor."""

import csv
from collections import Counter
from math import fsum, isclose
from pathlib import Path

BASE = Path(__file__).resolve().parent
YEARS = (2023, 2024)
SIDES = ['a', 'b']
REVISION = 'c1f112539296'


def rows(name):
    with (BASE / name).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def same(seen, reference, tolerance=1e-10):
    if not isclose(float(seen), reference, abs_tol=tolerance, rel_tol=1e-12):
        raise ValueError(f'La cifra observada {seen} difiere de {reference}')


def verify(reference=None):
    records = rows('redes.csv')
    detail = rows('aportes.csv')
    assert len(records) == 30 and len(detail) == 78
    assert len({(r['año'], r['producto'], r['importador'], r['exportador']) for r in records}) == 30
    for r in records:
        assert r['edicion'] == REVISION and r['clasificacion'] == 'HS22'
        if r['valor_bilateral_usd']:
            flow = int(r['valor_bilateral_usd'])
            same(r['cuota_directa_en_importaciones_pct'], 100 * flow / int(r['importaciones_usd']), 5.1e-9)
            same(r['cuota_reciproca_en_exportaciones_pct'], 100 * flow / int(r['exportaciones_usd']), 5.1e-9)
        else:
            assert not r['cuota_directa_en_importaciones_pct'] and not r['cuota_reciproca_en_exportaciones_pct']
        if r['cobertura_de_otros_socios_pct']:
            other = int(r['otros_socios_importaciones_usd'])
            same(r['cobertura_de_otros_socios_pct'], 100 * int(r['otros_socios_con_base_usd']) / other, 5.1e-9)
    esp = {int(r['año']): r for r in records if r['producto'] == '850760' and r['importador'] == 'ESP'}
    assert sorted(esp) == [2022, 2023, 2024]
    assert len({r['intermedio'] for r in detail}) == 78
    counts = Counter(r['estado'] for r in detail)
    assert counts == {'común': 60, 'solo A': 7, 'solo B': 11}
    components = {'first': [], 'second': [], 'onlyA': [], 'onlyB': [], 'total': []}
    weights = {y: {} for y in YEARS}
    for r in detail:
        assert r['mercado'] == 'ESP' and r['socio'] == r['socios'] == 'CHN'
        assert r['edicion'] == REVISION and r['sentido'] == 'imports' and r['producto'] == '850760'
        code = r['intermedio']
        assert code not in {'ESP', 'CHN', 'S19'}
        terms = {}
        for y, side in zip(YEARS, SIDES, strict=True):
            def get(stem):
                return r[stem + '_' + side]
            assert int(get('año')) == y
            columns = ['valor_mercado_usd', 'base_mercado_usd', 'valor_intermedio_usd', 'base_intermedio_usd']
            if not get('peso_pp'):
                assert not any(get(k) for k in columns + ['cuota_1_pct','cuota_2_pct'])
                if reference is not None:
                    assert (code, 'CHN') not in reference[y]
                continue
            values = tuple(int(get(k)) for k in columns)
            if reference is not None:
                assert values == reference[y][code, 'CHN']
            m, total, p, base = values
            assert total == int(esp[y]['importaciones_usd']) and 0 < m <= total and 0 < p <= base
            f, s = m / total, p / base
            terms[side] = (f, s)
            same(get('cuota_1_pct'), 100 * f)
            same(get('cuota_2_pct'), 100 * s)
            weights[y][code] = 100 * f * s
            same(get('peso_pp'), weights[y][code])
        if len(terms) == 2:
            assert r['estado'] == 'común'
            fa, sa = terms['a']
            fb, sb = terms['b']
            first = (fb - fa) * (sb + sa) * 50
            second = (sb - sa) * (fb + fa) * 50
            same(r['cambio_cuota_1_pp'], first)
            same(r['cambio_cuota_2_pp'], second)
            components['first'].append(first)
            components['second'].append(second)
            delta = 100 * (fb * sb - fa * sa)
        else:
            assert len(terms) == 1
            assert not r['cambio_cuota_1_pp'] and not r['cambio_cuota_2_pp']
            side, (f, s) = next(iter(terms.items()))
            assert r['estado'] == 'solo ' + side.upper()
            delta = (100 if side == 'b' else -100) * f * s
            components['only' + side.upper()].append(delta)
        same(r['aporte_al_cambio_publicado_pp'], delta)
        components['total'].append(delta)
    for y, table in weights.items():
        assert len(table) == int(esp[y]['conexiones_publicadas'])
        leader = max(table, key=table.get)
        assert esp[y]['intermedio_mayor_aporte'] == leader
        same(esp[y]['aporte_del_intermedio_pp'], table[leader], 5.1e-9)
        same(esp[y]['indicador_indirecto_pct'], fsum(table.values()), 5.1e-9)
    sums = {k: fsum(values) for k, values in components.items()}
    same(sums['total'], sums['first'] + sums['second'] + sums['onlyA'] + sums['onlyB'])
    same(sums['total'], fsum(weights[2024].values()) - fsum(weights[2023].values()))
    print('Baterías · 60 pares comunes, 7 solo A y 11 solo B · cambio en pp', round(sums['total'], 6))
    return esp, sums


if __name__ == '__main__':
    verify()

