import type { Relations } from './config'
import { member } from './config'
import type { Account, TradeTable } from './trade'
import { imports, percent } from './trade'
import { number } from '../lib/model'
import { sources } from './references'

type Segment = { country: string; amount: number }
type Adjacent = { total: number; partners: Map<string, number> }
export const indirectNote =
  'Indicador de exposición indirecta por valor. Multiplica cuotas de dos relaciones del mismo año, producto y sentido. No identifica reexportaciones ni insumos, no mide pérdidas y no se suma al corte directo.'
export const networkFilter = (r: Relations) =>
  [r.side, r.product, r.market, r.year, r.peer, ...r.additional].join('/')

// A→B and B→C are keyed in the direction of the query. In import mode
// A is the buyer. This is a weighted association, never a traced shipment.
export function networkAccount(t: TradeTable, r: Relations, a: Account) {
  const focus = [r.peer, ...r.additional]
  const blocked = focus.includes('S19') || r.market === 'S19'
  const unit = (k: string) => (a.bloc && member(k) ? 'EU27' : k)
  const sums = new Map<string, Adjacent>()
  const inbound = imports(r)
  for (const [e, i, v] of t[a.year] ?? []) {
    const left = unit(inbound ? i : e),
      right = unit(inbound ? e : i)
    if (left === right) continue
    const next = sums.get(left) ?? { total: 0, partners: new Map<string, number>() }
    next.total += v
    if (focus.includes(right)) next.partners.set(right, (next.partners.get(right) ?? 0) + v)
    sums.set(left, next)
  }
  const possible = a.rows.filter((p) => !focus.includes(p.country))
  const rows = possible
    .map((p) => {
      const mid = sums.get(p.country)
      const valid = !blocked && p.country !== 'S19' && !!mid?.total
      const matches: Segment[] = valid
        ? [...mid.partners]
            .map(([country, amount]) => ({ country, amount }))
            .sort((a, b) => b.amount - a.amount || a.country.localeCompare(b.country))
        : []
      const amount = matches.length ? matches.reduce((sum, d) => sum + d.amount, 0) : null
      const rate = amount != null ? amount / mid!.total : null
      const weight = rate == null ? null : rate * p.share
      return {
        via: p.country,
        first: p,
        valid,
        matches,
        amount,
        total: valid ? mid.total : null,
        rate,
        weight,
      }
    })
    .sort(
      (a, b) =>
        (b.weight ?? -1) - (a.weight ?? -1) ||
        b.first.amount - a.first.amount ||
        a.via.localeCompare(b.via),
    )
  const paths = rows.filter((p) => p.weight != null)
  const count = paths.reduce((sum, p) => sum + p.matches.length, 0)
  const measured = rows.filter((p) => p.valid)
  const rest = possible.reduce((s, p) => s + p.amount, 0)
  const observed = measured.reduce((s, p) => s + p.first.amount, 0)
  const coverage = !rest || blocked ? null : observed / rest
  const weighted = paths.length ? paths.reduce((sum, p) => sum + p.weight!, 0) : null
  const residual = weighted == null ? null : weighted * (r.cut / 100) * (1 - r.recovery / 100)
  const selected = paths.find((p) => p.via === r.via) ?? paths[0]
  return {
    total: a.total,
    focus,
    blocked,
    rows,
    paths,
    count,
    rest,
    observed,
    coverage,
    measured,
    weighted,
    residual,
    selected,
  }
}
export type NetworkAccount = ReturnType<typeof networkAccount>
export function networkSummary(r: Relations, net: NetworkAccount, name: (key: string) => string) {
  if (net.blocked) return 'No se desglosa la categoría territorial S19. No se calcula la red indirecta.'
  if (!net.paths.length)
    return 'Sin pares publicados que conecten el mercado con los socios seleccionados a través de un tercer mercado. No equivale a exposición nula.'
  const top = net.selected
  return `${net.count} conexiones observadas a través de ${net.paths.length} mercados. Exposición ponderada por valor del ${percent(net.weighted, 3)}. Con un corte del ${r.cut} % y una sustitución del ${r.recovery} %, el indicador residual sería del ${percent(net.residual, 3)}. ${name(top.via)} aporta ${number(top.weight! * 100, 4)} puntos porcentuales. Cobertura de los demás socios por valor del ${percent(net.coverage, 2)}.`
}
export const networkFields = [
  'estado_red',
  'base_intermedio_usd',
  'valor_intermedio_con_grupo_usd',
  'grupo_en_intermedio_pct',
  'aporte_indirecto_pp',
  'indicador_indirecto_pct',
  'residuo_indirecto_pct',
  'cobertura_red_pct',
]
export function networkRow(net: NetworkAccount, country: string) {
  const p = net.rows.find((p) => p.via === country)
  const pct = (v: number | null | undefined) => (v == null ? null : v * 100)
  const status = !p
    ? 'socio directo del grupo'
    : !p.valid
      ? 'sin base territorial comparable'
      : p.amount == null
        ? 'sin par publicado'
        : 'observado'
  return [
    status,
    p?.total,
    p?.amount,
    pct(p?.rate),
    pct(p?.weight),
    pct(net.weighted),
    pct(net.residual),
    pct(net.coverage),
  ]
}
export function networkRows(net: NetworkAccount, r: Relations, edition: string) {
  return [
    [
      'año',
      'producto',
      'sentido',
      'mercado',
      'intermedio',
      'socio_del_grupo',
      'tramo_1_usd',
      'base_1_usd',
      'cuota_1_pct',
      'tramo_2_usd',
      'base_2_usd',
      'cuota_2_pct',
      'aporte_pp',
      'corte_pct',
      'sustitucion_pct',
      'residuo_pp',
      'alcance',
      'fuente',
      'edicion',
    ],
    ...net.paths.flatMap((p) =>
      p.matches.map((m) => {
        const second = m.amount / p.total!
        const points = 100 * p.first.share * second
        return [
          r.year,
          r.product,
          imports(r) ? 'compras' : 'ventas',
          r.market,
          p.via,
          m.country,
          p.first.amount,
          net.total,
          p.first.share * 100,
          m.amount,
          p.total,
          second * 100,
          points,
          r.cut,
          r.recovery,
          ((points * r.cut) / 100) * (1 - r.recovery / 100),
          indirectNote,
          sources(r)[0],
          edition,
        ]
      }),
    ),
  ]
}
