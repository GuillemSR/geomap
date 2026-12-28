import type { Catalogue } from '../lib/model'
import { countryName } from '../lib/model'
import { componentBars, contributionRule, contributionRows, points } from '../relations/contributions'
import { csv } from '../lib/exports'
import type { SavedView } from '../lib/scene'
import { archive, noteKinds, stages, encodeScene } from '../lib/scene'
import { reportPages, type ReportCover } from '../lib/report'
import { portable } from '../lib/embedded'
import { isBalance, balanceSnapshot } from '../corridors/snapshot'
import { loadCatalogue } from '../lib/data'
import { attributionMethod, signedEnergy } from '../corridors/drivers'
import { appendReferences } from './references'
import { formatValue, sides } from './difference'
import css from './dossier.print.css?inline'

const date = (v: string) => new Date(v).toLocaleDateString('es-ES', { dateStyle: 'long' })
const folio = (i: number) => String(i + 1).padStart(2, '0')

// Serialize DOM text nodes. No inline script, remote resource, local file
// path or client state enters an exported investigation.
export async function dossier(
  data: Catalogue,
  selected: SavedView[],
  withNotes = false,
  cover: ReportCover & { guided?: boolean } = {},
) {
  const copy = archive(selected, withNotes)
  const entries = copy.entries
  if (!entries.length) throw Error('Selecciona al menos una vista.')
  const title = cover.title || (entries.length === 1 ? entries[0].title : 'Cuaderno de investigación')
  const doc = document.implementation.createHTMLDocument('GeoMap · ' + title)
  doc.documentElement.lang = 'es'
  function add<K extends keyof HTMLElementTagNameMap>(host: HTMLElement, tag: K, text = '', cls = '') {
    const el = doc.createElement(tag)
    if (cls) el.className = cls
    el.textContent = text
    host.append(el)
    return el
  }
  const charset = doc.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  doc.head.prepend(charset)
  const policy = add(doc.head, 'meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content =
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
  add(doc.head, 'style', css)
  const main = add(doc.body, 'main')
  const index = add(main, 'nav')
  index.id = 'indice'
  const head = add(index, 'header')
  add(head, 'b', 'GeoMap')
  add(head, 'small', 'Investigación · ' + date(new Date().toISOString()))
  add(index, 'h1', title)
  if (cover.introduction) add(index, 'p', cover.introduction, 'intro')
  add(
    index,
    'p',
    entries.length +
      (entries.length === 1 ? ' vista' : ' vistas') +
      ' · ' +
      (cover.guided
        ? 'Caso guiado con notas de GeoMap'
        : withNotes
          ? 'Copia privada con anotaciones'
          : 'Sin anotaciones privadas'),
    'summary',
  )
  const json = add(index, 'a', 'Descargar las consultas en JSON ↓', 'download')
  json.setAttribute(
    'href',
    'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(copy)),
  )
  json.download = 'geomap-cuaderno.json'
  add(
    index,
    'p',
    'Abre el JSON en Mis vistas de GeoMap para recuperar las consultas con su edición de datos.',
    'fine',
  )
  const read = reportPages(data)
  let broken = 0
  for (const [i, item] of entries.entries()) {
    const id = 'folio-' + folio(i)
    const link = add(index, 'a', folio(i) + '   ' + item.title, 'tab')
    link.setAttribute('href', '#' + id)
    const article = add(main, 'article')
    article.id = id
    const top = add(article, 'header')
    add(top, 'b', 'Folio ' + folio(i))
    add(top, 'a', 'Volver al índice ↑').setAttribute('href', '#indice')
    add(article, 'h2', item.title)
    add(article, 'small', 'Consulta guardada el ' + date(item.date))
    try {
      const page = await read(item)
      const [, right] = sides(item)
      if (right && 'comparison' in page && page.comparison) {
        const stats = page.comparison
        add(article, 'h3', 'Comparación de las dos consultas')
        add(article, 'p', stats.reason, 'limit')
        if (stats.metrics.length) {
          const tbl = add(article, 'table'),
            tr = add(add(tbl, 'thead'), 'tr')
          for (const label of ['Medida', 'A', 'B', 'B − A']) add(tr, 'th', label)
          const body = add(tbl, 'tbody')
          for (const x of stats.metrics) {
            const row = add(body, 'tr')
            add(row, 'th', x.name)
            for (const column of ['left', 'right', 'delta'] as const)
              add(row, 'td', formatValue(x, column))
          }
        }
        if (stats.network) {
          const group = stats.network
          add(article, 'h3', 'Qué explica el cambio de la red')
          const chart = add(article, 'figure')
          add(
            chart,
            'b',
            `${group.common} pares comunes · Cambio de peso indirecto de ${points(group.total)}`,
          )
          const { drivers, size } = componentBars(group)
          for (const [label, value] of drivers) {
            const row = add(chart, 'div')
            row.style.cssText =
              'display:grid;grid-template-columns:42% 1fr 8em;align-items:center;margin:.55em 0;gap:.45em;font-size:.92em;line-height:1.35'
            add(row, 'span', label)
            const axis = add(row, 'span')
            axis.setAttribute('aria-hidden', 'true')
            axis.style.cssText =
              'position:relative;height:1.3em;background:linear-gradient(to right,#f7eee4 50%, #e8f2ed 50%)'
            const zero = add(axis, 'span')
            zero.style.cssText = 'position:absolute;left:50%;height:100%;border-left:1px solid #718479'
            if (value && size) {
              const bar = add(axis, 'span')
              bar.style.cssText =
                'position:absolute;top:21%;border-top:.78em solid ' +
                (value > 0 ? '#176655;left' : '#aa522d;right') +
                ':50%'
              bar.style.width = (50 * Math.abs(value)) / size + '%'
            }
            add(row, 'b', points(value)).style.textAlign = 'right'
          }
          add(chart, 'figcaption', contributionRule)

          const tbl = add(article, 'table')
          const top = add(add(tbl, 'thead'), 'tr')
          for (const label of ['Intermediario · socio', 'A', 'B', 'Aporte']) add(top, 'th', label)
          const body = add(tbl, 'tbody')
          const name = (key: string) => (key === 'EU27' ? 'UE-27' : countryName(data.countries, key))
          for (const pair of group.rows.slice(0, 6)) {
            const row = add(body, 'tr')
            add(row, 'th', name(pair.via) + ' · ' + name(pair.partner))
            add(row, 'td', points(pair.a?.weight))
            add(row, 'td', points(pair.b?.weight))
            add(row, 'td', points(pair.net))
          }
          add(
            article,
            'p',
            `${Math.min(6, group.rows.length)} de ${group.rows.length} conexiones, por magnitud del aporte. El guion indica que falta el par. El CSV contiene todas las conexiones y bases.`,
            'limit',
          )
          const left = item.scene.relations
          const next = right.scene.relations
          const dataRows = csv(contributionRows(group, left, next, item.revision))
          const file = add(article, 'a', 'Descargar la red completa en CSV ↓', 'download')
          file.setAttribute('href', 'data:text/csv;charset=utf-8,' + encodeURIComponent(dataRows))
          file.download = `GeoMap-red-${left.market}-${left.product}-${left.year}-${next.year}.csv`
        }
        if (stats.breakdown) {
          const group = stats.breakdown
          add(article, 'h3', 'Qué cambia el saldo sin cubrir')
          add(article, 'p', group.values.length + ' combinaciones de supuestos. ' + attributionMethod)
          const tbl = add(article, 'table'),
            header = add(add(tbl, 'thead'), 'tr')
          for (const label of ['Supuesto', 'A → B', 'Solo', 'Aporte']) add(header, 'th', label)
          const body = add(tbl, 'tbody')
          for (const d of group.drivers) {
            const row = add(body, 'tr')
            add(row, 'th', d.name)
            add(row, 'td', d.before + ' → ' + d.after)
            add(row, 'td', signedEnergy(d.isolated))
            add(row, 'td', signedEnergy(d.amount))
          }
        }
      } else if (page.heading !== item.title) add(article, 'h3', page.heading)
      for (const [j, view] of sides(item).entries()) {
        if (!view) continue
        const part = 'views' in page && page.views ? page.views[j] : page
        if (right)
          add(
            article,
            'h3',
            (j ? 'B · ' : 'A · ') + part.heading + ' · ' + view.revision,
            isBalance(view.scene) ? 'balance-start' : '',
          )
        for (const text of part.findings) add(article, 'p', text)
        if (isBalance(view.scene)) {
          const base =
            view.revision === data.manifest.revision ? data : await loadCatalogue(view.revision)
          const image = await balanceSnapshot(base, view.scene)
          if (image) {
            const figure = add(article, 'figure')
            const pic = add(figure, 'img')
            pic.src = image.image.toDataURL('image/png')
            pic.alt = 'Balance diario del corte y componentes de la compensación'
            add(
              figure,
              'figcaption',
              (right ? (j ? 'B · ' : 'A · ') : '') + view.title + ' · Simulación histórica',
            )
          }
        }
        if (cover.includeLinks && !portable && /^https?:$/.test(location.protocol)) {
          add(
            article,
            'a',
            'Abrir ' + (right ? (j ? 'B' : 'A') : 'la consulta') + ' en esta instalación ↗',
            'view',
          ).setAttribute('href', encodeScene(view.scene, view.revision, location.href))
        }
      }
      add(article, 'p', page.limit, 'limit')
      if (withNotes && (item.note || item.study || item.caveat)) {
        const area = add(article, 'aside')
        add(area, 'h3', cover.guided ? 'Notas de investigación' : 'Anotaciones privadas')
        if (item.study)
          add(
            area,
            'small',
            [item.study.project, stages[item.study.stage], ...item.study.tags]
              .filter(Boolean)
              .join(' · '),
          )
        if (item.note) add(area, 'p', item.note)
        if (item.caveat) add(area, 'p', 'Pregunta o salvedad · ' + item.caveat)
        for (const c of item.study?.comments ?? []) {
          add(area, 'h4', noteKinds[c.kind] + ' · ' + date(c.date))
          if (c.quote) add(area, 'blockquote', c.quote)
          add(area, 'p', c.text)
          if (c.url) add(area, 'a', c.url).setAttribute('href', c.url)
        }
      }
      const foot = add(article, 'footer')
      add(
        foot,
        'h4',
        'Fuentes · GeoMap ' +
          [...new Set([item.revision, ...(right ? [right.revision] : [])])].join(' y '),
      )
      for (const text of page.sources) appendReferences(add(foot, 'p', text), text)
    } catch {
      broken++
      add(
        article,
        'p',
        'No se ha podido verificar la edición completa. Esta página queda pendiente.',
        'limit',
      )
    }
  }
  // Never silently deliver an incomplete document as a finished report.
  if (broken)
    throw Error(
      'No se han podido verificar ' +
        broken +
        ' de ' +
        entries.length +
        ' vistas. Reintenta o cambia la selección. Tu cuaderno se conserva.',
    )
  return new Blob(['<!doctype html>\n', doc.documentElement.outerHTML], {
    type: 'text/html;charset=utf-8',
  })
}
