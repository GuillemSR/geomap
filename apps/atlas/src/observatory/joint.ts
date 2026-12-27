/** Matched observations for a two-variable chart. Never carry the previous value forward. */
import type { DeskData, Indicator, Timeline } from './model'
import type { Watch } from './config'
import { beforeWindow, level, matchingAreas, median, topicItems } from './analysis'

export type Pair = { area: string; period: string; x: number; y: number; xf: string; yf: string }
export type Group = {
  points: Pair[]
  coverage: { period: string; count: number }[]
  period: string
  total: number
  dropped: { noX: number; noY: number; both: number }
  first: string
  last: string
  rho: number | null
  midX: number | null
  midY: number | null
}

const matches: Record<string, string[]> = {
  'es-growth': ['epa-unemployment', 'es-activity', 'es-wages', 'es-consumption'],
  'es-cpi': ['es-core', 'es-cpi-energy', 'es-euribor'],
  'es-euribor': ['es-rate', 'es-cpi'],
  'es-tax': ['es-tax-irpf', 'es-tax-vat'],
  'es-water': ['es-gen-hydro', 'es-gen-combined'],
  'es-gen-hydro': ['es-water', 'es-reservoir'],
  'es-gen-solar': ['es-gen-combined', 'es-gen-wind'],
  'es-gen-combined': ['es-gen-solar', 'es-gen-wind'],
  'es-seniors': ['es-young', 'es-old'],
  'es-unemployment': ['es-growth', 'es-wages'],
  'epa-unemployment': ['es-growth', 'epa-employment', 'epa-activity'],
  'growth-imf': ['unemployment', 'gov-balance', 'debt'],
  growth: ['unemployment', 'investment'],
  unemployment: ['growth-imf', 'inflation-imf'],
  'inflation-imf': ['unemployment', 'growth-imf'],
  'eu-dependence': ['eu-renewable', 'eu-heat', 'eu-median-pps'],
  'eu-renewable': ['eu-dependence', 'eu-heat'],
  'energy-dependence': ['fuel-imports', 'clean-final', 'greenhouse-pc'],
  'fuel-imports': ['energy-dependence', 'primary-use'],
  'fuel-exports': ['rents', 'current', 'oil-rents'],
  debt: ['gov-balance', 'interest', 'growth-imf'],
  'greenhouse-pc': ['purchasing', 'primary-use'],
  'town-pop': ['town-firms', 'town-income'],
  'town-rent': ['town-house-income', 'town-income'],
  'town-income': ['town-rent', 'town-firms'],
  'cat-density': ['cat-ist', 'cat-income'],
  'county-pop': ['county-firms'],
  'cat-ist': ['cat-density'],
}
export function candidates(d: DeskData, q: Watch, m: Indicator) {
  const area = level(q.area)
  const first = m.ranges[area]?.[1] ?? m.first
  const last = m.ranges[area]?.[2] ?? m.last
  const priorities = matches[m.id] ?? []
  const weight = (n: Indicator) => {
    const rank = priorities.indexOf(n.id)
    return rank >= 0 ? rank : n.topic === m.topic ? 100 : n.source === m.source ? 200 : 300
  }
  return topicItems(d, q.area)
    .filter((n) => {
      if (n.id === m.id || m.freq !== n.freq) return false
      const r = n.ranges[area]
      return !!r && r[1] <= last && r[2] >= first
    })
    .sort((a, b) => weight(a) - weight(b))
}

/** Centred incremental moments keep the calculation stable for large currency amounts. */
export function correlation(points: Pair[]) {
  if (points.length < 3) return null
  let mx = 0,
    my = 0,
    xx = 0,
    xy = 0,
    yy = 0,
    n = 0
  for (const p of points) {
    const dx = p.x - mx,
      dy = p.y - my
    n++
    mx += dx / n
    my += dy / n
    xx += dx * (p.x - mx)
    xy += dx * (p.y - my)
    yy += dy * (p.y - my)
  }
  if (!(xx > 0 && yy > 0)) return null
  const r = xy / Math.sqrt(xx) / Math.sqrt(yy)
  return Number.isFinite(r) ? Math.max(-1, Math.min(1, r)) : null
}

export function paired(d: DeskData, q: Watch, x: Timeline, y: Timeline): Group {
  const columns = y.periods.map((p, i) => [p, i] as const)
  const iy = new Map(columns)
  const calendar = x.periods.flatMap((p, i) => {
    const j = iy.get(p)
    return j === undefined ? [] : [{ period: p, ix: i, iy: j }]
  })
  const overTime = q.sample === 'time'
  const areas = overTime ? [q.area] : matchingAreas(d, q)
  const coverage = calendar.map(({ period, ix, iy }) => {
    let count = 0
    for (const a of areas) if (x.values[a]?.[ix] != null && y.values[a]?.[iy] != null) count++
    return { period, count }
  })
  const preferred = coverage.reduce(
    (winner, c) => (c.count > 0 && c.count >= (winner?.count ?? 0) ? c : winner),
    undefined as { period: string; count: number } | undefined,
  )
  const latest = coverage.findLast((c) => c.count > 0)
  const period =
    q.crossAt === 'widest'
      ? (preferred?.period ?? '')
      : q.crossAt === 'last'
        ? (latest?.period ?? '')
        : q.crossAt
  const max = calendar.find((c) => c.period === period)
  const after = q.span === 'all' ? '' : beforeWindow(period, Number(q.span))
  const included = !max
    ? []
    : overTime
      ? calendar.filter((c) => c.period <= max.period && c.period > after)
      : [max]
  const points: Pair[] = []
  const dropped = { noX: 0, noY: 0, both: 0 }
  for (const { ix, iy, period: p } of included) {
    for (const area of areas) {
      const vx = x.values[area]?.[ix],
        vy = y.values[area]?.[iy]
      if (vx == null && vy == null) dropped.both++
      else if (vx == null) dropped.noX++
      else if (vy == null) dropped.noY++
      else
        points.push({
          area,
          period: p,
          x: vx,
          y: vy,
          xf: x.flags?.[area]?.[p] ?? '',
          yf: y.flags?.[area]?.[p] ?? '',
        })
    }
  }
  return {
    points,
    period,
    coverage,
    total: areas.length * included.length,
    dropped,
    first: included[0]?.period ?? '',
    last: included.at(-1)?.period ?? '',
    rho: correlation(points),
    midX: median(points.map((p) => p.x)),
    midY: median(points.map((p) => p.y)),
  }
}
