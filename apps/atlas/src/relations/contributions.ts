import type { NetworkAccount } from './indirect'
import type { Relations } from './config'
import { sources } from './references'
import { number } from '../lib/model'

type Link = {
  via: string
  partner: string
  first: number
  second: number
  weight: number
  marketTotal: number
  marketAmount: number
  intermediaryTotal: number
  intermediaryAmount: number
}
export type LinkChange = {
  via: string
  partner: string
  a?: Link
  b?: Link
  first?: number
  second?: number
  net: number
}

export const contributionRule =
  'En los pares comunes, el cambio de cada cuota se multiplica por la media de la otra. Las operaciones publicadas en un solo año se contabilizan aparte. Su ausencia en la otra consulta no equivale a cero.'

function links(network: NetworkAccount) {
  const result = new Map<string, Link>()
  for (const path of network.paths) {
    for (const segment of path.matches) {
      const first = path.first.share
      const second = segment.amount / path.total!
      result.set(path.via + '/' + segment.country, {
        via: path.via,
        partner: segment.country,
        first,
        second,
        weight: 100 * first * second,
        marketTotal: network.total!,
        marketAmount: path.first.amount,
        intermediaryTotal: path.total!,
        intermediaryAmount: segment.amount,
      })
    }
  }
  return result
}

// The product rule with midpoint weights is symmetric under A/B reversal.
// Unmatched segments affect the difference of the two published sums, but
// never receive a fabricated counterpart or a change in either component.
export function networkDelta(a: NetworkAccount, b: NetworkAccount) {
  if (a.blocked || b.blocked || a.weighted == null || b.weighted == null) return
  const before = links(a)
  const after = links(b)
  const rows: LinkChange[] = []
  let common = 0,
    first = 0,
    second = 0,
    onlyA = 0,
    onlyB = 0
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const x = before.get(id),
      y = after.get(id)
    if (x && y) {
      const f = 50 * (y.first - x.first) * (y.second + x.second)
      const s = 50 * (y.second - x.second) * (y.first + x.first)
      rows.push({
        via: x.via,
        partner: x.partner,
        a: x,
        b: y,
        first: f,
        second: s,
        net: y.weight - x.weight,
      })
      common++
      first += f
      second += s
    } else if (x) {
      onlyA -= x.weight
      rows.push({ via: x.via, partner: x.partner, a: x, net: -x.weight })
    } else if (y) {
      onlyB += y.weight
      rows.push({ via: y.via, partner: y.partner, b: y, net: y.weight })
    }
  }
  rows.sort(
    (u, v) =>
      Math.abs(v.net) - Math.abs(u.net) ||
      u.via.localeCompare(v.via) ||
      u.partner.localeCompare(v.partner),
  )
  return {
    rows,
    common,
    first,
    second,
    onlyA,
    onlyB,
    nA: before.size - common,
    nB: after.size - common,
    total: 100 * (b.weighted - a.weighted),
  }
}
export type NetworkDelta = NonNullable<ReturnType<typeof networkDelta>>
export function points(v: number | undefined) {
  if (v == null) return '—'
  if (v !== 0 && Math.abs(v) < 0.001) return (v > 0 ? '< 0,001' : '> −0,001') + ' pp'
  return (v > 0 ? '+' : '') + number(v, 3) + ' pp'
}
export function componentBars(group: NetworkDelta) {
  const drivers = [
    ['Cuota del intermediario en el mercado', group.common ? group.first : undefined],
    ['Cuota del socio en el intermediario', group.common ? group.second : undefined],
    ['Solo en A · ' + group.nA, group.onlyA],
    ['Solo en B · ' + group.nB, group.onlyB],
  ] as const
  const size = Math.max(...drivers.map(([, v]) => Math.abs(v ?? 0)))
  return { drivers, size }
}
export function netSummary(net: NetworkDelta) {
  return [
    `Cambio de peso indirecto · ${points(net.total)}. ${net.common} pares comunes. Cambio de cuota del intermediario en el mercado · ${net.common ? points(net.first) : 'sin base'}. Cambio de cuota del socio en el intermediario · ${net.common ? points(net.second) : 'sin base'}.`,
    `Solo en A · ${net.nA} pares (${points(net.onlyA)}). Solo en B · ${net.nB} pares (${points(net.onlyB)}).`,
    contributionRule,
  ]
}
export function contributionRows(net: NetworkDelta, left: Relations, right: Relations, edition: string) {
  const pct = (n?: number) => (n == null ? null : 100 * n)
  const columns = (v?: Link) => [
    v?.marketAmount,
    v?.marketTotal,
    pct(v?.first),
    v?.intermediaryAmount,
    v?.intermediaryTotal,
    pct(v?.second),
    v?.weight,
  ]
  const labels = [
    'valor_mercado_usd',
    'base_mercado_usd',
    'cuota_1_pct',
    'valor_intermedio_usd',
    'base_intermedio_usd',
    'cuota_2_pct',
    'peso_pp',
  ]
  return [
    [
      'mercado',
      'sentido',
      'producto',
      'socios',
      'intermedio',
      'socio',
      'año_a',
      'año_b',
      'estado',
      ...labels.map((k) => k + '_a'),
      ...labels.map((k) => k + '_b'),
      'cambio_cuota_1_pp',
      'cambio_cuota_2_pp',
      'aporte_al_cambio_publicado_pp',
      'regla',
      'fuente',
      'edicion',
    ],
    ...net.rows.map((row) => [
      left.market,
      left.side,
      left.product,
      [left.peer, ...left.additional].join(' · '),
      row.via,
      row.partner,
      left.year,
      right.year,
      row.a && row.b ? 'común' : row.a ? 'solo A' : 'solo B',
      ...columns(row.a),
      ...columns(row.b),
      row.first,
      row.second,
      row.net,
      contributionRule,
      sources(left)[0],
      edition,
    ]),
  ]
}
