import { describe, expect, it, vi } from 'vitest'
import type { Manifest } from '../lib/model'
import { readTable } from '../lib/data'
import { readIndex, loadView } from './reader'
import { gridIndex } from './spatial'
import type { Box, DeskData, Indicator, Timeline } from './model'
import {
  annualChange,
  axisLabel,
  latestChange,
  reason,
  readout,
  chart,
  clean,
  decimal,
  demographic,
  details,
  level,
  median,
  observations,
  point,
  ranked,
  resolve,
  shared,
  stamp,
} from './analysis'
import { observatorySchema, startWatch } from './config'
import { coordinates, niceAxis, scaleColors, timeTicks } from './geometry'
import { csv, csvRows } from './download'
import { citation, evidence } from './evidence'
import { adapt, catalogRows, localStatus } from './routes'
import { paired, correlation } from './joint'

const timeline: Timeline = {
  periods: ['2019', '2020', '2021', '2022', '2023'],
  values: {
    ESP: [98, 100, null, 109, 112],
    FRA: [80, 81, 85, 90, null],
    DEU: [null, 0, 85, 90, 120],
    GBR: [1, 1, 1, null, 21],
  },
  flags: { ESP: { '2023': 'p' }, DEU: { '2022': 'b' } },
}
const m: Indicator = {
  id: 'production',
  title: 'Producción',
  topic: 'energy',
  unit: 'TWh',
  digits: 1,
  freq: 'A',
  source: 'test',
  code: 'TEST',
  note: 'Ejemplo de prueba',
  first: '2019',
  last: '2023',
  count: 16,
  ranges: { world: [4, '2019', '2023'] },
  change: 'relative',
}
const d: DeskData = {
  now: {},
  towns: {},
  catalog: {
    version: '6.0',
    vintage: '2026-01-01',
    parent: '000000000000',
    topics: {
      accounts: 'Cuentas',
      work: 'Trabajo',
      tax: 'Fiscalidad',
      public: 'Administraciones',
      people: 'Población',
      banks: 'Banca',
      external: 'Exterior',
      climate: 'Clima',
      prices: 'Precios',
      homes: 'Vivienda',
      energy: 'Energía',
      living: 'Bienestar',
    },
    flags: { p: 'Provisional', b: 'Ruptura' },
    areas: { ESP: 'España', FRA: 'Francia', GBR: 'Reino Unido', DEU: 'Alemania' },
    eu: ['ESP', 'FRA', 'DEU'],
    aggregates: {},
    zones: {},
    pins: {},
    sources: {},
    indicators: [m],
    pyramids: {
      world: { source: 'demo', bins: 17, code: 'd', countries: 1, note: '' },
      spain: { source: 'test', bins: 21, code: 't', countries: 1, note: '' },
    },
    totals: {
      observations: 16,
      countries: 4,
      towns: 0,
      levels: { province: 0, town: 0, county: 0, region: 0 },
    },
  },
}
const watch = { ...startWatch, peers: ['FRA', 'DEU'], at: 'common' }

describe('Observatorio nacional', () => {
  it('valida consultas y limita las referencias', () => {
    expect(startWatch.area).toBe('ESP')
    for (const input of [
      { id: '../../file' },
      { area: 'M123' },
      { at: '2027-13' },
      { at: '2025-Q5' },
      { peers: Array(5).fill('FRA') },
      { span: '100' },
    ]) {
      expect(observatorySchema.safeParse(input).success).toBe(false)
    }
    for (const a of ['M08019', 'C13', 'P08', 'A09', 'ESP'])
      expect(observatorySchema.parse({ area: a }).area).toBe(a)
    expect(level('ESP')).toBe('world')
    expect(level('EU27')).toBe('aggregate')
    expect(level('M08019')).toBe('town')
  })
  it('usa periodos comunes reales, incluyendo los ceros', () => {
    expect(shared(timeline, ['ESP', 'FRA', 'DEU'])).toEqual(['2020', '2022'])
    expect(resolve(timeline, watch)).toBe('2022')
    expect(resolve(timeline, { ...watch, at: 'last' })).toBe('2023')
    expect(resolve(timeline, { ...watch, at: '2011' })).toBe('')
    expect(
      resolve(
        { ...timeline, values: { ...timeline.values, FRA: [null, null, null, null, null] } },
        watch,
      ),
    ).toBe('')
    expect(
      chart(
        { ...timeline, values: { ...timeline.values, FRA: [null, null, null, null, null] } },
        m,
        watch,
      ).periods,
    ).toEqual([])
    expect(point(timeline, m, 'ESP', 3).delta).toBeNull()
    expect(point(timeline, m, 'ESP', 4).flags).toBe('p')
    expect(details(d.catalog, 'bp')).toBe('Ruptura · Provisional')
    expect(point(timeline, m, 'DEU', 3).delta).toBeNull()
    expect(point(timeline, m, 'NUL', 3).value).toBeNull()
  })
  it('distingue puntos, niveles y variaciones relativas', () => {
    expect(annualChange(41, 0, 'relative')).toBeNull()
    expect(annualChange(41, -10, 'relative')).toBeNull()
    expect(annualChange(41, 10, 'pp')).toBe(31)
    expect(annualChange(-11, -17, 'absolute')).toBe(6)
    expect(annualChange(null, 0, 'absolute')).toBeNull()
    expect(annualChange(0, 20, 'relative')).toBe(-100)
    expect(annualChange(0, 0, 'pp')).toBe(0)
    expect(chart(timeline, m, watch).lines[0].values).toEqual([98, 100, null, 109])
    expect(chart(timeline, m, { ...watch, transform: 'index' }).lines[0].values).toEqual([
      null,
      null,
      null,
      100,
    ])
    expect(chart(timeline, m, { ...watch, transform: 'change' }).lines[0].values).toEqual([
      null,
      (100 * 2) / 98,
      null,
      null,
    ])
  })
  it('respeta el trimestre y mes del año anterior incluso si hay huecos', () => {
    const sample = {
      periods: ['2024-Q1', '2024-Q2', '2024-Q3', '2024-Q4', '2025-Q1'],
      values: { ESP: [1, 2, null, 5, 8] },
    }
    expect(point(sample, { ...m, freq: 'Q', change: 'pp' }, 'ESP', 4).delta).toBe(7)
    expect(
      point(sample, { ...m, freq: 'Q', change: 'pp', breaks: ['2024-Q3'] }, 'ESP', 4).delta,
    ).toBeNull()
    const months = Array.from({ length: 13 }, (_, i) =>
      i === 12 ? '2025-01' : '2024-' + String(i + 1).padStart(2, '0'),
    )
    const month = { periods: months, values: { ESP: [25, ...Array<number>(11).fill(10), 30] } }
    expect(point(month, { ...m, freq: 'M' }, 'ESP', 12).delta).toBe(20)
    expect(stamp('2025-03')).toBe('mar 2025')
    expect(stamp('2026-Q2')).toBe('2T 2026')
  })
  it('usa la misma ventana móvil para el gráfico y el cruce al cerrar en mitad del año', () => {
    for (const [freq, scale] of [
      ['A', 1],
      ['Q', 4],
      ['M', 12],
    ] as const) {
      const ps = Array.from(
        { length: 8 * scale + 1 },
        (_, i) =>
          String(2017 + Math.floor(i / scale)) +
          (freq === 'A'
            ? ''
            : freq === 'Q'
              ? '-Q' + ((i % 4) + 1)
              : '-' + String((i % 12) + 1).padStart(2, '0')),
      )
      const data = { periods: ps, values: { ESP: ps.map((_, i) => 100 + i) } }
      const q = { ...watch, peers: [], span: '5' as const, at: 'last' }
      const figure = chart(data, { ...m, freq }, q)
      const cross = paired(d, q, data, data)
      expect(figure.periods).toEqual(ps.slice(-5 * scale))
      expect(cross.points.map((p) => p.period)).toEqual(figure.periods)
      expect(chart(data, { ...m, freq }, { ...q, transform: 'change' }).lines[0].values[0]).not.toBeNull()
    }
  })
  it('respeta rupturas intermedias, periodos irregulares y unidades ya escaladas', () => {
    const split: Timeline = {
      periods: ['2020', '2021', '2022', '2023'],
      values: { ESP: [30, 45, 20, 25], DEU: [60, 30, 40, 50] },
      flags: { DEU: { '2022': 'b' } },
    }
    const result = chart(split, m, { ...watch, peers: ['DEU'], transform: 'index' })
    expect(result.base).toBe('2022')
    expect(result.lines[0].values).toEqual([null, null, 100, 125])
    expect(point(split, m, 'DEU', 2).broken).toBe(true)
    expect(point(split, m, 'DEU', 3).delta).toBe(25)
    expect(point(split, m, 'DEU', 3).previousFlags).toBe('b')
    const sparse = { periods: ['2020', '2022'], values: { ESP: [30, 90] } }
    expect(point(sparse, m, 'ESP', 1).delta).toBeNull()
    expect(reason(point(sparse, m, 'ESP', 1), m)).toContain('hace un año')
    expect(latestChange({ ...m, breaks: ['2022'] }, ['2022', 11, 10])).toBeNull()
    expect(readout(1600000, { ...m, unit: 'M€', digits: 0 })).toBe('1.600.000')
    expect(axisLabel(1600000, 200000, 'M€')).toBe('1.600.000')
    expect(axisLabel(1600000, 200000, 'personas')).toBe('1,6 M')
    expect(axisLabel(0.0000025, 0.0000005, 'kg')).toBe('0,0000025')
    expect(readout(1600000, { ...m, unit: 'personas', digits: 0 })).toBe('1,60 M')
  })
  it('da el mismo puesto a valores iguales y excluye las ausencias', () => {
    const rows = observations(timeline, m, Object.keys(timeline.values), '2022')
    const table = ranked(d, rows, 'value', 'high')
    expect(table.count).toBe(3)
    expect(table.median).toBe(90)
    expect(table.positions.get('DEU')).toBe(2)
    expect(table.positions.get('FRA')).toBe(2)
    expect(table.positions.has('GBR')).toBe(false)
    expect(table.display[3].area).toBe('GBR')
    expect(median([3, 5, 4, 6])).toBe(4.5)
    expect(median([])).toBeNull()
    expect(ranked(d, rows, 'value', 'low').display.at(-1)?.area).toBe('GBR')
  })
  it('mantiene los extremos de edad y los grupos de dependencia', () => {
    for (const n of [17, 21]) {
      const demo = demographic([Array(n).fill(2), Array(n).fill(3)])
      expect(demo.total).toBe(n * 5)
      expect(demo.seniors).toBe((n - 13) * 5)
      expect(demo.young).toBe(15)
      expect(demo.bars.at(-1)?.label).toBe((n - 1) * 5 + '+')
      expect(demo.working).toBe(50)
      expect(demo.male + demo.female).toBe(demo.total)
    }
  })
  it('exporta números y evita ejecutar fórmulas de texto', () => {
    const out = csv([['=HYPERLINK("a")', -1.6, null, ' Ávila', ' +A1', '@cmd']])
    expect(out).toContain("'=HYPERLINK")
    expect(out).toContain(';-1,6;;')
    expect(out).toContain("' +A1")
    expect(out).toContain("'@cmd")
    expect(clean('Ávila')).toBe('avila')
    expect(decimal(0, 0)).toBe('0')
  })
})

describe('Geometría estadística', () => {
  it('el índice espacial incluye todos los contornos en las aristas y esquinas', () => {
    const records = Array.from({ length: 400 }, (_, i) => {
      const x = (i % 20) - 10,
        y = Math.floor(i / 20) - 10
      return { id: i, box: [x, y, x + 1, y + 1] as Box }
    })
    const candidates = gridIndex(records)
    for (let i = -22; i < 22; i++)
      for (let j = -22; j < 22; j++) {
        const x = i / 2,
          y = j / 2
        const hit = (record: { box: Box }) => {
          const [left, top, right, bottom] = record.box
          return x >= left && x <= right && y >= top && y <= bottom
        }
        expect(candidates(x, y).filter(hit)).toEqual(records.filter(hit))
      }
    expect(gridIndex([])(0, 0)).toEqual([])
  })

  it('traza segmentos independientes y conserva puntos aislados', () => {
    const geom = coordinates(
      [1, null, 4, 5, 6, null],
      (i) => i,
      (n) => n * 2,
      (i) => i === 3,
    )
    expect(geom.path.match(/M/g)).toHaveLength(3)
    expect(geom.isolated).toEqual([0, 2])
    expect(niceAxis([null, null])).toBeNull()
    expect(timeTicks(1)).toEqual([0])
    expect(timeTicks(0)).toEqual([])
  })
  it('incluye los extremos a todas las escalas sin perder ceros ni producir colores vacíos', () => {
    for (const values of [
      [0],
      [1, 1],
      [-1, -10],
      [0, 0, 0, 0, 0, 1],
      [9, 9, 10],
      [2e-6, 5e-6],
      [-20, 0, 1],
      [1e13, 1.8e13],
    ]) {
      const axis = niceAxis(values)!
      expect(axis.low).toBeLessThanOrEqual(Math.min(...values))
      expect(axis.high).toBeGreaterThanOrEqual(Math.max(...values))
      const scale = scaleColors(values)
      expect(scale.swatches.length).toBe(scale.stops.length + 1)
      for (const v of values) expect(scale.swatches).toContain(scale.color(v))
    }
  })
})

describe('Cruces de indicadores', () => {
  const cost: Timeline = {
    periods: ['2021', '2022', '2023', '2024'],
    values: { ESP: [1, 0, 3, 7], DEU: [2, 4, null, 6], FRA: [null, 7, 9, 10], GBR: [4, null, 4, 0] },
    flags: { ESP: { '2022': 'e' } },
  }
  it('un cruce temporal conserva ceros y descarta exactamente los periodos sin pareja', () => {
    const result = paired(d, watch, timeline, cost)
    expect(result.period).toBe('2023')
    expect(result.total).toBe(3)
    expect(result.points).toHaveLength(2)
    expect(result.points[0]).toMatchObject({ area: 'ESP', period: '2022', x: 109, y: 0, yf: 'e' })
    expect(result.points[1]).toMatchObject({ area: 'ESP', period: '2023', x: 112, y: 3, xf: 'p' })
    expect(result.dropped).toEqual({ noX: 1, noY: 0, both: 0 })
    expect(result.rho).toBeNull()
  })
  it('permite comparar el corte más completo y el más reciente', () => {
    const q = { ...watch, sample: 'places' as const }
    const latest = paired(d, q, timeline, cost)
    expect(latest.period).toBe('2023')
    expect(latest.points.map((p) => p.area).sort()).toEqual(['ESP', 'GBR'])
    expect(latest.dropped).toEqual({ noX: 1, noY: 1, both: 0 })
    const widest = paired(d, { ...q, crossAt: 'widest' }, timeline, cost)
    expect(widest.period).toBe('2022')
    expect(widest.points).toHaveLength(3)
    expect(widest.total).toBe(4)
    expect(widest.midX).toBe(90)
    expect(widest.midY).toBe(4)
    expect(widest.dropped.both).toBe(1)
    expect(paired(d, { ...q, eu: true, crossAt: '2022' }, timeline, cost).total).toBe(3)
    expect(paired(d, { ...q, crossAt: '2019' }, timeline, cost).points).toEqual([])
  })
  it('evita inventar una asociación si una variable es constante', () => {
    const ps = [0, 1, 2, 3].map((x) => ({
      area: 'ESP',
      period: String(2020 + x),
      x,
      y: 1,
      xf: '',
      yf: '',
    }))
    expect(correlation(ps)).toBeNull()
    expect(correlation(ps.map((p) => ({ ...p, y: 7 - 3 * p.x })))).toBeCloseTo(-1, 12)
    expect(correlation(ps.map((p) => ({ ...p, y: 1e12 + p.x * 0.25 })))).toBeCloseTo(1, 12)
  })
})

describe('Citas reproducibles', () => {
  const provider = {
    provider: 'Oficina',
    title: 'Muestra de prueba',
    edition: 'Ensayo 1',
    credit: 'QA',
    url: 'https://example.com',
    inputs: ['qa.csv'],
  }
  const data: DeskData = {
    ...d,
    now: { ESP: { production: ['2023', 112, 109, 'p'] }, FRA: { production: ['2022', 90, 85] } },
    catalog: {
      ...d.catalog,
      sources: { test: provider },
      pins: { 'qa.csv': { sha256: 'f'.repeat(64), bytes: 500, url: provider.url } },
    },
  }
  const view = { d: data, m, q: { ...watch, id: m.id }, timeline }

  it('compara la fecha local solo con la de la misma serie y nivel geográfico', () => {
    expect(localStatus(data, m, 'FRA')).toMatchObject({ period: '2022', through: '2023', behind: true })
    expect(localStatus(data, m, 'ESP')).toMatchObject({
      period: '2023',
      through: '2023',
      behind: false,
      flags: 'p',
    })
    expect(localStatus(data, m, 'DEU')).toBeNull()
    expect(catalogRows(data, { ...watch, review: 'lag', area: 'FRA' })).toEqual([m])
    expect(catalogRows(data, { ...watch, review: 'flag', area: 'ESP' })).toEqual([m])
    expect(catalogRows(data, { ...watch, review: 'lag', area: 'ESP' })).toEqual([])
    expect(catalogRows(data, { ...watch, frequency: 'M' })).toEqual([])
    expect(catalogRows(data, { ...watch, global: true, area: 'DEU', review: 'all' })).toEqual([m])
    expect(catalogRows(data, { ...watch, global: true, area: 'DEU', review: 'current' })).toEqual([])
  })

  it('cita el periodo de la comparación, la fuente y el estado del dato', () => {
    const result = citation(view, 'abcd12345678')
    expect(result).toContain('2022')
    expect(result).toContain('Oficina')
    expect(result).toContain('Ruptura')
    expect(result).toContain('abcd12345678')
    expect(result).toContain('https://example.com')
    expect(result).not.toMatch(/NaN|undefined|Infinity|null/u)
    expect(citation({ ...view, q: { ...view.q, at: 'last' } }, 'abcd12345678')).toContain('Provisional')
    expect(citation({ ...view, q: { ...view.q, transform: 'index' } }, 'abcd12345678')).toContain(
      'Base 100 en 2022',
    )
  })

  it('conserva los motivos y estados en las columnas exportables', () => {
    const array = csvRows(view, '123456abcdef', observations(timeline, m, ['ESP', 'DEU'], '2022'))
    const [head, , germany] = array
    expect(array.every((r) => r.length === head.length)).toBe(true)
    expect(germany[head.indexOf('Cambio anual')]).toBeNull()
    expect(germany[head.indexOf('Motivo sin cambio')]).toContain('Ruptura')
    expect(germany[head.indexOf('Archivos SHA-256')]).toContain('f'.repeat(64))
    expect(germany.at(-1)).toBe('123456abcdef')
  })

  it('separa la cobertura de la clasificación de las referencias de la serie', () => {
    const q = { ...view.q, section: 'territory' as const }
    expect(evidence({ ...view, q }).facts.join(' ')).toContain('3 de 4')
    expect(evidence({ ...view, q: { ...q, eu: true } }).facts.join(' ')).toContain('3 de 3')
    expect(evidence({ ...view, q: { ...q, eu: true, surface: 'change' } }).facts.join(' ')).toContain(
      '1 de 3',
    )
    const next = adapt(data, q, 'FRA')
    expect(next.peers).toEqual([])
    expect(next.area).toBe('FRA')
  })
})

vi.mock('../lib/data', () => ({ readTable: vi.fn() }))

describe('Lectura del Observatorio', () => {
  const makeManifest = () =>
    ({ schema: 1, revision: '000000000001', files: { 'ob-catalog': 'x' } }) as Manifest
  function mockTables() {
    const tables: Record<string, unknown> = {
      'ob-catalog': {
        ...d.catalog,
        zones: { P08: ['Barcelona', 'A09'], A09: ['Cataluña', 'ESP'] },
        aggregates: { WLD: 'Mundo' },
      },
      'ob-latest-country': {
        ESP: { production: ['2023', 112, 109, 'p'] },
        FRA: { production: ['2022', 90, 85] },
        DEU: { production: ['2023', 120, 90] },
      },
      'ob-towns': { M08019: ['Barcelona', 'P08', 'C13'] },
      'ob-latest-town': { M08019: { habitantes: ['2024', 1000, null] } },
      'ob-s-production': {
        ...timeline,
        values: { ...timeline.values, WLD: [1, 2, 3, 4, 5], P08: [1, 2, 3, 4, 5] },
      },
    }
    const reader = vi.mocked(readTable)
    reader.mockReset()
    reader.mockImplementation(async (_manifest, key) => {
      if (!(key in tables)) throw Error(key)
      return tables[key]
    })
    return reader
  }
  it('solo solicita los datos municipales cuando hacen falta y comparte la lectura', async () => {
    const read = mockTables()
    const manifest = makeManifest()
    const opened = await Promise.all([readIndex(manifest), readIndex(manifest)])
    expect(opened[0]).toBe(opened[1])
    expect(read).toHaveBeenCalledTimes(3)
    expect(opened[0].now.M08019).toBeUndefined()
    const full = await readIndex(manifest, true)
    expect(full.now.M08019.habitantes[1]).toBe(1000)
    expect(opened[0].now.M08019).toBeUndefined()
    expect(await readIndex(manifest, true)).toBe(full)
    expect(await readIndex(makeManifest(), true)).not.toBe(full)
  })
  it('permite reintentar después de una descarga rechazada', async () => {
    const reader = mockTables()
    reader.mockRejectedValueOnce(new Error('interrupción'))
    const manifest = makeManifest()
    await expect(readIndex(manifest)).rejects.toThrow('interrupción')
    const data = await readIndex(manifest)
    expect(data.catalog.areas.ESP).toBe('España')
  })
  it('conserva agregados oficiales, elimina duplicados y evita mezclar niveles', async () => {
    mockTables()
    const manifest = makeManifest()
    const input = { ...watch, id: m.id, peers: ['P08', 'FRA', 'WLD', 'FRA'] }
    const result = await loadView(manifest, input)
    expect(result.q.peers).toEqual(['FRA', 'WLD'])
    expect(input.peers).toEqual(['P08', 'FRA', 'WLD', 'FRA'])
    expect(result.fallback).toContain('referencias')
    expect(resolve(result.timeline, result.q)).toBe('2022')
    const cleanView = await loadView(manifest, { ...input, peers: ['ESP'] })
    expect(cleanView.q.at).toBe('last')
    expect(cleanView.q.peers).toEqual([])
  })
  it('un enlace antiguo nunca mezcla transformaciones de series diferentes', async () => {
    mockTables()
    const manifest = makeManifest()
    const result = await loadView(manifest, { ...watch, id: 'previous', transform: 'index', at: '1991' })
    expect(result.q.id).toBe(m.id)
    expect(result.q.transform).toBe('level')
    expect(result.q.at).toBe('last')
    expect(result.fallback).toContain('no cubre')
    await expect(loadView(manifest, { ...watch, area: 'QQQ' })).rejects.toThrow('territorio')
    await expect(
      loadView({ schema: 1, revision: '000000000000', files: {} } as Manifest, watch),
    ).rejects.toThrow('6.0')
  })
})
