import { statistical, statisticalTitle } from './statisticalNotes'
import { releaseText } from './release'
import type { Catalogue, GasData, MineralData, Plant } from './model'
import {
  assetLabel,
  coordLabel,
  countryName,
  distance,
  distanceLabel,
  materials,
  number,
  pilotIds,
  isFacility,
  SINES_PLANT,
  SINES_PORT,
  technologies,
} from './model'
import type { Scene } from './scene'
import { initial, profileCode } from './scene'
import { inventory, connections, resources, productionPeriod, gasPeriod } from './territory'
import { hasContrast } from '../research/observations'
import { monthlyAccount, percent, volume, measures, period } from './monthly'
import type { MonthlyGas } from './monthly'
import { caveat, heading, sources } from '../relations/references'
import { stories } from '../notebook/stories'
import { gasAccount, mineralAccount } from './queries'
import { changeLabel, supplierComparison } from './suppliers'

export const credits = {
  wri: 'Global Energy Observatory, Google, KTH Royal Institute of Technology, Enipedia y World Resources Institute. Global Power Plant Database, versión 1.3.0, 2 de junio de 2021. CC BY 4.0.',
  pypsa:
    'Gotzens, Heinrichs, Hörsch y Hofmann. PyPSA powerplantmatching, powerplants.csv, revisión 4832b83. CC BY 4.0.',
  ne: 'Natural Earth. Puertos, topónimos y cartografía generalizada. Dominio público.',
  gas: 'Eurostat, Imports of natural gas by partner country (nrg_ti_gas), vía archivo DataHub del 20 de diciembre de 2026. CC BY 4.0. Cálculos de GeoMap.',
  monthly:
    'Eurostat, Imports of natural gas by partner country, monthly data (nrg_ti_gasm). Archivo European LNG Market Intelligence de lakshana26sri, 16 de diciembre de 2026. CC BY 4.0. Cálculos de GeoMap.',
  minerals:
    'U.S. Geological Survey. Mineral Commodity Summaries 2026, febrero de 2026, p. 2 de la ficha del mineral. Dominio público.',
  route: 'GeoMap, trazados esquemáticos de la revisión 4ac14e6. Sin mediciones operativas.',
  map: 'Natural Earth · © OpenStreetMap contributors (ODbL) · DGT, CAOP 2025 (CC BY 4.0) · Copernicus DEM GLO-30',
}
export const urls = {
  wri: 'https://github.com/wri/global-power-plant-database',
  pypsa:
    'https://github.com/PyPSA/powerplantmatching/blob/4832b83fb64b91c29b1ff179c8e6302666721e55/powerplants.csv',
  ne: 'https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_ports.geojson',
  union: 'https://european-union.europa.eu/principles-countries-history/history-eu_es',
  gas: 'https://ec.europa.eu/eurostat/databrowser/view/nrg_ti_gas/default/table',
  monthly: 'https://ec.europa.eu/eurostat/databrowser/view/nrg_ti_gasm/default/table',
  monthlyArchive:
    'https://github.com/lakshana26sri/European-LNG-Market-/tree/d3f57e8b09f1164a0c20943e0ad15662f73bdf57/data',
  archive:
    'https://github.com/datasets/eu-gas-imports/tree/e52942e9bfc6cad20fb654d47a367ee2dde5bda3/archive',
  minerals: 'https://pubs.usgs.gov/periodicals/mcs2026/',
  map: 'https://www.naturalearthdata.com/',
  osm: 'https://www.openstreetmap.org/copyright',
  dgt: 'https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop',
  dem: 'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',
}
export const demAttribution =
  'Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA, all rights reserved.'

export function context(scene: Scene) {
  if (scene.mode !== 'book') return scene.comparison
  return {
    ...initial.comparison,
    topic: stories[scene.story].topic,
    gasYear: 2023 + scene.event,
    process: scene.event ? ('refinery' as const) : ('mine' as const),
  }
}
export function sceneTitle(data: Catalogue, scene: Scene) {
  if (statistical(scene)) return statisticalTitle(data, scene)
  if (scene.mode === 'relations') return heading(data, scene.relations)
  if (scene.mode === 'book') return stories[scene.story].title
  const label = (k: string) => countryName(data.countries, k)
  if (scene.mode === 'atlas') {
    if (profileCode(scene)) return 'Ficha de ' + label(profileCode(scene))
    const selected = scene.focus ? data.byId.get(scene.focus) : null
    if (selected) return assetLabel(selected)
    const f = scene.filters
    return `Atlas · ${f.territory ? label(f.territory) : f.region || 'Mundo'}`
  }
  const c = scene.comparison
  if (c.topic === 'monthly')
    return `${measures[c.monthlyMeasure]} · ${period(c)} · ${label(c.monthlyPartner)} → ${label(c.monthlyReporter)}`
  if (c.topic === 'suppliers')
    return `${label(c.partner)} → ${c.reporter === 'EU27' ? 'UE-27 fija' : label(c.reporter)} · ${c.gasStart} y ${c.gasEnd}`
  if (c.topic === 'gas') return `Gas · ${label(c.partner)} → ${label(c.reporter)} · ${c.gasYear}`
  if (c.topic === 'minerals')
    return `${materials[c.mineral]} · ${label(c.producer)} y ${label(c.reference)} · ${c.mineralYear}`
  return `${label(c.a)} y ${label(c.b)} · ${c.fuel ? technologies[c.fuel] : 'Potencia registrada'}`
}
export function sourcesFor(data: Catalogue, s: Scene) {
  if (statistical(s)) return [statisticalTitle(data, s), releaseText]
  if (s.mode === 'relations')
    return [
      ...sources(s.relations, data.manifest),
      releaseText,
      ...(s.relations.tab === 'corridor' && s.relations.simulation ? [] : [credits.map]),
    ]
  const c = context(s)
  const list = new Set<keyof typeof credits>()
  const id = s.focus
  if (s.mode === 'atlas') {
    if (profileCode(s)) for (const source of ['wri', 'ne', 'gas', 'minerals'] as const) list.add(source)
    const fixed = s.pinned ? data.byId.get(s.pinned) : null
    if (isFacility(fixed)) {
      list.add(fixed.kind === 'plant' ? 'wri' : 'ne')
      if (data.links[fixed.id]) list.add('pypsa')
    }
    if (s.filters.layers.includes('plant')) list.add('wri')
    if (s.filters.layers.includes('port')) list.add('ne')
    if (s.filters.layers.some((k) => k !== 'port' && k !== 'plant')) list.add('route')
    if (id && (data.links[id] || pilotIds.includes(id))) list.add('pypsa')
  } else if (c.topic === 'power') {
    list.add('wri')
    if (s.mode === 'book' || (id && data.links[id])) list.add('pypsa')
    if (s.mode === 'book') list.add('ne')
  } else {
    list.add(c.topic === 'suppliers' ? 'gas' : c.topic)
    if (s.mode === 'compare' && hasContrast(data, c)) list.add(c.topic === 'monthly' ? 'gas' : 'monthly')
    if (c.topic === 'gas' && (c.showNetwork || s.mode === 'book')) list.add('route')
  }
  list.add('map')
  return [...[...list].map((k) => credits[k]), releaseText]
}

export function caution(s: Scene) {
  if (s.mode === 'laboratory')
    return 'La cobertura depende del año elegido. Los escenarios son ejercicios contables sin valor predictivo.'
  if (s.mode === 'observatory')
    return 'Consulta la frecuencia, el periodo y las notas de cada serie. Los valores ausentes se mantienen sin dato.'
  if (s.mode === 'relations') return caveat(s.relations)
  const c = context(s)
  if (profileCode(s))
    return 'Las cifras de país resumen el inventario completo del territorio. Los filtros del mapa solo afectan a la tabla de activos. La potencia es histórica y el gas importado incluye gas licuado y por tubería.'
  if (
    (s.mode === 'atlas' && s.focus && pilotIds.includes(s.focus)) ||
    (s.mode === 'book' && s.story === 0)
  )
    return 'La proximidad del puerto y la central no demuestra suministro. La potencia es histórica.'
  if (s.mode === 'atlas')
    return 'Los trazados de red son esquemas y los inventarios tienen coberturas y fechas distintas.'
  if (c.topic === 'monthly')
    return 'La serie mensual distingue el gas natural licuado (GNL) dentro del total. El socio puede ser el último expedidor. Los datos no prueban el uso de una infraestructura concreta.'
  if (c.topic === 'suppliers')
    return 'Cuotas sobre las importaciones declaradas de gas natural, incluido el GNL. Los cambios se expresan en puntos porcentuales. La estadística no demuestra la ruta de suministro ni su causa.'
  if (c.topic === 'gas')
    return 'El origen estadístico del gas no identifica la infraestructura utilizada. La serie agrega gas licuado y por tubería.'
  if (c.topic === 'minerals')
    return 'Volúmenes nacionales. El USGS redondea los totales mundiales y estima 2025. Extracción y refino son etapas distintas.'
  return 'Potencia histórica del inventario de WRI. Una fila no acredita actividad actual. La cobertura por país es parcial.'
}
export type Evidence = {
  title: string
  description: string
  facts: [string, string][]
  reference: string
  url?: string
}
export function electricityEvidence(data: Catalogue, p?: Plant): Evidence[] {
  const link = p && data.links[p.id]
  const result: Evidence[] = [
    {
      title: 'WRI · Global Power Plant Database',
      description:
        'Se suman los MW registrados una sola vez por identificador y tecnología principal. El campo commissioning_year puede ponderarse por la potencia de las unidades. El filtro utiliza su parte entera.',
      facts: p
        ? [
            ['Referencia', p.id],
            ['Nombre original', p.name],
            ['Tecnología', technologies[p.fuel]],
            ['Potencia registrada', number(p.mw, 3) + ' MW'],
            ['Año de inicio', p.year ? String(p.year) : 'Sin fecha'],
            ['Posición', coordLabel(p.coord)],
          ]
        : [
            ['Edición', '1.3.0 · 02/06/2021'],
            ['Centrales', number(data.plants.length)],
            ['Sin fecha de inicio', number(data.plants.filter((p) => p.year === null).length)],
          ],
      reference: credits.wri,
      url: urls.wri,
    },
  ]
  if (p && link)
    result.push({
      title: 'PyPSA · powerplantmatching',
      description:
        'El archivo comparte el identificador de WRI. No es una segunda central ni una confirmación independiente. DateIn y DateOut representan entrada y salida según este inventario. La causa de la diferencia de fechas requiere contraste con el operador.',
      facts: [
        ['Fila del archivo', String(link.row)],
        ['projectID · GPD', p.id],
        ['DateIn', String(link.start)],
        ['DateOut', link.end ? String(link.end) : 'Sin fecha'],
      ],
      reference: credits.pypsa,
      url: urls.pypsa,
    })
  return result
}
export function atlasEvidence(data: Catalogue, s: Scene) {
  const e = s.mode === 'book' ? data.byId.get(SINES_PORT) : s.focus ? data.byId.get(s.focus) : null
  const sines = e && pilotIds.includes(e.id)
  const port = sines ? data.byId.get(SINES_PORT) : e
  const plant = sines ? data.byId.get(SINES_PLANT) : e
  const evidence: Evidence[] = []
  const country = profileCode(s)
  if (country) evidence.push(...territoryEvidence(data, country))
  if (plant?.kind === 'plant' || (!country && !e && s.filters.layers.includes('plant')))
    evidence.push(...electricityEvidence(data, plant?.kind === 'plant' ? plant : undefined))
  if (port?.kind === 'port' || (!country && !e && s.filters.layers.includes('port'))) {
    const facts: [string, string][] = []
    if (port?.kind === 'port') {
      facts.push(
        ['Referencia', port.id],
        ['Nombre original', port.original],
        ['Posición', coordLabel(port.coord)],
        [
          'Asignación',
          {
            pending: 'Por revisar',
            inside: 'Intersección espacial',
            coast: 'Costa próxima',
            reviewed: 'Revisión territorial',
          }[port.origin],
        ],
      )
      if (sines && plant)
        facts.push(['Distancia a la central', distanceLabel(distance(plant.coord, port.coord))])
    } else facts.push(['Puertos', number(data.ports.length)])
    const row = {
      title: 'Natural Earth · Puertos',
      description:
        'Puntos de referencia a escala mundial. El país se obtiene mediante revisión local o una sola geometría costera próxima. La posición no mide el tráfico portuario.',
      facts,
      reference: credits.ne,
      url: urls.ne,
    }
    if (e?.kind === 'plant') evidence.push(row)
    else evidence.unshift(row)
  }
  if (e?.kind === 'line' || (!e && s.filters.layers.some((k) => k !== 'plant' && k !== 'port'))) {
    evidence.push({
      title: 'GeoMap · Infraestructuras',
      description:
        'Las líneas se trazaron a partir del visor anterior. Los extremos pertenecen a la misma línea. No representan instalaciones verificadas.',
      facts: e
        ? [
            ['Referencia', e.id],
            ['Flujo medido', 'Sin medición'],
          ]
        : [['Trazados', String(data.lines.length)]],
      reference: credits.route,
    })
  }
  if (e?.kind === 'place')
    evidence.push({
      title: assetLabel(e),
      description:
        'El topónimo sitúa la localidad. Las instalaciones próximas conservan identificadores propios.',
      facts: [['Posición', coordLabel(e.coord)]],
      reference: e.id.startsWith('NE') ? credits.ne : credits.map,
      url: e.id.startsWith('NE') ? urls.map : urls.osm,
    })
  const reference = s.mode === 'atlas' && s.pinned && s.pinned !== e?.id ? data.byId.get(s.pinned) : null
  if (isFacility(reference)) {
    const facts: [string, string][] = [
      ['Identificador', reference.id],
      ['País', countryName(data.countries, reference.country)],
      ['Posición', coordLabel(reference.coord)],
    ]
    if (isFacility(e))
      facts.push(['Distancia en línea recta', distanceLabel(distance(e.coord, reference.coord))])
    if (reference.kind === 'plant')
      facts.push(
        ['Potencia histórica', number(reference.mw, 3) + ' MW'],
        ['Tecnología', technologies[reference.fuel]],
        ['Inicio WRI', String(reference.year ?? 'Sin fecha')],
      )
    evidence.push({
      title: 'Referencia fijada · ' + assetLabel(reference),
      facts,
      description:
        'La referencia se conserva aunque cambies los filtros. Los puntos representan posiciones generalizadas. La distancia por sí sola no demuestra un vínculo operativo.',
      reference: reference.kind === 'plant' ? credits.wri : credits.ne,
      url: reference.kind === 'plant' ? urls.wri : urls.ne,
    })
  }
  return evidence
}

export function supplierEvidence(gas: GasData, data: Catalogue, scene: Scene): Evidence[] {
  const c = scene.comparison
  const pair = supplierComparison(gas, c)
  const detail = (gasYear: number) => {
    const item = gasEvidence(gas, data, {
      ...scene,
      comparison: { ...c, topic: 'gas', gasYear, showNetwork: false },
    })
    return { ...item, title: gasYear + ' · ' + item.title }
  }
  return [
    {
      title: 'Comparación de las dos cuotas',
      description:
        'GeoMap calcula la diferencia entre las cuotas sin redondear. No se calcula si falta una observación o un denominador válido, si hay una ruptura de serie o si cambian los países del agregado. Los círculos se sitúan en puntos de referencia nacionales. Los orígenes sin posición se conservan en la tabla.',
      url: urls.gas,
      reference: credits.gas,
      facts: [
        ['Origen', countryName(data.countries, c.partner)],
        [String(c.gasStart), pair.selected.a.label],
        [String(c.gasEnd), pair.selected.b.label],
        ['Cambio de cuota', pair.selected.reason || changeLabel(pair.selected.difference)],
      ],
    },
    detail(c.gasStart),
    detail(c.gasEnd),
  ]
}

export function gasEvidence(g: GasData, data: Catalogue, s: Scene): Evidence {
  const c = context(s)
  const account = gasAccount(g, c.reporter, c.gasYear, c.external)
  const row = account.observations(c.partner)
  const volume = (n?: number) =>
    n === undefined ? 'Sin dato en esta edición' : number(n / 1000, 3) + ' millones de m³'
  const facts: [string, string][] = [
    ['Importador', countryName(data.countries, c.reporter) + ' · ' + (g.codes[c.reporter] ?? '—')],
    ['Origen', countryName(data.countries, c.partner) + ' · ' + (g.codes[c.partner] ?? '—')],
    ['Año', String(c.gasYear)],
    ['Producto y unidad', 'G3000 · MIO_M3'],
    [
      'Origen declarado',
      account.useExternal && account.members.includes(c.partner)
        ? 'Socio interno excluido'
        : volume(row?.value),
    ],
    [account.historic ? 'Suma nacional' : 'Total publicado', volume(account.original)],
  ]
  if (account.historic || c.reporter === 'EU27') {
    const describe = (codes: string[]) =>
      codes
        .map((k) => countryName(data.countries, k))
        .sort((a, b) => a.localeCompare(b, 'es'))
        .join(', ')
    facts.push([
      account.historic ? 'Grupo al 31 de diciembre' : 'Grupo fijo desde 2020',
      describe(account.members),
    ])
    if (account.joined.length) facts.push(['Adhesiones', describe(account.joined)])
    if (account.left.length) facts.push(['Salidas', describe(account.left)])
    if (account.fixedDifference) facts.push(['Diferencia con UE-27', volume(account.fixedDifference)])
  }
  if (account.gap) facts.push(['Suma de socios menos total', volume(account.gap)])
  if (account.useExternal)
    facts.push(
      ['Menos compras internas', volume(account.internal)],
      ['Total exterior', volume(account.total)],
    )
  facts.push(['Cuota', row?.ratio == null ? 'No calculable' : number(row.ratio, 2) + ' %'])
  facts.push([
    'Concentración HHI',
    account.hhi === null
      ? 'No calculable'
      : number(account.hhi, 4) + ' · ' + account.partners.length + ' orígenes',
  ])
  const definition = account.historic
    ? 'GeoMap suma los informes anuales de los países de la CEE o la UE a 31 de diciembre, incluido el año completo si cambió el grupo. El código GeoMap-UE identifica un cálculo propio.'
    : 'La serie UE-27 mantiene 27 miembros en todos los años.'
  return {
    title: 'Eurostat · Importaciones de gas natural',
    facts,
    description:
      'Cuota = volumen del origen ÷ total del mismo importador y año × 100. Se usan las cifras antes de redondear. ' +
      definition +
      ' La clasificación solo incluye socios con importaciones positivas. El histórico distingue cero publicado y ausencia de observación. Bélgica presenta una ruptura de serie en 2017. El índice Herfindahl-Hirschman (HHI) suma los cuadrados de las cuotas expresadas entre 0 y 1. Se omite si hay orígenes agrupados, desconocidos o discrepancias con el total.',
    reference: credits.gas,
    url: urls.gas,
  }
}
export function mineralEvidence(g: MineralData, data: Catalogue, s: Scene): Evidence {
  const c = context(s),
    account = mineralAccount(g, c)
  const facts: [string, string][] = [
    ['Proceso', account.refining ? 'Refino' : 'Extracción minera'],
    ['Periodo', c.mineralYear === 2025 ? '2025 · Estimación' : '2024'],
    ['Total mundial', number(account.world) + ' ' + account.unit],
  ]
  for (const key of [c.producer, c.reference]) {
    const row = account.rows.find((r) => r.key === key)
    if (row)
      facts.push([
        countryName(data.countries, key),
        number(row.value) + ' ' + account.unit + ' · ' + number(row.ratio!, 2) + ' %',
      ])
  }
  return {
    title: 'USGS · ' + materials[c.mineral],
    facts,
    description:
      'Cuota = producción nacional ÷ total mundial redondeado × 100. Se transcriben las columnas de la página 2. Puede haber estimaciones en ambos años. ' +
      (c.mineral === 'lithium'
        ? 'EE. UU. tiene producción reservada y se excluye del total.'
        : c.mineral === 'rare-earths'
          ? 'REO expresa el equivalente en óxidos de tierras raras.'
          : 'Las cantidades se refieren al contenido de metal.'),
    reference: credits.minerals,
    url: urls.minerals + 'mcs2026-' + c.mineral + '.pdf',
  }
}

export function territoryEvidence(data: Catalogue, code: string): Evidence[] {
  const totals = inventory(data, code)
  const name = countryName(data.countries, code)
  const facts: [string, string][] = [
    ['Territorio', name],
    ['Centrales registradas', number(totals.plants)],
    ['Sin año de inicio', number(totals.missing)],
  ]
  if (totals.plants) {
    facts.push(['Potencia histórica', number(totals.capacity, 3) + ' MW'])
    for (const row of totals.mix) facts.push([row.label, number(row.mw, 3) + ' MW'])
  }
  return [
    {
      title: 'WRI · Potencia por tecnología',
      facts,
      reference: credits.wri,
      url: urls.wri,
      description:
        'Suma de la potencia registrada en MW de las centrales del territorio, agrupadas por tecnología principal. WRI, versión 1.3.0. El inventario no verifica la operación actual.',
    },
    {
      title: 'Natural Earth · Puertos de ' + name,
      reference: credits.ne,
      url: urls.ne,
      facts: [
        ['Puertos registrados', number(totals.ports)],
        ['Revisados', number(totals.reviewed)],
        ['Asignación espacial', number(totals.ports - totals.reviewed)],
      ],
      description:
        'El país se determina por revisión territorial, intersección o proximidad a una única costa. Se excluyen los puntos pendientes de asignación. El recuento no mide el tráfico.',
    },
  ]
}

export function countryResearch(
  data: Catalogue,
  code: string,
  gas?: GasData,
  minerals?: MineralData,
): Evidence[] {
  const name = (key: string) => countryName(data.countries, key)
  const items: Evidence[] = []
  if (gas) {
    const { origins, destinations } = connections(gas, code)
    const facts: [string, string][] = [['Producto y unidad', 'G3000 · Millones de m³']]
    for (const row of [...origins.slice(0, 3), ...destinations.slice(0, 3)]) {
      const quota = row.ratio === null || !row.total ? 'Sin cuota' : number(row.ratio, 2) + ' %'
      const total = row.total === undefined ? 'Sin total' : number(row.total / 1000, 3)
      facts.push([
        name(row.partner) + ' → ' + name(row.reporter),
        number(row.value / 1000, 3) + ' de ' + total + ' · ' + quota,
      ])
    }
    if (facts.length === 1) facts.push(['Volumen positivo', 'Sin registros en la muestra'])
    items.push({
      title: 'Eurostat · Gas natural en ' + gasPeriod,
      reference: credits.gas,
      url: urls.gas,
      facts,
      description:
        'Hasta tres orígenes y tres destinos principales por volumen. Cada país importador de la UE declara sus compras. Se divide el volumen de cada origen por el total del importador y se multiplica por 100. La ficha CSV incluye todas las filas positivas.',
    })
  }
  if (minerals) {
    const list = resources(minerals, code)
    for (const row of list) {
      items.push({
        title: 'USGS · Extracción de ' + row.title.toLocaleLowerCase('es'),
        reference: credits.minerals,
        url: urls.minerals + 'mcs2026-' + row.mineral + '.pdf',
        facts: [
          ['Estimación', String(productionPeriod)],
          [name(code), number(row.value) + ' ' + row.unit],
          ['Total mundial', number(row.world) + ' ' + row.unit],
          ['Cuota nacional', number(row.ratio!, 2) + ' %'],
        ],
        description:
          'La producción minera del país se divide por el total mundial redondeado del USGS. El símbolo se sitúa a escala nacional.',
      })
    }
    if (!list.length)
      items.push({
        title: 'USGS · Extracción minera',
        facts: [['Desglose territorial', 'Sin registros individuales en esta muestra']],
        description:
          'Solo se incluyen cobre, litio, cobalto, níquel y tierras raras. La ausencia de datos no implica producción nula.',
        reference: credits.minerals,
        url: urls.minerals,
      })
  }
  return items
}

export function monthlyEvidence(data: Catalogue, gas: MonthlyGas, s: Scene): Evidence {
  const c = context(s)
  const detail = monthlyAccount(gas, c)
  const { chosen, reporter, partner } = detail
  const label = (k: string) => countryName(data.countries, k) + ' · ' + (gas.codes[k] ?? k)
  const facts: [string, string][] = [
    ['Declarante', label(reporter)],
    ['Socio', label(partner)],
    ['Periodo', detail.period],
    ['Serie', 'nrg_ti_gasm · MIO_M3'],
    ['Categoría', chosen.title],
    ['Volumen del socio', volume(chosen.value)],
    ['Total de la categoría', volume(chosen.total)],
    ['Cuota', percent(chosen.quota)],
    [
      'Meses válidos',
      chosen.coverage +
        ' de ' +
        detail.months +
        ' del socio · ' +
        chosen.denominators +
        ' de ' +
        detail.months +
        ' del total',
    ],
    ['Datos provisionales', chosen.provisional ? 'Sí' : 'Sin marca provisional'],
  ]
  if (detail.conflict)
    facts.push(['Incoherencia', 'GNL superior al total. Se omite la diferencia afectada.'])
  return {
    title: 'Eurostat · Entradas mensuales de gas',
    facts,
    url: urls.monthly,
    reference: credits.monthly,
    description:
      'En millones de m³. G3000 es gas natural total, incluido el GNL (G3200). El gas no licuado se calcula restando G3200 de G3000 mes a mes. Si falta un valor o la diferencia es negativa, se omite. La cuota divide el volumen del socio entre el total publicado para todos los socios de la misma categoría y periodo. Para el año completo se exigen doce meses en cada serie. La UE-27 incluye entradas internas. Este extracto conserva las observaciones para socios con volumen positivo en algún mes. Los criterios de registro y las revisiones pueden diferir de la estadística anual.',
  }
}
