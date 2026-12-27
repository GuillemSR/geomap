"""Calendario por punto, sentido y mes. Solo lee las tablas de la edición 4.

Las dos copias de ENTSOG comparten origen. La prueba de solape sirve para
comprobar la transcripción y las unidades. No aporta otra medición independiente.
"""

from calendar import monthrange
from collections import Counter
import csv
from decimal import Decimal
import gzip
import hashlib
import io
import json

from cobertura import ARCHIVE, BASE, COUNTRIES, REVISION


def data(key):
    source = (ARCHIVE / f'{key}.bin').read_bytes()
    manifest = json.loads((ARCHIVE / 'manifest.json').read_bytes())
    if hashlib.sha256(source).hexdigest() != manifest['files'][key]:
        raise ValueError(f'La tabla {key} no corresponde a la edición {REVISION}')
    return json.loads(gzip.decompress(source), parse_float=Decimal)['points']


def dates(days):
    return '|'.join(f'{d:02}' for d in days)


def rows():
    ref = data('entries')
    for key, point in sorted(data('corridors').items(), key=lambda p: (p[1]['country'],p[1]['name'])):
        for field, side in [('entry','Entrada'),('exit','Salida')]:
            for i, month in enumerate(point.get(field, [])):
                year, m = 2021 + i // 12, 1 + i % 12
                n = monthrange(year, m)[1]
                period = f'{year}-{m:02}'
                vol, count, zeros, first, last, peak, present, zero, start = month
                absent = [d for d in range(1, n+1) if not present & (1 << (d-1))]
                measured_zero = [d for d in range(1, n+1) if zero & (1 << (d-1))]
                assert n == count + len(absent) and len(measured_zero) == zeros
                assert not set(measured_zero).intersection(absent)
                assert (peak is not None) == (start is not None)
                if start is not None:
                    assert 1 <= start <= n-6 and not set(range(start,start+7)).intersection(absent)
                other_vol, other_count, difference, match = '', '', '', 'Sin solape'
                if key in ref and i < 27 and field == 'entry':
                    entry = ref[key]
                    assert point['operator'] == entry['operator'] and point['country'] == entry['country']
                    kwh, other_count, *_ = entry['months'][60+i]
                    other_vol = f'{Decimal(kwh)/1000000:.6f}'
                    if count != other_count:
                        match = 'Días distintos'
                    else:
                        delta = Decimal(vol)*1000 - Decimal(kwh)/1000
                        assert abs(delta) <= Decimal('0.5')
                        difference = f'{delta:.3f}'
                        match = 'Mes completo' if n == count else 'Mismo recuento parcial'
                yield {
                    'pais': COUNTRIES[point['country']],
                    'id_entsog': key, 'punto': point['name'], 'id_operador': point['operator'],
                    'sentido': side, 'mes': period, 'dias_del_mes': n, 'dias_medidos': count,
                    'dias_a_cero': zeros, 'dias_sin_medida': len(absent),
                    'lista_a_cero': dates(measured_zero), 'lista_sin_medida': dates(absent),
                    'gwh_medidos': f'{vol:.3f}' if count else '',
                    'max_media_7d_gwh_dia': f'{peak:.3f}' if peak is not None else '',
                    'desde_max_7d': f'{period}-{start:02}' if start is not None else '',
                    'hasta_max_7d': f'{period}-{start+6:02}' if start is not None else '',
                    'simulacion_mensual': 'Sí' if n == count and field == 'entry' else 'No',
                    'bruegel_gwh': other_vol, 'bruegel_dias': other_count,
                    'solape_entradas': match, 'diferencia_mwh': difference,
                    'edicion': REVISION,
                    'fuente': 'Source: ENTSOG TP [26-12-2026] · copias de Lorenzo Arbolino y Bruegel',
                }


def content():
    values = list(rows())
    assert len(values) == 2450
    assert len({(r['id_entsog'],r['sentido'],r['mes']) for r in values}) == len(values)
    assert sum(r['dias_medidos'] for r in values) == 65287
    assert sum(r['dias_a_cero'] for r in values) == 9604
    assert sum(r['simulacion_mensual']=='Sí' for r in values) == 1781
    assert sum(bool(r['desde_max_7d']) for r in values) == 2151
    assert Counter(r['solape_entradas'] for r in values) == {
        'Sin solape': 2234, 'Mes completo': 205, 'Mismo recuento parcial': 3, 'Días distintos': 8
    }
    out = io.StringIO(newline='')
    writer = csv.DictWriter(out, fieldnames=values[0].keys(), lineterminator='\n')
    writer.writeheader()
    writer.writerows(values)
    return out.getvalue().encode('utf-8-sig')


if __name__ == '__main__':
    dest = BASE / 'calendario.csv'
    dest.write_bytes(content())
    print(dest.name, '· 2.450 registros y 216 cruces entre los dos archivos de red')

