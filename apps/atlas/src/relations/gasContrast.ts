import type { GasData } from '../lib/model'
import { number } from '../lib/model'
import { isMonthlyReporter, monthlyAccount } from '../lib/monthly'
import type { MonthlyGas } from '../lib/monthly'
import { gasAccount } from '../lib/queries'
import { initial } from '../lib/scene'
import { member } from './config'
import type { Relations } from './config'
import { parties, shockAmounts } from './trade'

export function gasSeries(r: Relations) {
  const [origin, consumer] = parties(r)
  if (r.tab !== 'trade' && !(r.tab === 'exposure' && r.side === 'imports')) return null
  if (origin === 'EU27' || origin === 'S19') return null
  if (r.product === 'GAS' && (member(consumer) || consumer === 'EU27')) return 'gas'
  if (
    (r.product === '271111' || r.product === '271121') &&
    consumer !== 'EU27' &&
    isMonthlyReporter(consumer)
  )
    return 'monthly'
  return null
}

export function physical(r: Relations, data: GasData | MonthlyGas) {
  const [origin, consumer] = parties(r)
  const series = gasSeries(r)
  if (series === 'gas') {
    const account = gasAccount(data as GasData, consumer, r.year, true)
    const record = account.observations(origin)
    return {
      volume: record?.value ?? null,
      denominator: account.total ?? null,
      quota: record?.ratio ?? null,
      unit: 'Gas natural total',
      detail: consumer === 'EU27' ? 'UE-27 fija, sin compras internas' : 'Declaración anual',
      caution: account.sourceBreak ? 'Eurostat señala una ruptura de serie.' : '',
    }
  }
  if (series === 'monthly' && isMonthlyReporter(consumer)) {
    const measure = r.product === '271111' ? 'lng' : 'other'
    const { chosen, conflict } = monthlyAccount(data as MonthlyGas, {
      ...initial.comparison,
      monthlyReporter: consumer,
      monthlyPartner: origin,
      monthlyYear: r.year,
      monthlyPeriod: 0,
      monthlyMeasure: measure,
    })
    return {
      volume: chosen.value,
      denominator: chosen.total,
      quota: chosen.quota,
      unit: chosen.title,
      detail: `${chosen.coverage}/12 meses del socio · ${chosen.denominators}/12 del total`,
      caution:
        (chosen.provisional ? 'Valores provisionales. ' : '') +
        (conflict ? 'Hay incoherencias entre el total y el GNL. ' : '') +
        (measure === 'other' ? 'El gas no licuado se obtiene por diferencia, total menos GNL.' : ''),
    }
  }
  return null
}
export function asGas(v: number | null) {
  return v == null ? 's/d' : number(v / 1000, 3) + ' M m³'
}

// Apply the same *fractions* to an independently observed gas denominator.
// No dollar-to-volume or liquid-to-gas conversion is involved.
export function gasScenario(r: Relations, data: GasData | MonthlyGas) {
  if (r.tab !== 'exposure' || !gasSeries(r)) return null
  const partners = [r.peer, ...r.additional].map((peer) => ({
    peer,
    record: physical({ ...r, peer }, data),
  }))
  const first = partners[0].record
  if (!first) return null
  const total = first.denominator
  const missing = partners
    .filter(
      ({ record }) => record?.volume == null || record.quota == null || record.denominator !== total,
    )
    .map((p) => p.peer)
  const amount = partners.reduce((sum, p) => sum + (p.record?.volume ?? 0), 0)
  const conflict = !missing.length && total != null && amount > total
  const base = !missing.length && !conflict && total != null && total > 0 ? amount : null
  const caution = [...new Set(partners.map((p) => p.record?.caution).filter(Boolean))].join(' ')
  return {
    partners,
    missing,
    conflict,
    total,
    unit: first.unit,
    caution,
    ...shockAmounts(base, total, r),
  }
}
