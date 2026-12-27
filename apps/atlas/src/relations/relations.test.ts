import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { decodeScene, encodeScene, initial, archive, notebookSchema } from '../lib/scene'
import { gasScenario, physical } from './gasContrast'
import type { Assembly } from './assembly'
import { agreement, assemblyAvailable, tradeAxis, diplomaticRow, diplomaticFields } from './assembly'
import { countryName } from '../lib/model'
import type { Registry } from '../lib/model'
import {
  eu27,
  meterNames,
  relationsSchema,
  startRelations as base,
  firstRelationsEdition,
  entryEdition as revision,
} from './config'
import {
  availableTrade,
  tradeAccount,
  tradeSeries,
  flipped,
  stress,
  nextProduct,
  switchParty,
} from './trade'
import type { TradeTable, Market } from './trade'
import { orderedProducts, productCell, matrixRows } from './matrix'
import { cargoAccount, gridAccount, daily, zones, zonePair } from './energy'
import type { Voyages, Grid } from './energy'
import type { Entries } from './entries'
import { entryTotal, entryAccount } from './entries'
import { trace, portfolio, stakeInfo } from './capital'
import type { Capital, Paths } from './capital'

const home = new URL(`../../public/editions/${revision}/`, import.meta.url)
function read<T>(key: string): T {
  return JSON.parse(gunzipSync(readFileSync(new URL(key + '.bin', home))).toString())
}
const gas = read<TradeTable>('trade-GAS')
const grid = read<Grid>('grid')
const lng = read<Voyages>('voyages')
const owners = read<Capital>('capital')

describe('Comercio internacional y dependencia bilateral', () => {
  it('distingue la disponibilidad de importador, proveedor y bloque en cada año', () => {
    const rows: TradeTable['2024'] = [
      ['ESP', 'FRA', 300],
      ['DZA', 'ESP', 100],
      ['PRT', 'CHN', 200],
    ]
    const a = availableTrade(rows, 'imports', 'EU27')
    expect([...a.peers]).toEqual(['DZA'])
    expect(a.lead).toEqual({ market: 'FRA', peer: 'ESP' })
    expect(a.markets.has('DZA')).toBe(false)
    expect([...availableTrade(rows, 'exports', 'EU27').peers]).toEqual(['CHN'])
    expect([...availableTrade(rows, 'imports', 'CHN').peers]).toEqual(['PRT', 'EU27'])
    expect(availableTrade([], 'exports', 'ESP').lead).toBeNull()
  })
  it('cuadra las operaciones de Argelia con dos denominadores independientes', () => {
    const a = tradeAccount(gas, base)
    expect(a.flow).toMatchObject({
      country: 'DZA',
      amount: 4617981947,
      share: 4617981947 / 14090360664,
      otherShare: 4617981947 / 22967018476,
    })
    expect(a.hhi).toBeCloseTo(2084, 0)
    expect(a.top3).toBeCloseTo(0.724, 3)
    expect(a.rows).toHaveLength(27)
    const b = tradeAccount(gas, { ...base, ...flipped(base) })
    expect([b.flow!.amount, b.total, b.counterpart]).toEqual([a.flow!.amount, a.counterpart, a.total])
    expect(b.flow!.share).toEqual(a.flow!.otherShare)
    expect(a.markets.find((v) => v.country === 'ESP')?.share).toEqual(a.flow!.share)
  })
  it('suma 271111 y 271121 por par, nunca promedia sus cuotas', () => {
    const gaseous = tradeAccount(read('trade-271121'), base)
    const liquid = tradeAccount(read('trade-271111'), base)
    const a = tradeAccount(gas, base)
    expect(a.total).toBe(gaseous.total! + liquid.total!)
    expect(a.flow!.amount).toBe(gaseous.flow!.amount + liquid.flow!.amount)
    expect(a.flow!.share).not.toBeCloseTo((gaseous.flow!.share + liquid.flow!.share) / 2)
  })
  it('conserva el valor residual, retira HHI y evita convertir ausencias en ceros', () => {
    const account = tradeAccount(
      {
        2023: [
          ['S19', 'ESP', 400],
          ['DZA', 'ESP', 100],
          ['ESP', 'USA', 15],
        ],
      },
      base,
    )
    expect(account.flow!.share).toBe(0.2)
    expect(account.hhi).toBeNull()
    expect(account.top3).toBeNull()
    expect(account.reverse).toBeNull()
    expect(stress(account, { ...base, additional: ['FRA'] }).gap).toBeNull()
    const absent = tradeAccount({}, base)
    expect(absent.total).toBeNull()
    expect(absent.flow).toBeUndefined()
    expect(absent.hhi).toBeNull()
  })
  it('consolida la UE sin operaciones internas ni duplicados, también a la inversa', () => {
    expect(read<{ members: string[] }>('gas').members).toEqual(eu27)
    const table: TradeTable = {
      2023: [
        ['DZA', 'ESP', 3],
        ['DZA', 'PRT', 6],
        ['ESP', 'PRT', 120],
        ['DZA', 'CHN', 5],
        ['USA', 'FRA', 1],
      ],
    }
    const r = { ...base, market: 'EU27' }
    const a = tradeAccount(table, r),
      b = tradeAccount(table, { ...r, ...flipped(r) })
    expect([a.total, a.counterpart, a.flow!.amount]).toEqual([10, 14, 9])
    expect(a.hhi).toBeCloseTo(8200, 6)
    expect([b.flow!.amount, b.flow!.share, b.flow!.otherShare]).toEqual([9, 9 / 14, 9 / 10])
    expect(a.rows.map((v) => v.country)).toEqual(['DZA', 'USA'])
    expect(relationsSchema.safeParse({ ...r, additional: ['ESP'] }).success).toBe(false)
    expect(relationsSchema.safeParse({ ...r, ...switchParty(r, 'peer', 'ESP') }).success).toBe(true)
  })
  it('usa importaciones físicas independientes para cada socio e impide sumas incompletas', () => {
    const r = { ...base, tab: 'exposure' as const, additional: ['USA'] }
    const s = gasScenario(r, read('gas'))!
    expect(s.base).toBe(17710110)
    expect(s.total).toBe(35261253)
    expect(s.gap).toBeCloseTo(7084044)
    expect(s.lost).toBeCloseTo(0.200901653)
    const absent = gasScenario({ ...r, additional: ['DNK'] }, read('gas'))!
    expect(absent.missing).toEqual(['DNK'])
    expect(absent.base).toBeNull()
    expect(absent.gap).toBeNull()
    expect(gasScenario({ ...r, side: 'exports' }, read('gas'))).toBeNull()
    expect(gasScenario({ ...r, product: '271111' }, read('monthly'))?.base).toBeGreaterThan(0)
  })
  it('somete varios socios al mismo corte y aplica la recuperación solo a la interrupción', () => {
    const a = tradeAccount(gas, base)
    const q = stress(a, { ...base, additional: ['USA'] })
    expect(q.lost).toBeCloseTo((a.rows[0].share + a.rows[1].share) * 0.4, 10)
    expect(q.gap).toBeCloseTo(q.base! * 0.4, 4)
    expect(stress(a, { ...base, recovery: 100 }).gap).toBe(0)
    expect(stress(a, { ...base, cut: 0 }).lost).toBe(0)
    expect(stress(a, { ...base, cut: 100, recovery: 0 }).gap).toBe(a.flow!.amount)
    expect(relationsSchema.safeParse({ ...base, additional: ['USA', 'USA'] }).success).toBe(false)
  })
  it('trata HS92 y HS22 como archivos separados y no intercala la historia', () => {
    const t = read<TradeTable>('trade-H271111')
    const a = tradeSeries(t, { ...base, product: 'H271111' })
    expect(a).toHaveLength(30)
    expect(a[0].year).toEqual(1995)
    expect(a.at(-1)?.year).toEqual(2024)
    expect(nextProduct({ ...base, year: 1996 }, '271111').year).toBe(2022)
    expect(a.find((v) => v.year === 2023)?.total).not.toBe(tradeAccount(read('trade-271111'), base).total)
    const { areas, products } = read<Market>('market')
    const { countries } = read<{ countries: Registry }>('catalogue')
    expect(areas.filter((k) => countryName(countries, k) === 'Por revisar')).toEqual([])
    expect(Object.keys(products).filter((k) => /^\d{6}$/.test(k))).toHaveLength(100)
  })
  it('compara 100 partidas por separado con cambio en puntos porcentuales', () => {
    const cells = Object.entries(read<Market>('market').products)
      .filter(([key]) => /^\d{6}$/.test(key))
      .map(([key, [title, group]]) => productCell(read('trade-' + key), base, key, title, group))
    const rows = orderedProducts(cells, base)
    expect(rows[0].share!).toBeGreaterThanOrEqual(rows[1].share!)
    const v = rows.find((v) => v.key === '271121')!
    expect(v.change).toBeCloseTo(100 * (3146787717 / 3671754825 - 3501675407 / 5005012159))
    const exported = matrixRows(rows, base, revision)
    expect(exported).toHaveLength(101)
    expect(exported.every((r) => r.length === exported[0].length)).toBe(true)
    expect(
      orderedProducts(cells, { ...base, sectorGroup: 'Energía' }).every((c) => c.group === 'Energía'),
    ).toBe(true)
  })
})

describe('Calendarios y evidencia física', () => {
  it('distingue la cuota por volumen de la cuota por valor y no sustituye un mes ausente', () => {
    const p = physical(base, read('gas'))!
    expect(p.volume).toBe(10340177)
    expect(p.denominator).toBe(35261253)
    expect(p.quota).toBeCloseTo(29.32, 2)
    expect(100 * tradeAccount(gas, base).flow!.share).not.toBeCloseTo(p.quota!)
    const liquid = physical({ ...base, product: '271111' }, read('monthly'))!
    expect(liquid.quota).toBeCloseTo(8.05, 2)
    expect(physical({ ...base, product: '271111', market: 'EU27' }, read('monthly'))).toBeNull()
  })
  it('guarda el estado en el fragmento para una copia autónoma', () => {
    const view = {
      ...initial,
      mode: 'relations' as const,
      relations: { ...base, tab: 'energy' as const, gridMonth: 11 },
    }
    const result = encodeScene(view, revision, 'file:///home/atlas%20local/GeoMap.html')
    expect(new URL(result).search).toBe('')
    expect(new URL(result).hash.startsWith('#v=')).toBe(true)
    expect(decodeScene(result).scene).toEqual(view)
  })
  it('incluye un día corto y uno largo y respeta los intercambios en ambos sentidos', () => {
    const account = gridAccount(grid, base)
    expect(account).toMatchObject({
      forward: 12300914,
      backward: 2051040,
      net: 10249874,
      covered: 365,
      expected: 365,
      hours: 8760,
      partial: false,
    })
    const reverse = gridAccount(grid, { ...base, border: 'PTES' })
    expect(reverse.net).toBe(-account.net!)
    expect(reverse.backward).toBe(account.forward)
    for (const [gridMonth, gridDay, hours] of [
      [3, 26, 23],
      [10, 29, 25],
    ]) {
      const day = gridAccount(grid, { ...base, gridMonth, gridDay })
      expect(day.hours).toBe(hours)
      expect(day.forward).toBe(day.days[0].values![0] * hours)
    }
    expect(gridAccount(grid, { ...base, gridYear: 2024 }).expected).toBe(366)
    expect(relationsSchema.safeParse({ gridYear: 2023, gridMonth: 2, gridDay: 29 }).success).toBe(false)
  })
  it('no completa huecos ni usa la zona representativa como frontera nacional', () => {
    expect(Object.keys(grid.links)).toHaveLength(44)
    for (const code of Object.keys(grid.links)) {
      expect(code).not.toContain('GB')
      expect(zonePair(code).filter(Boolean)).toHaveLength(2)
    }
    expect(zones('LTSE')).toContain('SE4')
    expect(zones('MEIT')).toContain('Centro-Sur')
    expect(zones('SENO')).toContain('NO4–SE2')
    const gap = daily(grid, 'ESFR').find((d) => !d.values)!
    expect(
      gridAccount(grid, {
        ...base,
        border: 'ESFR',
        gridYear: gap.year,
        gridMonth: gap.month,
        gridDay: gap.day,
      }),
    ).toMatchObject({ covered: 0, expected: 1, partial: true, net: null })
    expect(gridAccount(grid, { ...base, border: 'ESFR', gridYear: 2025 }).covered).toBe(363)
  })
  it('filtra por descarga, nunca por salida, e identifica el emplazamiento de Sines', () => {
    expect(lng.legs).toHaveLength(8570)
    const arrivals = cargoAccount(lng, base)
    expect(arrivals.legs).toHaveLength(26)
    expect(arrivals.amount).toBe(2970475)
    expect(arrivals.periods.reduce((sum, v) => sum + (v.amount ?? 0), 0)).toEqual(arrivals.amount)
    expect(arrivals.periods[0].amount).toBeNull()
    const sines = lng.stations.findIndex((v) => v.name === 'Sines LNG Terminal')
    expect(lng.stations[sines].units).toEqual(['G100002050000'])
    const portugal = cargoAccount(lng, { ...base, origin: '', destination: 'PRT', landing: sines })
    expect(portugal.amount).toBe(8837208)
    expect(portugal.legs.every((v) => v[2].startsWith('2023-') && v[4] === sines)).toBe(true)
    const high = cargoAccount(lng, { ...base, confidence: 4 })
    expect(high.legs).toHaveLength(19)
    const split = lng.legs.find((v) => v[0].includes('export_'))!
    expect(relationsSchema.parse({ voyage: split[0] }).voyage).toBe(split[0])
  })
})

describe('Trazabilidad corporativa y persistencia', () => {
  it('reconstruye únicamente el trayecto elegido hacia Criteria Caixa', () => {
    const path = trace(owners, 'P2055', ['D42143', 'E890'])
    expect(path.valid).toBe(true)
    expect(path.current).toBe('E100002021876')
    expect(path.product).toBeCloseTo(12.74)
    expect(portfolio(owners, path.current).get('P2055')).toEqual(['D42143', 'E890'])
    expect(trace(owners, 'P2055', ['D42142', 'E2']).product).toBe(51)
    expect(trace(owners, 'P2055', ['D42142', 'E890']).valid).toBe(false)
    expect(stakeInfo(owners, 'P1624').total).toBeCloseTo(100.1)
    expect(read<Paths>('paths').P2055.length).toBeGreaterThan(0)
  })
  it('detecta ciclos y evita presentar cifras imputadas como participaciones verificadas', () => {
    const c: Capital = {
      assets: {},
      labels: {},
      entities: {},
      graph: {
        P: [['D1', 'A', 25, false, null, null]],
        A: [['E1', 'B', 50, true, null, null]],
        B: [['E2', 'A', 30, false, null, null]],
      },
    }
    expect(trace(c, 'P', ['D1', 'E1'])).toMatchObject({ valid: true, imputed: true, product: null })
    expect(trace(c, 'P', ['D1', 'E1', 'E2'])).toMatchObject({ valid: false, product: null })
    expect(portfolio(owners, 'E100001015587').size).toBe(0)
    expect(Object.keys(owners.labels)).toHaveLength(20868)
    expect(owners.graph.G100002050000[0]).toMatchObject({ 1: null, 2: 100, 4: 'REN Atlantico' })
  })
  it('comparte y restaura la ruta y los supuestos, manteniendo las vistas antiguas', () => {
    const r = {
      ...base,
      trail: ['D42143', 'E890'],
      additional: ['USA'],
      cut: 75,
      recovery: 10,
      year: 2024,
      matrix: true,
    }
    const scene = { ...initial, mode: 'relations' as const, relations: r }
    const url = encodeScene(scene, revision, 'https://atlas.example/')
    expect(decodeScene(url).scene).toEqual(scene)
    const archive1 = archive([
      {
        title: 'Dependencia',
        id: 'v',
        note: 'privada',
        caveat: '',
        date: '2026-12-26T19:00:00.000Z',
        scene,
        revision,
      },
    ])
    expect(archive1.entries[0].note).toBe('')
    expect(archive1.entries[0].scene.relations).toEqual(r)
    const old = { ...archive1.entries[0].scene, relations: undefined }
    expect(
      notebookSchema.parse({ ...archive1, entries: [{ ...archive1.entries[0], scene: old }] }).entries[0]
        .scene.relations,
    ).toEqual(base)
  })
})

describe('Voto en la Asamblea General y comercio', () => {
  const data = read<Assembly>('assembly')
  it('compara criterios con y sin abstenciones y conserva los votos no registrados aparte', () => {
    const all = agreement(data, 2023, 'ESP', 'DZA', true)!
    expect(all.counts).toEqual([40, 0, 24, 0, 24, 0])
    expect(all.ratio).toBe(40 / 88)
    expect(agreement(data, 2023, 'DZA', 'ESP', false)?.ratio).toBe(40 / 64)
    expect(agreement(data, 2023, 'PRT', 'ESP', true)?.ratio).toBe(83 / 88)
    expect(agreement(data, 2023, 'USA', 'CHN', true)?.compared).toBe(87)
    expect(agreement(data, 2023, 'USA', 'CHN', false)?.compared).toBe(65)
    expect(agreement(data, 2024, 'ESP', 'DZA', true)?.total).toBe(95)
    expect(agreement(data, 2022, 'ESP', 'DZA', true)?.unrecorded).toBe(1)
  })
  it('la matriz es simétrica en los extremos y solo incluye Estados con voto propio', () => {
    const a = data.countries.at(0)!,
      b = data.countries.at(-1)!
    for (const [x, y, index] of [
      [a, data.countries[1], 0],
      [data.countries.at(-2)!, b, 18527],
      [a, b, 191],
    ] as const) {
      const pair = agreement(data, 2023, x, y, true)!
      expect(pair.counts).toEqual(data.years[2023].pairs[index])
      expect(agreement(data, 2023, y, x, true)).toEqual(pair)
    }
    for (const code of ['EU27', 'S19', 'ESP', 'ZZZ'])
      expect(agreement(data, 2024, 'ESP', code, true)).toBeNull()
    expect(agreement(data, 2021, 'ESP', 'DZA', false)).toBeNull()
    expect(
      agreement(
        { countries: ['A', 'B'], years: { '2023': { total: 1, pairs: [[0, 0, 0, 0, 0, 1]] } } },
        2023,
        'A',
        'B',
        true,
      )?.ratio,
    ).toBeNull()
  })
  it('exporta el criterio, preserva ausencias y respeta las ediciones previas', () => {
    const r = { ...base, tab: 'exposure' as const }
    expect(diplomaticRow(data, r, 'DZA').length).toBe(diplomaticFields.length)
    expect(diplomaticRow(data, r, 'DZA').slice(0, 10)).toEqual(['sí', 88, 40, 0, 24, 0, 24, 0, 40, 88])
    expect(diplomaticRow(data, r, 'EU27').every((v) => v == null)).toBe(true)
    expect(assemblyAvailable(r, { files: {}, schema: 1, revision: firstRelationsEdition })).toBe(false)
    const target = {
      ...initial,
      mode: 'relations' as const,
      relations: { ...r, logTrade: true, abstentions: false },
    }
    expect(decodeScene(encodeScene(target, revision, 'https://geomap.invalid')).scene).toEqual(target)
  })
  it('separa cuotas de órdenes distintos manteniendo la posición relativa y los límites', () => {
    for (const log of [true, false]) {
      const axis = tradeAxis([1e-8, 1e-4, 0.37, 0.998], log)
      expect(axis.position(1e-8)).toBeGreaterThanOrEqual(0)
      expect(axis.position(1e-8)).toBeLessThan(axis.position(1e-4))
      expect(axis.position(0.998)).toBeLessThanOrEqual(1)
      expect(axis.ticks[0].x).toBe(0)
      expect(axis.ticks.at(-1)?.x).toBe(1)
      expect(axis.ticks.length).toBeLessThanOrEqual(5)
      axis.ticks.forEach((t) => expect(axis.position(t.value)).toBeCloseTo(t.x, 7))
    }
  })
})

describe('Inyección de gas con observaciones parciales', () => {
  const { points } = read<Entries>('entries')
  const almeria = points['ITP-00048']
  it('reconcilia puntos, geometrías y activos sin inferir un propietario en la fecha del flujo', () => {
    const paths = read<Paths>('paths')
    expect(Object.keys(points).sort()).toEqual(Object.keys(meterNames).sort())
    for (const [id, p] of Object.entries(points)) {
      expect(p.name).toEqual(meterNames[id])
      const site = owners.assets[p.asset]
      expect(site.kind).toBe(id.startsWith('ITP') ? 'gas' : 'lng')
      expect(site.countries).toContain(p.country)
      expect(site.coord ?? paths[p.asset]?.at(-1)?.at(-1)).toHaveLength(2)
      expect(p.months).toHaveLength(87)
    }
  })
  it('suma kWh por mes y distingue el cero observado, la laguna y el año bisiesto', () => {
    const flow = entryAccount(almeria, base)
    expect(flow).toMatchObject({ days: 365, expected: 365, zeros: 1, kwh: 103020759346, partial: false })
    expect(flow.change).toBeCloseTo(flow.kwh! / entryTotal(almeria, 2021).kwh! - 1, 8)
    expect(entryTotal(almeria, 2020, 2)).toMatchObject({ expected: 29, days: 29 })
    expect(entryAccount(points['ITP-00082'], base)).toMatchObject({
      days: 354,
      expected: 365,
      zeros: 264,
      kwh: 68447261,
      partial: true,
      change: null,
    })
    expect(entryTotal(almeria, 2016, 5)).toMatchObject({
      expected: 31,
      days: 30,
      conflicts: 1,
      kwh: 6084051467,
    })
    expect(entryAccount(almeria, { ...base, meterYear: 2017 })).toMatchObject({
      partial: false,
      change: null,
    })
    expect(
      entryAccount({ ...almeria, months: almeria.months.map(() => [null, 0, 0, 0, null, null]) }, base),
    ).toMatchObject({ days: 0, kwh: null, change: null })
  })
  it('detiene las series en marzo de 2023, con distinto cierre para Sines, sin extrapolar', () => {
    const partial = { ...base, meterYear: 2023 }
    const a = entryAccount(almeria, partial)
    expect(a).toMatchObject({
      days: 86,
      expected: 365,
      last: '2023-03-27',
      kwh: 21811914362,
      partial: true,
      change: null,
    })
    expect(a.rows).toHaveLength(3)
    expect(entryAccount(almeria, { ...partial, meterMonth: 1 }).change).not.toBeNull()
    expect(entryAccount(points['LNG-00026'], { ...partial, meterMonth: 3 })).toMatchObject({
      days: 29,
      expected: 31,
      last: '2023-03-29',
      change: null,
    })
    expect(entryAccount(almeria, { ...base, meterMonth: 4 }).years).toHaveLength(7)
    for (const bad of [
      { meter: 'other' },
      { meter: 'toString' },
      { meterYear: 2015 },
      { meterYear: 2024 },
      { meterYear: 2023, meterMonth: 4 },
    ]) {
      expect(relationsSchema.safeParse(bad).success).toBe(false)
    }
  })
})
