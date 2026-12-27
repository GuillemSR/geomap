"""Contraste español de Enagás y ENTSOG. Se conserva el sentido de cada cifra.

El saldo publicado no sirve para imputar una entrada o una salida ausente.
La capacidad TVB está expresada en GWh para todo el mes y todo el sistema.
"""

import argparse
from calendar import monthrange
import csv
from decimal import Decimal
import gzip
import hashlib
import io
import json
from pathlib import Path

from cobertura import ARCHIVE, BASE, REVISION


def rows():
    raw = (ARCHIVE / 'corridors.bin').read_bytes()
    manifest = json.loads((ARCHIVE / 'manifest.json').read_bytes())
    if hashlib.sha256(raw).hexdigest() != manifest['files']['corridors']:
        raise ValueError(f'La tabla no corresponde a la edición {REVISION}')
    data = json.loads(gzip.decompress(raw), parse_float=Decimal)
    almeria = data['points']['ITP-00048']
    tarifa = data['points']['ITP-00082']
    assert almeria['operator'] == tarifa['operator'] == 'ES-TSO-0006'
    assert almeria['name'] == 'Almería' and 'exit' not in almeria
    assert tarifa['name'] == 'Tarifa'
    for i, bulletin in enumerate(data['regas']):
        year = 2025 + i // 12
        month = 1 + i % 12
        days = monthrange(year, month)[1]
        k = (year - 2021) * 12 + month - 1
        a, t, total, booked, available, page = bulletin
        ain, ad, *_ = almeria['entry'][k]
        tin, td, *_ = tarifa['entry'][k]
        tout, od, oz, *_ = tarifa['exit'][k]
        assert total == booked + available and total > 0
        assert (ain is None) == (ad == 0)
        assert (tin is None) == (td == 0)
        assert (tout is None) == (od == 0)
        complete = td == od == days
        yield {
            'mes': f'{year}-{month:02}', 'dias': days,
            'almeria_punto': 'ITP-00048',
            'almeria_entrada_dias': ad,
            'almeria_entrada_entsog_gwh': f'{ain:.3f}' if ad else '',
            'almeria_saldo_enagas_gwh': a,
            'tarifa_punto': 'ITP-00082',
            'tarifa_entrada_dias': td,
            'tarifa_entrada_entsog_gwh': f'{tin:.3f}' if td else '',
            'tarifa_salida_dias': od,
            'tarifa_salida_dias_a_cero': oz,
            'tarifa_salida_entsog_gwh': f'{tout:.3f}' if od else '',
            'tarifa_neto_entsog_gwh': f'{tin - tout:.3f}' if complete else '',
            'tarifa_saldo_enagas_gwh': t,
            'tvb_total_gwh_mes': total,
            'tvb_contratada_gwh_mes': booked,
            'tvb_disponible_gwh_mes': available,
            'tvb_disponible_gwh_dia': f'{Decimal(available) / days:.3f}',
            'pagina_saldos': 11,
            'pagina_tvb': page,
            'edicion': REVISION,
            'flujo': 'Source: ENTSOG TP [26-12-2026] · copia de Lorenzo Arbolino',
            'boletin': 'Boletín Estadístico del Gas · Enagás · transcripción automática de AnderCortaTH12',
            'cautela': 'Entrada y saldo miden cosas distintas. Sin ambos sentidos completos se omite el neto. Verificar el original.',
        }


def content():
    items = list(rows())
    assert len(items) == 19 and items[0]['mes'] == '2025-01' and items[-1]['mes'] == '2026-07'
    assert sum(r['dias'] for r in items) == 577
    assert all(r['almeria_entrada_dias'] == r['tarifa_salida_dias'] == r['dias'] for r in items)
    assert all(not r['tarifa_entrada_dias'] and not r['tarifa_neto_entsog_gwh'] for r in items)
    assert sum(r['tarifa_salida_dias_a_cero'] for r in items) == 16

    def annual(key):
        return sum(Decimal(r[key]) for r in items[:12])

    assert annual('almeria_entrada_entsog_gwh') == Decimal('108662.597')
    assert annual('almeria_saldo_enagas_gwh') == 107179
    assert annual('tarifa_salida_entsog_gwh') == Decimal('10328.466')
    assert annual('tarifa_saldo_enagas_gwh') == -10375
    assert annual('tvb_disponible_gwh_mes') == 490175
    assert annual('tvb_contratada_gwh_mes') == 219750
    assert annual('tvb_total_gwh_mes') == 709925
    out = io.StringIO(newline='')
    writer = csv.DictWriter(out, fieldnames=items[0].keys(), lineterminator='\n')
    writer.writeheader()
    writer.writerows(items)
    return out.getvalue().encode('utf-8-sig')


def compare(path):
    """Compara los dos acumulados y las 95 cifras mensuales con el extracto fijado."""
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != '08b7afa7459d8ffacf0747294df60edb2a4b5c034966d3b0be8ee171beafe9b4':
        raise ValueError('Usa el archivo bulletin.csv fijado en extract_corridors.py.')
    source = {}
    for item in csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))):
        metric = item['metrica_id']
        saldos = (metric == 'conexion_internacional_saldo'
                  and item['dimension'] in ('Almería', 'Tarifa')
                  and item['agregacion'] in ('mes', 'acumulado_anual'))
        cap = metric in {'tvb_capacidad_regasificacion_' + k for k in ('total', 'contratada', 'disponible')}
        if item['fuente_doc'] == 'boletin' and (saldos or (cap and item['agregacion'] == 'mes')):
            key = tuple(item[k] for k in ('periodo', 'metrica_id', 'dimension', 'agregacion'))
            assert key not in source
            source[key] = (Decimal(item['valor']), int(item['pagina']), item['unidad'])
    sums = {}
    gaps = []
    for item in rows():
        date = item['mes']
        for point, prefix in [('Almería', 'almeria'), ('Tarifa', 'tarifa')]:
            key = (date, 'conexion_internacional_saldo', point)
            current = item[prefix + '_saldo_enagas_gwh']
            assert source[key + ('mes',)] == (current, 11, 'GWh')
            year = (point, date[:4])
            sums[year] = sums.get(year, 0) + current
            total, page, unit = source[key + ('acumulado_anual',)]
            assert page == 11 and unit == 'GWh'
            if total != sums[year]:
                gaps.append((point, date, sums[year] - total))
        for kind in ('total', 'contratada', 'disponible'):
            key = (date, 'tvb_capacidad_regasificacion_' + kind, '', 'mes')
            assert source[key] == (item['tvb_' + kind + '_gwh_mes'], item['pagina_tvb'], 'GWh/mes')
    assert len(gaps) == 8 and all(delta == -1 for _, _, delta in gaps)
    print('95 celdas iguales a la transcripción fijada. De 38 acumulados, 30 iguales y ocho con diferencia.')
    for point, date, delta in gaps:
        print(point, date, '· suma de los meses menos el acumulado', f'{delta:+.0f} GWh')


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origen', type=Path, help='Copia local de bulletin.csv para comprobar los acumulados')
    args = parser.parse_args()
    if args.origen:
        compare(args.origen)
    target = BASE / 'boletin.csv'
    target.write_bytes(content())
    print(target.name, '· 19 meses de flujos y saldos, 577 días de referencia')
