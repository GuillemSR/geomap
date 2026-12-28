import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { aggregate, asPercent, buyingCSV, combine, measures, periodMonths } from './purchasing'
import { incomeSchema, startWatch, type IncomeQuery } from './config'
import { decodeScene, encodeScene, initial, publicScene } from '../lib/scene'
import { loadView, readSeries } from './reader'
import { statisticalDifference } from '../notebook/statisticalDifference'
import { citation } from './evidence'
import type { Manifest } from '../lib/model'
import { adapt } from './routes'

describe('Poder de compra · calendarios y cocientes de índices', () => {
  it('exige los meses exactos de cada año y trimestre', () => {
    const prices = new Map(periodMonths('2023').map((p, i) => [p, 100 + i]))
    expect(periodMonths('2023-Q2')).toEqual(['2023-04', '2023-05', '2023-06'])
    expect(aggregate(prices, '2023', false)).toBe(105.5)
    expect(aggregate(prices, '2023-05', false)).toBe(104)
    prices.delete('2023-04')
    expect(aggregate(prices, '2023-Q2', false)).toBeNull()
    expect(aggregate(prices, '2023-Q1', false)).toBe(101)
    expect(aggregate(prices, '2023', false)).toBeNull()
    prices.set('2023-04', 0)
    expect(aggregate(prices, '2023-Q2', false)).toBeNull()
    expect(aggregate(new Map([['2023', 112]]), '2023', true)).toBe(112)
  })
  it('un alza de precios del 25 % reduce un poder de compra fijo un 20 %', () => {
    const inputs = [80, null, 100].map((price, i) => ({
      period: String(2021 + i),
      money: 100,
      price,
      other: null,
      broken: false,
    }))
    const { rows } = combine(inputs, '2021', '2023', false, false)
    expect(rows.map((p) => p.prices)).toEqual([100, null, 125])
    expect(rows.map((p) => p.real)).toEqual([100, null, 80])
    expect(combine(inputs, '2021', '2022', false, false).issue).toContain('Falta')
    expect(combine(inputs, '2021', '2023', true, false).issue).toContain('Falta')
    expect(combine(inputs, '2023', '2021', false, false).issue).toContain('anterior')
    inputs[1].broken = true
    expect(combine(inputs, '2021', '2023', false, false).issue).toContain('ruptura')
    expect(asPercent(-99.99998)).toEqual('> −100 %')
  })
})
const asset = (path: string) => readFileSync(new URL('../../public' + path, import.meta.url))
const current: Manifest = JSON.parse(asset('/editions/current.json').toString())
const view = (q: Partial<IncomeQuery> = {}, area = 'ESP') => ({
  ...initial,
  mode: 'observatory' as const,
  watch: {
    ...startWatch,
    area,
    id: area === 'ESP' ? 'es-growth' : 'consumer-prices',
    section: 'purchasing' as const,
    income: incomeSchema.parse(q),
  },
})
describe.runIf(!!current.files['ob-s-es-price-index'])('Cálculos reales y prueba de origen', () => {
  beforeAll(() =>
    vi.stubGlobal('fetch', async (path: string) => {
      if (!/^\/editions\/[0-9a-f]{12}\/[\w.-]+$/.test(path)) throw Error('Ruta inválida')
      return new Response(new Uint8Array(asset(path)))
    }),
  )
  afterAll(() => vi.unstubAllGlobals())
  it('reconcilia directamente la ETCL y el IPC de los cuartos trimestres', async () => {
    const scene = view()
    const v = await loadView(current, scene.watch)
    const r = v.buying!
    expect([r.start, r.end]).toEqual(['2019-Q4', '2025-Q4'])
    const a = measures(r, v.d, 'ESP')!
    expect(a.realChange).toBeCloseTo(0.03091, 4)
    expect(a.nominalChange).toBeCloseTo(21.96, 2)
    expect(a.realDifference).toBeCloseTo(0.77455, 4)
    expect(a.target).toBeCloseTo(2530.44, 2)
    expect(citation(v, current.revision)).toContain('IPC290751')
    expect(citation(v, current.revision)).toContain('ETCL67')
    const csv = buyingCSV(v, current.revision)
    expect(csv).toHaveLength(26)
    expect(csv.every((row) => row.length === csv[0].length)).toBe(true)
    const map = await readSeries(current, 'es-earnings-real')
    for (const p of r.rows)
      expect(p.capacity).toBeCloseTo(map.values.ESP[map.periods.indexOf(p.period)]!, 7)
  })
  it('contrasta cestas únicamente cuando coinciden la magnitud y el intervalo', async () => {
    const retirement = view({ basis: 'es-retirement-year', deflator: 'es-price-processed' })
    const food = (await loadView(current, retirement.watch)).buying!
    expect(food.rows.at(-1)?.real).toBeCloseTo(98.93, 2)
    const other = view({ basis: 'es-retirement-year' })
    expect((await statisticalDifference(current, retirement, other)).metrics).toHaveLength(2)
    expect((await statisticalDifference(current, retirement, view())).metrics).toEqual([])
    expect(
      (
        await statisticalDifference(
          current,
          retirement,
          view({ basis: 'es-retirement-year', start: '2020' }),
        )
      ).metrics,
    ).toEqual([])
    const encoded = encodeScene(publicScene(retirement), current.revision, 'http://localhost/')
    expect(decodeScene(encoded).scene.watch.income).toEqual(retirement.watch.income)
  })
  it('recupera fechas comunes, conserva huecos y cambia de país sin utilizar euros españoles', async () => {
    const q = view({ basis: 'world', peer: 'JPN' }, 'USA')
    const u = await loadView(current, q.watch)
    const a = measures(u.buying!, u.d, 'USA')!
    expect(a.realChange).toBeCloseTo(-18.5, 2)
    expect(a.last.parallel).toBeCloseTo(92.2, 1)
    const missing = await loadView(
      current,
      view({ basis: 'world', start: '1990', end: '2022', peer: 'USA' }, 'COD').watch,
    )
    expect(missing.buying?.issue).toContain('Falta')
    expect(missing.buying?.rows).toEqual([])
    const first = view({ basis: 'es-retirement-year' })
    const next = adapt(u.d, first.watch, 'USA')
    expect(next.income?.basis).toBe('world')
    const reset = adapt(u.d, { ...first.watch, section: 'series' }, 'PRT')
    expect(reset.income?.basis).toBe('auto')
  })
})
