import type { Coord } from '../lib/model'
import { number } from '../lib/model'
import type { Relations } from '../relations/config'
import { daysInMonth, periodLabel } from '../relations/config'
import type { PointKey } from './config'
import { corridorCredit } from './config'
import type { Observation } from '../research/observations'

export type FlowMonth = [
  gwh: number | null,
  days: number,
  zeros: number,
  first: number | null,
  last: number | null,
  peak7: number | null,
  observedDays: number,
  zeroDays: number,
  peakStart: number | null,
]
type Reserve = [stock: number, withdrawal: number, peak7: number, days: number]
export type Station = {
  name: string
  country: string
  neighbor: string
  coord: Coord
  operator: string
  operatorName: string
  label: string
  asset: string | null
  entry: FlowMonth[]
  exit?: FlowMonth[]
}
// Signed interconnection balances and aggregate capacity of the Spanish
// virtual balancing tank. Availability is not a right of access to a terminal.
type Bulletin = [
  almeria: number,
  tarifa: number,
  total: number,
  contracted: number,
  available: number,
  page: number,
]
export type Corridors = {
  points: Record<PointKey, Station>
  storage: Partial<Record<string, Reserve[]>>
  demand: Partial<Record<string, number[]>>
  regas: Bulletin[]
}
export const pointKeys = (data: Corridors) => Object.keys(data.points) as PointKey[]
export const mIndex = (year: number, month: number) => (year - 2021) * 12 + month - 1
export const yearOf = (i: number) => 2021 + Math.floor(i / 12)
export const dateOf = (i: number) => periodLabel(yearOf(i), 1 + (i % 12))
export const lengthOf = (i: number) => daysInMonth(yearOf(i), 1 + (i % 12))
const precise = (value: number, digits: number) => {
  const scale = 10 ** -digits
  if (value !== 0 && Math.abs(value) < scale) return (value > 0 ? '< ' : '> −') + number(scale, digits)
  return number(value, digits)
}
export const energyText = (value: number | null, digits = 2) =>
  value == null ? 'Sin dato' : precise(value, digits) + ' GWh'
export const rateText = (value: number | null) =>
  value == null ? 'Sin dato' : precise(value, 2) + ' GWh/día'
export const shareText = (v: number | null) => (v == null ? 'Sin base' : precise(v * 100, 2) + ' %')
const sum = (vs: number[]) => vs.reduce((acc, x) => acc + x, 0)
const max = (vs: number[]) => (vs.length ? Math.max(...vs) : null)
const exists = <T>(v: T | null | undefined): v is T => v != null

function monthAt(p: Station, side: Relations['direction'], i: number) {
  const row = p[side]?.[i]
  const [value, days, zeros, first, last, peak, present, zero, peakStart] = row ?? [
    null,
    0,
    0,
    null,
    null,
    null,
    0,
    0,
    null,
  ]
  const calendar = lengthOf(i)
  return {
    i,
    calendar,
    value,
    days,
    zeros,
    first,
    last,
    peak,
    present,
    zero,
    peakStart,
    mean: value != null && days ? value / days : null,
    complete: days === calendar,
    available: !!row,
  }
}
export type ObservedMonth = ReturnType<typeof monthAt>
export function dayState(m: ObservedMonth, day: number) {
  if (!m.available || day > m.calendar || day < 1) return 'outside'
  const bit = 1 << (day - 1)
  if (!(m.present & bit)) return 'missing'
  return m.zero & bit ? 'zero' : 'positive'
}
export function daysByState(m: ObservedMonth, state: ReturnType<typeof dayState>) {
  return Array.from({ length: m.calendar }, (_, i) => i + 1).filter((d) => dayState(m, d) === state)
}
export function datesText(days: number[]) {
  const ranges = []
  for (let i = 0; i < days.length; i++) {
    const start = days[i]
    while (days[i + 1] === days[i] + 1) i++
    ranges.push(start === days[i] ? String(start) : start + '–' + days[i])
  }
  return ranges.join(', ')
}
export function gasDate(index: number, day: number) {
  return [yearOf(index), 1 + (index % 12), day].map((x) => String(x).padStart(2, '0')).join('-')
}
export function peakDates(m: ObservedMonth) {
  return m.peakStart ? gasDate(m.i, m.peakStart) + ' a ' + gasDate(m.i, m.peakStart + 6) : null
}
export function annualSeries(p: Station, side: Relations['direction'], year: number) {
  return Array.from({ length: 12 }, (_, i) => monthAt(p, side, mIndex(year, i + 1)))
}
export function measure(p: Station, r: Relations, side = r.direction) {
  const months = r.flowMonth
    ? [monthAt(p, side, mIndex(r.flowYear, r.flowMonth))]
    : annualSeries(p, side, r.flowYear)
  const calendar = sum(months.map((m) => m.calendar)),
    days = sum(months.map((m) => m.days))
  const value = days ? sum(months.map((m) => m.value ?? 0)) : null
  const peak = max(months.map((m) => m.peak).filter(exists))
  const best = peak === null ? null : months.find((m) => m.peak === peak)
  return {
    calendar,
    days,
    value,
    complete: days === calendar,
    mean: value != null ? value / days : null,
    zeros: sum(months.map((m) => m.zeros)),
    peak,
    peakWindow: best ? peakDates(best) : null,
    months,
  }
}
function nationalData(data: Corridors, country: string, ref: ReturnType<typeof measure>) {
  const use = data.demand?.[country]
  const consumption = ref.months.map((m) => use?.[m.i] ?? null)
  const anomalous = consumption.some((v) => v === 0)
  const value = consumption.every((v) => v != null && v > 0) ? sum(consumption as number[]) : null
  const reason = value
    ? ''
    : anomalous
      ? 'El archivo marca cero en agosto de 2026 para España. Se conserva el dato y se suspende la razón sobre consumo.'
      : use
        ? 'Faltan meses de consumo en el período elegido.'
        : 'La muestra de Eurostat no incluye este país.'
  const rows = ref.months.map((m) => (country === 'ESP' ? data.regas?.[m.i - 48] : undefined))
  const bulletin = rows.every(exists)
    ? {
        almeria: sum(rows.map((m) => m[0])),
        tarifa: sum(rows.map((m) => m[1])),
        total: sum(rows.map((m) => m[2])),
        contracted: sum(rows.map((m) => m[3])),
        available: sum(rows.map((m) => m[4])),
        pages: [...new Set(rows.map((m) => m[5]))].sort().join(', '),
        daily: sum(rows.map((m) => m[4])) / ref.calendar,
      }
    : null
  return { consumption, value, reason, mean: value ? value / ref.calendar : null, bulletin }
}

export function flowAccount(data: Corridors, r: Relations) {
  const station = data.points[r.point]
  const period = periodLabel(r.flowYear, r.flowMonth)
  const ref = measure(station, r)
  const national = nationalData(data, station.country, ref)
  const previous = r.flowYear > 2021 ? measure(station, { ...r, flowYear: r.flowYear - 1 }) : null
  const change =
    ref.complete && previous?.complete && previous.value ? ref.value! / previous.value - 1 : null
  const counter = station.exit ? measure(station, r, r.direction === 'entry' ? 'exit' : 'entry') : null
  const net =
    counter?.complete && ref.complete
      ? r.direction === 'entry'
        ? ref.value! - counter.value!
        : counter.value! - ref.value!
      : null
  const peers = pointKeys(data)
    .filter((key) => data.points[key].country === station.country && data.points[key][r.direction])
    .map((key) => ({ key, point: data.points[key], ...measure(data.points[key], r) }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.point.name.localeCompare(b.point.name, 'es'))
  const covered = peers.filter((p) => p.complete)
  const base = sum(covered.map((p) => p.value!))
  const share = ref.complete && base > 0 ? ref.value! / base : null
  const latest = station[r.direction]?.findLastIndex((row, i) => row[1] === lengthOf(i)) ?? -1
  const coverage = `${ref.days} de ${ref.calendar} días · ${ref.zeros} con flujo cero`
  return {
    station,
    national,
    period,
    ref,
    previous,
    change,
    counter,
    net,
    peers,
    covered,
    base,
    share,
    latest,
    coverage,
  }
}
export type FlowAccount = ReturnType<typeof flowAccount>
export function calendarNote(a: FlowAccount) {
  const gaps = a.ref.months.flatMap((m) => {
    if (!m.available) return [dateOf(m.i) + ' (fuera del archivo)']
    if (m.complete) return []
    return [
      dateOf(m.i) + ' (' + (m.days === 0 ? 'mes entero' : datesText(daysByState(m, 'missing'))) + ')',
    ]
  })
  const peak = a.ref.peakWindow
    ? 'Mayor media de siete días en un mes · ' + rateText(a.ref.peak) + ' del ' + a.ref.peakWindow + '.'
    : ''
  return [gaps.length ? 'Sin medida · ' + gaps.join(' · ') + '.' : '', peak].filter(Boolean).join(' ')
}
export function flowObservation(a: FlowAccount, r: Relations, edition: string): Observation {
  const { station, period, ref, coverage } = a
  return {
    edition,
    source: corridorCredit,
    period,
    unit: 'GWh',
    indicator: `${r.direction === 'entry' ? 'Entrada en' : 'Salida de'} ${station.name} (${r.point}, ${station.operatorName})`,
    value: ref.value,
    basis: null,
    coverage,
    method: 'Suma de días informados, sin imputar ausencias.',
    warning:
      (ref.complete ? '' : 'Período incompleto. ') + 'El punto no acredita el origen comercial del gas.',
  }
}

function stockBase(data: Corridors, country: string, a: FlowAccount) {
  const rows = a.ref.months.map((m) => data.storage[country]?.[m.i]).filter(exists)
  if (rows.length !== a.ref.months.length || rows.some((v, i) => v[3] !== a.ref.months[i].calendar))
    return null
  const vs = rows.map((v) => v[0]).sort((a, b) => a - b)
  const stock = (vs[Math.floor((vs.length - 1) / 2)] + vs[Math.floor(vs.length / 2)]) / 2
  const mean = sum(rows.map((v) => v[1] * v[3])) / a.ref.calendar
  const peak = Math.max(...rows.map((v) => v[2]))
  return { stock, mean, peak, margin: Math.max(0, peak - mean) }
}

// Aggregate peaks must be simultaneous. For every candidate month we demand
// full data from every retained route and sum the daily means of that month.
export function alternatives(data: Corridors, r: Relations, a: FlowAccount) {
  const end = mIndex(r.flowYear, r.flowMonth || 12)
  const window = Array.from({ length: Math.min(12, end + 1) }, (_, i) => Math.max(0, end - 11) + i)
  const routes = a.peers
    .filter((p) => p.key !== r.point)
    .map((p) => {
      const values = window.map((i) => monthAt(p.point, 'entry', i))
      const valid = values.filter((m) => m.complete)
      const best = valid.sort((a, b) => b.mean! - a.mean!)[0]
      const margin = p.complete ? Math.max(0, best.mean! - p.mean!) : null
      return { ...p, values, best, margin, enabled: p.complete && !r.restricted.includes(p.key) }
    })
  const active = routes.filter((p) => p.enabled)
  const baseline = sum(active.map((p) => p.mean!))
  const lngBaseline = sum(active.filter((p) => p.point.neighbor === 'LNG').map((p) => p.mean!))
  const hasLNG = active.some((p) => p.point.neighbor === 'LNG')
  const history = active.length
    ? window.flatMap((i, j) => {
        const rows = active.map((p) => p.values[j])
        if (!rows.every((m) => m.complete)) return []
        const lng = sum(rows.map((m, k) => (active[k].point.neighbor === 'LNG' ? m.mean! : 0)))
        return [{ i, mean: sum(rows.map((m) => m.mean!)), lng }]
      })
    : []
  const peak = history.slice().sort((a, b) => b.mean - a.mean)[0]
  const theoretical = sum(active.map((p) => p.margin!))
  const margin = peak ? Math.min(theoretical, Math.max(0, peak.mean - baseline)) : 0
  return {
    routes,
    active,
    baseline,
    lngBaseline,
    hasLNG,
    national: a.national,
    history,
    peak,
    margin,
    theoretical,
    window,
    store: stockBase(data, a.station.country, a),
  }
}
export type Alternatives = ReturnType<typeof alternatives>
export type Daily = {
  day: number
  lost: number
  saved: number
  rerouted: number
  withdrawn: number
  uncovered: number
  remaining: number
}
// Limit the change in *all* selected LNG deliveries together, within each
// simultaneous month. A lower delivery is still a loss. Never combine a
// pipeline peak from one month with a terminal peak from another.
export function capacityConstraint(alt: Alternatives, r: Relations) {
  const report = alt.national.bulletin
  if (r.lngAccess == null || !report || !alt.hasLNG) return null
  const access = r.lngAccess
  const allowed = (report.daily * access) / 100
  const capped = alt.history
    .map((m) => {
      const excess = Math.max(0, m.lng - alt.lngBaseline - allowed)
      return { i: m.i, spare: m.mean - alt.baseline - excess }
    })
    .sort((a, b) => b.spare - a.spare)[0]
  return {
    access,
    allowed,
    margin: Math.max(0, Math.min(alt.margin, capped?.spare ?? 0)),
    month: capped?.i ?? null,
  }
}
export function balance(mean: number, alt: Alternatives, r: Relations) {
  const loss = mean * (r.loss / 100)
  const stock = (alt.store?.stock ?? 0) * (r.stock / 100)
  const constraint = capacityConstraint(alt, r)
  const limit = Math.min(
    (alt.margin * r.reroute) / 100,
    r.firmLimit ?? Infinity,
    constraint?.margin ?? Infinity,
  )
  const consumption = alt.national.mean === null ? null : alt.national.mean * r.duration
  const draw = alt.store?.margin ?? 0
  const days: Daily[] = []
  let remaining = stock
  for (let day = 1; day <= r.duration; day++) {
    const saved = Math.min(loss, r.demand, alt.national.mean ?? Infinity)
    const rerouted = Math.min(loss - saved, limit * (r.ramp ? Math.min(1, day / r.ramp) : 1))
    const withdrawn = Math.min(loss - saved - rerouted, draw, remaining)
    remaining -= withdrawn
    days.push({
      day,
      lost: loss,
      saved,
      rerouted,
      withdrawn,
      uncovered: Math.max(0, loss - saved - rerouted - withdrawn),
      remaining,
    })
  }
  const total = (key: keyof Daily) => sum(days.map((d) => d[key]))
  const lost = total('lost'),
    uncovered = total('uncovered')
  return {
    days,
    stock,
    constraint,
    consumption,
    fraction: consumption ? uncovered / consumption : null,
    loss,
    limit,
    draw,
    remaining,
    lost,
    uncovered,
    saved: total('saved'),
    rerouted: total('rerouted'),
    withdrawn: total('withdrawn'),
    first: days.find((d) => d.uncovered > 1e-8)?.day ?? null,
    exhausted: stock ? (days.find((d) => d.remaining < 1e-8)?.day ?? null) : null,
    corrected: lost > 0 ? 1 - uncovered / lost : null,
  }
}
export type Result = ReturnType<typeof balance>
export function simulate(data: Corridors, r: Relations, a = flowAccount(data, r)) {
  if (r.direction !== 'entry' || !a.ref.complete || a.ref.mean === null) return null
  const alt = alternatives(data, r, a)
  const result = balance(a.ref.mean, alt, r)
  const sensitivity = [0, 25, 50, 75, 100, r.reroute]
    .filter((v, i, vs) => vs.indexOf(v) === i)
    .sort((a, b) => a - b)
    .map((rate) => ({ rate, result: balance(a.ref.mean!, alt, { ...r, reroute: rate }) }))
  const endpoints = [sensitivity.at(-1)!.result, result, sensitivity[0].result]
  const weeks = Array.from({ length: Math.ceil(result.days.length / 7) }, (_, index) => {
    const i = index * 7
    const through = Math.min(i + 7, result.days.length)
    const [low, selected, high] = endpoints.map((v) =>
      sum(v.days.slice(i, through).map((d) => d.uncovered)),
    )
    return { from: i + 1, through, low, selected, high }
  })
  return { alt, result, sensitivity, weeks }
}
export type Simulation = NonNullable<ReturnType<typeof simulate>>
