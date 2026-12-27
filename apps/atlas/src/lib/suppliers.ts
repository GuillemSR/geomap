import type { Comparison } from './scene'
import type { GasData } from './model'
import { number } from './model'
import { gasAccount } from './queries'
import { percent } from './monthly'

type Account = ReturnType<typeof gasAccount>

function observation(account: Account, key: string) {
  const internal = account.useExternal && account.members.includes(key)
  const reported = account.observations(key)
  const value = reported?.value
  const ratio = reported?.ratio ?? null
  const status = internal
    ? 'Socio interno'
    : value === undefined
      ? 'Sin dato'
      : ratio === null
        ? 'Sin denominador'
        : 'Declarado'
  return { value, ratio, status, label: status === 'Declarado' ? percent(ratio) : status }
}

export function changeLabel(points: number | null) {
  if (points === null) return 'Sin comparación'
  if (points !== 0 && Math.abs(points) < 0.005) return (points < 0 ? '−' : '+') + '<0,01 pp'
  return (points > 0 ? '+' : '') + number(points, 2) + ' pp'
}

// Compare two snapshots of the same official series. Deltas are suppressed
// across any intervening break, including a change to the year-end cohort.
export function supplierComparison(
  gas: GasData,
  c: Pick<Comparison, 'gasStart' | 'gasEnd' | 'external' | 'reporter' | 'partner'>,
) {
  const account = (year: number) => gasAccount(gas, c.reporter, year, c.external)
  const start = account(c.gasStart)
  const end = account(c.gasEnd)
  const methods: number[] = []
  const cohorts: number[] = []
  for (let year = c.gasStart + 1; year <= c.gasEnd; year++) {
    const row = account(year)
    if (row.sourceBreak) methods.push(year)
    if (row.membershipChange) cohorts.push(year)
  }
  const limits = [
    ...(cohorts.length ? ['Cambió la composición del grupo en ' + cohorts.join(', ') + '.'] : []),
    ...(methods.length ? ['Eurostat indica una ruptura de serie en ' + methods.join(', ') + '.'] : []),
  ]
  const evaluate = (key: string) => {
    const a = observation(start, key)
    const b = observation(end, key)
    const difference = limits.length || a.ratio === null || b.ratio === null ? null : b.ratio - a.ratio
    const reason = limits.length
      ? limits.join(' ')
      : difference === null
        ? 'Falta una cuota comparable.'
        : ''
    return { key, a, b, difference, reason }
  }
  const selected = evaluate(c.partner)
  const origins = new Set([...start.partners, ...end.partners].map((p) => p.key))
  origins.add(c.partner)
  const rows = [...origins]
    .map(evaluate)
    .sort(
      (a, b) =>
        (b.b.ratio ?? -1) - (a.b.ratio ?? -1) ||
        (b.a.ratio ?? -1) - (a.a.ratio ?? -1) ||
        a.key.localeCompare(b.key),
    )
  return { start, end, selected, rows, limits }
}

export type SupplierPair = ReturnType<typeof supplierComparison>
