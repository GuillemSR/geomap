import type { Cell, DeskData, Indicator, Observation, Timeline } from '../observatory/model'
import { lookup, point, median, compareNames } from '../observatory/analysis'
import type { LabQuery } from './config'
import type { Study } from './studies'
import { experiments } from './simulation'

export type Entry = { metric: Indicator; data: Timeline }
export type YearCount = { period: string; own: number; pairs: number }
export type Position = {
  low: number
  q25: number
  median: number
  q75: number
  high: number
}
export type PeerValue = {
  area: string
  value: number
  rank: number
  flags: string
}
export type Comparison = Entry & {
  primary: Observation
  reference: Observation | null
  values: PeerValue[]
  distribution: Position | null
}
export type Dossier = {
  d: DeskData
  q: LabQuery
  study: Study
  years: YearCount[]
  period: string
  comparisons: Comparison[]
  active: Comparison
  universe: string[]
  warnings: string[]
}

/** One period across the entire table, including each country and the reference distribution. */
export function coverage(entries: Entry[], area: string, peer: string) {
  const years = new Map<string, YearCount>()
  for (const entry of entries) {
    const t = entry.data
    for (const [i, period] of t.periods.entries()) {
      const own = lookup(t, area, i) !== null
      const other = Boolean(peer) && lookup(t, peer, i) !== null
      if (!own && !other) continue
      const row = years.get(period) ?? { period, own: 0, pairs: 0 }
      if (own) row.own++
      if (own && other) row.pairs++
      years.set(period, row)
    }
  }
  return [...years.values()].sort((a, b) => b.period.localeCompare(a.period))
}
export function selectYear(years: YearCount[], requested: string) {
  if (requested !== 'best' && requested !== 'last') return requested
  // Preserve the most recent tie. Never join two different countries' final years.
  const possible = years.filter((y) => y.own > 0)
  if (requested === 'last') return possible[0]?.period ?? years[0]?.period ?? ''
  let best = possible[0]
  for (const y of possible) {
    if (y.pairs > best.pairs || (y.pairs === best.pairs && y.own > best.own)) best = y
  }
  return best?.period ?? years[0]?.period ?? ''
}

function quantile(sorted: number[], fraction: number) {
  const pos = (sorted.length - 1) * fraction
  const i = Math.floor(pos)
  return sorted[i] + (pos - i) * (sorted[Math.ceil(pos)] - sorted[i])
}
export function compare(
  entry: Entry,
  names: Record<string, string>,
  area: string,
  peer: string,
  period: string,
  universe: string[],
): Comparison {
  const { metric, data } = entry
  const index = data.periods.indexOf(period)
  const one = (id: string) => ({ ...point(data, metric, id, index), period })
  const primary = one(area)
  const reference = peer ? one(peer) : null
  const values: PeerValue[] = []
  for (const id of universe) {
    const value = lookup(data, id, index)
    if (value !== null)
      values.push({
        area: id,
        value,
        rank: 0,
        flags: data.flags?.[id]?.[period] ?? '',
      })
  }
  values.sort(
    (a, b) =>
      b.value - a.value || compareNames(names[a.area], names[b.area]) || a.area.localeCompare(b.area),
  )
  values.forEach((v, i) => {
    v.rank = i && v.value === values[i - 1].value ? values[i - 1].rank : i + 1
  })
  const sorted = values.map((v) => v.value).reverse()
  const distribution =
    sorted.length < 5
      ? null
      : {
          low: sorted[0],
          q25: quantile(sorted, 0.25),
          median: median(sorted)!,
          q75: quantile(sorted, 0.75),
          high: sorted[sorted.length - 1],
        }
  return { ...entry, primary, reference, values, distribution }
}

export function analyze(d: DeskData, study: Study, request: LabQuery, entries: Entry[]): Dossier {
  if (!entries.length) throw Error('Esta edición carece de las series del estudio.')
  const names = d.catalog.areas
  if (!Object.hasOwn(names, request.area))
    throw Error('No hay ficha estadística para ese territorio en esta edición.')
  const warnings: string[] = []
  const q = { ...request }
  if (q.peer && (!Object.hasOwn(names, q.peer) || q.area === q.peer)) {
    warnings.push('Se ha retirado una referencia duplicada o sin ficha.')
    q.peer = ''
  }
  if (entries.length < study.metrics.length)
    warnings.push(
      'Esta edición contiene ' +
        entries.length +
        ' de las ' +
        study.metrics.length +
        ' series del estudio.',
    )
  if (q.panel === 'power' && study.id !== 'electricity') {
    q.panel = 'research'
    warnings.push('La edición seleccionada carece del balance eléctrico completo.')
  }
  const years = coverage(entries, q.area, q.peer)
  const experiment = study.shock ? experiments[study.shock] : null
  if (q.panel === 'test' && !experiment) q.panel = 'research'
  if (experiment && q.change > experiment.change.max) q.change = experiment.change.default
  const anchor =
    q.panel === 'test' && experiment ? entries.find((e) => e.metric.id === experiment.base) : undefined
  const eligible = anchor
    ? years.filter((y) => lookup(anchor.data, q.area, anchor.data.periods.indexOf(y.period)) !== null)
    : []
  const period = selectYear(eligible.length ? eligible : years, q.period)
  const universe = q.group === 'eu' ? d.catalog.eu : Object.keys(names)
  const comparisons = entries.map((e) => compare(e, names, q.area, q.peer, period, universe))
  const active =
    comparisons.find((c) => c.metric.id === (anchor?.metric.id ?? q.focus)) ??
    comparisons.find((c) => c.primary.value !== null) ??
    comparisons[0]
  if (!period || !comparisons.some((c) => c.primary.value !== null)) {
    warnings.push(
      years.some((y) => y.own)
        ? 'El país no tiene valores en el año elegido. Prueba «Mejor cobertura».'
        : 'El país carece de datos para esta investigación. Prueba otro tema o cambia de país.',
    )
  } else if (q.peer && !comparisons.some((c) => c.primary.value !== null && c.reference?.value != null)) {
    warnings.push('No hay valores simultáneos para estos dos países en el periodo elegido.')
  }
  return {
    d,
    q,
    study,
    years,
    period,
    comparisons,
    active,
    universe,
    warnings,
  }
}

export function marker(value: Cell, dist: Position | null) {
  if (value === null || !dist) return null
  return dist.high === dist.low
    ? 50
    : Math.min(100, Math.max(0, (100 * (value - dist.low)) / (dist.high - dist.low)))
}
