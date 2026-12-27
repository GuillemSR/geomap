import type { Catalogue, GasData, Mineral, MineralData } from './model'
import { materials, technologies } from './model'
import { gasAccount, mineralAccount, share } from './queries'
import { initial } from './scene'

export const gasPeriod = 2024
export const productionPeriod = 2025

// The dossier describes the entire country. Keep these totals independent of
// the layer switcher, the viewport and transient filters in the results table.
export function inventory(data: Catalogue, code: string) {
  const plants = data.plants.filter((p) => p.country === code)
  const ports = data.ports.filter((p) => p.country === code)
  const capacity = plants.reduce((sum, p) => sum + p.mw, 0)
  const missing = plants.filter((p) => p.year === null).length
  const reviewed = ports.filter((p) => p.origin === 'reviewed').length
  const totals = new Map<string, number>()
  for (const p of plants) totals.set(p.fuel, (totals.get(p.fuel) ?? 0) + p.mw)
  const mix = [...totals]
    .map(([key, mw]) => ({ key, label: technologies[key], mw, ratio: share(mw, capacity) }))
    .sort((a, b) => b.mw - a.mw)
  return { plants: plants.length, ports: ports.length, reviewed, capacity, mix, missing }
}

export function connections(gas: GasData, code: string) {
  const member = gas.members.includes(code)
  const recorded = member ? gasAccount(gas, code, gasPeriod, false) : null
  const origins =
    recorded?.partners.map((r) => ({ ...r, reporter: code, partner: r.key, total: recorded.total })) ?? []
  // No EU aggregate here, as that would count the same purchase twice.
  const destinations = gas.members
    .flatMap((reporter) => {
      if (code === reporter) return []
      const { observations, total } = gasAccount(gas, reporter, gasPeriod, false)
      const row = observations(code)
      return row?.value ? [{ ...row, key: reporter, reporter, partner: code, total }] : []
    })
    .sort((a, b) => b.value - a.value)
  return { origins, destinations, member, recorded }
}
export type GasRelation = ReturnType<typeof connections>['origins'][number]

export function resources(minerals: MineralData, code: string) {
  return (Object.keys(materials) as Mineral[]).flatMap((mineral) => {
    const account = mineralAccount(minerals, {
      ...initial.comparison,
      mineral,
      mineralYear: productionPeriod,
      process: 'mine',
    })
    const record = account.rows.find((row) => row.key === code)
    // The Andes investigation pairs Chile with Peru. Elsewhere choose the
    // largest individually identified peer, excluding residual categories.
    const peer = mineral === 'copper' && code === 'CHL' ? 'PER' : null
    const reference =
      account.rows.find((row) => row.key === peer) ??
      account.rows.find((row) => row.key !== code && row.key !== 'OTHER')
    if (!record || !reference) return []
    return [
      {
        ...record,
        mineral,
        title: account.title,
        unit: account.unit,
        world: account.world,
        reference: reference.key,
      },
    ]
  })
}
