import { measures } from '../observatory/purchasing'
import type { Manifest } from '../lib/model'
import type { Scene } from '../lib/scene'
import type { Difference, MetricDifference } from './difference'
import type { Indicator, Observation, Timeline } from '../observatory/model'
import { hasBreak, level, point, resolve, stamp } from '../observatory/analysis'
import { loadView } from '../observatory/reader'
import { research } from '../laboratory/reader'
import { scenario } from '../laboratory/evidence'

const unavailable = (reason: string): Difference => ({ metrics: [], reason })

function compareRow(t: Timeline, m: Indicator, a: Observation, b: Observation): MetricDifference | null {
  if (a.value === null || b.value === null || !a.period || !b.period) return null
  if (/[dy]/.test(a.flags + b.flags)) return null
  if (a.area !== b.area && (a.period !== b.period || m.unit.includes('moneda local'))) return null
  const [from, to] = [a.period, b.period].sort()
  if (
    m.breaks?.some((p) => from < p && p <= to) ||
    t.periods.some((p) => from < p && p <= to && hasBreak(t, m, a.area, p))
  )
    return null
  return {
    name: m.title,
    unit: m.unit,
    left: a.value,
    right: b.value,
    delta: b.value - a.value,
    digits: m.digits,
  }
}
const missing =
  'Falta una observación comparable o hay una ruptura, una definición o un año de referencia distintos.'
const simultaneous =
  'Para comparar dos territorios fija el mismo periodo. Para medir un cambio temporal conserva el territorio.'
export async function statisticalDifference(manifest: Manifest, x: Scene, y: Scene): Promise<Difference> {
  if (x.mode === 'observatory' && y.mode === 'observatory') {
    if (x.watch.section === 'purchasing' && y.watch.section === 'purchasing') {
      const [a, b] = await Promise.all([loadView(manifest, x.watch), loadView(manifest, y.watch)])
      const u = a.buying!,
        v = b.buying!
      if (u.start !== v.start || u.end !== v.end || u.basis !== v.basis || u.issue || v.issue)
        return unavailable(
          'Usa el mismo intervalo completo y la misma magnitud en ambas consultas de poder de compra.',
        )
      if (x.watch.area !== y.watch.area && u.price.id !== v.price.id)
        return unavailable('La comparación entre países requiere una misma serie de precios.')
      const p = measures(u, a.d, x.watch.area)!,
        q = measures(v, b.d, y.watch.area)!
      const metrics: MetricDifference[] = [
        {
          name: 'Precios acumulados',
          unit: '%',
          left: p.priceChange,
          right: q.priceChange,
          delta: q.priceChange - p.priceChange,
          digits: 2,
        },
        {
          name: 'Poder de compra',
          unit: '%',
          left: p.realChange,
          right: q.realChange,
          delta: q.realChange - p.realChange,
          digits: 2,
        },
      ]
      return {
        metrics,
        reason:
          'Variaciones acumuladas entre ' +
          stamp(u.start) +
          ' y ' +
          stamp(u.end) +
          '. Cada cesta parte de 100 en su propio territorio.',
      }
    }
    if (x.watch.section === 'monitor' && y.watch.section === 'monitor') {
      if (level(x.watch.area) !== level(y.watch.area))
        return unavailable('Las dos selecciones tienen distinta escala territorial.')
      const [a, b] = await Promise.all([loadView(manifest, x.watch), loadView(manifest, y.watch)])
      const metrics: MetricDifference[] = []
      for (const row of a.board!.rows) {
        const other = b.board!.rows.find((s) => s.m.id === row.m.id)
        if (!other) continue
        const current = compareRow(row.t, row.m, row.own, other.own)
        if (current)
          metrics.push({
            ...current,
            name:
              current.name +
              ' · ' +
              stamp(row.own.period) +
              (row.own.period === other.own.period ? '' : ' → ' + stamp(other.own.period)),
          })
      }
      if (!metrics.length)
        return unavailable(
          'Los paneles no tienen series comparables con cifras compatibles en los dos cierres.',
        )
      return {
        metrics,
        reason:
          'Seguimiento · Se comparan las series en común del territorio principal de cada panel. Si cambia el territorio se exige el mismo periodo.',
      }
    }
    const target = [x.watch, y.watch]
    if (
      target.some((q) => !['series', 'overview'].includes(q.section) || q.transform !== 'level') ||
      x.watch.id !== y.watch.id ||
      level(x.watch.area) !== level(y.watch.area)
    )
      return unavailable(
        'Elige dos vistas de valor de la misma serie y nivel territorial. Las distribuciones, índices y cruces se leen por separado.',
      )
    const [a, b] = await Promise.all(target.map((q) => loadView(manifest, q)))
    if (a.fallback || b.fallback || a.m.id !== b.m.id)
      return unavailable(
        'La selección original requiere una sustitución. Se conservan las dos lecturas independientes.',
      )
    const row = (v: typeof a) =>
      point(v.timeline, v.m, v.q.area, v.timeline.periods.indexOf(resolve(v.timeline, v.q)))
    const u = row(a),
      v = row(b)
    if (u.area !== v.area && u.period !== v.period) return unavailable(simultaneous)
    const result = compareRow(a.timeline, a.m, u, v)
    if (!result) return unavailable(missing)
    return {
      metrics: [result],
      reason:
        'Misma serie y unidad. Se comparan solo los territorios principales · ' +
        stamp(u.period) +
        ' y ' +
        stamp(v.period) +
        '.',
    }
  }
  if (x.mode === 'laboratory' && y.mode === 'laboratory') {
    const a = x.lab,
      b = y.lab
    if (a.panel === 'goods' && b.panel === 'goods') {
      const u = a.goods,
        v = b.goods
      if (u.market !== v.market || u.side !== v.side)
        return unavailable('Los perfiles comerciales necesitan el mismo mercado y sentido.')
      const { selection } = await import('../goods/analysis')
      const [m, n] = await Promise.all([selection(manifest, u), selection(manifest, v)])
      const s = m.view.selected,
        t = n.view.selected
      if (
        !s ||
        !t ||
        s.code !== t.code ||
        s.amount === null ||
        t.amount === null ||
        (u.product && u.product !== s.code) ||
        (v.product && v.product !== t.code)
      )
        return unavailable('Elige el mismo producto HS22 con valor publicado en ambos ejercicios.')
      const metrics: MetricDifference[] = []
      function add(name: string, unit: string, left: number | null, right: number | null, digits = 0) {
        if (left !== null && right !== null)
          metrics.push({ name, unit, left, right, delta: right - left, digits })
      }
      add('Valor comercial', 'USD', s.amount, t.amount)
      add('HHI', '/ 10.000', s.hhi, t.hhi)
      if (s.weight !== null && t.weight !== null)
        add('Peso del producto', '%', 100 * s.weight, 100 * t.weight, 3)
      if (s.leader === t.leader && s.share !== null && t.share !== null)
        add('Cuota de ' + s.leader, '%', 100 * s.share, 100 * t.share, 2)
      return {
        metrics,
        reason:
          'HS22 ' +
          s.code +
          ' · ' +
          u.year +
          ' y ' +
          v.year +
          '. Mismo mercado y sentido, en USD corrientes.' +
          (s.leader !== t.leader
            ? ' El primer socio ha cambiado. Se omite la diferencia de cuotas.'
            : ''),
      }
    }
    if (a.panel !== b.panel || (a.panel !== 'power' && a.study !== b.study))
      return unavailable('Las dos vistas pertenecen a estudios o paneles diferentes.')
    const [u, v] = await Promise.all([research(manifest, a), research(manifest, b)])
    if (a.area !== b.area && u.period !== v.period) return unavailable(simultaneous)
    if (a.panel === 'test') {
      const p = scenario(u),
        q = scenario(v)
      if (!p?.area || !q?.area || p.shock !== q.shock || a.area !== b.area || u.period !== v.period)
        return unavailable(
          'Dos simulaciones requieren el mismo país, año, estudio y un valor de partida válido.',
        )
      const left = p.area.residual,
        right = q.area.residual
      return {
        metrics: [
          { name: p.spec.result, unit: p.spec.unit, left, right, delta: right - left, digits: 3 },
        ],
        reason:
          'Diferencia entre hipótesis sobre una misma base de ' + u.period + '. El resultado es teórico.',
      }
    }
    const metrics: MetricDifference[] = []
    for (const c of u.comparisons) {
      const other = v.comparisons.find((item) => item.metric.id === c.metric.id)
      if (!other) continue
      const metric = compareRow(c.data, c.metric, c.primary, other.primary)
      if (metric) metrics.push(metric)
    }
    if (!metrics.length) return unavailable(missing)
    return {
      metrics,
      reason:
        'Países principales · ' +
        u.period +
        ' y ' +
        v.period +
        ' · ' +
        metrics.length +
        ' de ' +
        u.comparisons.length +
        ' series comparables. Los valores ausentes y las rupturas quedan fuera del cálculo.',
    }
  }
  return unavailable('Las consultas pertenecen a espacios diferentes.')
}
