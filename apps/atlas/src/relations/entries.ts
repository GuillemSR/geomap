import { number } from '../lib/model'
import type { Relations } from './config'
import { daysInMonth, energyPeriods, periodLabel } from './config'

type Observation = [
  kwh: number | null,
  days: number,
  zeros: number,
  conflicts: number,
  first: number | null,
  last: number | null,
]
export type EntryPoint = {
  country: 'ESP' | 'PRT'
  name: string
  operator: string
  asset: string
  months: Observation[]
}
export type Entries = { points: Record<string, EntryPoint> }

export const asGwh = (kwh: number | null, digits = 3) =>
  kwh === null ? 's/d' : number(kwh / 1e6, digits) + ' GWh'
export const pipeline = (key: string) =>
  key === 'ITP-00048' ? 'Medgaz' : key === 'ITP-00082' ? 'Magreb–Europa' : null
export const entryContext = (key: string) =>
  key === 'ITP-00048'
    ? 'Conexión con Argelia · Medgaz'
    : key === 'ITP-00082'
      ? 'Conexión con Marruecos · Magreb–Europa'
      : 'Terminal de GNL · inyección a la red'
export const entryLimit = (year: number) => (year === 2023 ? 3 : 12)
const stamp = (year: number, month: number, day: number | null) =>
  day == null ? null : [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
export const entryDate = (date: string | null) => (date ? date.split('-').reverse().join('/') : 's/d')

export function entryTotal(point: EntryPoint, year: number, month = 0) {
  const offset = (year - 2016) * 12
  const samples = point.months
    .slice(offset, offset + 12)
    .map(([kwh, days, zeros, conflicts, first, last], i) => {
      const expected = daysInMonth(year, i + 1)
      return {
        month: i + 1,
        kwh,
        days,
        zeros,
        conflicts,
        first: stamp(year, i + 1, first),
        last: stamp(year, i + 1, last),
        expected,
        partial: days < expected,
      }
    })
  const rows = month ? samples.filter((v) => v.month === month) : samples
  const count = (field: 'kwh' | 'days' | 'zeros' | 'conflicts') =>
    rows.reduce((a, m) => a + (m[field] ?? 0), 0)
  const days = count('days')
  const kwh = days ? count('kwh') : null
  const expected = month ? daysInMonth(year, month) : 337 + daysInMonth(year, 2)
  const latest = rows.findLast((v) => v.last)?.last ?? null
  return {
    year,
    month,
    kwh,
    days,
    expected,
    zeros: count('zeros'),
    conflicts: count('conflicts'),
    partial: days < expected,
    first: rows.find((v) => v.first)?.first ?? null,
    last: latest,
    rows,
    samples,
  }
}

export function entryAccount(point: EntryPoint, r: Relations) {
  const { meterYear: year, meterMonth: month } = r
  const current = entryTotal(point, year, month)
  const prior = year > 2016 ? entryTotal(point, year - 1, month) : null
  const change =
    prior && !current.partial && !prior.partial && prior.kwh && current.kwh != null
      ? (current.kwh - prior.kwh) / prior.kwh
      : null
  const reason = !prior
    ? 'Inicio del archivo'
    : current.partial || prior.partial
      ? 'Cobertura parcial'
      : !prior.kwh
        ? 'Base sin entradas'
        : month
          ? energyPeriods[month] + ' de ' + prior.year
          : 'Frente a ' + prior.year
  const years = Array.from({ length: 8 }, (_, i) => 2016 + i)
    .filter((y) => month <= entryLimit(y))
    .map((y) => entryTotal(point, y, month))
  const period = periodLabel(year, month)
  const matched =
    prior && !month && (current.partial || prior.partial)
      ? current.rows.filter(
          (m) => !m.partial && prior.rows[m.month - 1] && !prior.rows[m.month - 1].partial,
        )
      : []
  const common =
    matched.length && prior
      ? {
          months: matched.map((v) => energyPeriods[v.month].toLowerCase()),
          kwh: matched.reduce((s, v) => s + v.kwh!, 0),
          before: matched.reduce((s, v) => s + prior.rows[v.month - 1].kwh!, 0),
          days: matched.reduce((s, v) => s + v.days, 0),
          priorDays: matched.reduce((s, v) => s + prior.rows[v.month - 1].days, 0),
        }
      : null
  const delta =
    common && common.before ? common.kwh / common.days / (common.before / common.priorDays) - 1 : null
  const commonText = common
    ? `Meses completos comunes · ${common.months.join(', ')}. ${year} · ${asGwh(common.kwh)} en ${common.days} días. ${year - 1} · ${asGwh(common.before)} en ${common.priorDays} días. ${delta === null ? 'Sin base para comparar medias.' : 'Cambio de la media diaria de esos meses · ' + (delta > 0 ? '+' : '') + number(delta * 100, 2) + ' %.'}`
    : ''
  return { ...current, change, reason, years, period, common, delta, commonText }
}
