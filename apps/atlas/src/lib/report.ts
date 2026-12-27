import { statistical, statisticalPage } from './statisticalNotes'
import { appendReferences } from '../notebook/references'
import { portable } from './embedded'
import type { Bounds, Catalogue, GasData, MineralData, Plant } from './model'
import {
  assetLabel,
  coordLabel,
  countryName,
  distance,
  distanceLabel,
  isFacility,
  layerNames,
  number,
  pilotIds,
  SINES_PLANT,
  SINES_PORT,
  technologies,
} from './model'
import { gasAccount, mineralAccount, queryAssets } from './queries'
import { supplierComparison, changeLabel } from './suppliers'
import { powerDataset } from '../compare/compareData'
import {
  caution,
  context,
  territoryEvidence,
  countryResearch,
  demAttribution,
  sceneTitle,
  sourcesFor,
} from './evidence'
import { difference, linesFor, sides } from '../notebook/difference'
import { encodeScene, profileCode, noteKinds, stages } from './scene'
import type { Filters, SavedView, Scene } from './scene'
import { loadCatalogue, readTable } from './data'
import { balanceSnapshot, isBalance } from '../corridors/snapshot'
import { mapSnapshot } from './snapshot'
import { monthlyAccount, percent, volume } from './monthly'
import { savedContrast, contrastSentence } from '../research/observations'
import type { MonthlyGas } from './monthly'

function plantFilters(f: Filters) {
  const conditions: string[] = []
  if (f.fuels !== null)
    conditions.push(f.fuels.map((v) => technologies[v]).join(', ') || 'Sin tecnologías')
  if (f.minimum > 0 || f.maximum < 22500) conditions.push(`${number(f.minimum)}–${number(f.maximum)} MW`)
  if (f.dates === 'unknown') conditions.push('Sin fecha de inicio')
  else if (f.dates === 'range') conditions.push(`Inicio de ${f.from} a ${f.to}`)
  return conditions
}
function plantDetails(data: Catalogue, plant: Plant) {
  const link = data.links[plant.id]
  return [
    `${assetLabel(plant)} · ${technologies[plant.fuel]} · ${number(plant.mw, 3)} MW históricos · ${plant.id}.`,
    [
      plant.year ? `Inicio según WRI en ${plant.year}.` : 'Sin fecha de inicio en WRI.',
      link &&
        `Entrada según PyPSA en ${link.start}${link.end ? ', salida en ' + link.end : ''}. Ambas fuentes comparten identificador.`,
    ]
      .filter(Boolean)
      .join(' '),
  ]
}
function areaDescription(bounds?: Bounds) {
  return bounds
    ? `Área de estudio, desde ${coordLabel([bounds[0], bounds[1]])} hasta ${coordLabel([bounds[2], bounds[3]])}.`
    : 'El resultado depende del área visible. Abre la vista para recalcularlo.'
}

export async function reportFindings(data: Catalogue, s: Scene, bounds?: Bounds): Promise<string[]> {
  if (statistical(s)) return (await statisticalPage(data.manifest, s)).findings
  if (s.mode === 'relations')
    return (await (await import('../relations/memo')).researchMemo(data, s.relations)).findings
  const c = context(s),
    f = s.filters
  const label = (key: string) => countryName(data.countries, key)
  const results: string[] = []
  if (s.mode === 'atlas' || (s.mode === 'book' && s.story === 0)) {
    const focus = s.mode === 'book' ? SINES_PORT : s.focus
    const feature = focus ? data.byId.get(focus) : null
    if (s.mode === 'atlas') {
      const filters = [
        f.scope === 'sines' ? 'Caso Sines' : f.territory ? label(f.territory) : f.region || 'Mundo',
        f.layers.map((t) => layerNames[t]).join(', ') || 'Sin capas de activos',
        ...(f.layers.includes('plant') ? plantFilters(f) : []),
      ]
      if (!f.visible || bounds) {
        const records = queryAssets(data, f, f.visible ? bounds : undefined)
        filters.push(number(records.length) + (records.length === 1 ? ' resultado' : ' resultados'))
        if (feature && feature.kind !== 'place' && !records.some((r) => r.id === focus))
          filters.push('Selección fuera de los filtros')
      }
      results.push(filters.join(' · '))
      if (f.visible || f.area) results.push(areaDescription(f.area ?? bounds))
    }
    const code = profileCode(s)
    if (code) {
      const [gas, minerals] = await Promise.all([
        readTable<GasData>(data.manifest, 'gas'),
        readTable<MineralData>(data.manifest, 'minerals'),
      ])
      for (const row of [
        ...territoryEvidence(data, code),
        ...countryResearch(data, code, gas, minerals),
      ]) {
        results.push(row.title + ' · ' + row.facts.map(([name, value]) => name + ' ' + value).join(' · '))
      }
    }
    const pin = s.mode === 'atlas' && s.pinned ? data.byId.get(s.pinned) : null
    if (isFacility(pin) && pin.id !== focus) {
      results.push(`Referencia fijada · ${assetLabel(pin)} · ${label(pin.country)} · ${pin.id}.`)
      if (pin.kind === 'plant' && !(pin.id === SINES_PLANT && pilotIds.includes(focus ?? '')))
        results.push(...plantDetails(data, pin))
      if (isFacility(feature))
        results.push(
          `Distancia entre fichas de ${distanceLabel(distance(pin.coord, feature.coord))} en línea recta. La proximidad por sí sola no acredita una conexión operativa.`,
        )
    }
    if (focus && pilotIds.includes(focus)) {
      const plant = data.byId.get(SINES_PLANT),
        port = data.byId.get(SINES_PORT)
      if (plant?.kind === 'plant' && port) {
        results.push(
          ...plantDetails(data, plant),
          `Puerto de Sines · ${port.id} · ${distanceLabel(distance(plant.coord, port.coord))} en línea recta hasta la central.`,
        )
      }
    } else if (feature?.kind === 'plant') results.push(...plantDetails(data, feature))
    else if (feature)
      results.push(
        [
          assetLabel(feature),
          feature.id,
          feature.kind === 'line' ? 'Trazado esquemático' : label(feature.country),
          coordLabel(feature.coord),
        ].join(' · '),
      )
    return results
  }
  if (c.topic === 'power') {
    const filters = [
      'Potencia histórica por país en MW',
      c.fuel ? technologies[c.fuel] : 'Todas las tecnologías',
      ...(c.linked ? plantFilters(f) : []),
      ...(c.list === 'selection' ? ['Solo centrales marcadas'] : []),
    ]
    results.push(filters.join(' · '))
    if (c.inView || c.area) {
      results.push(areaDescription(c.area ?? bounds))
      if (!bounds && !c.area) return results
    }
    const { visible } = powerDataset(data, c, f, bounds, s.focus)
    for (const key of [c.a, c.b]) {
      const group = visible.filter((q) => q.country === key)
      const total = group.reduce((sum, q) => sum + q.mw, 0)
      results.push(
        `${label(key)} · ${group.length ? number(total, 2) + ' MW en ' + number(group.length) + (group.length === 1 ? ' registro.' : ' registros.') : 'Sin registros en esta consulta.'}`,
      )
    }
    const active = visible.find((p) => p.id === (s.focus === SINES_PORT ? SINES_PLANT : s.focus))
    if (active) results.push(...plantDetails(data, active))
    results.push(
      `En el mapa, azul para ${label(c.a)} y coral para ${label(c.b)}. La superficie del símbolo indica potencia y se priorizan las mayores centrales en caso de solapamiento.`,
    )
  } else if (c.topic === 'monthly') {
    const monthly = await readTable<MonthlyGas>(data.manifest, 'monthly')
    const view = monthlyAccount(monthly, c)
    results.push(
      `${view.period} · ${label(view.partner)} → ${label(view.reporter)} · ${view.chosen.title} · ${percent(view.chosen.quota)} del total de esta categoría.`,
    )
    for (const row of view.values) {
      results.push(
        `${row.title} · Socio, ${volume(row.value)}. Total del declarante, ${volume(row.total)}. Cuota, ${percent(row.quota)}. Meses válidos del socio, ${row.coverage}/${view.months}. Meses válidos del total, ${row.denominators}/${view.months}.${row.provisional ? ' Datos provisionales.' : ''}`,
      )
    }
    if (view.conflict)
      results.push('El GNL supera al total de gas en algún mes. No se calcula la diferencia afectada.')
    if (view.reporter === 'EU27') results.push('El total de la UE-27 incluye compras internas.')
    results.push(
      'Eurostat nrg_ti_gasm · Millones de m³. G3000 incluye el GNL (G3200). El gas no licuado se estima por diferencia. La suma de los meses puede diferir del dato anual.',
    )
  } else if (c.topic === 'suppliers') {
    const gas = await readTable<GasData>(data.manifest, 'gas')
    const { start, end, selected } = supplierComparison(gas, c)
    const territory =
      c.reporter === 'EU27'
        ? 'la UE-27 fija'
        : c.reporter === 'EUH'
          ? 'la UE histórica'
          : label(c.reporter)
    results.push(
      `Importaciones de ${territory} según Eurostat (nrg_ti_gas, G3000, MIO_M3). El área de los círculos indica la cuota de cada proveedor. El color coral identifica a ${label(c.partner)}.`,
    )
    for (const [year, account, row] of [
      [c.gasStart, start, selected.a],
      [c.gasEnd, end, selected.b],
    ] as const) {
      const value = row.value === undefined ? row.status : volume(row.value) + ' millones de m³'
      const total = account.total === undefined ? 'Sin dato' : volume(account.total) + ' millones de m³'
      results.push(
        `${year} · ${label(c.partner)}, ${value}. Total del importador, ${total}. Cuota, ${row.label}.`,
      )
      if (account.historic || c.reporter === 'EU27')
        results.push(
          `${account.historic ? 'Miembros al 31 de diciembre' : 'UE-27 fija'} (${account.members.join(', ')}). ${account.useExternal ? 'Se restan ' + volume(account.internal) + ' millones de m³ de intercambios internos.' : 'Incluye intercambios internos.'}`,
        )
    }
    results.push(
      selected.reason ||
        'Diferencia entre las cuotas sin redondear · ' + changeLabel(selected.difference),
    )
  } else if (c.topic === 'gas') {
    const gas = await readTable<GasData>(data.manifest, 'gas')
    const report = gasAccount(gas, c.reporter, c.gasYear, c.external)
    const observed = report.observations(c.partner)
    const volume = (n?: number) =>
      n === undefined ? 'sin dato' : number(n / 1000, 3) + ' millones de m³'
    if (report.useExternal && report.members.includes(c.partner)) {
      results.push(
        `${c.gasYear} · ${label(c.partner)} forma parte del grupo. La consulta excluye los intercambios internos.`,
      )
    } else if (!observed) {
      results.push(
        `${c.gasYear} · Falta el volumen de ${label(c.partner)} en los datos de ${label(c.reporter)}. Total del importador en el ámbito elegido, ${volume(report.total)}.`,
      )
    } else
      results.push(
        `${c.gasYear} · ${label(c.reporter)} importó de ${label(c.partner)} ${volume(observed.value)}. Total del importador en el ámbito elegido, ${volume(report.total)}.`,
      )
    results.push(
      `Cuota de ${label(c.partner)} · ${observed?.ratio == null ? 'No calculable' : number(observed.ratio, 2) + ' %'} · Eurostat nrg_ti_gas, G3000, MIO_M3.`,
    )
    if (report.historic)
      results.push(
        `Cálculo de GeoMap · Suma de declaraciones del año completo de los ${report.members.length} países miembros a 31 de diciembre de ${c.gasYear} (${report.members.join(', ')}).`,
      )
    if (report.useExternal)
      results.push(
        `${report.historic ? 'CEE / UE al cierre' : 'UE-27 fija'} · ${volume(report.original)} menos ${volume(report.internal)} de intercambios internos.`,
      )
    if (report.fixedDifference)
      results.push(`Diferencia con el total publicado para UE-27 · ${volume(report.fixedDifference)}.`)
    if (report.gap)
      results.push(`Diferencia entre la suma de orígenes y el total · ${volume(report.gap)}.`)
    if (report.hhi !== null)
      results.push(
        `Concentración de las importaciones · HHI de ${number(report.hhi, 4)} sobre 1 entre ${report.partners.length} orígenes. Mide el reparto del volumen importado, sin atribuir riesgo político.`,
      )
    else if (c.gasMetric === 'hhi')
      results.push('No se puede reconstruir el reparto completo entre países para calcular el HHI.')
    if (report.membershipChange) results.push('Hay un cambio de composición respecto al año anterior.')
    if (report.sourceBreak) results.push('Ruptura de serie indicada por Eurostat.')
    if (c.showNetwork || s.mode === 'book')
      results.push(
        'El arco muestra la relación declarada entre países. La línea discontinua es un esquema de Medgaz.',
      )
  } else {
    const minerals = await readTable<MineralData>(data.manifest, 'minerals')
    const account = mineralAccount(minerals, c)
    results.push(
      `${account.title} · ${account.refining ? 'Refino' : 'Extracción minera'} · ${c.mineralYear}${c.mineralYear === 2025 ? ' (estimación)' : ''} · Total mundial redondeado de ${number(account.world)} ${account.unit}.`,
    )
    for (const code of [c.producer, c.reference]) {
      const row = account.rows.find((v) => v.key === code)
      if (row)
        results.push(
          `${label(code)} · ${number(row.value)} ${account.unit} · ${row.ratio == null ? 'Cuota no calculable' : number(row.ratio, 2) + ' % del total mundial'}.`,
        )
    }
  }
  if (s.mode === 'compare' && (c.topic === 'monthly' || c.topic === 'gas')) {
    const check = await savedContrast(data, c)
    if (check) results.push(contrastSentence(check, data.countries))
  }
  return results
}

function add<K extends keyof HTMLElementTagNameMap>(host: HTMLElement, tag: K, text: string) {
  const element = document.createElement(tag)
  element.textContent = text
  host.append(element)
  return element
}

function addMap(article: HTMLElement, item: SavedView) {
  const snapshot = mapSnapshot(item.scene, item.revision)
  if (!snapshot) {
    add(article, 'small', 'La cartografía no estaba disponible al preparar el informe.')
    return
  }
  article.append(snapshot.image)
  add(article, 'small', demAttribution)
}

// The reader and the print template must reconstruct the very same edition.
// Never fall back to the currently published figures when an edition is missing.
export function reportPages(data: Catalogue) {
  const editions = new Map<string, Promise<Catalogue>>([[data.manifest.revision, Promise.resolve(data)]])
  const single = async (item: SavedView) => {
    if (!editions.has(item.revision)) {
      const request = loadCatalogue(item.revision).catch((err) => {
        editions.delete(item.revision)
        throw err
      })
      editions.set(item.revision, request)
    }
    const catalog = (await editions.get(item.revision))!
    if (statistical(item.scene)) return statisticalPage(catalog.manifest, item.scene)
    return {
      heading: sceneTitle(catalog, item.scene),
      findings: await reportFindings(catalog, item.scene, item.bounds),
      sources: sourcesFor(catalog, item.scene),
      limit: caution(item.scene),
    }
  }
  return async (item: SavedView) => {
    const [a, b] = sides(item)
    const page = await single(a)
    if (!b) return page
    const next = await single(b)
    const stats = await difference((await editions.get(a.revision))!, a, b)
    return {
      comparison: stats,
      views: [page, next],
      heading: 'Comparación · ' + a.title + ' / ' + b.title,
      findings: [
        ...linesFor(stats),
        'A · ' + page.heading + ' · ' + a.revision,
        ...page.findings,
        'B · ' + next.heading + ' · ' + b.revision,
        ...next.findings,
      ],
      sources: [...new Set([...page.sources, ...next.sources])],
      limit: [...new Set([page.limit, next.limit])].join(' '),
    }
  }
}
export type PageContent = Awaited<ReturnType<ReturnType<typeof reportPages>>>

export type ReportCover = {
  title?: string
  introduction?: string
  includeLinks?: boolean
}

export async function printReport(
  data: Catalogue,
  entries: SavedView[],
  withNotes: boolean,
  includeMap = false,
  cover: ReportCover = {},
) {
  const report = document.createElement('main')
  report.id = 'print-out'
  if (includeMap) report.className = 'print-map'
  const readPage = reportPages(data)
  for (const [index, item] of entries.entries()) {
    const article = document.createElement('article')
    const header = document.createElement('header')
    add(header, index === 0 ? 'h1' : 'span', 'GeoMap · ' + (cover.title || 'Cuaderno de investigación'))
    const n = String(index + 1).padStart(2, '0')
    add(header, 'b', `Folio ${n} / ${String(entries.length).padStart(2, '0')}`)
    article.append(header)
    if (!index && cover.introduction)
      add(article, 'p', cover.introduction).className = 'report-introduction'
    add(
      article,
      'small',
      'Edición ' +
        item.revision +
        ' · ' +
        new Date(item.date).toLocaleDateString('es-ES', { dateStyle: 'long' }),
    ).className = 'report-revision'
    add(article, 'h2', item.title)
    try {
      const { heading, findings, sources, limit } = await readPage(item)
      if (heading !== item.title) add(article, 'h3', heading)
      for (const text of findings) add(article, 'p', text).className = 'report-finding'
      if (!item.pair && isBalance(item.scene)) {
        const catalog =
          item.revision === data.manifest.revision ? data : await loadCatalogue(item.revision)
        const picture = await balanceSnapshot(catalog, item.scene)
        if (picture) article.append(picture.image)
      } else if (includeMap && entries.length === 1 && !statistical(item.scene)) addMap(article, item)
      add(article, 'p', limit).className = 'report-caution'
      add(article, 'h4', 'Fuentes y atribución')
      const ul = document.createElement('ul')
      for (const text of sources) appendReferences(add(ul, 'li', text), text)
      article.append(ul)
    } catch {
      add(
        article,
        'p',
        'La edición o la tabla original no está disponible. Se omiten las cifras de esta vista.',
      )
    }
    if (withNotes && item.note) {
      add(article, 'h4', 'Nota privada')
      add(article, 'p', item.note)
    }
    if (withNotes && item.caveat) {
      add(article, 'h4', 'Salvedad')
      add(article, 'p', item.caveat)
    }
    if (withNotes && item.study) {
      add(article, 'h4', 'Cuaderno privado')
      add(
        article,
        'p',
        [item.study.project, stages[item.study.stage], ...item.study.tags].filter(Boolean).join(' · '),
      )
      for (const comment of item.study.comments) {
        add(article, 'h4', noteKinds[comment.kind])
        if (comment.quote) add(article, 'p', '«' + comment.quote + '»')
        add(article, 'p', comment.text)
        if (comment.url) add(article, 'a', comment.url).href = comment.url
      }
    }
    if (portable)
      add(article, 'small', 'GeoMap portátil · guarda el archivo JSON para recuperar esta consulta.')
    else if (cover.includeLinks !== false)
      for (const [index, view] of sides(item).entries()) {
        if (view)
          add(
            article,
            'a',
            item.pair ? 'Consultar vista ' + (index ? 'B' : 'A') : 'Abrir la vista y consultar sus datos',
          ).href = encodeScene(view.scene, view.revision, location.href)
      }
    report.append(article)
  }
  document.getElementById('print-out')?.remove()
  document.body.append(report)
  window.addEventListener('afterprint', () => report.remove(), { once: true })
  await document.fonts.ready
  window.print()
}
