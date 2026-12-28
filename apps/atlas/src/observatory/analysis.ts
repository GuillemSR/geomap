import type { Watch } from './config'
import type {
  Catalog,
  Cell,
  DeskData,
  Indicator,
  Level,
  Observation,
  Population,
  RecordPoint,
  Scope,
  SortMode,
  Subject,
  Timeline,
  Transform,
  UnitChange,
} from './model'
import { missing } from './model'

const numberFormats = new Map<number, Intl.NumberFormat>()
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
export const compareNames = (a: string, b: string) => collator.compare(a, b)
export function clean(s: string) {
  return s
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}
const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']
export function stamp(p: string) {
  if (!p) return missing
  if (p.length === 4) return p
  return p[5] === 'Q'
    ? p.slice(6) + 'T ' + p.slice(0, 4)
    : months[Number(p.slice(5)) - 1] + ' ' + p.slice(0, 4)
}
/** An interval includes the reference period, excluding the same period N years earlier. */
export function beforeWindow(period: string, years: number) {
  return period && years > 0 ? String(Number(period.slice(0, 4)) - years) + period.slice(4) : ''
}
export function annualPeriod(p: string) {
  return beforeWindow(p, 1)
}
export function decimal(n: Cell, places = 2, sign = false) {
  if (n === null || !Number.isFinite(n)) return missing
  let fmt = numberFormats.get(places)
  if (!fmt) {
    fmt = new Intl.NumberFormat('es-ES', {
      minimumFractionDigits: places,
      maximumFractionDigits: places,
      useGrouping: 'always',
    })
    numberFormats.set(places, fmt)
  }
  const tiny = n !== 0 && Math.abs(n) < 10 ** -places
  const prefix = n < 0 ? '−' : sign && n > 0 ? '+' : ''
  return tiny ? (n < 0 ? '> −' : '< ') + fmt.format(10 ** -places) : prefix + fmt.format(Math.abs(n))
}
const scaledUnit = (unit: string) => /^(?:M€|M |mil M |Mt |millones)/.test(unit)
function divisorOf(n: number, unit: string) {
  const abs = Math.abs(n)
  return scaledUnit(unit) || abs < 1e6 ? 1 : abs >= 1e12 ? 1e12 : abs >= 1e9 ? 1e9 : 1e6
}
function magnitudeOf(divisor: number) {
  return divisor === 1e12 ? 'bill.' : divisor === 1e9 ? 'mil M' : divisor === 1e6 ? 'M' : ''
}
export function axisLabel(value: number, step: number, unit: string) {
  const d = divisorOf(value, unit)
  const digits = Math.min(8, Math.max(0, Math.ceil(Math.log10(d / step)) + 1))
  const text = decimal(value / d, digits)
    .replace(/(,\d*?)0+$/, '$1')
    .replace(/,$/, '')
  return [text, magnitudeOf(d)].filter(Boolean).join(' ')
}
export function quantity(n: Cell, digits: number, unit = '', short = false, sign = false) {
  if (n === null || !Number.isFinite(n)) return missing
  const divisor = short ? divisorOf(n, unit) : 1
  const magnitude = magnitudeOf(divisor)
  return [decimal(n / divisor, divisor === 1 ? digits : 2, sign), magnitude, unit]
    .filter(Boolean)
    .join(' ')
}
export function readout(n: Cell, m: Indicator) {
  return readScale(n, m.digits, m.unit)
}
export function readScale(n: Cell, digits: number, unit: string) {
  const numeric = quantity(n, digits, unit, true)
  const suffix = ' ' + unit
  return numeric.endsWith(suffix) ? numeric.slice(0, -suffix.length) : numeric
}
export const metricUnit = (m: Indicator) =>
  m.change === 'pp' ? 'pp' : m.change === 'relative' ? '%' : m.unit.endsWith(' = 100') ? 'puntos' : m.unit
export const deltaDigits = (m: Indicator) =>
  m.change === 'absolute' ? m.digits : Math.max(1, Math.min(3, m.digits || 2))
export const formatDelta = (v: Cell, m: Indicator) =>
  quantity(v, deltaDigits(m), metricUnit(m), true, true)
export function annualChange(v: Cell, before: Cell, method: UnitChange) {
  if (v === null || before === null || (method === 'relative' && before <= 0)) return null
  const change = method === 'relative' ? (100 * (v - before)) / before : v - before
  return Number.isFinite(change) ? change : null
}
export function level(area: string): Level {
  if (area === 'WLD' || area === 'EU27') return 'aggregate'
  if (/^[A-Z]{3}$/.test(area)) return 'world'
  return area.startsWith('M')
    ? 'town'
    : area.startsWith('C')
      ? 'county'
      : area.startsWith('P')
        ? 'province'
        : 'region'
}
export function nameOf(d: DeskData, a: string): string {
  return (
    d.catalog.areas[a] ??
    d.catalog.aggregates[a] ??
    d.catalog.zones[a]?.[0] ??
    d.townLabels?.[a] ??
    d.towns[a]?.[0] ??
    a
  )
}
export function parents(d: DeskData, area: string) {
  const parent = (a: string) => d.towns[a]?.[1] ?? d.catalog.zones[a]?.[1]
  const result: string[] = []
  let x = parent(area)
  while (x && result.length < 4) {
    result.unshift(x)
    x = parent(x)
  }
  return result
}
export const scoped = (c: Catalog, scope: Scope) =>
  scope === 'world' ? Object.keys(c.areas) : Object.keys(c.zones).filter((a) => level(a) === scope)
export function matchingAreas(d: DeskData, q: Watch) {
  const area = q.area
  const kind = level(area)
  if (kind === 'aggregate' || kind === 'world') return q.eu ? d.catalog.eu : Object.keys(d.catalog.areas)
  if (kind === 'town') {
    const a = d.towns[area]
    if (!a || q.district === 'country') return Object.keys(d.towns)
    const reg = d.catalog.zones[a[1]]?.[1]
    return Object.keys(d.towns).filter((k) => {
      const t = d.towns[k]
      if (q.district === 'county' && a[2]) return t[2] === a[2]
      if (q.district === 'region') return d.catalog.zones[t[1]]?.[1] === reg
      return t[1] === a[1]
    })
  }
  if (kind === 'province' && q.district === 'region')
    return scoped(d.catalog, kind).filter((k) => d.catalog.zones[k][1] === d.catalog.zones[area]?.[1])
  return scoped(d.catalog, kind)
}
export function peerAreas(t: Timeline, q: Watch) {
  return [
    q.area,
    ...new Set(
      q.peers.filter(
        (a) =>
          a !== q.area &&
          t.values[a] &&
          (level(a) === level(q.area) || (level(q.area) === 'world' && level(a) === 'aggregate')),
      ),
    ),
  ]
}
export function lookup(t: Timeline, a: string, i: number): Cell {
  return t.values[a]?.[i] ?? null
}
export function shared(t: Timeline, areas: string[]) {
  if (!areas.length) return []
  return t.periods.filter((_, i) => areas.every((a) => lookup(t, a, i) !== null))
}
export function resolve(t: Timeline, q: Watch) {
  const areas = peerAreas(t, q)
  if (q.at === 'common') return shared(t, areas).at(-1) ?? ''
  if (q.at !== 'last') return t.periods.includes(q.at) ? q.at : ''
  return t.periods.findLast((_, i) => lookup(t, q.area, i) !== null) ?? ''
}
export function hasBreak(t: Timeline, m: Indicator, a: string, p: string) {
  return !!(m.breaks?.includes(p) || t.flags?.[a]?.[p]?.includes('b'))
}
export function latestChange(m: Indicator, record: RecordPoint) {
  const [period, value, previous, flags] = record
  if (flags?.includes('b') || m.breaks?.some((p) => annualPeriod(period) < p && p <= period)) return null
  return annualChange(value, previous, m.change)
}
export function point(t: Timeline, m: Indicator, a: string, i: number): Observation {
  const period = t.periods[i] ?? ''
  const value = lookup(t, a, i)
  const gap = m.freq === 'A' ? 1 : m.freq === 'Q' ? 4 : 12
  const before = period ? annualPeriod(period) : ''
  const prior =
    i <= 0 || t.periods[0] > before
      ? -1
      : t.periods[i - gap] === before
        ? i - gap
        : t.periods.indexOf(before)
  const previous = lookup(t, a, prior)
  const flags = t.flags?.[a]?.[period] ?? ''
  const previousFlags = t.flags?.[a]?.[before] ?? ''
  let broken = !!m.breaks?.some((p) => before < p && p <= period)
  for (let j = i; !broken && j >= 0 && t.periods[j] > before; j--)
    broken = !!t.flags?.[a]?.[t.periods[j]]?.includes('b')
  const delta = broken ? null : annualChange(value, previous, m.change)
  return { area: a, period, value, previous, delta, flags, previousFlags, broken }
}
export function reason(row: Observation, m: Indicator) {
  if (row.value === null) return 'Falta el valor del periodo'
  if (row.broken) return 'Ruptura de serie en el intervalo'
  if (row.previous === null) return 'Falta el dato de hace un año'
  if (m.change === 'relative' && row.previous <= 0) return 'La base anual debe ser positiva'
  return row.delta === null ? 'Variación no calculable' : ''
}
export function details(c: Catalog, flags = '') {
  return Array.from(new Set(flags))
    .map((k) => c.flags[k] ?? k)
    .join(' · ')
}
export function observations(data: Timeline, m: Indicator, areas: string[], period: string) {
  const i = data.periods.indexOf(period)
  return areas.map((a) => point(data, m, a, i))
}
export function median(entries: number[]) {
  const sorted = [...entries].sort((a, b) => a - b)
  const n = sorted.length
  if (!n) return null
  return (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2
}
export function ranked(d: DeskData, rows: Observation[], field: 'value' | 'delta', order: SortMode) {
  const available = rows
    .filter((r) => r[field] !== null)
    .sort((a, b) => b[field]! - a[field]! || compareNames(nameOf(d, a.area), nameOf(d, b.area)))
  const positions = new Map<string, number>()
  let last: Cell = null,
    rank = 0
  for (const [i, row] of available.entries()) {
    if (row[field] !== last) rank = i + 1
    last = row[field]
    positions.set(row.area, rank)
  }
  const absent = rows.filter((r) => r[field] === null)
  const display =
    order === 'name'
      ? [...rows].sort((a, b) => compareNames(nameOf(d, a.area), nameOf(d, b.area)))
      : [...(order === 'low' ? [...available].reverse() : available), ...absent]
  return {
    display,
    positions,
    total: rows.length,
    count: available.length,
    median: median(available.map((r) => r[field]!)),
    maximum: available[0]?.[field] ?? null,
    minimum: available.at(-1)?.[field] ?? null,
  }
}
export type Curve = { area: string; values: Cell[] }
export type Chart = {
  periods: string[]
  lines: Curve[]
  unit: string
  digits: number
  transform: Transform
  base: string
  gaps: number
}
export function chart(t: Timeline, m: Indicator, q: Watch): Chart {
  const areas = peerAreas(t, q)
  const at = resolve(t, q)
  const last = t.periods.indexOf(at)
  const after = q.span === 'all' ? '' : beforeWindow(at, Number(q.span))
  const first = t.periods.findIndex((_, i) => areas.some((a) => lookup(t, a, i) !== null))
  const start = Math.max(
    0,
    first,
    t.periods.findIndex((p) => p > after),
  )
  const end = last + 1
  const periods = t.periods.slice(start, end)
  const index = q.transform === 'index'
  const change = q.transform === 'change'
  const segment = index ? periods.findLastIndex((p) => areas.some((a) => hasBreak(t, m, a, p))) : -1
  const anchor = index
    ? periods.findIndex((_, i) => i >= segment && areas.every((a) => (lookup(t, a, i + start) ?? 0) > 0))
    : -1
  const lines = areas.map((area) => ({
    area,
    values: periods.map((_, j) => {
      const p = point(t, m, area, start + j)
      if (change) return p.delta
      if (!index) return p.value
      if (anchor < 0 || j < anchor || p.value === null) return null
      const scaled = (p.value / lookup(t, area, start + anchor)!) * 100
      return Number.isFinite(scaled) ? scaled : null
    }),
  }))
  return {
    periods,
    lines,
    unit: index ? 'índice' : change ? metricUnit(m) : m.unit,
    digits: index ? 1 : change ? deltaDigits(m) : m.digits,
    transform: q.transform,
    base: periods[anchor] ?? '',
    gaps: lines[0].values.filter((x) => x === null).length,
  }
}
export function demographic([men, women]: Population) {
  const bars = men.map((male, i) => {
    const start = i * 5
    return {
      male,
      female: women[i],
      label: i === men.length - 1 ? start + '+' : start + '–' + (start + 4),
    }
  })
  const total = (a = 0, b = bars.length) => bars.slice(a, b).reduce((s, r) => s + r.male + r.female, 0)
  return {
    bars,
    total: total(),
    young: total(0, 3),
    working: total(3, 13),
    seniors: total(13),
    old: total(16),
    male: men.reduce((a, b) => a + b, 0),
    female: women.reduce((a, b) => a + b, 0),
  }
}
export function topicItems(d: DeskData, area: string, subject?: Subject) {
  return d.catalog.indicators.filter((m) => (!subject || m.topic === subject) && d.now[area]?.[m.id])
}
export function hasArea(d: DeskData, area: string) {
  return Boolean(d.catalog.areas[area] || d.catalog.zones[area] || d.towns[area])
}
