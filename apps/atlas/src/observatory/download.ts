import { originalCode } from './model'
import type { Chart } from './analysis'
import {
  annualPeriod,
  demographic,
  details,
  metricUnit,
  reason,
  nameOf,
  peerAreas,
  point,
  stamp,
} from './analysis'
import { localStatus } from './routes'
import type { Cell, Observation, Population, Indicator } from './model'
import type { EditionView } from './reader'
import { palette } from './geometry'

export type ExportValue = string | Cell
/** Compatible with Spanish spreadsheets. Neutralise formulas in text, keep numbers numeric. */
export function csv(rows: ExportValue[][]) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((cell) => {
            if (cell === null) return ''
            if (typeof cell === 'number')
              return Number.isFinite(cell) ? String(cell).replace('.', ',') : ''
            const s = /^[\s\p{Cc}]*[+@=-]/u.test(cell) ? "'" + cell : cell
            return '"' + s.replaceAll('"', '""') + '"'
          })
          .join(';'),
      )
      .join('\r\n') +
    '\r\n'
  )
}
export function save(content: string, mime: string, name: string) {
  const href = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 30000)
}
export function exportCsv(name: string, rows: ExportValue[][]) {
  save(csv(rows), 'text/csv', 'GeoMap-' + name + '.csv')
}
export function csvRows(view: EditionView, revision: string, rows: Observation[]): ExportValue[][] {
  const { m, d } = view
  const src = d.catalog.sources[m.source]
  const files = m.inputs ?? src.inputs
  const sourceFiles = files.map((name) => name + ' ' + d.catalog.pins[name].sha256).join(' | ')
  return [
    [
      'Código territorial',
      'Territorio',
      'Serie',
      'Indicador',
      'Periodo',
      'Frecuencia',
      'Valor',
      'Unidad',
      'Periodo anterior anual',
      'Valor anterior anual',
      'Cambio anual',
      'Unidad del cambio',
      'Estado',
      'Estado anterior',
      'Motivo sin cambio',
      'Proveedor',
      'Fuente',
      'Código original',
      'Edición de la fuente',
      'Enlace',
      'Definición',
      'Productor original',
      'Atribución',
      'Archivos SHA-256',
      'GeoMap',
    ],
    ...rows.map((r) => [
      r.area,
      nameOf(d, r.area),
      m.id,
      m.title,
      r.period,
      m.freq,
      r.value,
      m.unit,
      r.period ? annualPeriod(r.period) : '',
      r.previous,
      r.delta,
      metricUnit(m),
      r.value === null ? 'Sin dato' : details(d.catalog, r.flags),
      details(d.catalog, r.previousFlags),
      reason(r, m),
      src.provider,
      src.title,
      originalCode(m, r.area),
      src.edition,
      m.url ?? src.url,
      m.note,
      m.origin ?? src.provider,
      src.credit,
      sourceFiles,
      revision,
    ]),
  ]
}
export function downloadHistory(view: EditionView, revision: string) {
  const { q, timeline, m } = view
  const rows = peerAreas(timeline, q).flatMap((a) =>
    timeline.periods.map((_, i) => point(timeline, m, a, i)),
  )
  exportCsv('historia-' + q.area + '-' + m.id + '-' + revision, csvRows(view, revision, rows))
}
export function downloadTerritory(view: EditionView, revision: string, rows: Observation[]) {
  exportCsv(
    'territorios-' + view.m.id + '-' + (rows[0]?.period ?? '') + '-' + revision,
    csvRows(view, revision, rows),
  )
}
export function downloadCatalog(view: EditionView, revision: string, selection?: Indicator[]) {
  const { d, q } = view
  const rows: ExportValue[][] = [
    [
      'ID',
      'Tema',
      'Indicador',
      'Unidad',
      'Frecuencia',
      'Primer periodo',
      'Último periodo',
      'Observaciones',
      'Países y territorios',
      'Comunidades',
      'Provincias',
      'Comarcas',
      'Municipios',
      'Selección',
      'Último periodo de la selección',
      'Último valor de la selección',
      'Proveedor',
      'Código original',
      'Definición',
      'Edición de la fuente',
      'Enlace',
      'Edición de GeoMap',
      'Cierre del nivel',
      'Nota estadística',
      'Productor original',
      'Atribución',
    ],
  ]
  for (const item of selection ?? d.catalog.indicators) {
    const src = d.catalog.sources[item.source]
    const latest = localStatus(d, item, q.area)
    rows.push([
      item.id,
      d.catalog.topics[item.topic],
      item.title,
      item.unit,
      item.freq,
      item.first,
      item.last,
      item.count,
      item.ranges.world?.[0] ?? 0,
      item.ranges.region?.[0] ?? 0,
      item.ranges.province?.[0] ?? 0,
      item.ranges.county?.[0] ?? 0,
      item.ranges.town?.[0] ?? 0,
      nameOf(d, q.area),
      latest?.period ?? '',
      latest?.value ?? null,
      src.provider,
      originalCode(item, q.area),
      item.note,
      src.edition,
      item.url ?? src.url,
      revision,
      latest?.through ?? '',
      details(d.catalog, latest?.flags),
      item.origin ?? src.provider,
      src.credit,
    ])
  }
  exportCsv((selection ? 'seleccion-' : 'catalogo-') + q.area + '-' + revision, rows)
}
export function downloadAge(view: EditionView, revision: string, pair: Population, year: string) {
  const { d, q } = view
  const pm = d.catalog.pyramids[q.ageSource]
  const src = d.catalog.sources[pm.source]
  const age = demographic(pair)
  exportCsv('piramide-' + q.area + '-' + year + '-' + revision, [
    [
      'Territorio',
      'Nombre',
      'Año',
      'Edad',
      'Hombres',
      'Mujeres',
      'Total',
      'Porcentaje hombres sobre población',
      'Porcentaje mujeres sobre población',
      'Fuente',
      'Código',
      'Edición de la fuente',
      'Método',
      'Enlace',
      'GeoMap',
    ],
    ...age.bars.map((b) => [
      q.area,
      nameOf(d, q.area),
      year,
      b.label,
      b.male,
      b.female,
      b.male + b.female,
      (100 * b.male) / age.total,
      (100 * b.female) / age.total,
      src.provider,
      pm.code,
      src.edition,
      pm.note,
      src.url,
      revision,
    ]),
  ])
}
export function saveSVG(
  svg: SVGSVGElement,
  view: EditionView,
  plot: Chart,
  revision: string,
  derived?: { title: string; indicators: Indicator[] },
) {
  const { d, q } = view
  const m = derived?.indicators[0] ?? view.m
  const caption = (k: string) => (derived ? k : nameOf(d, k))
  const src = d.catalog.sources[m.source]
  const ns = 'http://www.w3.org/2000/svg'
  const out = document.createElementNS(ns, 'svg')
  const box = svg.viewBox.baseVal
  const width = box.width + 48,
    height = box.height + 172
  const text = (x: number, y: number, content: string, size: number, color = '#15343a', bold = false) => {
    const line = document.createElementNS(ns, 'text')
    line.setAttribute('x', String(x))
    line.setAttribute('y', String(y))
    line.setAttribute('font-size', String(size))
    line.setAttribute('fill', color)
    line.setAttribute('font-family', 'Arial, sans-serif')
    if (bold) line.setAttribute('font-weight', 'bold')
    line.textContent = content
    out.append(line)
    return line
  }
  out.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
  out.setAttribute('width', String(width))
  out.setAttribute('height', String(height))
  const background = document.createElementNS(ns, 'rect')
  background.setAttribute('width', '100%')
  background.setAttribute('height', '100%')
  background.setAttribute('fill', '#ffffff')
  out.append(background)
  const subtitle =
    plot.transform === 'index'
      ? 'Base 100 en ' + stamp(plot.base)
      : plot.transform === 'change'
        ? 'Cambio interanual'
        : 'Valor'
  text(24, 28, 'GEOMAP   /   OBSERVATORIO NACIONAL', 12, '#08645e', true)
  const title = derived?.title ?? m.title
  text(24, 59, title, Math.min(23, Math.floor((1.7 * box.width) / title.length)), '#152f37', true)
  text(
    24,
    81,
    [subtitle, plot.unit, stamp(plot.periods[0]) + ' – ' + stamp(plot.periods.at(-1)!)].join(' · '),
    14,
  )
  plot.lines.forEach((s, i) => {
    const name = caption(s.area)
    text(
      24 + (i % 3) * (box.width / 3),
      104 + 18 * Math.floor(i / 3),
      '●  ' + (name.length > 27 ? name.slice(0, 26) + '…' : name),
      13,
      palette[i],
      true,
    )
  })
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute('x', '24')
  copy.setAttribute('y', '126')
  copy.setAttribute('width', String(box.width))
  copy.setAttribute('height', String(box.height))
  out.append(copy)
  text(
    24,
    height - 16,
    derived
      ? derived.indicators
          .map((i) => d.catalog.sources[i.source].provider + ' · ' + originalCode(i, q.area))
          .join('  /  ') +
          ' · ' +
          revision
      : src.provider +
          ' · ' +
          src.edition +
          ' · ' +
          originalCode(m, q.area).slice(0, 40) +
          ' · ' +
          revision,
    11,
  )
  const meta = document.createElementNS(ns, 'metadata')
  meta.textContent = JSON.stringify({
    revision,
    q: derived
      ? { area: q.area, section: q.section, income: q.income }
      : { id: m.id, area: q.area, peers: q.peers, at: q.at, span: q.span, transform: q.transform },
    m,
    source: src,
    indicators: derived?.indicators,
    captions: plot.lines.map((s) => caption(s.area)),
  })
  out.append(meta)
  save(
    new XMLSerializer().serializeToString(out),
    'image/svg+xml',
    'GeoMap-' + m.id + '-' + q.area + '.svg',
  )
}

export function downloadPairs(view: EditionView, revision: string) {
  const { m, d, q, joint } = view
  if (!joint) return
  const { metric: y, group } = joint
  const xSource = d.catalog.sources[m.source]
  const ySource = d.catalog.sources[y.source]
  exportCsv('cruce-' + m.id + '-' + y.id + '-' + revision, [
    [
      'Código territorial',
      'Territorio',
      'Periodo',
      'Frecuencia',
      'Serie X',
      'X',
      'Unidad X',
      'Estado X',
      'Serie Y',
      'Y',
      'Unidad Y',
      'Estado Y',
      'Código X',
      'Fuente X',
      'Edición X',
      'Enlace X',
      'Código Y',
      'Fuente Y',
      'Edición Y',
      'Enlace Y',
      'Eje de comparación',
      'Pares válidos',
      'Total considerado',
      'Correlación de Pearson',
      'GeoMap',
    ],
    ...group.points.map((p) => [
      p.area,
      nameOf(d, p.area),
      p.period,
      m.freq,
      m.title,
      p.x,
      m.unit,
      details(d.catalog, p.xf),
      y.title,
      p.y,
      y.unit,
      details(d.catalog, p.yf),
      originalCode(m, p.area),
      xSource.provider,
      xSource.edition,
      m.url ?? xSource.url,
      originalCode(y, p.area),
      ySource.provider,
      ySource.edition,
      y.url ?? ySource.url,
      q.sample === 'time' ? 'Periodos' : 'Territorios',
      group.points.length,
      group.total,
      group.rho,
      revision,
    ]),
  ])
}

export function downloadNote(content: string, area: string, revision: string) {
  save(content + '\n', 'text/plain', 'GeoMap-cita-' + area + '-' + revision + '.txt')
}
