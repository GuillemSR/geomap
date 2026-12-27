import type { Manifest } from '../lib/model'
import { readTable } from '../lib/data'
import { aggregation, imports, tradeAccount } from './trade'
import type { Market, TradeTable } from './trade'
import { member } from './config'
import type { Relations } from './config'
import products from '../../../../fixtures/products.json'
import { sources, links } from './references'

export const categories = [...new Set(Object.values(products).map((v) => v[1]))]
export type ProductCell = {
  key: string
  title: string
  group: string
  prev: number | null
  amount: number | null
  total: number | null
  otherTotal: number | null
  share: number | null
  other: number | null
  change: number | null
  hhi: number | null
  leader: string | null
}
export function productCell(
  table: TradeTable,
  r: Relations,
  key: string,
  title: string,
  group: string,
): ProductCell {
  const account = tradeAccount(table, r)
  const prev = r.year > 2022 ? (tradeAccount(table, r, r.year - 1).flow?.share ?? null) : null
  const v = account.flow
  return {
    key,
    title,
    group,
    prev,
    amount: v?.amount ?? null,
    total: account.total,
    otherTotal: account.counterpart,
    share: v?.share ?? null,
    other: v?.otherShare ?? null,
    change: prev != null && v ? (v.share - prev) * 100 : null,
    hhi: account.hhi,
    leader: account.rows.at(0)?.country ?? null,
  }
}
// Each slot contains an outgoing and an incoming lane of alternating
// counterpart index and whole USD. Slot 0 covers all goods. The next 100
// follow sorted HS22 codes. A bloc is a distinct endpoint, never a peer
// alongside its own members. The raw directed tables remain authoritative.
export type MarketIndex = Record<number, [sales: number[], purchases: number[]][]>
type MatrixResult = { cells: ProductCell[]; base: number | null }
const ordered = Object.entries(products).sort(([a], [b]) => a.localeCompare(b))
export function indexedCells(
  areas: string[],
  market: MarketIndex | undefined,
  peer: MarketIndex | undefined,
  r: Relations,
): MatrixResult {
  const bloc = aggregation(r)
  const codes = areas.map((k) => (bloc && member(k) ? 'EU27' : k))
  const side = imports(r) ? 1 : 0
  const byMarket = bloc && member(r.market) ? undefined : market
  const byPeer = bloc && member(r.peer) ? undefined : peer
  function ledger(slot: number, year: number) {
    const rows = byMarket?.[year][slot][side] ?? []
    const amounts = new Map<string, number>()
    let sum = 0
    for (let i = 0; i < rows.length; i += 2) {
      const code = codes[rows[i]],
        usd = rows[i + 1]
      sum += usd
      amounts.set(code, (amounts.get(code) ?? 0) + usd)
    }
    const amount = amounts.get(r.peer) ?? null
    return { amounts, amount, total: sum || null, share: amount == null ? null : amount / sum }
  }
  const cells = ordered.map(([key, [title, group]], i) => {
    const slot = i + 1
    const { amounts, amount, total, share } = ledger(slot, r.year)
    const prev = r.year > 2022 ? ledger(slot, r.year - 1).share : null
    const reverse = byPeer?.[r.year][slot][1 - side] ?? []
    let denominator = 0
    for (let j = 1; j < reverse.length; j += 2) denominator += reverse[j]
    const sorted = [...amounts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    return {
      key,
      title,
      group,
      amount,
      total,
      share,
      prev,
      otherTotal: denominator || null,
      other: amount != null && denominator ? amount / denominator : null,
      change: prev != null && share != null ? (share - prev) * 100 : null,
      leader: sorted[0]?.[0] ?? null,
      hhi:
        !total || r.market === 'S19' || amounts.has('S19')
          ? null
          : sorted.reduce((sum, [, usd]) => sum + 10000 * (usd / total) ** 2, 0),
    }
  })
  return { cells, base: ledger(0, r.year).amount }
}

export function prepareMatrix(manifest: Manifest, r: Relations) {
  for (const area of [r.market, r.peer]) {
    const key = 'matrix-' + area
    if (manifest.files[key]) void readTable(manifest, key).catch(() => undefined)
  }
}

export async function readMatrix(
  manifest: Manifest,
  r: Relations,
  signal?: AbortSignal,
): Promise<MatrixResult> {
  if (r.year < 2022) throw new Error('Las 100 partidas HS22 están disponibles desde 2022.')
  signal?.throwIfAborted()
  if (manifest.files['matrix-EU27']) {
    const { areas } = await readTable<Market>(manifest, 'market')
    const get = (code: string) =>
      areas.includes(code) || code === 'EU27'
        ? readTable<MarketIndex>(manifest, 'matrix-' + code)
        : undefined
    const [market, peer] = await Promise.all([get(r.market), get(r.peer)])
    signal?.throwIfAborted()
    return indexedCells(areas, market, peer, r)
  }
  // Previous editions have only per-product tables. Retain the same
  // calculations and a bounded number of outstanding requests.
  const entries = Object.entries(products),
    rows: ProductCell[] = []
  let i = 0
  const next = async () => {
    while (i < entries.length) {
      signal?.throwIfAborted()
      const [key, [title, group]] = entries[i++]
      const table = await readTable<TradeTable>(manifest, 'trade-' + key)
      rows.push(productCell(table, r, key, title, group))
    }
  }
  const [whole] = await Promise.all([
    readTable<TradeTable>(manifest, 'trade-ALL'),
    ...Array.from({ length: 5 }, next),
  ] as const)
  signal?.throwIfAborted()
  return {
    cells: rows.sort((a, b) => a.key.localeCompare(b.key)),
    base: tradeAccount(whole, r).flow?.amount ?? null,
  }
}
export function orderedProducts(cells: ProductCell[], r: Relations) {
  const get = (cell: ProductCell) =>
    (r.sortMatrix === 'value' ? cell.amount : cell[r.sortMatrix]) ?? -Infinity
  return cells
    .filter((v) => !r.sectorGroup || r.sectorGroup === v.group)
    .sort((a, b) => get(b) - get(a) || (b.amount ?? 0) - (a.amount ?? 0) || a.key.localeCompare(b.key))
}
export function selectionCoverage(rows: ProductCell[], denominator: number | null) {
  const observed = rows.filter((v) => v.amount !== null)
  const value = observed.length ? observed.reduce((sum, v) => sum + v.amount!, 0) : null
  return {
    value,
    denominator,
    ratio: value !== null && denominator && value <= denominator ? value / denominator : null,
  }
}
export function matrixRows(
  rows: ProductCell[],
  r: Relations,
  revision: string,
  base: number | null = null,
) {
  const coverage = selectionCoverage(rows, base)
  const pct = (v: number | null) => (v == null ? null : 100 * v)
  return [
    [
      'ano',
      'hs22',
      'producto',
      'grupo',
      'sentido',
      'mercado',
      'socio',
      'valor_usd',
      'total_mercado_usd',
      'total_socio_usd',
      'cuota_pct',
      'reciproca_pct',
      'cuota_previa_pct',
      'cambio_pp',
      'hhi',
      'escala_hhi_valor',
      'primer_socio',
      'provisional',
      'suma_partidas_visibles_usd',
      'total_bilateral_mercancias_usd',
      'cobertura_partidas_pct',
      'fuente',
      'url',
      'edicion',
    ],
    ...rows.map((v) => [
      r.year,
      v.key,
      v.title,
      v.group,
      r.side === 'imports' ? 'importaciones' : 'exportaciones',
      r.market,
      r.peer,
      v.amount,
      v.total,
      v.otherTotal,
      pct(v.share),
      pct(v.other),
      pct(v.prev),
      v.change,
      v.hhi,
      '0–10000',
      v.leader,
      r.year === 2024 ? 'sí' : 'no',
      coverage.value,
      coverage.denominator,
      pct(coverage.ratio),
      sources({ ...r, tab: 'exposure', product: v.key })[0],
      links.baci,
      revision,
    ]),
  ]
}
