// A small reading pack. Everything required for consultation stays under a single folder.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { resolve } from 'node:path'
import { unzipSync, zipSync } from 'fflate'
import { guides } from '../../../apps/atlas/src/lib/guides.ts'

const project = resolve(import.meta.dirname, '../../..')
const output = resolve(project, 'dist-desktop')
const read = (path) => readFile(resolve(output, path))
const template = (path) => readFile(resolve(import.meta.dirname, path), 'utf8')
const sum = (data) => createHash('sha256').update(data).digest('hex')
const pack = {}
const data = await read('Comparador.html')
const pattern = /<script type="application\/json" id="edition">([\s\S]*?)<\/script>/
const { revision, vintage, rows } = JSON.parse(data.toString().match(pattern)[1])
const current = await readFile(resolve(project, 'apps/atlas/public/editions/current.json'))
const known = JSON.parse(
  await readFile(resolve(project, 'data-pipeline/observatory/editions.lock.json')),
)
assert.equal(JSON.parse(current).revision, revision)
assert.equal(known[revision], sum(current))
assert.equal(revision, JSON.parse(await read('guia6/build.json')).revision)
const comprobado = JSON.parse(await read('Comparador.json'))
assert.equal(comprobado.html, sum(data))
pack['Comparador.html'] = data
pack['Comparador.pdf'] = await read('Comparador.pdf')
assert.equal(comprobado.pdf, sum(pack['Comparador.pdf']))
pack['Guia.html'] = await read('guia6/Observatorio.html')
pack['Guia.pdf'] = await read('guia6/Observatorio.pdf')
pack['Panorama.html'] = await read('guia6/Ejemplos/panorama-espana.html')
pack['Panorama.pdf'] = await read('guia6/Panorama.pdf')
pack['GeoMap-datos.xlsx'] = await read('GeoMap-datos.xlsx')
const ledger = unzipSync(pack['GeoMap-datos.xlsx'], {
  filter: (x) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(x.name),
})
assert.ok(Object.values(ledger).some((sheet) => Buffer.from(sheet).includes(revision)))
for (const file of ['INVENTARIO.md', 'series.csv', 'cobertura.csv'])
  pack['Datos/' + file] = await read('inventario/' + file)
for (const name of ['Datos/INVENTARIO.md', 'Panorama.html', 'Guia.html'])
  assert.ok(pack[name].includes(revision), name)
const index = {
  'households-case': 'vivienda',
  'income-case': 'poder-de-compra',
  'fiscal-case': 'impuestos',
  'population-case': 'edades',
  'electric-case': 'electricidad',
  'water-case': 'agua',
  'olive-case': 'aceite',
}
assert.deepEqual(Object.keys(index).sort(), Object.keys(guides).sort())
let cases = '',
  views = 0
for (const [key, name] of Object.entries(index)) {
  const base = 'guia6/Ejemplos/'
  const file = 'Casos/' + name
  const json = await read(base + name + '.json')
  const { entries, format } = JSON.parse(json)
  assert.equal(format, 'geomap/1')
  assert.ok(entries.length && entries.every((x) => x.revision === revision))
  views += entries.length
  pack[file + '.html'] = await read(base + 'informe-' + name + '.html')
  pack[file + '.json'] = json
  assert.ok(pack[file + '.html'].includes(revision))
  const title = guides[key].label
  assert.doesNotMatch(title, /[<>&"]/)
  cases += `<li><a href="${file}.html">${title}</a><a href="${file}.json" download aria-label="Consultas de ${title} en JSON">JSON ↓</a></li>`
}
assert.equal(views, 57)

// Draw directly from the same observations as the interactive card.
const growth = rows.find((x) => x.id === 'growth')
assert.equal(growth.code, 'NY.GDP.MKTP.KD.ZG')
const pair = ['ESP', 'PRT']
const ok = (i) => pair.every((k) => Number.isFinite(growth.values[k][i]))
const last = growth.periods.findLastIndex((_, i) => ok(i))
const first = last - 14
const start = Number(growth.periods[first])
const y = (v) => Math.round((10 + (10 - v) * 5.5) * 100) / 100
const x = (i) => Math.round((32 + (428 * (i - first)) / (last - first)) * 100) / 100
let chart = '',
  figures = ''
const fmt = (v) =>
  v.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
for (const tick of [-10, -5, 0, 5, 10]) {
  chart += `<text x="23" y="${y(tick) + 4}" text-anchor="end">${tick}</text><path d="M32 ${y(tick)}H460" stroke="${tick ? '#dce4e1' : '#879e9c'}"/>`
}
for (const iso of pair) {
  const color = iso === 'ESP' ? '#00695e' : '#3954b8'
  let d = ''
  for (let i = first; i <= last; i++) {
    const v = growth.values[iso][i]
    assert.ok(Number.isFinite(v) && v >= -12.5 && v <= 10)
    assert.equal(Number(growth.periods[i]), start + i - first)
    if (iso === 'ESP' && ((i - first) % 3 === 0 || i === last)) {
      chart += `<text x="${x(i)}" y="153" text-anchor="${i === first ? 'start' : i === last ? 'end' : 'middle'}">${growth.periods[i]}</text>`
    }
    d += (i === first ? 'M' : 'L') + x(i) + ' ' + y(v)
  }
  chart += `<path fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" d="${d}"/><circle fill="${color}" stroke="#fff" stroke-width="1" cx="${x(last)}" cy="${y(growth.values[iso][last])}" r="3.5"/>`
  figures += `<span>${iso === 'ESP' ? 'España' : 'Portugal'} · ${fmt(growth.values[iso][last])} %</span>`
}
const period = growth.periods[last]
const svg = `<svg role="img" aria-label="Variación anual del PIB real en España y Portugal, de ${start} a ${period}. Ambas economías decrecieron en 2020 y crecieron en 2021." viewBox="0 0 480 160">${chart}</svg>`
const styles = data.toString().match(/<style>((?:@font-face\{[^}]+\})+)/)[1]
const replace = {
  DATE: vintage.split('-').reverse().join(' · '),
  FIGURES: figures + '<small>' + period + '</small>',
  CHART: svg,
  CASES: cases,
  ICON: (await readFile(resolve(project, 'apps/atlas/public/marca.webp'))).toString('base64'),
  DISPLAY: styles + (await template('inicio.css')),
  REVISION: revision,
}
const cover = (await template('inicio.html')).replace(/@@([A-Z]+)@@/g, (_, name) => {
  assert.ok(replace[name])
  return replace[name]
})
pack['INICIO.html'] = Buffer.from(cover)
pack['LEEME.txt'] = Buffer.from(`GeoMap 6.0 · Cuaderno de consulta · ${revision}

Extrae toda la carpeta y abre INICIO.html en un navegador de ordenador.
El comparador necesita JavaScript. No hay que instalar un servidor. Si el
visor de descargas bloquea las páginas, abre la copia local ya extraída.

El corte de la edición es ${vintage}. Cada serie tiene su propio calendario.
Las cifras y gráficos conservan sus fuentes en las fichas y en los informes.
Las tipografías integradas incluyen las licencias en Comparador.html,
en «Método y fuentes». El archivo SHA256SUMS.txt permite comprobar los
archivos una vez extraídos.

En el libro de Excel, usa cálculo automático para cambiar las selecciones.
Al importar los CSV, selecciona UTF-8 y el punto y coma como separador.
En Casos, los HTML se pueden leer por separado. Los JSON se pueden guardar
en el Cuaderno del atlas completo mediante «Importar».

Esta copia funciona sin conexión para la lectura de los datos incluidos.
El atlas cartográfico, la exploración de municipios, los escenarios y el
catálogo comercial completo se entregan en el paquete de escritorio.
La consulta de proveedores externos necesita conexión.
Uso local no comercial. Revisa las condiciones y créditos de los datos.
`)
pack['SHA256SUMS.txt'] = Buffer.from(
  Object.keys(pack)
    .sort()
    .map((k) => sum(pack[k]) + '  ' + k + '\n')
    .join(''),
)
for (const [, href] of cover.matchAll(/href="([^"]+)"/g))
  assert.ok(href.startsWith('data:') || Object.hasOwn(pack, href), href.slice(0, 70))
const name = resolve(output, 'GeoMap-consulta.zip')
const root = 'GeoMap-consulta/'
const info = Object.fromEntries(
  Object.entries(pack).map(([k, v]) => [root + k, [v, { level: /\.(xlsx|pdf)$/.test(k) ? 0 : 6 }]]),
)
const bytes = zipSync(info, { mtime: new Date(vintage + 'T12:00:00') })
const verify = unzipSync(bytes)
for (const [k, v] of Object.entries(pack)) assert.equal(sum(verify[root + k]), sum(v))
const tmp = name + '.' + process.pid + '.tmp'
await writeFile(tmp, bytes)
await rename(tmp, name)
console.log(
  '✓',
  name,
  revision,
  Object.keys(info).length,
  'archivos,',
  views,
  'consultas,',
  bytes.length,
  'bytes',
)
