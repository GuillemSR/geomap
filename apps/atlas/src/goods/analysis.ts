import type { Manifest, Registry, WireCatalogue } from '../lib/model'
import { countryName } from '../lib/model'
import { readTable } from '../lib/data'
import { clean, compareNames } from '../observatory/analysis'
import { summary, descriptor, productIds } from './packets'
import type { GoodsCatalog, Product, ProductSummary } from './packets'
import type { GoodsQuery } from './config'
import { tradeAccount } from '../relations/trade'
import type { TradeTable } from '../relations/trade'
import { startRelations } from '../relations/config'
export const pageSize = 14
export type GoodsRow = Product &
  ProductSummary & { prior: number | null; change: number | null; weight: number | null; needle: string }
export type Base = {
  catalog: GoodsCatalog
  market: string
  year: number
  side: GoodsQuery['side']
  profile: Uint8Array
  rows: GoodsRow[]
  total: number | null
  available: number
  leaders: string[]
}
export type Selection = {
  rows: GoodsRow[]
  selected: GoodsRow | undefined
  page: number
  pages: number
  count: number
  amount: number | null
  majority: number
  concentrated: number | null
  unique: number
}
export type Portfolio = { base: Base; view: Selection; names: Registry; q: GoodsQuery }
const searchIndex = new WeakMap<GoodsCatalog, string[]>()
function searchTerms(c: GoodsCatalog) {
  const prev = searchIndex.get(c)
  if (prev) return prev
  const terms = productIds(c).map((code) =>
    clean(
      [
        code,
        c.headings[code.slice(0, 4)],
        c.chapters[code.slice(0, 2)],
        c.labels[code],
        c.descriptions[code],
        c.aliases[code],
      ].join(' '),
    ),
  )
  searchIndex.set(c, terms)
  return terms
}
export function markets(names: Registry, c: GoodsCatalog) {
  return [
    'EU27',
    ...c.areas.slice().sort((a, b) => compareNames(countryName(names, a), countryName(names, b))),
  ]
}
export function portfolio(
  c: GoodsCatalog,
  profile: Uint8Array,
  market: string,
  side: GoodsQuery['side'],
  year: number,
): Base {
  if (market !== 'EU27' && !c.areas.includes(market))
    throw Error('El desglose HS22 no distingue este territorio.')
  const terms = searchTerms(c)
  let total = 0,
    available = 0
  const leaders = new Set<string>()
  const rows: GoodsRow[] = productIds(c).map((code, index) => {
    const stats = summary(c, profile, { side, year }, index)
    if (stats.amount !== null) {
      total += stats.amount
      available++
      leaders.add(stats.leader)
    }
    const prior = year === 2022 ? null : summary(c, profile, { side, year: year - 1 }, index).amount
    return {
      ...descriptor(c, code, index),
      ...stats,
      prior,
      weight: null,
      needle: terms[index],
      change: prior !== null && stats.amount !== null ? (stats.amount - prior) / prior : null,
    }
  })
  if (total) for (const r of rows) r.weight = r.amount === null ? null : r.amount / total
  return {
    catalog: c,
    profile,
    market,
    side,
    year,
    rows,
    total: available ? total : null,
    available,
    leaders: [...leaders],
  }
}
const majority = (r: GoodsRow) => r.leader !== 'S19' && (r.share ?? 0) >= 0.5
function includesRow(r: GoodsRow, q: GoodsQuery) {
  if (q.lens === 'missing') return r.amount === null
  if (r.amount === null) return false
  if (q.lens === 'majority') return majority(r)
  if (q.lens === 'single') return r.partners === 1 && r.leader !== 'S19'
  if (q.lens === 'diverse') return (r.partners ?? 0) >= 10
  if (q.lens === 'unknown') return r.hhi === null
  return true
}
export function select(base: Base, q: GoodsQuery): Selection {
  const words = clean(q.filter)
    .replace(/(\d)[.\s](?=\d)/g, '$1')
    .split(/\s+/)
    .filter(Boolean)
  const rows = base.rows.filter(
    (r) =>
      (!q.chapter || r.code.startsWith(q.chapter)) &&
      (!q.leader || r.leader === q.leader) &&
      includesRow(r, q) &&
      words.every((w) => r.needle.includes(w)),
  )
  const ordered = (a: GoodsRow, b: GoodsRow) => {
    const x = a[q.sort],
      y = b[q.sort]
    if (x === null || y === null) return x === y ? a.index - b.index : x === null ? 1 : -1
    const diff = typeof x === 'string' || typeof y === 'string' ? a.index - b.index : x - y
    return (q.ascending ? 1 : -1) * diff || (b.amount ?? 0) - (a.amount ?? 0) || a.index - b.index
  }
  rows.sort(ordered)
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const found = q.product ? rows.findIndex((r) => r.code === q.product) : -1
  const page = found === -1 ? Math.min(q.page, pages - 1) : Math.floor(found / pageSize)
  let count = 0,
    amount = 0,
    n = 0,
    concentrated = 0,
    unique = 0
  for (const r of rows) {
    if (r.amount === null) continue
    count++
    amount += r.amount
    if (majority(r)) {
      n++
      concentrated += r.amount
    }
    if (r.partners === 1 && r.leader !== 'S19') unique++
  }
  return {
    rows,
    // Never attribute another product's values to a code sent in a shared URL.
    selected: q.product ? rows[found] : rows[page * pageSize],
    page,
    pages,
    count,
    amount: count ? amount : null,
    majority: n,
    concentrated: count ? concentrated : null,
    unique,
  }
}
export function timeline(base: Base, r: GoodsRow) {
  return base.catalog.years.map((year) => ({
    year,
    ...summary(base.catalog, base.profile, { side: base.side, year }, r.index),
  }))
}
export function detail(base: Base, r: GoodsRow, table: TradeTable) {
  const peer = r.leader || (base.market === 'USA' ? 'CHN' : 'USA')
  // A member is never an external partner of the consolidated European market.
  const query = {
    ...startRelations,
    year: base.year,
    side: base.side,
    market: base.market,
    product: r.code,
    peer,
  }
  const account = tradeAccount(table, query)
  const ranked = account.rows
  if (
    (account.total ?? null) !== r.amount ||
    ranked.length !== (r.partners ?? 0) ||
    (ranked[0]?.amount ?? null) !== r.exposed ||
    (r.leader && account.flow?.amount !== r.exposed) ||
    (r.hhi !== null && (account.hhi === null || Math.abs(r.hhi - account.hhi) > 0.501)) ||
    (r.hhi === null && account.hhi !== null)
  )
    return null
  return { query, account }
}
export async function selection(manifest: Manifest, q: GoodsQuery): Promise<Portfolio> {
  const [catalog, profile, atlas] = await Promise.all([
    readTable<GoodsCatalog>(manifest, 'ob-hs22'),
    readTable<Uint8Array>(manifest, 'ob-hs-m-' + q.market.toLowerCase()),
    readTable<WireCatalogue>(manifest, 'catalogue'),
  ])
  const base = portfolio(catalog, profile, q.market, q.side, q.year)
  return { base, q, names: atlas.countries, view: select(base, q) }
}
