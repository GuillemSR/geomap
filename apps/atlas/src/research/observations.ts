import type { Catalogue, GasData, Registry } from '../lib/model'
import { countryName, number } from '../lib/model'
import type { MonthlyGas } from '../lib/monthly'
import { isMonthlyReporter, monthlyAccount, percent, volume } from '../lib/monthly'
import { gasAccount } from '../lib/queries'
import type { Comparison } from '../lib/scene'
import { initial } from '../lib/scene'
import { readTable } from '../lib/data'

export type Observation = {
  source: string
  edition: string
  period: string
  indicator: string
  unit: string
  value: number | null
  basis: number | null
  coverage: string
  warning: string
  method: string
}
export function observationText(o: Observation) {
  const value = o.value == null ? 'Sin dato' : number(o.value, 3) + ' ' + o.unit
  const base = o.basis == null ? '' : ' de ' + number(o.basis, 3) + ' ' + o.unit
  return `${o.indicator} · ${o.period}. ${value}${base}. ${o.coverage}. ${o.method} ${o.warning} ${o.source} · GeoMap ${o.edition}.`.replace(
    / +/g,
    ' ',
  )
}

export type Pair = { partner: string; reporter: string; year: number }
export function gasPair(c: Comparison): Pair {
  if (c.topic === 'monthly')
    return { partner: c.monthlyPartner, reporter: c.monthlyReporter, year: c.monthlyYear }
  return {
    partner: c.partner,
    reporter: c.reporter,
    year: c.topic === 'suppliers' ? c.gasEnd : c.gasYear,
  }
}
export const reviewThreshold = 5
export const differenceLabel = (delta: number | null) =>
  delta === null ? 'Sin contraste' : (delta > 0 ? '+' : '') + number(delta, 2) + ' pp'

export function reconcile(gas: GasData, months: MonthlyGas, pair: Pair) {
  const { partner, reporter, year } = pair
  if (!isMonthlyReporter(reporter) || year < 2019 || year > 2024 || !gas.series[reporter]?.[year]) return
  const annual = gasAccount(gas, reporter, year, false)
  const selected = annual.observations(partner)
  const monthly = monthlyAccount(months, {
    ...initial.comparison,
    monthlyMeasure: 'all',
    monthlyPartner: partner,
    monthlyReporter: reporter,
    monthlyYear: year,
    monthlyPeriod: 0,
  })
  const a = selected?.ratio ?? null
  const m = monthly.chosen.quota
  const delta = a != null && m != null ? m - a : null
  const review = delta !== null && Math.abs(delta) >= reviewThreshold
  return {
    ...pair,
    annual: selected?.value ?? null,
    annualBase: annual.total ?? null,
    a,
    m,
    delta,
    review,
    total: monthly.chosen,
    lng: monthly.values[1],
    other: monthly.values[2],
    conflict: monthly.conflict,
  }
}
export type Contrast = NonNullable<ReturnType<typeof reconcile>>
export function reconcileSet(gas: GasData, monthly: MonthlyGas, reg: Registry) {
  const result: Contrast[] = []
  for (const [reporter, rows] of Object.entries(monthly.series)) {
    if (reporter === 'EU27') continue
    for (const partner of Object.keys(rows)) {
      if (partner === 'TOTAL' || !Object.hasOwn(reg, partner)) continue
      for (let year = 2019; year <= 2024; year++) {
        const v = reconcile(gas, monthly, { partner, reporter, year })
        if (v && v.delta != null && (v.annual || v.total.value)) result.push(v)
      }
    }
  }
  return result.sort(
    (a, b) =>
      Math.abs(b.delta!) - Math.abs(a.delta!) || b.year - a.year || a.partner.localeCompare(b.partner),
  )
}
export function contrastNote(v: Contrast) {
  if (v.delta == null)
    return 'Falta una base comparable. Se exige el dato anual y doce meses del socio y del declarante.'
  return v.review
    ? 'Revisar atribución del socio y revisiones. El último expedidor puede diferir del origen.'
    : 'Las dos series son independientes. Su coincidencia no identifica una ruta física.'
}
export function contrastSentence(v: Contrast, reg: Registry) {
  const { total: t } = v
  return `${countryName(reg, v.partner)} → ${countryName(reg, v.reporter)} · ${v.year}. Gas total G3000, millones de m³. Anual, ${volume(v.annual)} / ${volume(v.annualBase)} (${percent(v.a)}). Suma mensual, ${volume(t.value)} / ${volume(t.total)} (${percent(v.m)}${t.provisional ? ', provisional' : ''}). Cobertura del socio y total, ${t.coverage}/12 y ${t.denominators}/12. ${v.delta == null ? '' : 'Mensual menos anual, ' + differenceLabel(v.delta) + '. '}${contrastNote(v)} Eurostat nrg_ti_gas y nrg_ti_gasm.`
}
export function contrastRows(rows: Contrast[], revision: string) {
  return [
    [
      'declarante',
      'socio',
      'año',
      'producto',
      'unidad',
      'anual',
      'base_anual',
      'cuota_anual_pct',
      'mensual',
      'base_mensual',
      'cuota_mensual_pct',
      'mensual_menos_anual_pp',
      'meses_socio',
      'meses_total',
      'provisional_mensual',
      'GNL',
      'base_GNL',
      'cautela',
      'fuentes',
      'edición',
    ],
    ...rows.map((v) => [
      v.reporter,
      v.partner,
      v.year,
      'G3000',
      'MIO_M3',
      v.annual == null ? null : v.annual / 1000,
      v.annualBase == null ? null : v.annualBase / 1000,
      v.a,
      v.total.value == null ? null : v.total.value / 1000,
      v.total.total == null ? null : v.total.total / 1000,
      v.m,
      v.delta,
      v.total.coverage,
      v.total.denominators,
      v.total.provisional ? 'sí' : 'no',
      v.lng.value == null ? null : v.lng.value / 1000,
      v.lng.total == null ? null : v.lng.total / 1000,
      contrastNote(v),
      'Eurostat · nrg_ti_gas + nrg_ti_gasm · CC BY 4.0',
      revision,
    ]),
  ]
}
export function hasContrast(data: Catalogue, c: Comparison) {
  const { reporter, year } = gasPair(c)
  if (
    !isMonthlyReporter(reporter) ||
    year > 2024 ||
    year < 2019 ||
    !data.manifest.files.monthly ||
    (c.topic === 'monthly' && (c.monthlyPeriod || c.monthlyMeasure !== 'all')) ||
    (c.topic === 'gas' && reporter === 'EU27' && c.external)
  )
    return false
  return c.topic === 'gas' || c.topic === 'monthly'
}
export async function savedContrast(data: Catalogue, c: Comparison) {
  if (!hasContrast(data, c)) return
  const [annual, monthly] = await Promise.all([
    readTable<GasData>(data.manifest, 'gas'),
    readTable<MonthlyGas>(data.manifest, 'monthly'),
  ])
  return reconcile(annual, monthly, gasPair(c))
}
