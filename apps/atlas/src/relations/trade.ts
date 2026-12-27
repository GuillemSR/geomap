import type { Relations } from './config'
import { member } from './config'
import { number } from '../lib/model'

export type Market = {
  products: Record<string, [title: string, group: string, definition: string]>
  areas: string[]
}
export type TradeRow = [seller: string, buyer: string, dollars: number]
export type TradeTable = Record<string, TradeRow[]>
export type Share = {
  country: string
  amount: number
  share: number
  otherShare: number
  otherTotal: number
  reverse: number | null
}
export const share = (num: number | null | undefined, den: number | null | undefined) =>
  num != null && den ? num / den : null
export const percent = (x: number | null | undefined, digits = 1) =>
  x == null
    ? 's/d'
    : x > 0 && x * 100 < Math.pow(10, -digits)
      ? `< ${number(10 ** -digits, digits)} %`
      : number(100 * x, digits) + ' %'
export const money = (usd: number | null | undefined) => (usd == null ? 's/d' : number(usd, 0) + ' USD')
export function dollars(usd: number | null | undefined) {
  if (usd == null) return 's/d'
  if (Math.abs(usd) >= 1e12) return number(usd / 1e12, 2) + ' bill. USD'
  if (Math.abs(usd) >= 1e6) return number(usd / 1e6, Math.abs(usd) >= 1e9 ? 0 : 2) + ' M USD'
  return money(usd)
}
export const aggregation = (r: Relations) => [r.market, r.peer, ...r.additional].includes('EU27')
export const imports = (r: Relations) => r.side === 'imports'
export const parties = (r: Relations) => (imports(r) ? [r.peer, r.market] : [r.market, r.peer])
export const flipped = (r: Relations): Partial<Relations> => ({
  market: r.peer,
  peer: r.market,
  side: imports(r) ? 'exports' : 'imports',
  additional: [],
})

function increment(map: Map<string, number>, key: string, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount)
}
const desc = (a: Share, b: Share) => b.amount - a.amount || a.country.localeCompare(b.country)
const sum = (rows: Share[]) => rows.reduce((s, v) => s + v.amount, 0)

// Each edge has two denominators. A bloc replaces its members throughout
// the graph for that calculation, so a sale can never count twice.
export function tradeAccount(table: TradeTable, r: Relations, year = r.year) {
  const bloc = aggregation(r)
  const asUnit = (k: string) => (bloc && member(k) ? 'EU27' : k)
  const own = new Map<string, number>(),
    other = new Map<string, number>()
  const principal = new Map<string, number>(),
    opposite = new Map<string, number>(),
    peers = new Map<string, number>()
  for (const [e, i, v] of table[year] ?? []) {
    const source = asUnit(e),
      target = asUnit(i)
    if (source === target) continue
    const a = imports(r) ? target : source,
      b = imports(r) ? source : target
    increment(own, a, v)
    increment(other, b, v)
    if (a === r.market) increment(principal, b, v)
    if (b === r.market) increment(opposite, a, v)
    if (b === r.peer) increment(peers, a, v)
  }
  const total = own.get(r.market) ?? null,
    counterpart = other.get(r.peer) ?? null
  const rows: Share[] = [...principal]
    .map(([country, amount]) => ({
      country,
      amount,
      share: amount / total!,
      otherTotal: other.get(country)!,
      otherShare: amount / other.get(country)!,
      reverse: opposite.get(country) ?? null,
    }))
    .sort(desc)
  const flow = rows.find((v) => v.country === r.peer)
  const comparable = total != null && r.market !== 'S19' && !principal.has('S19')
  const hhi = comparable ? rows.reduce((s, v) => s + 10000 * v.share ** 2, 0) : null
  const top3 = comparable ? share(sum(rows.slice(0, 3)), total) : null
  const markets = [...peers]
    .map(([country, amount]) => ({
      country,
      amount,
      share: amount / own.get(country)!,
      otherShare: amount / counterpart!,
      total: own.get(country)!,
    }))
    .sort((a, b) => b.share - a.share || b.amount - a.amount || a.country.localeCompare(b.country))
  return {
    year,
    flow,
    total,
    counterpart,
    rows,
    hhi,
    top3,
    markets,
    reverse: opposite.get(r.peer) ?? null,
    bloc,
  }
}
export type Account = ReturnType<typeof tradeAccount>

export function tradeSeries(table: TradeTable, r: Relations) {
  return Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b)
    .map((y) => tradeAccount(table, r, y))
}

export function stress(account: Account, r: Relations) {
  const basket = [r.peer, ...r.additional]
  const selected = account.rows.filter((v) => basket.includes(v.country))
  const missing = basket.filter((k) => !selected.some((v) => v.country === k))
  const base = missing.length ? null : sum(selected)
  return { basket, selected, missing, ...shockAmounts(base, account.total, r) }
}

export function shockAmounts(
  base: number | null,
  total: number | null,
  r: Pick<Relations, 'cut' | 'recovery'>,
) {
  const removed = base == null ? null : (base * r.cut) / 100
  const restored = removed == null ? null : (removed * r.recovery) / 100
  const gap = removed == null || restored == null ? null : removed - restored
  return {
    base,
    removed,
    restored,
    gap,
    exposed: share(base, total),
    lost: share(gap, total),
  }
}

export const historical = (code: string) => code.startsWith('H')
export function nextProduct(r: Relations, product: string): Partial<Relations> {
  return { product, year: historical(product) ? r.year : Math.max(2022, r.year), additional: [] }
}
export function switchParty(r: Relations, field: 'market' | 'peer', code: string): Partial<Relations> {
  const other = field === 'market' ? 'peer' : 'market'
  const previous = r[other]
  const patch: Partial<Relations> = { [field]: code, additional: [] }
  if (code === previous) return { ...patch, [other]: r[field] }
  if ((member(code) && previous === 'EU27') || (code === 'EU27' && member(previous)))
    patch[other] = field === 'market' ? 'DZA' : 'USA'
  return patch
}

// Availability is directional and belongs to the selected year. The EU option
// counts only trade with non-members and never converts an absence to zero.
export function availableTrade(rows: TradeRow[], side: Relations['side'], market: string) {
  const markets = new Set<string>(),
    peers = new Set<string>()
  let lead: TradeRow | undefined
  for (const row of rows) {
    const [e, i, v] = row
    if (!lead || v > lead[2]) lead = row
    const a = side === 'imports' ? i : e,
      b = side === 'imports' ? e : i
    markets.add(a)
    if (member(a) && !member(b)) markets.add('EU27')
    if (a === market || (market === 'EU27' && member(a) && !member(b))) {
      peers.add(b)
      if (member(b) && !member(a)) peers.add('EU27')
    }
  }
  return {
    markets,
    peers,
    lead: lead
      ? { market: lead[side === 'imports' ? 1 : 0], peer: lead[side === 'imports' ? 0 : 1] }
      : null,
  }
}
