"""Recalcula las 361 comparaciones de gas a partir de las tablas de la edición.

No depende de la interfaz. Opcionalmente coteja el CSV de la auditoría anterior,
en miles de m³, y el de la aplicación actual, en millones de m³.
"""

import argparse
from collections import Counter
import csv
from decimal import Decimal
import gzip
import hashlib
import json
from pathlib import Path

from cobertura import ARCHIVE, BASE, REVISION


def data(key):
    source = (ARCHIVE / f'{key}.bin').read_bytes()
    manifest = json.loads((ARCHIVE / 'manifest.json').read_bytes())
    if hashlib.sha256(source).hexdigest() != manifest['files'][key]:
        raise ValueError(f'La tabla {key} no corresponde a la edición {REVISION}')
    return json.loads(gzip.decompress(source))


def volume(rows, column=0):
    cells = [r[column] for r in rows]
    if len(cells) == 12 and None not in cells:
        return sum(cells)
    return None


def calculate():
    yearly = data('gas')['series']
    monthly = data('monthly')['series']
    places = data('catalogue')['countries']
    result = {}
    for reporter in ('BEL','ESP','FRA','ITA','NLD'):
        for year in range(2019, 2025):
            annual = yearly[reporter].get(str(year), {})
            base = annual.get('TOTAL')
            if not base:
                continue
            start = (year - 2019) * 12
            interval = slice(start, start+12)
            months = monthly[reporter]
            all_rows = months['TOTAL'][interval]
            monthly_base = volume(all_rows)
            if not monthly_base:
                continue
            for partner in (annual.keys() & months.keys() & places.keys()):
                if partner == 'TOTAL' or annual[partner] is None:
                    continue
                asked = months[partner][interval]
                total = volume(asked)
                if total is None or total > monthly_base or not (total or annual[partner]):
                    continue
                a = Decimal(annual[partner]) * 100 / base
                m = Decimal(total) * 100 / monthly_base
                value = (annual[partner], base, total, monthly_base, volume(asked,1), volume(all_rows,1))
                result[reporter, partner, str(year)] = (value, (a, m, m-a), any(row[2] & 1 for row in asked+all_rows))
    assert len(result) == 361
    assert sum(abs(delta[2]) >= 5 for _,delta,_ in result.values()) == 82
    assert sum(bool(v[0]) != bool(v[2]) for v,_,_ in result.values()) == 38
    assert sum(flag for _,_,flag in result.values()) == 7
    return result


def compare(path, result, old=False):
    if old:
        keys = ('anual_miles_m3','total_anual_miles_m3','suma_12_meses_miles_m3','total_12_meses_miles_m3',
                'gnl_mensual_miles_m3','base_gnl_mensual_miles_m3')
        ratio_keys = ('cuota_anual_pct','cuota_12_meses_pct','mensual_menos_anual_pp')
    else:
        keys = ('anual','base_anual','mensual','base_mensual','GNL','base_GNL')
        ratio_keys = ('cuota_anual_pct','cuota_mensual_pct','mensual_menos_anual_pp')
    seen = set()
    with path.open('r',encoding='utf-8-sig', newline='') as f:
        for record in csv.DictReader(f):
            key = record['declarante'], record['socio'], record['año']
            assert key not in seen and key in result, key
            seen.add(key)
            values, rates, flag = result[key]
            if old:
                assert record['edicion'] == '3af5cc1b85d1'
                assert record['mensual_provisional'] == str(flag), key
            else:
                assert record['edición'] == REVISION
                assert record['provisional_mensual'] == ('sí' if flag else 'no'), key
                assert record['producto'] == 'G3000' and record['unidad'] == 'MIO_M3'
                assert record['meses_socio'] == record['meses_total'] == '12'
            for field, value in zip(keys, values, strict=True):
                cell = Decimal(record[field]) * (1 if old else 1000) if record[field] else None
                assert value == cell, (key,field,value,cell)
            for field, rate in zip(ratio_keys, rates, strict=True):
                assert abs(Decimal(record[field])-rate) <= Decimal('1e-10'), (key,field)
    assert seen == result.keys()
    print(path.name, '· 361 cruces con los mismos volúmenes, bases, cuotas, diferencias y marcas provisionales.')


def summary(result):
    print('Declarante · comparables · diferencia ≥ 5 pp · cero en una serie · provisional')
    for country in sorted(Counter(key[0] for key in result)):
        rows = [value for key,value in result.items() if key[0] == country]
        print(country, len(rows), sum(abs(q[2]) >= 5 for _,q,_ in rows),
              sum(bool(v[0]) != bool(v[2]) for v,_,_ in rows), sum(flag for _,_,flag in rows))


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Ejecuta Python sin -O para habilitar las comprobaciones.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--auditoria', type=Path, help='gas-contraste.csv de la edición anterior')
    parser.add_argument('--actual', type=Path, default=BASE / 'contraste.csv', help='CSV del diálogo Contrastar series')
    args = parser.parse_args()
    pairs = calculate()
    summary(pairs)
    if args.auditoria:
        compare(args.auditoria,pairs,True)
    compare(args.actual,pairs)

