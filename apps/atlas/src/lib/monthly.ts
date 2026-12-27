import type { Comparison } from './scene'
import { number } from './model'
import { share } from './queries'

export type EntryMonth = [total: number | null, lng: number | null, flags: number]
export type MonthlyGas = {
  series: Record<string, Record<string, EntryMonth[]>>
  codes: Record<string, string>
}
export type MonthlyMeasure = Comparison['monthlyMeasure']
export const measures: Record<MonthlyMeasure, string> = {
  all: 'Gas natural total',
  lng: 'Gas licuado',
  other: 'Gas no licuado',
}
export const months = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]
export const monthlyKeys = Object.keys(measures) as MonthlyMeasure[]
export const isMonthlyReporter = (key: string): key is Comparison['monthlyReporter'] =>
  ['ESP', 'FRA', 'ITA', 'BEL', 'NLD', 'EU27'].includes(key)
export function period(c: Comparison) {
  return c.monthlyPeriod
    ? months[c.monthlyPeriod - 1] + ' de ' + c.monthlyYear
    : 'Enero – diciembre de ' + c.monthlyYear
}
export function volume(value: number | null) {
  return value === null ? 'Sin dato' : number(value / 1000, 3)
}
export const percent = (quota: number | null) =>
  quota === null ? 'No calculable' : number(quota, 2) + ' %'

function products(row?: EntryMonth) {
  const [all, lng, flags] = row ?? [null, null, 0]
  const conflict = all !== null && lng !== null && lng > all
  const other = conflict || all === null || lng === null ? null : all - lng
  return { all, lng, other, flags, conflict }
}

type Products = ReturnType<typeof products>
function aggregate(items: Products[], key: MonthlyMeasure) {
  const values = items.flatMap((item) => (item[key] === null ? [] : [item[key]]))
  const amount = values.length === items.length ? values.reduce((sum, n) => sum + n, 0) : null
  return { amount, coverage: values.length }
}

function ratio(value: number | null, total: number | null) {
  // Publish only a quota supported by the matching product denominator.
  return value === null || total === null || value > total ? null : share(value, total)
}

export function monthlyAccount(gas: MonthlyGas, c: Comparison) {
  const {
    monthlyReporter: reporter,
    monthlyPartner: partner,
    monthlyYear: year,
    monthlyMeasure: measure,
    monthlyPeriod: index,
  } = c
  const dataset = gas.series[reporter]
  const source = dataset?.[partner]
  const complete = dataset?.TOTAL
  const first = (year - 2019) * 12
  const rows = months.map((label, i) => {
    const amount = products(source?.[first + i])
    const total = products(complete?.[first + i])
    return {
      label,
      month: i + 1,
      amount,
      total,
      quota: ratio(amount[measure], total[measure]),
      flags: amount.flags | total.flags,
      conflict: amount.conflict || total.conflict,
    }
  })
  const window = index ? [rows[index - 1]] : rows
  const values = monthlyKeys.map((key) => {
    const amount = aggregate(
      window.map((row) => row.amount),
      key,
    )
    const total = aggregate(
      window.map((row) => row.total),
      key,
    )
    const mask = key === 'all' ? 1 : key === 'lng' ? 2 : 3
    return {
      key,
      title: measures[key],
      value: amount.amount,
      total: total.amount,
      quota: ratio(amount.amount, total.amount),
      provisional: window.some((row) => (row.flags & mask) !== 0),
      coverage: amount.coverage,
      denominators: total.coverage,
    }
  })
  const chosen = values.find((row) => row.key === measure)!
  return {
    reporter,
    partner,
    year,
    measure,
    index,
    period: period(c),
    rows,
    values,
    chosen,
    partners: Object.keys(dataset ?? {}).filter((key) => key !== 'TOTAL'),
    months: window.length,
    conflict: window.some((row) => row.conflict),
    provisional: window.some((row) => row.flags !== 0),
  }
}
