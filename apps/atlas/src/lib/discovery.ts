import type { Entry } from './search'
import { normalize } from './model'
import type { Catalog, ZoneList } from '../observatory/model'
import type { GoodsCatalog } from '../goods/packets'

/** Only public edition tables are sent to the search worker. */
export type Directory = {
  catalog?: Catalog
  towns?: ZoneList
  goods?: GoodsCatalog
  studies: { id: string; title: string; section: string; question: string }[]
}

const shortcuts: Record<string, string> = {
  'es-cpi': 'ipc inflación cesta de consumo',
  'es-core': 'ipc inflación subyacente',
  'es-cpi-energy': 'ipc energía',
  'es-unemployment': 'paro desempleo EPA',
  'es-growth': 'PIB producto interior bruto variacion',
  'es-hpi': 'IPV precio vivienda',
  'es-tax': 'AEAT impuestos recaudación tributaria',
  'es-debt': 'deuda pib Maastricht administraciones',
  'es-affiliated': 'afiliaciones seguridad social',
  'es-gen-wind': 'aerogeneradores electricidad generación viento',
  'es-gen-solar': 'electricidad generación fotovoltaica',
}

export function additionalIndex({ catalog, towns, goods, studies }: Directory) {
  const result: Entry[] = []
  function add(
    type: Entry['type'],
    id: string,
    title: string,
    detail: string,
    keywords: string,
    boost = 0,
  ) {
    result.push({
      type,
      id,
      title,
      detail,
      terms: normalize([title, id, detail, keywords].join(' ')),
      boost,
    })
  }
  if (catalog) {
    for (const m of catalog.indicators) {
      const provider = catalog.sources[m.source].provider
      const scope = m.ranges.world
        ? ''
        : m.ranges.town
          ? 'municipios'
          : m.ranges.county
            ? 'comarcas'
            : 'autonomías'
      const domestic = m.id.startsWith('es-') || m.id.startsWith('epa-')
      add(
        'indicator',
        m.id,
        m.title,
        'Observatorio · ' + provider + ' · ' + m.unit,
        [
          domestic ? 'España nacional' : '',
          scope,
          catalog.topics[m.topic],
          m.code,
          m.short,
          shortcuts[m.id],
        ].join(' '),
        domestic ? 11 : 3,
      )
    }
    for (const [id, [name, parent]] of Object.entries(catalog.zones)) {
      const region = id.startsWith('A')
      const scope = region ? 'Autonomía' : id.startsWith('P') ? 'Provincia' : 'Comarca'
      const location = catalog.zones[parent]?.[0]
      add(
        'territory',
        id,
        name,
        'Observatorio · ' + scope + (location ? ' · ' + location : ''),
        'España ' + (region ? 'comunidad autónoma' : ''),
        region ? 4 : 1,
      )
    }
    for (const [id, [name, parent, county]] of Object.entries(towns ?? {})) {
      const province = catalog.zones[parent]
      if (!province) continue
      const region = catalog.zones[province[1]]?.[0]
      add(
        'territory',
        id,
        name,
        'Municipio · ' + province[0] + ' · ' + id.slice(1),
        ['INE España Observatorio', region, county && catalog.zones[county]?.[0]].join(' '),
      )
    }
  }
  for (const s of studies) add('study', s.id, s.title, 'Laboratorio · ' + s.section, s.question, 7)
  if (goods) {
    for (const code of Object.keys(goods.values)) {
      const heading = goods.headings[code.slice(0, 4)]
      const label = goods.labels[code]
      const title =
        label && label !== heading ? (label.length < 15 ? heading + ' · ' + label : label) : heading
      add(
        'subheading',
        code,
        title,
        'Catálogo HS22 · ' + code,
        [
          heading,
          goods.descriptions[code],
          goods.chapters[code.slice(0, 2)],
          goods.aliases[code],
          'comercio BACI',
        ].join(' '),
        1,
      )
    }
  }
  return result
}
