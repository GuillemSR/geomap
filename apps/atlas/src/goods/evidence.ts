import type { Manifest } from '../lib/model'
import { countryName, number } from '../lib/model'
import { money, percent } from '../relations/trade'
import { citations, links } from '../relations/references'
import { scopeNames, directions, columns } from './config'
import type { Portfolio, GoodsRow } from './analysis'
import { timeline } from './analysis'
import type { Evidence } from '../observatory/evidence'
import type { ExportValue } from '../observatory/download'

export const cautions = [
  'BACI mide valor declarado y reconciliado en USD corrientes. El importe puede cambiar por precios, cantidades o ambas cosas.',
  'La falta de una operación publicada se mantiene sin dato. Un único socio registrado no garantiza que sea el único proveedor real.',
  'El HHI se calcula sobre todos los socios. Se omite si aparece el agregado S19. La concentración comercial requiere contrastar volúmenes y alternativas físicas.',
]
export const spanish =
  'Títulos breves de GeoMap. Términos de búsqueda en español basados en la séptima enmienda del Sistema Armonizado, LIGIE, Secretaría de Economía de México. La definición completa procede de BACI.'
export function productName(r: GoodsRow) {
  return r.label === r.heading ? r.heading : r.heading + ' · ' + r.label
}
export function goodsEvidence({ base, q, names, view }: Portfolio, manifest: Manifest): Evidence {
  const { catalog: c } = base
  const name = (key: string) => countryName(names, key)
  const r = view.selected
  const side = directions[q.side]
  const filters = [
    q.chapter && q.chapter + ' · ' + c.chapters[q.chapter],
    q.filter && 'Búsqueda «' + q.filter + '»',
    q.leader && 'Líder ' + name(q.leader),
    scopeNames[q.lens],
    columns[q.sort] + (q.ascending ? ' ↑' : ' ↓'),
  ]
    .filter(Boolean)
    .join(' · ')
  const facts = [
    side +
      ' de todas las mercancías · ' +
      money(base.total) +
      ' · ' +
      number(base.available) +
      ' productos con dato',
    'Selección · ' + filters,
    number(view.rows.length) +
      ' resultados · importe ' +
      money(view.amount) +
      ' · ' +
      percent(view.amount !== null && base.total ? view.amount / base.total : null, 2) +
      ' del mercado',
  ]
  const caveats = [...cautions]
  if (q.year === 2024) caveats.unshift('El ejercicio 2024 es provisional.')
  if (q.market === 'EU27')
    caveats.push('La UE-27 se consolida con composición fija sin transacciones internas.')
  if (view.amount !== null)
    facts.push(
      number(view.majority) +
        ' productos con al menos la mitad del valor en un socio identificado · ' +
        number(view.unique) +
        ' con un solo socio identificado.',
    )
  if (r) {
    facts.push(
      'HS22 ' + r.code + ' · ' + productName(r),
      r.description,
      'Importe · ' +
        money(r.amount) +
        ' · peso ' +
        percent(r.weight, 3) +
        ' · variación interanual ' +
        percent(r.change, 2),
    )
    if (r.leader)
      facts.push(
        'Primer socio · ' +
          name(r.leader) +
          ' · ' +
          money(r.exposed) +
          ' · ' +
          percent(r.share, 2) +
          ' · ' +
          number(r.partners!) +
          ' socios',
      )
    facts.push('HHI · ' + (r.hhi === null ? 'Sin dato' : number(r.hhi) + ' / 10.000'))
    facts.push(
      timeline(base, r)
        .map((t) => t.year + ' · ' + money(t.amount))
        .join('  /  '),
    )
  } else if (q.product) {
    caveats.push(
      'La subpartida ' +
        q.product +
        ' no se encuentra en la selección. Los importes se refieren al conjunto filtrado.',
    )
  }
  return {
    title: side + ' de ' + name(q.market) + (r ? ' · ' + r.code : ''),
    subtitle: 'Laboratorio · HS22 · ' + q.year,
    facts,
    caveats,
    references: [
      citations.baci + ' ' + links.baci,
      spanish,
      'Índice de productos · SHA-256 ' + manifest.files['ob-hs22'],
      ...(r ? ['Partida ' + r.code.slice(0, 4) + ' · SHA-256 ' + c.index.files[r.code.slice(0, 4)]] : []),
    ],
  }
}
export function goodsCSV({ base, view, q, names }: Portfolio, revision: string): ExportValue[][] {
  const { catalog: c } = base
  const pct = (n: number | null) => (n === null ? null : 100 * n)
  return [
    [
      'Edición',
      'Clasificación',
      'Mercado',
      'Territorio',
      'Sentido',
      'Año',
      'Estado',
      'Capítulo',
      'Nombre del capítulo',
      'Partida',
      'Nombre de partida',
      'Subpartida',
      'Título breve',
      'Definición BACI',
      'Valor USD',
      'Valor USD año previo',
      'Cambio anual %',
      'Total mercado USD',
      'Peso %',
      'Líder',
      'Principal socio',
      'Valor líder USD',
      'Cuota del líder %',
      'Socios',
      'HHI redondeado',
      'Motivo sin HHI',
      'Valor mundial USD',
      'Ámbito',
      'Fuente',
      'Enlace',
      'Huella de partida SHA-256',
    ],
    ...view.rows.map((r) => [
      revision,
      'HS22',
      q.market,
      countryName(names, q.market),
      directions[q.side],
      q.year,
      q.year === 2024 ? 'Provisional' : 'Publicado',
      r.code.slice(0, 2),
      c.chapters[r.code.slice(0, 2)],
      r.code.slice(0, 4),
      r.heading,
      r.code,
      r.label,
      r.description,
      r.amount,
      r.prior,
      pct(r.change),
      base.total,
      pct(r.weight),
      r.leader,
      r.leader ? countryName(names, r.leader) : '',
      r.exposed,
      pct(r.share),
      r.partners,
      r.hhi,
      r.hhi !== null ? '' : r.amount === null ? 'Sin dato' : 'Incluye agregado S19',
      c.values[r.code][q.year - 2022],
      q.market === 'EU27' ? 'UE-27 fija, solo exterior' : 'Mercado individual',
      citations.baci,
      links.baci,
      c.index.files[r.code.slice(0, 4)],
    ]),
  ]
}
