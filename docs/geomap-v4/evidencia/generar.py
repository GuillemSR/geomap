"""Genera la ficha visual de esta validación con Python 3.11+ y las fuentes de npm ci.

Usar con los resultados de GeoMap 4.0.0. Los textos de validación son específicos
de esta entrega. Para repetir mediciones nuevas hay que actualizar también el texto.
"""
import base64
import csv
import hashlib
import io
import json
import re
import sys
import zipfile
from decimal import Decimal
from html import escape
from pathlib import Path

BASE = Path(__file__).resolve().parent
DOCS = BASE.parent
REPO = DOCS.parents[1]
ASSETS = DOCS / 'imagenes'


def link(path, kind):
    return 'data:' + kind + ';base64,' + base64.b64encode(path.read_bytes()).decode('ascii')


def json_file(name):
    return json.loads((BASE / name).read_text(encoding='utf-8'))


def csv_rows(name):
    with (BASE / name).open(encoding='utf-8-sig', newline='') as file:
        return list(csv.DictReader(file))


def fonts():
    families = [
        ('Inter', '@fontsource-variable/inter', 'inter-latin-wght-normal', '100 900'),
        ('Source Serif 4', '@fontsource-variable/source-serif-4', 'source-serif-4-latin-wght-normal', '200 900'),
        ('IBM Plex Mono', '@fontsource/ibm-plex-mono', 'ibm-plex-mono-latin-500-normal', '500'),
    ]
    notices, faces = [], []
    for family, package, name, weight in families:
        root = REPO / 'node_modules' / package
        url = link(root / 'files' / (name + '.woff2'), 'font/woff2')
        faces.append(f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:swap;src:url({url}) format("woff2")}}')
        notices.append(family + '\n' + (root / 'LICENSE').read_text(encoding='utf-8'))
    return '\n'.join(faces), escape('\n\n'.join(notices))


def measures():
    sessions = csv_rows('sesiones.csv')
    actions = csv_rows('acciones.csv')
    entries = [
        ('mat', 'Abrir la matriz de productos', 'Cien partidas comerciales entre España y Argelia, tras recargar Comercio. El objetivo local es de 450 ms en el percentil 75.'),
        ('again', 'Reabrir la matriz', 'Segunda apertura de la misma matriz en la sesión, con las tablas ya leídas.'),
        ('cold_figures', 'Primera cifra de comercio', 'Desde el inicio de la navegación hasta que aparece el importe de la partida en pantalla.'),
        ('cold_ready', 'Primera apertura completa', 'Apertura de Relaciones en un contexto nuevo con el mapa y las tipografías listos.'),
        ('reload_ready', 'Recargar la consulta', 'Segunda carga en el mismo contexto del navegador, con la caché disponible.'),
        ('exposure', 'Abrir Dependencia', 'Desde Comercio hasta la aparición de las 40 coincidencias sobre 88 votos.'),
        ('grid', 'Consultar la red eléctrica', 'Apertura de Flujos físicos hasta que se muestra la cobertura del año completo.'),
        ('lng', 'Pasar a GNL marítimo', 'Desde los intercambios eléctricos hasta ver el volumen estimado del GNL.'),
        ('world', 'Ver el conjunto mundial de GNL', 'Desde el caso de España hasta el resumen mundial.'),
        ('entries', 'Ver entradas ibéricas históricas', 'Desde GNL mundial hasta las series de Bruegel sobre el acceso ibérico.'),
        ('capital', 'Consultar la propiedad', 'Desde las entradas históricas hasta que aparece Naturgy en la ficha de propiedad.'),
        ('back', 'Volver a Comercio', 'Último paso del recorrido. La comparación espera a que se recupere el importe bilateral.'),
        ('start_heapMiB', 'Memoria antes de abrir la matriz', 'Espacio de objetos JavaScript al iniciar el recorrido tras recargar la consulta.'),
        ('mat_heapMiB', 'Memoria con la matriz abierta', 'Medición tras ver las cien filas y solicitar la recolección de memoria.'),
        ('hide_heapMiB', 'Memoria al cerrar la matriz', 'La caché mantiene las tablas recientes para poder volver a consultarlas.'),
        ('end_heapMiB', 'Memoria al terminar el recorrido', 'Medición tras once acciones en el mismo contexto del navegador.'),
    ]
    info, options = {}, []
    for key, title, caption in entries:
        options.append(f'<option value="{key}">{escape(title)}</option>')
        record = info[key] = dict(titulo=title, lectura=caption, memoria=key.endswith('heapMiB'))
        for mode in ('desk', 'html'):
            record[mode] = {}
            for version, label in [('3af5cc1b85d1','antes'),('c1f112539296','ahora')]:
                values = {}
                table = sessions if key in sessions[0] else actions
                for row in table:
                    if row['format'] != mode or row['version'] != version:
                        continue
                    if table is actions and row['action'] != key:
                        continue
                    i = int(row['pair'])
                    if i in values:
                        raise ValueError(f'Fila duplicada en {key}, {mode} y {version}')
                    values[i] = round(float(row[key] if table is sessions else row['ms']),2)
                record[mode][label]=[values[i] for i in range(1,17)]
    return json.dumps(info,ensure_ascii=False,allow_nan=False).replace('<',r'\u003c'), ''.join(options)


def times():
    standard = json_file('atlas.json')['metrics']
    heavy = json_file('carga.json')['metrics']
    def number(ms):
        return f'{ms:,}'.replace(',','·').replace('.',',').replace('·','.') + ' ms'
    rows = []
    for group, key, label, rate, budget in [
        (standard, 'summary', 'Resumen de Sines', 'p75', 2500),
        (standard, 'searchReady', 'Primeras sugerencias', 'p75', 2500),
        (standard, 'map', 'Mapa listo', 'p75', 4000),
        (standard, 'search', 'Búsqueda', 'p95', 120),
        (standard, 'filter', 'Filtro de potencia', 'p95', 200),
        (heavy, 'search', 'Búsqueda · 100.000 centrales', 'p95', 120),
        (heavy, 'filter', 'Filtro · 100.000 centrales', 'p95', 200),
    ]:
        item = group[key]
        body = [rate, '≤ ' + number(budget), number(item[rate]), number(item['max'])]
        attr = ' class="excede"' if item[rate] > budget else ''
        rows.append(f'<tr{attr}><th scope="row">{label}</th>' + ''.join('<td>'+s+'</td>' for s in body) + '</tr>')
    return '\n'.join(rows)


def dispersion():
    from variacion import stats
    def ms(x):
        return f'{x:g} ms'.replace('.', ',')
    rows = []
    for r in stats().values():
        fields = [ms(r['limit']), ms(r['p95']), f"{r['met']} de 10", str(r['over']), ms(r['later']), ms(r['maximum'])]
        cells = ''.join(f'<td>{x}</td>' for x in fields)
        rows.append(f"<tr><th scope=\"row\">{r['label']}</th>{cells}</tr>")
    return '\n'.join(rows)


def prior_sample():
    previous = json_file('variacion.json').get('previous')
    if not previous:
        return ''
    p95 = f"{previous['metrics']['filter']['p95']:g}".replace('.', ',')
    return (f'Antes de reutilizar las posiciones calculadas, el p95 de los filtros de una muestra fue de {p95} ms. '
            'Se conserva en el campo <code>previous</code> del archivo de las réplicas y se excluye de los resultados de esta compilación. ')


def first_query():
    from primera import stats
    lines = []
    for row in stats(json_file('primera.json')):
        times = [f"{row[key]:,} ms".replace(',', '.') for key in ('before','after','maximum')]
        values = [*times, f"{row['wins']} de 12"]
        lines.append(f"<tr><th scope=\"row\">{row['label']}</th>" + ''.join('<td>'+s+'</td>' for s in values) + '</tr>')
    return '\n'.join(lines)


def early_navigation():
    from navegacion import trial
    def ms(x):
        return f'{x:.1f}'.replace('.', ',')
    return ' · '.join(
        f"{v['build']} a {v['section']} {ms(v['before'])} → {ms(v['after'])} ms"
        for v in trial()
    )


def navigation():
    from navegacion import verify
    lines = []
    for row in verify(display=False):
        times = [
            f"{row[key]:,.1f} ms".replace(',', '·').replace('.', ',').replace('·', '.')
            for key in ('old', 'new', 'median')
        ]
        counts = [f"{row['wins']} de 8", f"{row['prior']} → {row['pending']}"]
        cells = ''.join(f'<td>{value}</td>' for value in [*times, *counts])
        lines.append(f'<tr><th scope="row">{row["title"]} · {row["transition"]}</th>{cells}</tr>')
    return '\n'.join(lines)


def local_start():
    from apertura import results
    lines = []
    for row in results():
        if not row['name'].endswith('_ms'):
            continue
        times = [
            f"{row[key]:,.1f} ms".replace(',', '·').replace('.', ',').replace('·', '.')
            for key in ('old', 'new', 'delta')
        ]
        cells = ''.join(f'<td>{value}</td>' for value in [*times, f"{row['wins']} de 12"])
        lines.append(f'<tr><th scope="row">{row["state"]} · {row["label"]}</th>{cells}</tr>')
    return '\n'.join(lines)


def filters():
    from transicion import stats
    lines = []
    for group in stats(csv_rows('transicion.csv')):
        title = 'Sin pausa' if group['wait'] == 0 else 'Tras 2,4 segundos'
        timings = [f"{group[name]:.1f}".replace('.',',') + ' ms' for name in ('p95','late','max')]
        values = [str(group['count']), *timings, str(group['over'])]
        lines.append(f'<tr><th scope="row">{title}</th>' + ''.join('<td>'+s+'</td>' for s in values) + '</tr>')
    return '\n'.join(lines)


def measured_cells(row, fields):
    return ''.join(f'<td>{row[name]:.1f} ms</td>'.replace('.', ',') for name in fields)


def isolate():
    from cartografia import stats
    rows = []
    for row in stats(csv_rows('cartografia.csv')):
        title = 'Normal' if row['delivery'] == 'normal' else 'Al terminar'
        cells = measured_cells(row, ['event', 'after', 'p95', 'longest'])
        rows.append(f'<tr><th scope="row">{title}</th>{cells}<td>{row["over"]}</td></tr>')
    return '\n'.join(rows)


def engines():
    from motores import stats
    rows = []
    for row in stats(csv_rows('motores.csv')):
        title = 'WebGL' if row['engine'] == 'webgl' else 'Mapa 2D'
        medians = measured_cells(row, ['sequence', 'last'])
        cells = measured_cells(row, ['p50', 'p95', 'longest'])
        rows.append(f'<tr><th scope="row">{title}</th>{cells}<td>{row["over"]}</td>{medians}</tr>')
    return '\n'.join(rows)


def phases():
    from desglose import diagnose
    rows = []
    for row in diagnose():
        title = escape(row['title'])
        version = 'Anterior' if row['key'] == 'auditoria' else 'Actual'
        timings = measured_cells(row, ['target','frames','script','layout'])
        calls = f'{row["created"]} / {row["destroyed"]}'
        rows.append(f'<tr><th scope="row">{title} · {version}</th>{timings}<td>{calls}</td></tr>')
    return '\n'.join(rows)


def spanish_bulletin():
    months = csv_rows('boletin.csv')
    fields = ['almeria_entrada_entsog_gwh', 'almeria_saldo_enagas_gwh',
              'tarifa_salida_entsog_gwh', 'tarifa_saldo_enagas_gwh', 'tvb_disponible_gwh_mes']

    def cell(value, places):
        text = f'{value:,.{places}f}'.replace(',', '·').replace('.', ',').replace('·', '.')
        return '<td>' + text.replace('-', '−') + '</td>'

    def row(title, group, total=False):
        cells = ''.join(cell(sum(Decimal(r[k]) for r in group), 3 if 'entsog' in k else 0) for k in fields)
        attr = ' class="suma"' if total else ''
        return f'<tr{attr}><th scope="row">{escape(title)}</th>' + cells + '</tr>'

    periods = []
    for group, end in [(months[:12], '2025 · 12 meses'), (months[12:], '2026 · 7 meses')]:
        periods.extend(row(item['mes'], [item]) for item in group)
        periods.append(row(end, group, True))
    return '\n'.join(periods)


def steps():
    parts = []
    for i, (heading, title, main, method, picture, desc) in enumerate([
        ('Fiabilidad de los datos', 'Dos series, una diferencia de 37,59 puntos',
         'Italia declara que el 41,56 % de su volumen importado en 2023 procede de Argelia. Al sumar la serie mensual se obtiene un 3,96 %. La diferencia se calcula antes del redondeo.',
         'Las fichas permiten cotejar los totales y el socio declarado. De 361 pares de Eurostat comparables, 82 difieren en al menos cinco puntos. La causa de cada discrepancia requiere revisar la publicación de origen.',
         '08-contraste.webp', 'Comparar · Contraste entre la declaración anual y los doce meses.'),
        ('Diseño y navegación', 'Conservar el hilo entre vistas',
         'El país, el socio y el año se mantienen al pasar de Comparar a Relaciones cuando son compatibles. Comercio y Dependencia comparten la cámara del mapa. Cada vista recuerda su propio reparto de espacio.',
         'Los 20 cierres de diálogo devolvieron el foco al control de origen. En la consulta de votos de España, los 27 puntos quedaron libres para pulsar en su centro. Se probaron las escalas lineal y logarítmica.',
         '21-votos.webp', 'Dependencia · Las marcas desplazadas conservan su ubicación de referencia.'),
        ('Red de dependencias', 'Separar el peso comercial de la ruta física',
         'Diez conexiones observadas a través de otros socios aportan un indicador indirecto de aproximadamente el 3 % para Italia y Argelia. Cada tramo muestra su peso en las compras del importador.',
         'El valor de dos compras sucesivas no demuestra una reexportación. La medición de Mazara identifica una entrada desde la red tunecina. La propiedad del tramo submarino se documenta por separado.',
         '11-red.webp','Comercio · Intermediarios y peso de cada tramo.'),
        ('Escenarios de suministro', 'Explicar una diferencia de 8.556,18 GWh',
         'En Mazara, cambiar el ahorro, el aprovechamiento de otras entradas y la rampa reduce el saldo pendiente de 46.642,40 a 38.086,22 GWh. El reparto de los efectos se ha comprobado en los seis órdenes de aplicación.',
         'En Almería se modifica un solo supuesto. Reducir a cero el acceso a la regasificación adicional eleva el saldo pendiente en 2.367,13 GWh. El límite se aplica a todas las terminales juntas.',
         '05-aportes.webp','Cuaderno · Comparación de respuestas y efecto de cada cambio.'),
        ('Cuaderno e informes', 'Entregar una consulta que se pueda repetir',
         'El caso italiano reúne ocho vistas. El de Almería incluye nueve y el de litio y baterías, diez. Las comparaciones conservan ambos estados, la edición y las hipótesis. Una nota puede anclarse a una cifra concreta con su propia referencia.',
         'El informe HTML lleva el JSON recuperable, las figuras y las citas. Antes de compartirlo, revisa los títulos y la introducción de portada, incluso si excluyes los campos privados.',
         '24-informe.webp','Informe · Publicación navegable generada desde GeoMap.'),
    ], 1):
        content = ' open' if i == 1 else ''
        url = link(ASSETS / picture, 'image/webp')
        parts.append(f'<details{content}><summary><span>0{i}</span>{heading}</summary>'
                     f'<article><div><h3>{title}</h3><p>{main}</p><p>{method}</p></div>'
                     f'<figure><img src="{url}" alt=""><figcaption>{desc}</figcaption></figure></article></details>')
    return '\n'.join(parts)


def scenario_check():
    countries = dict(BEL='Bélgica', ESP='España', FRA='Francia', ITA='Italia', NLD='Países Bajos', PRT='Portugal')
    fields = ['meses', 'anuales', 'incompletas', 'salidas', 'perfiles', 'dias']
    totals = [0] * len(fields)
    rows = []
    def cells(fields):
        return ''.join(f'<td>{value:,}</td>'.replace(',', '.') for value in fields)
    results = json_file('escenarios.json')
    for country, label in countries.items():
        counts = [results[country][field] for field in fields]
        totals = [a + b for a, b in zip(totals, counts, strict=True)]
        rows.append(f'<tr><th scope="row">{label}</th>{cells(counts)}</tr>')
    rows.append(f'<tr class="suma"><th scope="row">Total</th>{cells(totals)}</tr>')
    return '\n'.join(rows)


def network_check():
    from aportes import verify
    esp, sums = verify()
    results = json_file('redes.json')

    def pct(raw, places):
        return f'{Decimal(raw):.{places}f}'.replace('.', ',') + ' %'

    def delta(key):
        return f'{sums[key]:+.3f}'.replace('.', ',').replace('-', '−')

    def count(key):
        return f'{results[key]:,}'.replace(',', '.')

    leaders = {'HUN': 'Hungría', 'CZE': 'Chequia', 'DEU': 'Alemania'}
    rows = []
    for year, r in sorted(esp.items()):
        direct = pct(r['cuota_directa_en_importaciones_pct'], 2)
        indirect = pct(r['indicador_indirecto_pct'], 3)
        coverage = pct(r['cobertura_de_otros_socios_pct'], 2)
        top = leaders[r['intermedio_mayor_aporte']]
        rows.append(
            f'<tr><th scope="row">{year}</th><td>{direct}</td><td>{indirect}</td>'
            f'<td>{int(r["conexiones_publicadas"])}</td><td>{coverage}</td><td>{top}</td></tr>'
        )
    return f"""
        <div class="registro" role="region" aria-label="Compras españolas de baterías de ion de litio" tabindex="0">
          <table>
            <caption>España · Baterías de ion de litio · HS22 850760 · Cuotas por valor en dólares</caption>
            <thead>
              <tr>
                <th scope="col">Año</th><th scope="col">Cuota de China</th>
                <th scope="col">Indicador indirecto</th><th scope="col">Conexiones</th>
                <th scope="col">Cobertura de otros socios</th><th scope="col">Mayor aporte</th>
              </tr>
            </thead>
            <tbody>{''.join(rows)}</tbody>
          </table>
        </div>
        <p>En 60 conexiones comunes, el cambio de la cuota de los intermediarios en España explica {delta('first')} puntos. El cambio de la cuota de China en las compras de esos mercados explica {delta('second')} puntos. Cada efecto se calcula manteniendo la otra cuota en la media de los dos años.</p>
        <p>Siete conexiones figuran solo en 2023 ({delta('onlyA')} puntos) y once solo en 2024 ({delta('onlyB')} puntos). Pesan en la diferencia publicada, pero una ausencia no equivale a una compra nula. El cambio total es de <strong>{delta('total')} puntos</strong>. Calculamos con importes completos antes de redondear.</p>
        <p>En 2024, Alemania aporta más al indicador. Hong Kong registra el mayor aumento entre los dos años. La cobertura indica qué parte del valor comprado a otros socios tiene a su vez un total de importación conocido.</p>
        <p class="pie">CEPII · BACI V202601 · HS22 vía Supply Chain Nexus. En la sección de descargas, «Comercio» recoge 30 consultas y «Baterías» detalla 78 conexiones. Contrastamos en Python {count('consultas')} consultas de {count('productos')} productos y {count('redes_comparadas')} comparaciones de redes con los cálculos de GeoMap.</p>
    """


def test_count():
    evidence = (DOCS / 'VERIFICACION.md').read_text(encoding='utf-8')
    counts = re.findall(r'\| Playwright \| (\d+) pruebas en el ZIP extraído y las mismas (\d+) sobre la compilación limpia\.', evidence)
    if len(counts) != 1 or counts[0][0] != counts[0][1]:
        raise ValueError('Revisa el número de pruebas de navegador en VERIFICACION.md.')
    return counts[0][0]


def proof():
    from entrega import inventory
    data = inventory()
    app, portable = data['actual'][:2]
    def mb(item):
        return f"{item['bytes'] / 1e6:.1f}".replace('.', ',')
    rows = []
    for key, label in [('actual', 'Actual'), ('provisional', 'Provisional')]:
        for row in data[key]:
            size = f"{row['bytes']:,}".replace(',', '.')
            rows.append(
                f'<li data-type="{key}" data-size="{row["bytes"]}"><div>'
                f'<b>{escape(row["nombre"])}</b><span>{label} · {size} bytes</span></div>'
                f'<code>{row["sha256"]}</code></li>'
            )
    return {
        'FICHEROS': '\n'.join(rows), 'ZIP': mb(app), 'HTML': mb(portable),
        'AHORRO': f"{(61609554 - app['bytes']) / (1024 ** 2):.2f}".replace('.', ',')
    }


def bundle(copies):
    """Una sola descarga local, con un orden estable y nombres de archivo sin rutas."""
    payload = {}
    catalog = []
    for path, label in copies:
        assert path.name not in payload and re.fullmatch(r'[a-z0-9-]+\.(?:json|csv)', path.name), path
        payload[path.name] = path.read_bytes()
        catalog.append(f'{path.name:<24}  {label}')
    assert len(payload) == 38
    deliveries = json_file('entrega.json')
    readme = [
        f"GeoMap {deliveries['version']} · Resultados del 27 de diciembre de 2026",
        f"Edición {deliveries['edicion']} · Comparación con 3af5cc1b85d1",
        "",
        "Cómo leer estos archivos",
        "",
        "Cada línea del índice identifica una descarga del informe de verificación.",
        "Los CSV usan coma entre campos y punto decimal. Los JSON conservan la estructura original.",
        "Las series son locales. Las velocidades dependen del equipo, el formato y la prueba.",
        "Consulta el método y los límites en docs/geomap-v4/VERIFICACION.md del código fuente.",
        "",
        "En los balances, cada fila representa un día simulado. Para obtener el saldo del período,",
        "suma sin_cubrir_gwh. Las existencias son niveles al cierre y no se suman entre días.",
        "Los escenarios modelan hipótesis. No acreditan derechos de acceso a infraestructuras.",
        "En el calendario, un día sin medida se distingue de un día con caudal cero.",
        "En la red comercial, el peso indirecto no determina el origen físico de la mercancía.",
        "",
        "El archivo entrega.json contiene las huellas de la aplicación y sus ejemplos.",
        "Para verificar los archivos de esta carpeta usa SHA256SUMS con sha256sum --check SHA256SUMS.",
        "La verificación local comprueba coincidencias. No acredita la identidad del editor.",
        "",
        "Créditos y condiciones de uso",
        "",
        "Source: ENTSOG TP [26-12-2026]. Archivo intermedio de Lorenzo Arbolino.",
        "Consulta fuentes.csv y data-pipeline/README.md antes de reutilizar las series.",
        "Cada proveedor conserva sus condiciones. Esta entrega es para investigación local.",
        "",
        "Índice de las 38 descargas",
        "",
        *catalog,
    ]
    payload['LEEME.txt'] = ('\n'.join(readme) + '\n').encode('utf-8')
    payload['SHA256SUMS'] = ''.join(
        hashlib.sha256(body).hexdigest() + '  ' + name + '\n' for name, body in payload.items()
    ).encode('ascii')
    compressed = io.BytesIO()
    with zipfile.ZipFile(compressed, 'w') as archive:
        for name, body in payload.items():
            entry = zipfile.ZipInfo(name, (2026, 12, 27, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, body, compress_type=zipfile.ZIP_DEFLATED, compresslevel=7)
    with zipfile.ZipFile(compressed) as archive:
        assert archive.testzip() is None
        assert archive.namelist() == list(payload)
        for name, body in payload.items():
            assert archive.read(name) == body
    return compressed.getvalue()


def downloads():
    copies = [
        (BASE / 'entrega.json', 'Archivos de la entrega · tamaños y SHA-256'),
        (BASE / 'historico.json', 'Huellas de las siete ediciones conservadas'),
        (BASE / 'recorrido.json', 'Recorrido · referencias de 34 capturas'),
        (BASE / 'apertura.csv', 'Atlas · 12 parejas, arranque y recarga del ZIP'),
        (BASE / 'cobertura.csv', '30 puntos · cobertura de 2021 a 2026'),
        (BASE / 'calendario.csv', '2.450 meses y 216 cruces de archivo'),
        (BASE / 'fuentes.csv', 'Archivos de origen y créditos'),
        (BASE / 'redes.csv', 'Comercio · 30 consultas y sus bases por valor'),
        (BASE / 'aportes.csv', 'Baterías · 78 conexiones en dos años'),
        (BASE / 'redes-perfiles.json', 'Doce selecciones de mercados y socios'),
        (BASE / 'redes.json', 'Comprobación de 8.784 consultas comerciales'),
        (BASE / 'perfiles.json', 'Seis perfiles de interrupción de suministro'),
        (BASE / 'escenarios.json', '11.406 simulaciones · control por país'),
        (BASE / 'boletin.csv', 'España · saldos, entradas y salidas'),
        (BASE / 'contraste.csv', 'Eurostat · 361 comparaciones de gas'),
        (BASE / 'arranque.csv', 'Ensayo previo · carga anticipada'),
        (BASE / 'primera.json', 'Primera búsqueda en 24 sesiones'),
        (BASE / 'navegacion.json', 'Navegación con teclado y ratón · 32 sesiones'),
        (BASE / 'preparacion.csv', 'Dos prototipos · 64 cambios de sección'),
        (BASE / 'transicion.csv', '384 cambios de potencia en el Atlas'),
        (BASE / 'cartografia.csv', 'Actividad con y sin entregas del mapa'),
        (BASE / 'motores.csv', 'WebGL y mapa 2D · 384 cambios de potencia'),
        (BASE / 'desglose.json', 'Relaciones · 48 cambios de vista'),
        (BASE / 'pantallas.json', 'Pantallas y tamaños revisados'),
        (BASE / 'sesiones.csv', '64 aperturas y recargas'),
        (BASE / 'acciones.csv', '704 acciones de navegador'),
        (BASE / 'investigacion.json', 'Tiempos de la investigación'),
        (BASE / 'movimiento.json', 'Movimiento y memoria · WebGL'),
        (BASE / 'movimiento-2d.json', 'Movimiento y memoria · mapa 2D'),
        (BASE / 'variacion.json', 'Diez réplicas con 100.000 centrales'),
        (BASE / 'atlas.json', 'Arranque, búsqueda y filtros'),
        (BASE / 'carga.json', 'Ensayo con 100.000 centrales'),
        (BASE / 'continuidad.json', 'Memoria en doce recorridos'),
        (BASE / 'acceso.json', 'Foco y gráfico de votaciones'),
    ]
    for city, label in [('mazara','Mazara'),('almeria','Almería')]:
        for scenario in ['a','b']:
            copies.append((DOCS / 'balances' / f'{city}-{scenario}.csv', f'{label} · balance {scenario.upper()}'))
    links = []
    for path, label in copies:
        suffix = path.suffix[1:]
        href = link(path, 'application/json' if suffix == 'json' else 'text/csv')
        size = f'{path.stat().st_size/1024:.1f}'.replace('.',',')
        links.append(
            f'<a href="{href}" download="{path.name}"><span>{escape(label)}'
            f'<code>{path.name}</code></span><small>{suffix.upper()} · {size} KiB</small></a>'
        )
    archive = bundle(copies)
    total_size = f'{len(archive)/1024:.0f}'
    data = base64.b64encode(archive).decode('ascii')
    return {
        'ARCHIVOS': '\n'.join(links),
        'PAQUETE': f'data:application/zip;base64,{data}',
        'PESO': total_size,
    }, archive


if __name__ == '__main__':
    styles, licenses = fonts()
    data, options = measures()
    from recorrido import verify
    captures = verify()
    visual = json_file('tareas.json')
    assert len(visual) == len(captures)
    for task, capture in zip(visual, captures):
        assert task['id'] == capture['id']
        task['ancho'] = capture['width']
        task['alto'] = capture['height']
        task['formato'] = 'ZIP' if capture['delivery'] == 'desk' else 'HTML'
        task['recuentos'] = {}
        for key in ('antes', 'ahora'):
            task['foto' + key] = link(BASE / 'recorrido' / (task['id'] + '-' + key + '.webp'), 'image/webp')
            task['recuentos'][key] = {
                name: capture[key][name] for name in ('texts', 'lt12', 'lt13', 'controls', 'small')
            }
    choices = ''.join(
        f'<option value="{i}">{i+1:02d} · {escape(task["tarea"])}</option>'
        for i, task in enumerate(visual)
    )
    archive_fields, archive = downloads()
    fields = {
        **proof(),
        **archive_fields,
        'INDICE': choices,
        'RECORRIDO': json.dumps(visual,ensure_ascii=False).replace('<',r'\u003c'),
        'COBERTURA': json.dumps(csv_rows('cobertura.csv'),ensure_ascii=False).replace('<',r'\u003c'),
        'CSS': styles + (BASE/'lectura.css').read_text(encoding='utf-8'),
        'MARCA': link(REPO / 'apps/atlas/public/marca.webp', 'image/webp'),
        'CORTE': link(ASSETS / '16-corte.webp','image/webp'),
        'MUESTRA': 'Abrir la matriz de productos', 'PRUEBAS': test_count(),
        'JS': (BASE/'lectura.js').read_text(encoding='utf-8'),
        'OPCIONES':options, 'DATOS':data, 'PASOS':steps(),
        'TIEMPOS':times(), 'LICENCIAS':licenses,
        'BOLETIN':spanish_bulletin(),
        'ESCENARIOS':scenario_check(),
        'REDES': network_check(),
        'PRIMERA':first_query(), 'NAVEGACION': navigation(), 'INTENCION': early_navigation(),
        'INICIAL':local_start(),
        'CAMBIOS':filters(),
        'TESSELAS':isolate(), 'ACCIONES':phases(), 'MOTORES':engines(),
        'DISPERSION': dispersion(), 'PREVIA': prior_sample(),
        'LIENZO': f"{json_file('movimiento-2d.json')['medianRedrawsPerSecond']:g}".replace('.', ','),
        'SIMBOLOS': f"{json_file('movimiento.json')['medianRedrawsPerSecond']:g}".replace('.', ','),
    }
    text = re.sub(r'@@([A-Z]+)@@', lambda m: fields[m[1]], (BASE/'lectura.html').read_text(encoding='utf-8'))
    file = Path(sys.argv[1] if len(sys.argv)>1 else 'GeoMap-verificacion.html')
    package = file.with_name('GeoMap-mediciones.zip')
    if package == file:
        raise ValueError('Especifica un archivo HTML para el informe.')
    package.write_bytes(archive)
    print(package, len(archive), 'bytes')
    file.write_text(text,encoding='utf-8')
    print(file, file.stat().st_size, 'bytes')
