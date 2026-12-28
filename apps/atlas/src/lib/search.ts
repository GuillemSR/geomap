import { aliasFor } from './areaNames'
import { guides, guideKeys } from './guides'
import { pointLabels } from '../corridors/config'
import products from '../../../../fixtures/products.json'
import type { Catalogue } from './model'
import {
  assetLabel,
  countryName,
  entityKind,
  materials,
  matchesTerm,
  normalize,
  technologies,
} from './model'

export type Entry = {
  id: string
  title: string
  detail: string
  terms: string
  boost: number
  type:
    | 'case'
    | 'saved'
    | 'country'
    | 'asset'
    | 'plant'
    | 'port'
    | 'city'
    | 'metal'
    | 'fuel'
    | 'territory'
    | 'indicator'
    | 'subheading'
    | 'study'
}
function caseIndex(data: Pick<Catalogue, 'manifest'>) {
  const items: Entry[] = []
  // A country-technology pair is often shared by thousands of facilities.
  // Normalise that description once and reuse repeated catalogue names.
  const descriptions = new Map<string, string>()
  function add(
    id: string,
    title: string,
    detail: string,
    keywords: string,
    type: Entry['type'],
    boost = 0,
  ) {
    let description = descriptions.get(detail)
    if (description === undefined) {
      description = normalize(detail)
      descriptions.set(detail, description)
    }
    const label = normalize(title)
    items.push({
      id,
      title,
      detail,
      terms: [label, title === keywords ? label : normalize(keywords), description, normalize(id)]
        .join(' ')
        .trim(),
      type,
      boost,
    })
  }
  add(
    'gas',
    'Gas de Argelia a España',
    'Eurostat · Importaciones de gas natural',
    'gas argelia españa medgaz gasoducto importaciones comercio ue',
    'case',
    16,
  )
  add(
    'power',
    'España y Portugal',
    'WRI · Potencia por tecnología',
    'electricidad energia portugal españa centrales comparar',
    'case',
    14,
  )
  add(
    'minerals',
    'Cobre en los Andes',
    'USGS · Extracción y refino',
    'chile peru cobre mineria mineral recursos cobre andes',
    'case',
    16,
  )
  if (data.manifest?.files.corridors) {
    add(
      'it-case',
      'Gas en el Mediterráneo',
      'Caso de investigación · Italia y Argelia',
      'italia mediterraneo mazara del vallo caso de investigacion gas argelia dossier cuaderno',
      'case',
      15,
    )
    add(
      'es-case',
      'Almería y el gas de España',
      'Caso de investigación · Medgaz y regasificación',
      'españa almeria medgaz enagas caso de investigacion gas gnl limite regasificacion cuaderno',
      'case',
      12,
    )
    add(
      'li-case',
      'Del litio a las baterías',
      'Caso de investigación · Chile, China y España',
      'litio baterias caso de investigacion chile china españa ion de litio red comercial indirecta cuaderno',
      'case',
      12,
    )
    add(
      'rd-mazara',
      'Corredores de gas',
      '30 puntos de la red · ENTSOG',
      'corredores fisicos mediciones flujos de gas gasoductos mazara italia argelia tunez',
      'case',
      16,
    )
    add(
      'rd-disruption',
      'Corte de 90 días en Mazara',
      'Escenario de suministro · Italia',
      'corte de 90 dias gas italia mazara del vallo argelia interrupcion simular simulador escenario alternativas reservas margen',
      'case',
      16,
    )
    for (const [key, name] of Object.entries(pointLabels)) {
      add(
        'meter-' + key,
        name + ' · flujo de gas',
        'ENTSOG · ' + key + ' · 2021–2026',
        name + ' ' + key + ' gas entradas gasoductos gnl salidas entsog medicion',
        'case',
        key === 'LNG-00026' ? 0 : 10,
      )
    }
  }
  // Keep the four initial suggestions stable as research tools are installed.
  if (data.manifest?.files['ob-s-consumer-prices']) {
    add(
      'buying-desk',
      'Poder de compra',
      'Observatorio · Actualizar importes con el IPC',
      'poder adquisitivo salario real coste de vida inflación pensiones calculadora precios',
      'case',
      14,
    )
  }
  for (const id of guideKeys) {
    const guide = guides[id]
    if (data.manifest?.files[guide.requires]) {
      add(
        id,
        guide.title,
        'Caso de investigación · ' + guide.detail,
        'cuaderno guía ' + guide.label + ' ' + guide.terms,
        'case',
        8,
      )
    }
  }
  if (data.manifest?.files.monthly)
    add(
      'monthly',
      'Gas natural y GNL',
      'Eurostat · Entradas mensuales',
      'gnl lng no licuado gaseoso detalle mensual gas argelia españa',
      'case',
      16,
    )
  if (data.manifest?.sources?.['fixtures/eu-membership.csv'])
    add(
      'union',
      'Gas en la UE histórica',
      'Eurostat · Miembros al cierre de cada año',
      'unión europea cee ue brexit ampliación reino unido composición importadores gas',
      'case',
      15,
    )
  add(
    'suppliers',
    'Gas ruso en la UE · 2021 y 2024',
    'Eurostat · Proveedores en dos mapas',
    'gas rusia ruso union europea ue27 dependencia gas crisis proveedores origen dos años comparar mapas europa',
    'case',
    14,
  )
  add(
    'guide',
    'Cuaderno de ejemplo',
    'Preguntas para explorar el atlas',
    'ejemplos investigaciones guia empezar ayuda cuaderno de muestra',
    'case',
    10,
  )
  add(
    'sines-story',
    'El carbón de Sines',
    'Cuaderno · Costa atlántica',
    'historia central cierre puerto portugal sines',
    'case',
    1,
  )
  if (data.manifest?.files.market) {
    add(
      'rd-trade',
      'Comercio internacional',
      'BACI · Gas de Argelia a España',
      'valor bilateral socios HS22 CEPII mercancias importador exportador',
      'case',
      16,
    )
    add(
      'rd-grid',
      'Flujos físicos de electricidad',
      'ENTSO-E · España y Portugal',
      'corriente saldo red electricidad frontera interconexion',
      'case',
      14,
    )
    add(
      'rd-lng',
      'Viajes de GNL',
      'LNG-T3 · Argelia y España',
      'barcos metaneros buques barcos ais terminales maritimo',
      'case',
      14,
    )
    if (data.manifest.files.entries)
      add(
        'rd-entries',
        'Entradas de gas en la península ibérica',
        'Archivo ENTSOG · Almería y otros siete puntos · 2016–2023',
        'medgaz tarifa sines gasoducto barcelona cartagena bilbao huelva sagunto red inyeccion flujo fisico gas',
        'case',
        14,
      )
    add(
      'rd-ownership',
      'Propiedad de Medgaz',
      'GEM · Sonatrach y Naturgy',
      'empresa accionistas propiedad estatal gasoducto participaciones infraestructura',
      'case',
      13,
    )
    add(
      'rd-sines',
      'Terminal de GNL de Sines',
      'GEM · Titular y operador',
      'propiedad sines gas licuado ren atlantico',
      'case',
      4,
    )
    add(
      'rd-exposure',
      'Dependencia comercial',
      data.manifest.files.assembly
        ? 'Escenarios de comercio y votos en la ONU'
        : 'BACI · Simular una interrupción',
      'geopolitica presion riesgo choque crisis escenario corte sustitucion' +
        (data.manifest.files.assembly
          ? ' votos onu coincidencia votaciones diplomacia asamblea general naciones unidas'
          : ''),
      'case',
      14,
    )
    for (const [code, [name, group]] of Object.entries(products))
      add(
        'hs-' + code,
        name,
        'Comercio · HS ' + code,
        group + ' BACI exportaciones importaciones',
        'case',
        3,
      )
  }
  if (data.manifest?.files['ob-catalog']) {
    add(
      'ob-desk',
      'Observatorio nacional',
      'España · Datos por país y territorio',
      'indicadores economía empleo precios PIB paro población demografía impuestos fiscalidad IPC',
      'case',
      8,
    )
    add(
      'lab-desk',
      'Laboratorio',
      'Investigación · Estudios comparados',
      'investigar simulaciones escenarios supuestos desequilibrios mercados',
      'case',
      7,
    )
  }
  if (data.manifest?.files['ob-hs22'])
    add(
      'goods-desk',
      'Catálogo HS22',
      'BACI · Comercio por producto',
      'subpartidas arancelarias sectores exportaciones importaciones productos mercados proveedor líder concentración HHI',
      'case',
      9,
    )
  return { items, add }
}

// Empty searches never depend on the 36,000+ facilities. These are the
// very same cases, in the same order, as in the full index for this edition.
export function suggestions(data: Pick<Catalogue, 'manifest'>) {
  return search(caseIndex(data).items, '')
}

export function buildIndex(data: Catalogue) {
  const { items, add } = caseIndex(data)
  for (const [id, title] of Object.entries(data.countries))
    add(
      id,
      title.name,
      title.region + ' · País o territorio',
      [title.iso2, aliasFor(id)].join(' '),
      'country',
      13,
    )
  for (const [id, title] of Object.entries(materials))
    add(id, title, 'USGS · Producción minera', 'minas minerales producción recursos', 'metal', 11)
  for (const [id, title] of Object.entries(technologies))
    add(id, title, 'WRI · Tecnología de generación', 'centrales energía electricidad', 'fuel', 6)
  for (const item of data.byId.values()) {
    const name = assetLabel(item)
    const where = item.country
      ? countryName(data.countries, item.country)
      : item.kind === 'line'
        ? 'Esquema'
        : 'Por revisar'
    const detail = `${entityKind(item)} · ${where}${item.kind === 'plant' ? ' · ' + technologies[item.fuel] : ''}`
    const type = item.kind === 'line' ? 'asset' : item.kind === 'place' ? 'city' : item.kind
    add(
      item.id,
      name,
      detail,
      item.name + ('original' in item ? ' ' + item.original : ''),
      type,
      type === 'port' ? 14 : type === 'plant' ? 12 : type === 'city' ? 5 : 10,
    )
  }
  return items
}

// Private titles stay out of the public catalogue and the worker.
export function withNotebook(
  query: string,
  rows: Entry[],
  entries: ReadonlyArray<{ id: string; title: string; revision: string }>,
) {
  if (!entries.length) return rows
  const key = normalize(query)
  const terms = key.split(/\s+/).filter(Boolean)
  const saved = entries
    .filter((item) => terms.every((t) => normalize(item.title).includes(t)))
    .sort((a, b) => Number(normalize(b.title) === key) - Number(normalize(a.title) === key))
    .slice(0, key ? 3 : 2)
    .map(({ id, title, revision }): Entry => ({
      id,
      title,
      detail: 'Mis vistas · ' + revision,
      type: 'saved',
      terms: '',
      boost: 0,
    }))
  if (!saved.length) return rows
  const index = !key
    ? rows.length
    : normalize(saved[0].title) === key &&
        rows.length &&
        !normalize(rows[0].title).split(/\s+/).includes(key)
      ? 0
      : Math.min(3, rows.length)
  return [...rows.slice(0, index), ...saved, ...rows.slice(index)].slice(0, 12)
}

export function search(index: Entry[], query: string, limit = 12) {
  const q = normalize(query).replace(/^(?:hs(?:22)?\s*)?(\d{2})[ .]?(\d{2})[ .]?(\d{2})$/, '$1$2$3')
  if (!q) return index.slice(0, 4)
  const terms = q.split(/[\s,]+/).filter(Boolean)
  const significant = terms.filter((w) => !['de', 'en', 'a', 'el', 'la', 'y'].includes(w))
  const words = significant.length ? significant : terms
  if (!words.length || limit <= 0) return []
  const prefixed = words.map((word) => ' ' + word)
  const ranked: { item: Entry; score: number }[] = []
  for (const item of index) {
    if (
      words.length === 1
        ? !matchesTerm(item.terms, words[0])
        : !words.every((w) => matchesTerm(item.terms, w))
    )
      continue
    // A word in the country or technology need not also occur in the name.
    // Avoid tokenizing thousands of unrelated names on broad queries.
    const title = normalize(item.title)
    const exact = title === q || (item.id.length === q.length && normalize(item.id) === q)
    const whole = !exact && title.includes(q) && title.split(/[^\p{L}\p{N}]+/u).includes(q)
    const score =
      item.boost +
      (exact && ['country', 'metal', 'fuel'].includes(item.type) ? 16 : 0) +
      (exact ? 85 : whole ? 80 : title.startsWith(q) ? 55 : title.includes(q) ? 28 : 0) +
      (words.every((w, i) => item.terms.startsWith(w) || item.terms.includes(prefixed[i])) ? 15 : 0) +
      (item.type === 'case' && words.length >= 2 ? 28 : 0)
    if (ranked.length >= limit && ranked[limit - 1].score >= score) continue
    let at = ranked.findIndex((r) => r.score < score)
    if (at < 0) at = ranked.length
    ranked.splice(at, 0, { item, score })
    if (ranked.length > limit) ranked.pop()
  }
  return ranked.map((r) => r.item)
}
