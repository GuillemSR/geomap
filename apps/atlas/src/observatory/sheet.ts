import { archive, initial, newViewId } from '../lib/scene'
import { release } from '../lib/release'
import type { EditionView } from './reader'
import { monitorCSV, monitorEvidence, presets, type TrackingRow } from './tracking'
import { csv, save } from './download'
import { freqLabels, originalCode, type Cell } from './model'
import {
  annualPeriod,
  axisLabel,
  details,
  formatDelta,
  hasBreak,
  lookup,
  nameOf,
  quantity,
  reason,
  stamp,
} from './analysis'
import { coordinates, niceAxis, palette, timeTicks } from './geometry'
import css from './sheet.css?inline'

const esc = (x: string) =>
  x
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const num = (n: number) => String(n + 1).padStart(2, '0')
function link(text: string, href: string) {
  try {
    const url = new URL(href)
    if (url.protocol === 'https:' && !url.username && !url.password)
      return `<a rel="noreferrer" href="${esc(url.href)}">${esc(text)}</a>`
  } catch {
    /* Printed source names are still useful even without a valid URL. */
  }
  return esc(text)
}
function button(mime: string, name: string, label: string, content: string) {
  return `<a href="data:${mime};charset=utf-8,${encodeURIComponent(content)}" download="${esc(name)}">${esc(label)} ↓</a>`
}
const entry = (value: Cell, r: TrackingRow, compact = false) =>
  esc(quantity(value, r.m.digits, r.m.unit, compact))
const spread = (r: TrackingRow) =>
  r.gap === null ? '—' : esc(quantity(r.gap, r.m.digits, r.gapUnit, true, true))

export function seriesWindow(row: TrackingRow, area: string, reference: string) {
  const end = row.t.periods.indexOf(row.own.period)
  if (end < 0 || !row.window.length) return { periods: [], lines: [] }
  const start = end + 1 - row.window.length
  const periods = row.t.periods.slice(start, end + 1)
  const lines = [area, reference].filter(Boolean).map((id) => ({
    id,
    values: periods.map((_, i) => lookup(row.t, id, i + start)),
    breaks: periods.map((p) => hasBreak(row.t, row.m, id, p)),
    flags: periods.map((p) => row.t.flags?.[id]?.[p] ?? ''),
  }))
  return { periods, lines }
}
type Window = ReturnType<typeof seriesWindow>

function chart(r: TrackingRow, data: Window, small = false) {
  const { periods, lines } = data
  const n = periods.length
  const comparable = r.gap !== null
  const plots = small || !comparable ? lines.slice(0, 1) : lines
  const axis = niceAxis(
    plots.flatMap((l) => l.values),
    false,
    3,
  )
  if (!axis || !n)
    return small ? '—' : '<p class="missing">Sin observaciones en el intervalo seleccionado.</p>'
  const w = small ? 125 : 534,
    h = small ? 28 : 186
  const labels = axis.ticks.map((v) => axisLabel(v, axis.step, r.m.unit))
  const left = small ? 4 : Math.max(33, Math.max(...labels.map((s) => s.length)) * 9.5 + 9)
  const right = w - (small ? 4 : 26),
    top = small ? 4 : 11,
    bottom = h - (small ? 4 : 25)
  const x = (i: number) => (n === 1 ? (left + right) / 2 : left + (i * (right - left)) / (n - 1))
  const y = (v: number) => bottom - ((v - axis.low) / (axis.high - axis.low)) * (bottom - top)
  const grid = small
    ? ''
    : axis.ticks
        .map(
          (v, i) =>
            `<path d="M${left} ${y(v)}H${right}" stroke="${v === 0 ? '#99afab' : '#dce4e1'}"/><text x="${left - 7}" y="${y(v) + 4}" text-anchor="end">${esc(labels[i])}</text>`,
        )
        .join('') +
      timeTicks(n, r.m.freq === 'A' ? 5 : 4)
        .map(
          (i) =>
            `<text x="${x(i)}" y="${h - 3}" text-anchor="${n < 2 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${esc(stamp(periods[i]))}</text>`,
        )
        .join('')
  const paths = plots
    .map((line, j) => {
      const { path, isolated } = coordinates(line.values, x, y, (i) => line.breaks[i])
      const points = [...new Set([...isolated, n - 1])].flatMap((i) =>
        line.values[i] === null
          ? []
          : [
              `<circle cx="${x(i)}" cy="${y(line.values[i])}" r="${small ? 2.3 : 3.2}" fill="${palette[j]}"/>`,
            ],
      )
      return `<g><path d="${path}" fill="none" stroke="${palette[j]}" stroke-width="${small ? 1.7 : 2.2}" stroke-linejoin="round" ${j ? 'stroke-dasharray="6 3"' : ''}/>${points.join('')}</g>`
    })
    .reverse()
    .join('')
  const headline = esc(
    r.m.title + ' · ' + stamp(periods[0]) + ' – ' + stamp(periods[n - 1]) + ' · ' + r.m.unit,
  )
  return `<svg viewBox="0 0 ${w} ${h}" ${small ? 'aria-hidden="true"' : 'role="img" aria-label="' + headline + '"'}>${grid}${paths}</svg>`
}

function history(view: EditionView, r: TrackingRow, data: Window) {
  const { d } = view
  const { lines, periods } = data
  if (!periods.length) return ''
  const head = lines.map((l) => `<th scope="col">${esc(nameOf(d, l.id))}</th>`).join('')
  const cells = periods.map((p, i) => {
    const data = lines
      .map(
        (l) => `<td>${entry(l.values[i], r)}<small>${esc(details(d.catalog, l.flags[i]))}</small></td>`,
      )
      .join('')
    return `<tr><th scope="row">${esc(stamp(p))}</th>${data}</tr>`
  })
  return `<details><summary>Valores por periodo · ${periods.length}</summary>
    <table><thead><tr><th scope="col">Periodo</th>${head}</tr></thead><tbody>${cells.reverse().join('')}</tbody></table>
  </details>`
}
function row(view: EditionView, r: TrackingRow, i: number, data: Window) {
  const { d } = view
  const { peer } = view.board!
  const { m, own, latest, lag } = r
  const warn =
    own.value === null
      ? 'Sin dato al cierre'
      : latest && latest !== own.period
        ? 'Último propio · ' + stamp(latest)
        : lag
          ? 'Dato más antiguo'
          : ''
  const comparison = peer
    ? `<td class="peer">${entry(r.peer?.value ?? null, r, true)}</td><td>${spread(r)}</td>`
    : ''
  return `<tr><th scope="row"><a href="#serie-${i}"><span>${num(i)}</span>${esc(m.title)}</a>
    <small>${esc(d.catalog.sources[m.source].provider)}${warn ? ' · ' + esc(warn) : ''}</small></th>
    <td>${own.period ? esc(stamp(own.period)) : '—'}</td>
    <td class="own">${entry(own.value, r, true)}</td><td>${esc(formatDelta(own.delta, m))}</td>${comparison}
    <td class="spark">${chart(r, data, true)}</td></tr>`
}
function card(view: EditionView, r: TrackingRow, i: number, data: Window) {
  const { d, q } = view,
    { peer } = view.board!
  const { m, own } = r
  const source = d.catalog.sources[m.source]
  const warnings = [
    own.value === null ? 'Sin dato al cierre' : reason(own, m),
    details(d.catalog, own.flags),
    own.previousFlags ? 'Año anterior · ' + details(d.catalog, own.previousFlags) : '',
    r.lag ? 'Han pasado al menos dos periodos desde el último dato propio.' : '',
    r.latest && own.period !== r.latest
      ? 'El último dato propio corresponde a ' + stamp(r.latest) + '.'
      : '',
    peer && r.peer?.flags ? nameOf(d, peer) + ' · ' + details(d.catalog, r.peer.flags) : '',
    peer && r.explanation && own.value !== null ? r.explanation : '',
    data.lines.some((l) => l.breaks.some(Boolean)) ? 'El gráfico separa los cambios de definición.' : '',
  ]
    .filter(Boolean)
    .map(esc)
  const compare = peer
    ? `<div><dt>${esc(nameOf(d, peer))}</dt><dd class="peer">${entry(r.peer?.value ?? null, r)}</dd></div><div><dt>Diferencia</dt><dd>${spread(r)}</dd></div>`
    : ''
  const n = r.window.filter((v) => v !== null).length
  const coverage = n ? `<p class="coverage">${n} de ${r.window.length} periodos con dato propio</p>` : ''
  const base = own.period ? 'Hace un año · ' + stamp(annualPeriod(own.period)) : 'Hace un año'
  const codes = [...new Set([q.area, peer].filter(Boolean).map((a) => originalCode(m, a)))]
  const inputs = (m.inputs?.length ? m.inputs : source.inputs)
    .map((key) => [key, d.catalog.pins[key]] as const)
    .filter(([, p]) => p)
  const files = inputs
    .map(([name, p]) => `<li>${link(name, p.url)} <code>${esc(p.sha256)}</code></li>`)
    .join('')
  const legend =
    peer && r.gap !== null ? `<span class="peer">– – &nbsp; ${esc(nameOf(d, peer))}</span>` : ''
  return `<article id="serie-${i}">
    <header><span>${num(i)} &nbsp; / &nbsp; ${esc(d.catalog.topics[m.topic])}</span><span>${freqLabels[m.freq]}${own.period ? ' · ' + esc(stamp(own.period)) : ''}</span></header>
    <h2>${esc(m.title)}</h2>
    <dl><div><dt>${esc(nameOf(d, q.area))}</dt><dd class="own">${entry(own.value, r)}</dd></div>
      <div><dt>${esc(base)}</dt><dd>${entry(own.previous, r)}</dd></div>
      <div><dt>Δ anual</dt><dd>${esc(formatDelta(own.delta, m))}</dd></div>${compare}</dl>
    <div class="detail">
      <figure><figcaption><span class="own">━ &nbsp; ${esc(nameOf(d, q.area))}</span>${legend}<span>${esc(m.unit)}</span></figcaption>${chart(r, data)}${coverage}</figure>
      <div class="meaning">
        <p>${esc(m.note)}</p>
        ${warnings.length ? `<p class="alert">${warnings.join(' · ')}</p>` : ''}
        <p class="source">${link(source.provider, m.url || source.url)} · ${esc(source.title)} · ${esc(source.edition)}</p>
        <p class="key">${esc(codes.join(' · '))}</p>
      </div>
    </div>
    <div class="tools">${history(view, r, data)}
     <details><summary>Fuente y atribución</summary><p>${esc(source.credit)}</p>${files ? '<ul>' + files + '</ul>' : ''}</details>
     <a class="top" href="#panel">Volver ↑</a>
    </div>
  </article>`
}

export function sheet(view: EditionView, revision: string) {
  const { d, q, board } = view
  if (!board || !board.rows.length || q.section !== 'monitor')
    throw new Error('Elige al menos una serie.')
  const { peer, cut, rows } = board
  const area = nameOf(d, q.area)
  const reference = peer && nameOf(d, peer)
  const title = area + (peer ? ' y ' + reference : '')
  const file = 'GeoMap-Panel-' + q.area + (peer ? '-' + peer : '') + '-' + cut + '-' + revision
  const report = monitorEvidence(view, (source) => source.title)
  const query = archive([
    {
      title: ('Panel · ' + title + ' · ' + stamp(cut)).slice(0, 96),
      revision,
      date: new Date().toISOString(),
      id: newViewId(),
      scene: { ...initial, mode: 'observatory', watch: q },
      note: '',
      caveat: '',
    },
  ])
  const csvLink = button('text/csv', file + '.csv', 'Tabla CSV', csv(monitorCSV(view, revision)))
  const jsonLink = button('application/json', file + '.json', 'Consulta JSON', JSON.stringify(query))
  const valid = rows.filter((r) => r.own.value !== null).length
  const compared = rows.filter((r) => r.gap !== null).length
  const shifts = rows.filter((r) => r.own.delta !== null).length
  const providers = new Set(rows.map((r) => d.catalog.sources[r.m.source].provider)).size
  const windows = rows.map((r) => seriesWindow(r, q.area, peer))
  const summary = rows.map((r, i) => row(view, r, i, windows[i])).join('')
  const pages = rows.map((r, i) => card(view, r, i, windows[i])).join('')
  const comp = peer ? `<th scope="col">${esc(reference)}</th><th scope="col">Diferencia</th>` : ''
  const notes = [
    ...report.caveats,
    'Δ anual mide el cambio frente al mismo periodo del año anterior. La abreviatura pp indica puntos porcentuales. Cada gráfico tiene su propia escala y cubre hasta cinco años. Los huecos y las rupturas interrumpen la línea.',
  ].map(esc)
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
  <title>${esc(title)} · ${esc(stamp(cut))} · GeoMap</title>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>${css}</style></head>
  <body><main><section id="panel" aria-labelledby="name">
    <header class="mast"><strong>GeoMap</strong><span>Observatorio nacional</span>
      <nav aria-label="Descargas">${csvLink}${jsonLink}</nav>
      <span class="print">Edición &nbsp; ${esc(revision)}</span></header>
    <div class="lead">
      <div><p>${esc(presets[q.board.preset])}</p><h1 id="name">${esc(area)}${peer ? ' <span>y ' + esc(reference) + '</span>' : ''}</h1></div>
      <div class="cut">Cierre de periodo<b>${esc(stamp(cut))}</b></div>
    </div>
    <div class="band"><div><b>${valid} / ${rows.length}</b>con dato</div>
      <div><b>${shifts}</b>con variación anual</div><div><b>${peer ? compared : providers}</b>${peer ? 'comparables' : 'fuentes'}</div>
    </div>
    <table class="main${peer ? ' paired' : ''}"><thead><tr><th scope="col">Indicador · fuente</th><th scope="col">Periodo</th>
    <th scope="col">${esc(area)}</th><th scope="col">Δ anual</th>${comp}<th scope="col">Hasta 5 años</th></tr></thead><tbody>${summary}</tbody></table>
    <p class="notes">${notes.join(' ')}</p>
    <p class="help">Pulsa un indicador para consultar su gráfico y sus fuentes. Usa Ctrl P o ⌘ P para imprimir. En GeoMap, abre Mis vistas e importa la consulta JSON para recuperar el panel.</p>
    <footer>GeoMap ${esc(release.version)} &nbsp; · &nbsp; ${esc(revision)} &nbsp; / &nbsp; Método ${esc(release.method)} &nbsp; / &nbsp; Archivo ${esc(d.catalog.vintage)}</footer>
  </section>
  ${pages}
  <footer class="end">Investigación local no comercial · Consulta las condiciones de cada proveedor antes de redistribuir contenido.</footer>
  </main></body></html>`
  return { name: file + '.html', html }
}

export function savePanel(view: EditionView, revision: string) {
  const { name, html } = sheet(view, revision)
  save(html, 'text/html', name)
}
