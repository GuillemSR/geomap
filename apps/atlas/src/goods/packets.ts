import type { Manifest } from '../lib/model'
import type { Market, TradeTable, TradeRow } from '../relations/trade'
import type { GoodsQuery } from './config'
import { readTable } from '../lib/data'

export type GoodsCatalog = {
  index: {
    areas: string[]
    counts: Record<string, number[]>
    files: Record<string, string>
    archive: string
  }
  descriptions: Record<string, string>
  headings: Record<string, string>
  chapters: Record<string, string>
  labels: Record<string, string>
  aliases: Record<string, string>
  areas: string[]
  years: number[]
  values: Record<string, number[]>
  totals: number[]
  format: number
}
export type Product = { code: string; heading: string; label: string; description: string; index: number }
export type ProductSummary = {
  amount: number | null
  exposed: number | null
  leader: string
  partners: number | null
  hhi: number | null
  share: number | null
}
const ids = new WeakMap<GoodsCatalog, string[]>()
export function productIds(c: GoodsCatalog) {
  // JS enumerates integer keys ahead of codes starting with zero.
  // BACI and the market packets are strictly lexicographic.
  const codes = ids.get(c) ?? Object.keys(c.values).sort()
  ids.set(c, codes)
  return codes
}
export function descriptor(c: GoodsCatalog, code: string, index: number): Product {
  const heading = c.headings[code.slice(0, 4)]
  return { code, index, heading, description: c.descriptions[code], label: c.labels[code] || heading }
}
export function productMeta(c: GoodsCatalog, code: string): Market['products'][string] {
  if (!Object.hasOwn(c.values, code)) throw new Error('Partida HS22 sin operaciones en esta edición.')
  const p = descriptor(c, code, 0)
  return [p.label, 'HS22 ampliado', p.heading + ' · ' + p.description]
}
export async function activeProduct(manifest: Manifest, base: Market, code: string) {
  return base.products[code] ?? productMeta(await readTable<GoodsCatalog>(manifest, 'ob-hs22'), code)
}
// Six byte little-endian lanes are exact safe numbers. A JS bitwise
// accumulator would truncate transactions over 4,294,967,295 USD.
export function readUSD(bytes: Uint8Array, stride: number, cell: number) {
  let value = 0
  for (let lane = 5; lane >= 0; lane--) value = value * 256 + bytes[cell + lane * stride]
  return value
}
export function unpackTrade(c: GoodsCatalog, code: string, bytes: Uint8Array): TradeTable {
  const counts = c.index.counts[code]
  if (!counts || !Object.hasOwn(c.values, code)) throw Error('Este producto carece de datos HS22.')
  const heading = code.slice(0, 4)
  let offset = 0,
    size = 0
  for (const key of productIds(c)) {
    if (!key.startsWith(heading)) continue
    const n = c.index.counts[key].reduce((a, b) => a + b, 0)
    if (key < code) offset += n
    size += n
  }
  if (bytes.length !== size * 8) throw Error('Paquete comercial incompleto.')
  const result: TradeTable = {}
  for (const [year, amount] of counts.entries()) {
    const rows: TradeRow[] = []
    let total = 0
    for (let end = offset + amount; offset < end; offset++) {
      const a = c.areas[bytes[offset]],
        b = c.areas[bytes[size + offset]]
      const usd = readUSD(bytes, size, 2 * size + offset)
      if (!a || !b || a === b || !(usd > 0)) throw Error('Operación HS22 inválida.')
      total += usd
      rows.push([a, b, usd])
    }
    if (total !== c.values[code][year])
      throw Error('La suma de la partida no coincide con su total anual.')
    result[c.years[year]] = rows.sort((a, b) =>
      a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0,
    )
  }
  return result
}
export async function loadTrade(manifest: Manifest, code: string) {
  const [catalog, packet] = await Promise.all([
    readTable<GoodsCatalog>(manifest, 'ob-hs22'),
    readTable<Uint8Array>(manifest, 'ob-hs-p-' + code.slice(0, 4)),
  ])
  const value = unpackTrade(catalog, code, packet)
  return { value, size: catalog.index.counts[code].reduce((a, b) => a + b, 0) * 80 }
}
export function summary(
  c: GoodsCatalog,
  bytes: Uint8Array,
  q: Pick<GoodsQuery, 'year' | 'side'>,
  index: number,
): ProductSummary {
  const slots = productIds(c).length * 6
  const y = c.years.indexOf(q.year)
  if (bytes.length !== slots * 16 || y < 0 || index < 0 || index * 6 >= slots || c.format !== 1)
    throw Error('El perfil de mercado tiene un formato incompatible.')
  const i = index * 6 + y * 2 + (q.side === 'exports' ? 1 : 0)
  const n = bytes[13 * slots + i]
  if (!n) return { amount: null, leader: '', exposed: null, partners: null, share: null, hhi: null }
  const a = readUSD(bytes, slots, i)
  const leader = c.areas[bytes[6 * slots + i]]
  const lead = readUSD(bytes, slots, 7 * slots + i)
  const hhi = bytes[14 * slots + i] + 256 * bytes[15 * slots + i]
  if (!leader || !a || !lead || lead > a || (hhi !== 65535 && hhi > 10000))
    throw Error('Perfil arancelario incoherente.')
  return {
    amount: a,
    leader,
    exposed: lead,
    partners: n,
    share: lead / a,
    hhi: hhi === 65535 ? null : hhi,
  }
}
