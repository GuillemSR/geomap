import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const num = (n, d = 0) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' })
const idx = (i) => String(i + 1).padStart(2, '0')
const category = (i) =>
  i < 5
    ? 'Economía española'
    : i < 9
      ? 'Población y territorio'
      : i < 14
        ? 'Energía y comercio'
        : 'Documentar hallazgos'
const asData = async (mime, path) =>
  'data:' + mime + ';base64,' + (await readFile(path)).toString('base64')

async function face(bundle, fonts) {
  const assets = resolve(bundle, 'assets')
  const files = await readdir(assets)
  let result = ''
  for (const [family, prefix] of fonts) {
    const hits = files.filter((n) => n.startsWith(prefix + '-') && n.endsWith('.woff2'))
    assert.equal(hits.length, 1)
    result += `@font-face{font-family:"${family}";font-weight:100 900;font-display:swap;src:url("${await asData('font/woff2', resolve(assets, hits[0]))}") format("woff2")}`
  }
  return result
}

// Recalculate the opening chart from the published levels, using complete quarters only.
function wages(money, prices) {
  const values = (table) => new Map(table.periods.map((p, i) => [p, table.values.ESP[i]]))
  const euros = values(money),
    ipc = values(prices)
  const rows = []
  for (const [period, nominal] of euros) {
    if (period < '2019-Q4' || period > '2025-Q4') continue
    const year = period.slice(0, 4)
    const month = Number(period.at(-1)) * 3
    const part = [month - 2, month - 1, month].map((n) =>
      ipc.get(year + '-' + String(n).padStart(2, '0')),
    )
    assert(part.length === 3 && part.every((n) => n > 0) && nominal > 0)
    const price = part.reduce((a, b) => a + b) / 3
    rows.push({ period, nominal, price, real: (100 * nominal) / price })
  }
  assert.equal(rows.length, 25)
  const first = rows[0],
    last = rows.at(-1)
  assert.equal(num(last.real - first.real, 2), '0,77')
  const lines = [
    ['nominal', 'Coste nominal', '#a6c8ff'],
    ['price', 'IPC general', '#ffc681'],
    ['real', 'Poder de compra', '#86ead2'],
  ]
  const index = (row, key) => (100 * row[key]) / first[key]
  const x = (i) => 36 + (i * 462) / (rows.length - 1)
  const y = (v) => 16 + (125 - v) * 3.95
  const chart = lines
    .map(([k, label, stroke], j) => {
      const dots = rows.map((r, i) => `${x(i).toFixed(2)},${y(index(r, k)).toFixed(2)}`).join(' ')
      const cy = y(index(last, k))
      return `<g stroke="${stroke}" stroke-width="${j === 2 ? 3 : 2.2}"><polyline points="${dots}" fill="none" stroke-linejoin="round" ${j === 1 ? 'stroke-dasharray="6 4"' : ''}/><circle cx="498" cy="${cy}" r="3.3" fill="${stroke}"><title>${label} · ${num(index(last, k), 2)}</title></circle></g>`
    })
    .join('')
  const labels = [90, 100, 110, 120]
    .map(
      (v) =>
        `<path d="M36 ${y(v)}H508" stroke="#adf1de" stroke-opacity="${v === 100 ? 0.4 : 0.18}"/><text x="0" y="${y(v) + 4}">${v}</text>`,
    )
    .join('')
  const years = rows
    .map((r, i) =>
      i % 4 ? '' : `<text x="${x(i)}" y="184" text-anchor="middle">${r.period.slice(0, 4)}</text>`,
    )
    .join('')
  const stats = lines
    .map(
      ([key, label, ink]) =>
        `<div><span>${label}</span><b style="color:${ink}">+${num(index(last, key) - 100, 2)} %</b></div>`,
    )
    .join('')
  return `<div class="teaser"><div class="lead">
  <p class="eyebrow">España &nbsp; / &nbsp; 4T 2019 – 4T 2025</p>
  <h2>¿Qué compra el salario de hoy?</h2>
  <p>El coste salarial medio por trabajador subió <strong>${num(last.nominal - first.nominal, 2)} € al mes</strong>. Al descontar la subida de los precios, la diferencia se reduce a <strong>${num(last.real - first.real, 2)} € de 2025</strong>.</p>
  <a href="#salario">Reproducir el cálculo <span aria-hidden="true">→</span></a>
  </div><div class="plot">
  <div class="stats">${stats}</div>
  <svg viewBox="0 0 518 198" role="img" aria-label="El coste salarial y los precios subieron casi un 22 %. El poder de compra acabó cerca del nivel inicial."><g class="axis">${labels}${years}</g>${chart}</svg>
  <p>Base 100 en el 4T de 2019 &nbsp;·&nbsp; INE, ETCL67 e IPC290751</p>
  </div></div>`
}
const route = (key, i, label) => `<a href="#${key}"><span>${i}</span>${esc(label)}</a>`
const colorNav = (key) =>
  `body:has(#${key}:target) nav a[href="#${key}"]{background:var(--mint);color:var(--deep);font-weight:650}`

export async function compose({ examples, pages, revision, bundle, fragment }) {
  const meta = JSON.parse(await readFile(resolve(bundle, 'editions/current.json'), 'utf8'))
  assert.equal(meta.revision, revision)
  const table = async (key) => {
    const packet = await readFile(resolve(bundle, 'editions', revision, key + '.bin'))
    assert.equal(createHash('sha256').update(packet).digest('hex'), meta.files[key])
    return JSON.parse(gunzipSync(packet))
  }
  const [catalog, latest, money, ipc, hs22] = await Promise.all(
    ['ob-catalog', 'ob-latest-country', 'ob-s-es-earnings', 'ob-s-es-price-index', 'ob-hs22'].map(table),
  )
  const root = import.meta.dirname
  const fonts = await face(bundle, [
    ['Inter', 'inter-latin-wght-normal'],
    ['Source Serif 4', 'source-serif-4-latin-wght-normal'],
    ['Plex', 'ibm-plex-mono-latin-500-normal'],
  ])
  const css = await readFile(resolve(root, 'guia.css'), 'utf8')
  const version = esc(revision)
  const mark = await asData('image/webp', resolve(bundle, 'marca.webp'))
  const groups = pages
    .map(
      (p, i) =>
        (i === 0 || category(i) !== category(i - 1) ? '<p>' + category(i) + '</p>' : '') +
        route(p.key, idx(i), p.name),
    )
    .join('')
  const chapters = []
  for (const [i, p] of pages.entries()) {
    const n = idx(i)
    const shot = await asData('image/jpeg', fragment(p.key))
    const preview = `<svg role="img" aria-label="GeoMap · ${esc(p.name)}" viewBox="0 0 1440 900"><use href="#vista-${n}"/></svg>`
    const ref = examples[p.kit]
    const destination = pages[i + 1]?.key ?? 'ejemplos'
    chapters.push(`<article id="${p.key}">
      <div class="chapter"><span>${n}</span> ${category(i)} <i></i> ${esc(p.name)}</div>
      <h2>${esc(p.title)}</h2>
      <div class="spread">
        <figure>
          <svg width="0" height="0" aria-hidden="true" class="defs"><defs><image id="vista-${n}" href="${shot}" width="1440" height="900"/></defs></svg>
          <button type="button" class="thumb" popovertarget="zoom-${n}" aria-label="Ampliar captura de ${esc(p.name)}">${preview}</button>
          <figcaption>GeoMap 6.0 &nbsp; / &nbsp; ${esc(p.name)}<span>Ampliar captura &nbsp; ⤢</span></figcaption>
          <div class="zoom" id="zoom-${n}" popover>
            <button type="button" popovertarget="zoom-${n}" popovertargetaction="hide" aria-label="Cerrar ampliación">${preview}<strong>Cerrar &nbsp; ×</strong></button>
          </div>
        </figure>
        <div class="notes">
          <h3>En la aplicación</h3><p>${esc(p.step)}</p>
          <div class="reading"><h3>Cómo leerlo</h3><p>${esc(p.read)}</p></div>
          ${ref ? `<a class="example" href="#caso-${ref.name}">Caso · ${esc(ref.label)} <b aria-hidden="true">↗</b></a>` : ''}
        </div>
      </div>
      <footer><a href="#inicio">↑ &nbsp; Índice</a><a href="#${destination}">${esc(pages[i + 1]?.name ?? 'Descargas')} &nbsp; →</a></footer>
    </article>`)
  }
  const kits = Object.values(examples)
    .map((ex, i) => {
      const data = encodeURIComponent(JSON.stringify(ex.source))
      return `<li id="caso-${ex.name}"><span>${idx(i)}</span><div><h3>${esc(ex.title)}</h3><p>${esc(ex.detail)} · ${ex.n} vistas</p></div>
      <a download="GeoMap-${ex.name}.json" href="data:application/json;charset=utf-8,${data}" aria-label="Descargar ${esc(ex.label)} en JSON">JSON &nbsp; ↓</a></li>`
    })
    .join('')
  const titles = ['inicio', ...pages.map((p) => p.key), 'ejemplos', 'fuentes']
  const total = Object.values(examples).reduce((a, b) => a + b.n, 0)
  const count = Object.keys(latest.ESP).length
  const byTopic = Object.entries(catalog.topics)
    .map(([k, label]) => {
      const list = catalog.indicators.filter((m) => m.topic === k)
      return `<tr><th scope="row">${esc(label)}</th><td>${list.length}</td><td>${list.filter((m) => latest.ESP[m.id]).length}</td>${['A', 'Q', 'M'].map((f) => '<td>' + list.filter((m) => m.freq === f).length + '</td>').join('')}</tr>`
    })
    .join('')
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>GeoMap 6.0 · Guía del Observatorio</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="geomap-edition" content="${version}">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>${fonts}${css}${titles.map(colorNav).join('')}
@page { @bottom-left { content: "GeoMap 6.0   /   Observatorio nacional     ·     ${version}"; font: 10px Plex,monospace; color: #48606a } @bottom-right { content: counter(page) "   /   " counter(pages); font: 10px Plex,monospace; color: #48606a } }
</style></head>
<body>
<a class="skip" href="#inicio">Saltar al contenido</a>
<nav aria-label="Índice de la guía">
<a class="brand" href="#inicio"><img width="46" alt="" src="${mark}">GeoMap <small>6.0</small></a>
<div class="links">${route('inicio', '00', 'Empezar')}${groups}<p>Material de trabajo</p>${route('ejemplos', '↓', 'Casos descargables')}${route('fuentes', '+', 'Datos y fuentes')}</div>
</nav>
<main>
<section id="inicio">
<header><span>Guía de escritorio</span><div>Edición &nbsp; ${version} &nbsp; / &nbsp; ${catalog.vintage.split('-').reverse().join('/')}</div></header>
<h1>El Observatorio nacional</h1>
<p class="intro">Investiga un país desde su economía doméstica hasta sus relaciones comerciales. Estas ${pages.length} pantallas muestran cómo elegir el dato, contrastarlo y conservar la evidencia.</p>
${wages(money, ipc)}
<div class="quantities">
  <div><b>${num(catalog.indicators.length)}</b><span>series · ${count} en España</span></div>
  <div><b>${num(catalog.totals.countries)}</b><span>países y territorios</span></div>
  <div><b>${num(catalog.totals.towns)}</b><span>municipios españoles</span></div>
  <div><b>${num(Object.keys(hs22.values).length)}</b><span>productos con comercio</span></div>
</div>
<div class="help">
<div><h3>Abrir el atlas</h3><p>Extrae la carpeta completa del ZIP y ejecuta <code>node iniciar.mjs</code> con Node.js 24. Abre la dirección local indicada en la terminal y pulsa <strong>Observatorio</strong>.</p></div>
<div><h3>Seguir la guía</h3><p class="interactive">Pulsa una captura para verla en grande y <kbd>Esc</kbd> para volver. Hay <a href="#ejemplos">siete casos descargables</a> con consultas y anotaciones. Los datos se leen desde la edición local.</p><p class="print-only">El índice de marcadores de este PDF lleva a cada pantalla. Para ampliar las capturas y descargar los <a href="#ejemplos">siete cuadernos</a> abre la versión HTML de la guía.</p></div>
</div>
<a class="start" href="#espana">Iniciar recorrido <span aria-hidden="true">→</span></a>
</section>
${chapters.join('')}
<section id="ejemplos">
<div class="chapter"><span>↓</span> Material de trabajo</div><h2>Siete investigaciones descargables</h2>
<p class="intro">Las ${total} vistas incluyen parámetros, fuentes de referencia y notas de lectura. <span class="print-only">Descarga el JSON desde la guía HTML o usa la carpeta Ejemplos del ZIP. </span>Abre <strong>Cuaderno → Mis vistas → Importar cuaderno</strong> y selecciona el JSON de un caso. Utiliza la edición ${version}.</p>
<ul>${kits}</ul>
<p class="hint">La aplicación incluye también los tres recorridos sobre gas en Italia y España y la cadena de suministro de baterías. Para consultar un caso sin guardarlo, elige <strong>Leer caso</strong> en el índice de investigaciones.</p>
</section>
<section id="fuentes">
<div class="chapter"><span>+</span> Catálogo</div><h2>Qué está disponible</h2>
<p class="intro">${num(catalog.totals.observations)} observaciones. Una serie cuenta para España si incluye algún dato nacional. Las frecuencias se refieren al catálogo completo.</p>
<table><thead><tr><th scope="col">Área</th><th scope="col">Series</th><th scope="col">España</th><th scope="col">Anuales</th><th scope="col">Trimestrales</th><th scope="col">Mensuales</th></tr></thead><tbody>${byTopic}</tbody></table>
<div class="help">
<div><h3>Comprobar la procedencia</h3><p>Fuente y método identifica al productor, la copia utilizada y las transformaciones. Las series internacionales del Banco Mundial, FMI o Eurostat tienen calendarios propios. Revisa cada corte antes de interpretar una diferencia.</p></div>
<div><h3>Conservar el resultado</h3><p>Usa Citar, CSV o SVG para incluir los datos en tu trabajo. Esta edición está preparada para investigación local no comercial. Consulta los créditos y las condiciones de cada proveedor antes de redistribuir contenido.</p></div>
</div>
<details><summary>Créditos tipográficos</summary><pre>${esc(await readFile(resolve(bundle, 'fonts.txt'), 'utf8'))}</pre></details>
<footer><span>GeoMap · ${version}</span><a href="#inicio">Volver al inicio ↑</a></footer>
</section>
</main></body></html>`
}
