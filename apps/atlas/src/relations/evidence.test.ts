import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { corridorEdition } from '../corridors/config'
import { startRelations as base } from './config'
import type { Relations } from './config'
import { networkAccount, networkRow, networkRows, networkFields } from './indirect'
import { tradeAccount } from './trade'
import type { TradeTable, Market } from './trade'
import { indexedCells, productCell, selectionCoverage } from './matrix'
import type { MarketIndex } from './matrix'
import { reviewLevels, ownershipBranches, trace } from './capital'
import type { Capital } from './capital'
import { spreadTargets } from './assembly'
import type { Registry, GasData } from '../lib/model'
import type { MonthlyGas } from '../lib/monthly'
import { reconcile, reconcileSet, contrastRows } from '../research/observations'

function table<T>(key: string): T {
  const file = new URL(`../../public/editions/${corridorEdition}/${key}.bin`, import.meta.url)
  return JSON.parse(gunzipSync(readFileSync(file)).toString())
}
const network = (t: TradeTable, r: Relations) => networkAccount(t, r, tradeAccount(t, r))
const a = { ...base, tab: 'exposure' as const, market: 'ITA', peer: 'DZA', indirect: true }

describe('Comparabilidad de definiciones', () => {
  it('reconstruye los 361 contrastes y las 82 diferencias de revisión en la edición fijada', () => {
    const annual = table<GasData>('gas'),
      m = table<MonthlyGas>('monthly')
    const rows = reconcileSet(annual, m, table<{ countries: Registry }>('catalogue').countries)
    expect(rows).toHaveLength(361)
    expect(rows.filter((v) => v.review)).toHaveLength(82)
    const it = rows.find((v) => v.reporter === 'ITA' && v.partner === 'DZA' && v.year === 2023)!
    expect(it.a).toBeCloseTo(41.556, 2)
    expect(it.m).toBeCloseTo(3.964, 2)
    expect(it.delta).toBeCloseTo(-37.59, 2)
    expect(it.total.coverage).toBe(12)
    expect(it.total.denominators).toBe(12)
    expect(it.total.value).toBe(2442000)
    expect(it.annual).toBe(25691703)
    const csv = contrastRows(rows, corridorEdition)
    expect(csv.every((row) => row.length === csv[0].length)).toBe(true)
    expect(reconcile(annual, m, { reporter: 'ITA', partner: 'DZA', year: 2017 })).toBeUndefined()
  })
  it('reproduce valor, concentración y las dos cuotas en los tres años, ambos sentidos y la UE', () => {
    const { areas, products } = table<Market>('market')
    const get = (k: string) =>
      areas.includes(k) || k === 'EU27' ? table<MarketIndex>('matrix-' + k) : undefined
    const queries: Relations[] = [
      base,
      { ...base, market: 'EU27' },
      { ...base, market: 'CHN', peer: 'EU27', side: 'exports' },
      { ...base, market: 'EU27', peer: 'USA', side: 'exports' },
      { ...base, market: 'ESP', peer: 'ITA', year: 2022 },
      { ...base, market: 'ESP', peer: 'PRT', year: 2024, side: 'exports' },
      { ...base, market: 'S19', peer: 'CHN', year: 2024 },
      { ...base, market: 'CHL', peer: 'CHN', year: 2024, additional: ['EU27'] },
      { ...base, market: 'CHL', peer: 'EU27', year: 2022 },
      { ...base, market: 'TWN', peer: 'ESP' },
      { ...base, market: 'ITA', peer: 'TWN' },
      { ...base, market: 'USA', peer: 'CAN', year: 2024, side: 'exports' },
    ]
    const computed = queries.map((r) => indexedCells(areas, get(r.market), get(r.peer), r))
    const all = table<TradeTable>('trade-ALL')
    for (const [i, r] of queries.entries()) {
      expect(computed[i].cells).toHaveLength(100)
      expect(computed[i].base).toBe(tradeAccount(all, r).flow?.amount ?? null)
    }
    for (const key of Object.keys(products).filter((k) => /^\d{6}$/.test(k))) {
      const t = table<TradeTable>('trade-' + key)
      for (const [i, r] of queries.entries()) {
        const expectRow = productCell(t, r, key, products[key][0], products[key][1])
        expect(computed[i].cells.find((v) => v.key === key)).toEqual(expectRow)
      }
    }
    const { cells, base: bilateral } = computed[0]
    const basket = selectionCoverage(cells, bilateral)
    expect(basket.ratio).toBeGreaterThan(0)
    expect(basket.ratio).toBeLessThan(1)
    expect(selectionCoverage([], bilateral).ratio).toBeNull()
    expect(selectionCoverage(cells, 1).ratio).toBeNull()
  }, 15000)
  it('separa puntos coincidentes sin alterar sus coordenadas reales', () => {
    const a = Array.from({ length: 110 }, () => ({ x: 0, y: 0 }))
    const targets = spreadTargets(a, 515, 220)
    expect(new Set(targets.map((p) => [p.x, p.y].join(','))).size).toBe(a.length)
    expect(targets.filter((p) => p.moved)).toHaveLength(109)
    expect(
      targets.every((p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100 && p.ox === 0 && p.oy === 0),
    ).toBe(true)
    expect(spreadTargets(a, 515, 220)).toEqual(targets)
  })
})
describe('Exposición indirecta', () => {
  it('distingue grupo, cobertura y valor observado de una ausencia de operación', () => {
    const t: TradeTable = {
      2023: [
        ['DZA', 'ITA', 250],
        ['FRA', 'ITA', 500],
        ['PRT', 'ITA', 200],
        ['S19', 'ITA', 50],
        ['DZA', 'FRA', 100],
        ['USA', 'FRA', 400],
        ['DZA', 'S19', 80],
        ['ITA', 'DZA', 50],
        ['DZA', 'DZA', 700],
      ],
    }
    const n = network(t, a)
    expect(n.paths).toHaveLength(1)
    expect(n.selected).toMatchObject({ via: 'FRA', rate: 0.2, weight: 0.1 })
    expect(n.weighted).toBe(0.1)
    expect(n.residual).toBeCloseTo(0.04, 6)
    expect(n.coverage).toBeCloseTo(500 / 750, 9)
    expect(n.rows.find((p) => p.via === 'PRT')?.rate).toBeNull()
    expect(networkRow(n, 'PRT')).toHaveLength(networkFields.length)
    expect(network(t, { ...a, peer: 'S19' }).weighted).toBeNull()
    expect(network(t, { ...a, peer: 'ARG' }).weighted).toBeNull()
    const baskets = network(t, { ...a, additional: ['USA'] })
    expect(baskets.count).toBe(2)
    expect(baskets.weighted).toBe(0.5)
    expect(networkRows(baskets, a, corridorEdition)).toHaveLength(3)
  })
  it('agrupa la UE sin operaciones internas ni dobles conteos y funciona en sentido inverso', () => {
    const raw: TradeTable['2023'] = [
      ['CHN', 'DEU', 50],
      ['CHN', 'ESP', 50],
      ['DEU', 'ESP', 500],
      ['USA', 'ESP', 300],
      ['CHN', 'USA', 24],
      ['PER', 'USA', 72],
    ]
    const r = { ...a, market: 'EU27', peer: 'CHN' }
    const n = network({ 2023: raw }, r)
    expect(n.total).toBe(400)
    expect(n.weighted).toBe(0.75 * 0.25)
    expect(network({ 2023: raw.map(([s, t, n]) => [t, s, n]) }, { ...r, side: 'exports' }).weighted).toBe(
      n.weighted,
    )
  })
  it('preserva el caso Italia, Francia y Argelia sin modificar el desglose de comercio directo', () => {
    const t = table<TradeTable>('trade-GAS')
    const n = network(t, a)
    expect(n.paths).toHaveLength(10)
    expect(n.coverage).toBeCloseTo(0.95488383, 7)
    expect(n.weighted).toBeCloseTo(0.029957123565, 10)
    expect(n.selected.via).toBe('FRA')
    expect(n.selected.weight).toBeCloseTo(0.025327133867, 10)
    expect(network(t, { ...a, via: 'ESP' }).selected.via).toBe('ESP')
    const rows = networkRows(n, a, corridorEdition)
    expect(rows.slice(1).every((row) => row.length === rows[0].length && row[7] === n.total)).toBe(true)
    expect(rows.slice(1).reduce((s, row) => s + Number(row[12]), 0)).toBeCloseTo(100 * n.weighted!, 9)
  })
})
describe('Registro de participaciones', () => {
  const c = table<Capital>('capital')
  it('conserva el 200 % publicado sin multiplicar una ruta con base anómala', () => {
    const all = reviewLevels(c)
    expect(all).toHaveLength(17)
    expect(all.filter((p) => c.assets[p.id])).toHaveLength(15)
    const issue = all.find((p) => p.id === 'P4572')!
    expect(issue.total).toBe(200)
    const edge = issue.rows.find((e) => e[1])!
    expect(trace(c, issue.id, [edge[0]])).toMatchObject({
      valid: true,
      conflicts: ['P4572'],
      product: null,
    })
  })
  it('separa caminos y limita expansiones de forma explícita', () => {
    const branches = ownershipBranches(c, 'P2055')
    const via = branches.rows.find((p) => p.edge[0] === 'E890')!
    expect(via.refs).toEqual(['D42143', 'E890'])
    expect(via.product).toBeCloseTo(12.74)
    expect(branches.rows.some((r) => r.reason === 'Categoría colectiva' && r.product == null)).toBe(true)
    expect(ownershipBranches(c, 'P2055', 4, 1).truncated).toBe(true)
    expect(ownershipBranches(c, 'P2055', 1).rows).toHaveLength(2)
  })
})
