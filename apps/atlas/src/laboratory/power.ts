import type { Cell } from '../observatory/model'
import type { Dossier } from './analysis'
export type Supply = {
  generated: Cell
  demand: Cell
  net: Cell
  gap: Cell
  discrepancy: boolean
  residual: Cell
  groups: Cell[]
}
/** Inputs are TWh. No residual is allocated to an unnamed source of production. */
export function reconcile(generated: Cell, net: Cell, demand: Cell, groups: Cell[]): Supply {
  const gap = demand !== null && generated !== null && net !== null ? demand - generated - net : null
  const discrepancy = gap !== null && Math.abs(gap) > Math.max(0.016, Math.abs(demand ?? 0) * 1e-6)
  const residual =
    generated === null || groups.length !== 3 || !groups.every((x) => x !== null)
      ? null
      : generated - groups.reduce<number>((sum, x) => sum + (x ?? 0), 0)
  return { generated, demand, net, gap, discrepancy, residual, groups }
}
export function balance(file: Dossier, area: string): Supply {
  const read = (id: string) => {
    const item = file.comparisons.find((entry) => entry.metric.id === 'power-' + id)
    if (!item || item.metric.unit !== 'TWh') return null
    if (area === file.q.area) return item.primary.value
    if (area === file.q.peer) return item.reference?.value ?? null
    return null
  }
  return reconcile(
    read('generated'),
    read('net'),
    read('demand'),
    ['fossil', 'nuclear', 'renew'].map(read),
  )
}
