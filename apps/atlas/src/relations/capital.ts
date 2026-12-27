import type { Coord } from '../lib/model'
import type { Sector } from './config'
import { number } from '../lib/model'

export type Infrastructure = {
  kind: Exclude<Sector, 'plant'>
  row: number
  name: string
  segment: string | null
  countries: string[]
  project: string
  status: string | null
  checked: string | null
  wiki: string | null
  capacity: number | null
  unit: string | null
  accuracy: string | null
  coord: Coord | null
  length: number | null
  operator: string | null
  role: string | null
  start: string | null
  end: string | null
  owner: string | null
  fuel: string | null
}
export type EntityRecord = [
  name: string,
  type: string | null,
  registration: string | null,
  headquarters: string | null,
]
export type Edge = [
  reference: string,
  owner: string | null,
  stake: number | null,
  imputed: boolean,
  literal: string | null,
  citation: string | null,
]
export type Capital = {
  assets: Record<string, Infrastructure>
  graph: Record<string, Edge[]>
  entities: Record<string, EntityRecord>
  labels: Record<string, string>
}
export type Paths = Record<string, Coord[][]>
export const statuses: Record<string, string> = {
  operating: 'En operación',
  proposed: 'Propuesto',
  construction: 'En construcción',
  cancelled: 'Cancelado',
  shelved: 'Aplazado',
  retired: 'Retirado',
  mothballed: 'En reserva',
  idle: 'Inactivo',
  idled: 'Inactivo',
  'mixed status': 'Mixto',
}
export const accuracies: Record<string, string> = {
  'no route': 'Sin trazado',
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  'very high (within meters)': 'Muy alta',
  exact: 'Exacta',
  approximate: 'Aproximada',
}
export const entities: Record<string, string> = {
  'legal entity': 'Persona jurídica',
  state: 'Administración pública',
  'state body': 'Organismo público',
  arrangement: 'Acuerdo',
  person: 'Persona física o grupo',
}
export const stakeLabel = (v: number | null) => (v == null ? 'Cuota s/d' : number(v, 5) + ' %')
export const installed = (item: Infrastructure) =>
  item.capacity == null || !item.unit
    ? 's/d'
    : item.unit === 'bcm/y'
      ? number(item.capacity * 1000, 3) + ' M m³/año'
      : number(item.capacity, 4) + ' ' + (item.unit.toLowerCase() === 'mtpa' ? 'Mt/año' : item.unit)
export const nameOf = (c: Capital, e: Edge) =>
  e[4] || (e[1] && c.entities[e[1]]?.[0]) || 'Sin identificar'
export function isAggregate(c: Capital, id: string) {
  const rec = c.entities[id]
  return (
    !rec ||
    rec[1] === 'person' ||
    !rec[1] ||
    /^(small shareholder|other shareholder|unknown|sin identificar|public float|private individual|individual shareholder|various|undisclosed)/i.test(
      rec[0],
    )
  )
}
export const labelOf = (item: Infrastructure) => item.name + (item.segment ? ' · ' + item.segment : '')
// Review threshold in percentage points. Keep the published figures, even
// when inconsistent. This tolerance is editorial, not a GEM correction.
export const excessTolerance = 0.5
export function stakeInfo(c: Capital, key: string) {
  const rows = c.graph[key] ?? []
  const total = rows.reduce((s, e) => s + (e[2] ?? 0), 0)
  const missing = rows.filter((e) => e[2] === null).length
  const guesses = rows.filter((e) => e[3]).length
  const gap = 100 - total
  const excess = gap < -excessTolerance
  const reported = rows.reduce((s, e) => s + (e[3] ? 0 : (e[2] ?? 0)), 0)
  return { rows, guesses, total, missing, gap, reported, excess }
}
export function trace(c: Capital, asset: string, trail: string[]) {
  let current = asset
  const seen = new Set<string>()
  const chain: Edge[] = []
  const conflicts: string[] = []
  for (const ref of trail) {
    const edge = c.graph[current]?.find((e) => e[0] === ref)
    if (!edge || !edge[1] || seen.has(edge[1]) || chain.length >= 12) break
    if (stakeInfo(c, current).excess) conflicts.push(current)
    chain.push(edge)
    current = edge[1]
    seen.add(current)
  }
  const imputed = chain.some((e) => e[3])
  const valid = chain.length === trail.length
  const product =
    !valid || imputed || !!conflicts.length || !chain.length || chain.some((e) => e[2] === null)
      ? null
      : chain.reduce((s, e) => (s * e[2]!) / 100, 100)
  return { chain, valid, current, product, imputed, conflicts, seen, level: stakeInfo(c, current) }
}

// A portfolio is a reachability query, never a sum of effective percentages.
// Keep one shortest auditable path to each asset, even in a cyclic graph.
export function portfolio(c: Capital, owner: string) {
  const rows = new Map<string, string[]>()
  if (isAggregate(c, owner)) return rows
  const reverse = new Map<string, [string, string][]>()
  for (const [id, edges] of Object.entries(c.graph)) {
    for (const [ref, key] of edges) {
      if (!key) continue
      const prev = reverse.get(key) ?? []
      prev.push([id, ref])
      reverse.set(key, prev)
    }
  }
  const queue: [string, string[]][] = [[owner, []]]
  const seen = new Set([owner])
  for (const [node, trail] of queue) {
    if (trail.length >= 12) continue
    for (const [id, ref] of reverse.get(node) ?? []) {
      if (seen.has(id)) continue
      seen.add(id)
      const path = [ref, ...trail]
      if (c.assets[id]) rows.set(id, path)
      else if (!isAggregate(c, id)) queue.push([id, path])
    }
  }
  return rows
}

export function reviewLevels(c: Capital) {
  // Allocate the full breakdown only for the levels under review.
  const conflicts = []
  for (const id in c.graph) {
    let total = 0
    for (const edge of c.graph[id]) total += edge[2] ?? 0
    if (total > 100 + excessTolerance) conflicts.push({ id, ...stakeInfo(c, id) })
  }
  return conflicts.sort((a, b) => b.total - a.total || a.id.localeCompare(b.id))
}

export type Branch = {
  edge: Edge
  parent: string
  ancestors: string[]
  refs: string[]
  depth: number
  product: number | null
  reason: string
  open: boolean
  name: string
}
// Fit breadth first, so that a dense branch never obscures all siblings.
// Two different routes to one owner stay distinct. Never sum their products.
export function ownershipBranches(c: Capital, id: string, depth = 4, limit = 500) {
  const rows: Branch[] = []
  const queue: { parent: string; ancestors: string[]; refs: string[] }[] = [
    { parent: id, ancestors: [], refs: [] },
  ]
  let truncated = false
  for (const { parent, ancestors, refs } of queue) {
    const info = stakeInfo(c, parent)
    const sorted = [...info.rows].sort((a, b) => (b[2] ?? -1) - (a[2] ?? -1) || a[0].localeCompare(b[0]))
    for (const e of sorted) {
      if (rows.length >= limit) {
        truncated = true
        break
      }
      const owner = e[1],
        cycle = owner !== null && ancestors.includes(owner)
      const keys = [...refs, e[0]]
      const path = trace(c, id, keys)
      const open = !!owner && !cycle && path.valid
      const terminal = !!owner && isAggregate(c, owner)
      const reason = cycle
        ? 'Ciclo'
        : !owner
          ? 'Solo nombre'
          : path.conflicts.length
            ? 'Suma excesiva'
            : path.imputed
              ? 'Imputación'
              : path.product === null
                ? 'Falta cuota'
                : terminal
                  ? 'Categoría colectiva'
                  : 'Publicada'
      const product = terminal ? null : path.product
      rows.push({
        edge: e,
        parent,
        ancestors,
        refs: keys,
        depth: keys.length,
        product,
        reason,
        open,
        name: nameOf(c, e),
      })
      if (keys.length < depth && owner && open && !terminal && c.graph[owner]?.length) {
        queue.push({ parent: owner, ancestors: [...ancestors, owner], refs: keys })
      }
    }
    if (truncated) break
  }
  return { rows, truncated }
}
