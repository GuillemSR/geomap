import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { initial, savedSchema, encodeScene, decodeScene } from '../lib/scene'
import { loadCatalogue, readTable } from '../lib/data'
import { countryName, type Manifest, type Catalogue } from '../lib/model'
import { reportPages } from '../lib/report'
import { difference } from '../notebook/difference'
import { member, startRelations } from '../relations/config'
import { tradeAccount, type TradeTable } from '../relations/trade'
import { descriptor, productIds, readUSD, summary, unpackTrade, type GoodsCatalog } from './packets'
import { goodsSchema, startGoods, type GoodsQuery } from './config'
import { detail, markets, pageSize, select, selection, timeline, type Portfolio } from './analysis'
import { goodsCSV, goodsEvidence } from './evidence'

const source = (path: string) => readFileSync(new URL('../../public' + path, import.meta.url))
const current: Manifest = JSON.parse(source('/editions/current.json').toString())
const row = (year: number, patch: Partial<GoodsQuery> = {}) =>
  savedSchema.parse({
    id: 'aceite' + year,
    date: '2026-12-27T18:00:00Z',
    title: 'Aceite ' + year,
    revision: current.revision,
    note: '',
    scene: {
      ...initial,
      mode: 'laboratory',
      lab: { panel: 'goods', goods: { year, side: 'exports', product: '150920', ...patch } },
    },
  })

describe('Parámetros de las mercancías', () => {
  it('conserva los seis caracteres en los enlaces y limita los filtros al catálogo HS22', () => {
    const view = row(2024, {
      product: '010121',
      chapter: '01',
      filter: 'raza pura',
      leader: 'FRA',
      page: 6,
    }).scene
    const address = encodeScene(view, current.revision, 'file:///GeoMap.html')
    expect(decodeScene(address).scene.lab.goods).toEqual(view.lab.goods)
    for (const invalid of [
      { year: 2020 },
      { product: '10121' },
      { market: '../X' },
      { page: -1 },
      { filter: '0'.repeat(81) },
    ]) {
      expect(goodsSchema.safeParse(invalid).success).toBe(false)
    }
  })
  it('utiliza seis bytes para las cantidades sin truncar los importes de más de 32 bits', () => {
    const value = 2 ** 47 + 2 ** 32 + 321
    const view = new Uint8Array(24)
    for (let i = 0; i < 6; i++) view[i * 4 + 2] = Math.floor(value / 256 ** i) % 256
    expect(readUSD(view, 4, 2)).toBe(value)
  })
})

describe.runIf(!!current.files['ob-hs22'])('BACI completo frente a los flujos por país', () => {
  let data: Catalogue, imported: Portfolio, c: GoodsCatalog
  const get = <T>(key: string) => readTable<T>(current, key)
  beforeAll(async () => {
    vi.stubGlobal('fetch', async (path: string) => {
      if (!/^\/editions\/[0-9a-f]{12}\/[\w.-]+$/.test(path)) throw Error('Ruta inesperada')
      return new Response(new Uint8Array(source(path)))
    })
    data = await loadCatalogue(current.revision)
    imported = await selection(current, startGoods)
    c = imported.base.catalog
  })
  afterAll(() => vi.unstubAllGlobals())

  it('respeta el orden de códigos, identifica los mercados y explicita el denominador', () => {
    const ids = productIds(c)
    expect(ids).toHaveLength(5606)
    expect(ids[0]).toBe('010121')
    expect(descriptor(c, ids[0], 0).label).toMatch(/Caballos/)
    expect(markets(data.countries, c)).toHaveLength(228)
    for (const key of markets(data.countries, c))
      expect(countryName(data.countries, key)).not.toBe('Por revisar')
    const { base, view } = imported
    expect(base.available).toBe(5562)
    expect(base.total).toBe(458690716973)
    expect(view.amount).toBe(base.total)
    expect(view.majority).toBe(1983)
    expect(view.unique).toBe(71)
    const head = view.selected!
    expect(head.code).toBe('270900')
    expect(head.amount).toBe(35590443080)
    expect(head.hhi).toBe(994)
    expect(head.leader).toBe('USA')
    expect(head.weight).toBeCloseTo(35590443080 / base.total!, 10)
    const lens = select(base, { ...startGoods, filter: 'PETROLEO crudo', chapter: '27', leader: 'USA' })
    expect(lens.selected?.weight).toBe(head.weight)
    expect(lens.amount).toBe(head.amount)
  })

  it('encuentra sinónimos, años sin base y subpartidas sin confundirlas con importes nulos', () => {
    const { base } = imported
    const match = (filter: string, patch: Partial<GoodsQuery> = {}) =>
      select(base, { ...startGoods, filter, ...patch })
    for (const filter of [
      'aove',
      '15.09.20',
      '1509 20',
      'aceite oliva virgen extra',
      'extra virgin olive oil',
    ])
      expect(match(filter).selected?.code).toBe('150920')
    expect(match('placas solares').selected?.code).toBe('854143')
    expect(match('baterias litio ion').selected?.code).toBe('850760')
    const one = match('290433', { lens: 'single' })
    expect(one.selected?.partners).toBe(1)
    expect(timeline(base, one.selected!).map((r) => r.amount)).toEqual([null, 1749, 1216])
    const missing = match('', { lens: 'missing' })
    expect(missing.amount).toBeNull()
    expect(missing.rows).toHaveLength(base.rows.length - base.available)
    expect(
      missing.rows.every(
        (r) => r.share === null && r.amount === null && r.weight === null && r.change === null,
      ),
    ).toBe(true)
    const unknown = match('850760', { lens: 'unknown' })
    expect(unknown.selected?.hhi).toBeNull()
    expect(unknown.amount).toBe(1840415953)
    expect(match('850760', { lens: 'single' }).selected).toBeUndefined()
    const ranked = match('', { sort: 'hhi', ascending: true })
    expect(ranked.rows.at(-1)?.hhi).toBeNull()
    expect(ranked.rows[0].hhi).not.toBeNull()
    const page = match('', { page: 600 })
    expect(page.page).toBe(page.pages - 1)
    expect(page.selected).toBe(page.rows[page.page * pageSize])
    expect(match('', { product: '010121' }).selected?.amount).toBe(7004251)
  })

  it('rechaza paquetes alterados y reproduce el detalle de una tabla de la edición anterior', async () => {
    const raw = await get<Uint8Array>('ob-hs-p-2709')
    const a = unpackTrade(c, '270900', raw)
    const b = await get<TradeTable>('trade-270900')
    expect(a).toEqual(b)
    expect(() => unpackTrade(c, '270900', raw.slice(0, -1))).toThrow(/incompleto/)
    const wrong = raw.slice()
    wrong[wrong.length / 8] = wrong[0]
    expect(() => unpackTrade(c, '270900', wrong)).toThrow(/inválida/)
    expect(() => summary(c, wrong, startGoods, 0)).toThrow(/incompatible/)
    const s = imported.view.selected!
    expect(detail(imported.base, s, b)?.account.total).toBe(s.amount)
    expect(detail(imported.base, { ...s, amount: 42 }, b)).toBeNull()
    expect(detail(imported.base, { ...s, leader: 'AUS' }, b)).toBeNull()
  })

  it('cruza el valor al dólar con BACI total y los flujos sin comercio intracomunitario', async () => {
    const [all, oil] = await Promise.all([get<TradeTable>('trade-ALL'), get<TradeTable>('trade-150920')])
    for (const market of ['ESP', 'EU27', 'USA', 'S19']) {
      for (const side of ['exports', 'imports'] as const) {
        const q = { ...startGoods, side, market, product: '150920' }
        const { base, view } = await selection(current, q)
        const account = tradeAccount(all, {
          ...startRelations,
          year: 2024,
          side,
          market,
          peer: market === 'USA' ? 'CHN' : 'USA',
        })
        expect(base.total).toBe(account.total)
        const p = detail(base, view.selected!, oil)!
        expect(p.account.total).toBe(view.selected!.amount)
        expect(p.account.flow?.country).toBe(view.selected!.leader)
        if (market === 'S19') expect(p.account.hhi).toBeNull()
        if (market === 'EU27') expect(p.account.rows.some((row) => member(row.country))).toBe(false)
        if (market === 'ESP' && side === 'exports') {
          expect(p.account.total).toBe(4986595676)
          expect(p.account.flow?.country).toBe('ITA')
        }
      }
    }
  }, 15000)

  it('coinciden la cita, las cifras del CSV y las diferencias guardadas en el cuaderno', async () => {
    const a = row(2023),
      b = row(2024)
    const item = await selection(current, { ...b.scene.lab.goods, filter: 'aove' })
    const evidence = goodsEvidence(item, current)
    expect(evidence.facts.join(' ')).toContain('4.986.595.676 USD')
    expect(evidence.references.join(' ')).toContain(c.index.files['1509'])
    const csv = goodsCSV(item, current.revision)
    expect(csv).toHaveLength(2)
    expect(csv[1]).toHaveLength(csv[0].length)
    expect(csv[1][11]).toBe('150920')
    expect(csv[1][14]).toBe(4986595676)
    expect(csv[1][24]).toBeNull()
    expect(csv[1][25]).toContain('S19')
    expect((await reportPages(data)(b)).findings.join(' ')).toContain('4.986.595.676 USD')
    const d = await difference(data, a, b)
    expect(d.metrics[0].right).toBe(csv[1][14])
    expect(d.metrics.some((m) => m.name === 'HHI')).toBe(false)
    for (const patch of [
      { product: '870380' },
      { side: 'imports' as const },
      { market: 'FRA' },
      { filter: 'trigo' },
    ]) {
      expect((await difference(data, a, row(2024, patch))).metrics).toEqual([])
    }
  })
})
