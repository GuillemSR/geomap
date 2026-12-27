import type { SavedView } from '../lib/scene'
import { newViewId } from '../lib/scene'
import { readTable } from '../lib/data'
import type { Catalogue, GasData } from '../lib/model'
import { number } from '../lib/model'
import type { TradeTable } from '../relations/trade'
import { aggregation, tradeAccount, stress } from '../relations/trade'
import { networkAccount } from '../relations/indirect'
import { networkDelta, netSummary, type NetworkDelta } from '../relations/contributions'
import { gasAccount } from '../lib/queries'
import type { MonthlyGas } from '../lib/monthly'
import { monthlyAccount } from '../lib/monthly'
import { attribution, driverLines, type Attribution } from '../corridors/drivers'
import { flowAccount, simulate } from '../corridors/model'
import type { Corridors } from '../corridors/model'

export function sides(item: SavedView): [SavedView, SavedView?] {
  if (!item.pair) return [item]
  const { pair, ...left } = item
  return [
    { ...left, title: pair.label },
    { ...pair.right, note: '', caveat: '', id: 'b' + item.id.slice(0, 59) },
  ]
}
// A frozen right side carries only public query data, never private fields,
// nested comparisons, identifiers, or a reference to another notebook row.
export function pairViews(left: SavedView, right: SavedView, title: string): SavedView {
  if (left.pair || right.pair || left.id === right.id) throw Error('Selecciona dos vistas distintas.')
  const snapshot = (v: SavedView) => ({
    title: v.title,
    date: v.date,
    revision: v.revision,
    scene: v.scene,
    ...(v.bounds ? { bounds: v.bounds } : {}),
  })
  return {
    ...snapshot(left),
    id: newViewId(),
    title: title.trim().slice(0, 96),
    date: new Date().toISOString(),
    note: '',
    caveat: '',
    pair: { label: left.title, right: snapshot(right) },
  }
}
export const emptyComparison =
  'Lectura en paralelo. Las dos consultas no comparten indicador y base compatibles. Se conservan por separado.'
export type MetricDifference = {
  name: string
  unit: string
  left: number
  right: number
  delta: number
  digits: number
}
export type Difference = {
  reason: string
  metrics: MetricDifference[]
  breakdown?: Attribution
  network?: NetworkDelta
}
export const formatValue = (m: MetricDifference, key: 'left' | 'right' | 'delta') => {
  const v = m[key],
    unit = key === 'delta' && /^%( |$)/.test(m.unit) ? 'pp' : m.unit
  const signed = key === 'delta' && v > 0 ? '+' : ''
  if (v !== 0 && Math.abs(v) < 10 ** -m.digits)
    return (v > 0 ? '< ' : '> −') + number(10 ** -m.digits, m.digits) + ' ' + unit
  return signed + number(v, m.digits) + ' ' + unit
}
export function linesFor(d: Difference) {
  return [
    d.reason,
    ...d.metrics.map(
      (m) =>
        `${m.name} · A ${formatValue(m, 'left')} · B ${formatValue(m, 'right')} · B − A ${formatValue(m, 'delta')}.`,
    ),
    ...(d.breakdown ? driverLines(d.breakdown) : []),
    ...(d.network ? netSummary(d.network) : []),
  ]
}
export async function difference(
  data: Catalogue,
  left: SavedView,
  right: SavedView,
): Promise<Difference> {
  const fallback = (reason = emptyComparison) => ({ reason, metrics: [] })
  if (left.revision !== right.revision || left.revision !== data.manifest.revision)
    return fallback(
      'Ediciones distintas. Se conserva cada edición sin calcular diferencias entre revisiones.',
    )
  const metrics: MetricDifference[] = []
  const add = (
    name: string,
    unit: string,
    a: number | null | undefined,
    b: number | null | undefined,
    digits = 2,
  ) => {
    if (a != null && b != null && Number.isFinite(a) && Number.isFinite(b))
      metrics.push({ name, unit, left: a, right: b, delta: b - a, digits })
  }
  const pct = (v: number | null | undefined) => (v == null ? null : v * 100)
  const finish = (reason: string) =>
    metrics.length
      ? { metrics, reason }
      : fallback('Falta una observación o un denominador en una de las dos consultas.')
  const x = left.scene,
    y = right.scene
  if (x.mode !== y.mode) return fallback()
  if (x.mode === 'observatory' || x.mode === 'laboratory') {
    const { statisticalDifference } = await import('./statisticalDifference')
    return statisticalDifference(data.manifest, x, y)
  }
  if (x.mode === 'relations') {
    const a = x.relations,
      b = y.relations
    if (a.tab !== b.tab) return fallback()
    if (a.tab === 'corridor') {
      if (a.simulation !== b.simulation || a.direction !== b.direction)
        return fallback(
          'Flujos de distinto tipo. Las mediciones, los cortes simulados y los sentidos se mantienen separados.',
        )
      const d = await readTable<Corridors>(data.manifest, 'corridors')
      const u = flowAccount(d, a),
        v = flowAccount(d, b)
      if (!u.ref.complete || !v.ref.complete)
        return fallback('Hay días ausentes en una de las mediciones. Se suspende la diferencia.')
      if (!a.simulation) {
        if (!!a.flowMonth === !!b.flowMonth) add('Volumen observado', 'GWh', u.ref.value, v.ref.value)
        add('Media diaria', 'GWh/día', u.ref.mean, v.ref.mean)
        add('Máxima media semanal', 'GWh/día', u.ref.peak, v.ref.peak)
        return finish(
          'Mismo sentido y días completos. La media diaria permite comparar períodos de diferente duración.',
        )
      }
      if (a.point !== b.point || a.flowMonth !== b.flowMonth || a.flowYear !== b.flowYear)
        return fallback('La prueba de sensibilidad exige el mismo punto y período de referencia.')
      const first = simulate(d, a, u),
        second = simulate(d, b, v)
      if (!first || !second || u.ref.mean === null) return fallback()
      const p = first.result,
        q = second.result
      if (a.duration === b.duration) {
        add('Interrupción', 'GWh', p.lost, q.lost)
        add('Ahorro', 'GWh', p.saved, q.saved)
        add('Otras entradas', 'GWh', p.rerouted, q.rerouted)
        add('Reservas', 'GWh', p.withdrawn, q.withdrawn)
        add('Sin cubrir', 'GWh', p.uncovered, q.uncovered)
        add('Saldo / consumo de referencia', '%', pct(p.fraction), pct(q.fraction))
      }
      add('Saldo diario sin cubrir', 'GWh/día', p.uncovered / a.duration, q.uncovered / b.duration)
      add('Porcentaje compensado', '%', pct(p.corrected), pct(q.corrected))
      const breakdown = attribution(u.ref.mean, a, b, first.alt, second.alt)
      return {
        breakdown,
        ...finish(
          a.duration === b.duration
            ? 'Misma referencia y duración. B − A mide el efecto conjunto de cambiar los supuestos.'
            : 'Horizontes distintos. Se comparan el saldo medio por día y la fracción compensada.',
        ),
      }
    }
    if (a.tab === 'trade' || a.tab === 'exposure') {
      if (
        a.market !== b.market ||
        a.peer !== b.peer ||
        a.product !== b.product ||
        a.side !== b.side ||
        aggregation(a) !== aggregation(b)
      )
        return fallback()
      if (a.tab === 'exposure') {
        if (a.indirect !== b.indirect)
          return fallback(
            'La cuota directa y el indicador de red tienen bases distintas. No se restan ni se suman.',
          )
        if (
          a.additional.length !== b.additional.length ||
          a.additional.some((code) => !b.additional.includes(code))
        )
          return fallback(
            'Los grupos de socios afectados son distintos. Revisa las dos selecciones antes de comparar.',
          )
      }
      const t = await readTable<TradeTable>(data.manifest, 'trade-' + a.product)
      const u = tradeAccount(t, a),
        v = tradeAccount(t, b)
      if (a.tab === 'exposure' && a.indirect) {
        const p = networkAccount(t, a, u)
        const q = networkAccount(t, b, v)
        if (p.blocked || q.blocked)
          return fallback('S19 agrupa territorios sin desglose. No hay un indicador de red comparable.')
        if (p.weighted == null || q.weighted == null)
          return fallback(
            'Faltan operaciones publicadas en una de las redes. Una ausencia no equivale a un peso cero.',
          )
        add('Peso indirecto observado', '%', pct(p.weighted), pct(q.weighted), 3)
        add('Tras corte y sustitución', '%', pct(p.residual), pct(q.residual), 3)
        add('Cobertura por valor', '%', pct(p.coverage), pct(q.coverage))
        add('Mercados con conexión', 'mercados', p.paths.length, q.paths.length, 0)
        add('Conexiones publicadas', 'pares', p.count, q.count, 0)
        const via = a.via && a.via === b.via && p.selected?.via === a.via && q.selected?.via === a.via
        if (via) add('Aporte vía ' + a.via, 'pp', pct(p.selected.weight), pct(q.selected.weight), 4)
        const detail = via
          ? 'Se compara también el aporte del mismo intermediario.'
          : 'La comparación abarca la red completa en cada año.'
        return {
          network: networkDelta(p, q),
          ...finish(
            detail +
              ' Mira primero la cobertura. Los pesos relacionan cuotas por valor de pares publicados. No acreditan reexportaciones y no se suman a la cuota directa.',
          ),
        }
      }
      add('Valor bilateral', 'USD', u.flow?.amount, v.flow?.amount, 0)
      add('Total del mercado', 'USD', u.total, v.total, 0)
      add('Cuota en el mercado', '%', pct(u.flow?.share), pct(v.flow?.share))
      add('Cuota en el socio', '%', pct(u.flow?.otherShare), pct(v.flow?.otherShare))
      add('Concentración HHI', '/ 10.000', u.hhi, v.hhi)
      if (a.tab === 'exposure') {
        const p = stress(u, a),
          q = stress(v, b)
        add('Saldo directo sin cubrir', 'USD', p.gap, q.gap, 0)
        add('Fracción del mercado', '%', pct(p.lost), pct(q.lost))
      }
      return finish(
        'Mismo mercado, socio, producto y sentido. USD corrientes. El valor puede variar por precios y cantidades.' +
          (u.hhi == null || v.hhi == null
            ? ' Se omite el HHI si falta una base comparable o hay territorios agrupados en S19.'
            : ''),
      )
    }
  }
  if (x.mode === 'compare') {
    const a = x.comparison,
      b = y.comparison
    if (a.topic !== b.topic) return fallback()
    if (a.topic === 'gas') {
      if (a.partner !== b.partner || a.reporter !== b.reporter) return fallback()
      const d = await readTable<GasData>(data.manifest, 'gas')
      const base = (year: number, external: boolean) => gasAccount(d, a.reporter, year, external)
      const u = base(a.gasYear, a.external),
        v = base(b.gasYear, b.external)
      if (u.useExternal !== v.useExternal) return fallback()
      const from = Math.min(a.gasYear, b.gasYear),
        to = Math.max(a.gasYear, b.gasYear)
      for (let year = from + 1; year <= to; year++)
        if (base(year, a.external).breakInSeries)
          return fallback('Hay una ruptura de serie o un cambio de miembros en el intervalo.')
      const p = u.observations(a.partner),
        q = v.observations(b.partner)
      add('Gas importado', 'mill. m³', p ? p.value / 1000 : null, q ? q.value / 1000 : null, 3)
      add('Cuota bilateral', '%', p?.ratio, q?.ratio)
      add('HHI', '/ 10.000', u.hhi == null ? null : u.hhi * 10000, v.hhi == null ? null : v.hhi * 10000)
      return finish('Anual de Eurostat, misma definición del declarante, socio y ámbito de compras.')
    }
    if (a.topic === 'monthly') {
      if (
        a.monthlyPartner !== b.monthlyPartner ||
        a.monthlyReporter !== b.monthlyReporter ||
        a.monthlyMeasure !== b.monthlyMeasure ||
        !!a.monthlyPeriod !== !!b.monthlyPeriod
      )
        return fallback()
      const table = await readTable<MonthlyGas>(data.manifest, 'monthly')
      const u = monthlyAccount(table, a).chosen,
        v = monthlyAccount(table, b).chosen
      add(
        'Volumen',
        'mill. m³',
        u.value == null ? null : u.value / 1000,
        v.value == null ? null : v.value / 1000,
        3,
      )
      add('Cuota bilateral', '%', u.quota, v.quota)
      return finish(
        'Serie mensual de Eurostat con el mismo socio, declarante y producto.' +
          (u.provisional || v.provisional ? ' Incluye datos provisionales.' : ''),
      )
    }
  }
  return fallback()
}
