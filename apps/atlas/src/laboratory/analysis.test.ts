import { describe, it, expect } from 'vitest'
import type { DeskData, Indicator, Timeline } from '../observatory/model'
import { labSchema, openStudy, startLab } from './config'
import { studies, studyById } from './studies'
import { experiments, simulate } from './simulation'
import { analyze, coverage, compare, marker, selectYear } from './analysis'
import { reconcile } from './power'
import { labEvidence, labRows, scenario } from './evidence'

const names = {
  ESP: 'España',
  FRA: 'Francia',
  PRT: 'Portugal',
  ITA: 'Italia',
  DEU: 'Alemania',
  GBR: 'Reino Unido',
}
const others = Object.keys(names)
const metric: Indicator = {
  id: 'energy-dependence',
  title: 'Dependencia',
  topic: 'energy',
  unit: '%',
  freq: 'A',
  change: 'pp',
  digits: 1,
  count: 15,
  first: '2020',
  last: '2022',
  note: 'Prueba',
  source: 'test',
  code: 'X',
  ranges: { world: [6, '2020', '2022'] },
}
const data: Timeline = {
  periods: ['2020', '2021', '2022'],
  values: {
    ESP: [10, 0, 20],
    FRA: [30, 30, 30],
    ITA: [null, 50, 5],
    DEU: [null, 50, 70],
    PRT: [0, 20, null],
    GBR: [null, 20, 20],
    EU27: [40, 45, 46],
    WLD: [1100, 1100, 1100],
  },
  flags: { PRT: { '2021': 'e' } },
}
const entry = { metric, data }
const testSource = {
  provider: 'Productor',
  title: 'Muestra',
  edition: 'V1',
  url: 'https://example.com/',
  credit: 'Muestra',
  inputs: [],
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
    flags: { e: 'Estimación' },
    areas: names,
    eu: others.filter((a) => a !== 'GBR'),
    aggregates: {},
    zones: {},
    pins: {},
    sources: { test: testSource },
    indicators: [metric],
    pyramids: {
      world: { source: 'test', bins: 17, code: 'd', countries: 1, note: '' },
      spain: { source: 'test', bins: 21, code: 't', countries: 1, note: '' },
    },
    totals: {
      observations: 15,
      countries: 6,
      towns: 0,
      levels: { province: 0, town: 0, county: 0, region: 0 },
    },
  },
}
const supply = studyById('supply')
describe('Laboratorio · estudios', () => {
  it('mantiene preguntas, unidades y supuestos identificables', () => {
    expect(new Set(studies.map((s) => s.id)).size).toBe(16)
    expect(studies.filter((s) => s.shock)).toHaveLength(5)
    for (const s of studies) {
      expect(new Set(s.metrics).size).toBe(s.metrics.length)
      expect(labSchema.parse(openStudy(s.id)).study).toBe(s.id)
      if (s.shock) expect(s.metrics[0]).toBe(experiments[s.shock].base)
    }
    for (const q of [
      { study: 'other' },
      { period: '2020-05' },
      { focus: '../a' },
      { area: 'A09' },
      { offset: 101 },
      { change: -1 },
      { peer: 'EU27' },
    ]) {
      expect(labSchema.safeParse(q).success).toBe(false)
    }
  })
  it('selecciona la mejor coincidencia contando ceros y conserva los huecos al fijar un año', () => {
    const years = coverage([entry], 'ESP', 'PRT')
    expect(selectYear(years, 'best')).toBe('2021')
    expect(selectYear(years, 'last')).toBe('2022')
    expect(selectYear(years, '1999')).toBe('1999')
    expect(selectYear(coverage([entry], 'ESP', ''), 'best')).toBe('2022')
    expect(selectYear([], 'best')).toBe('')
    const file = analyze(d, supply, { ...startLab, period: '2022' }, [entry])
    expect(file.active.reference).toMatchObject({
      value: null,
      period: '2022',
    })
    expect(file.active.primary.value).toBe(20)
    expect(analyze(d, supply, { ...startLab, peer: 'ESP' }, [entry]).q.peer).toBe('')
    expect(() => analyze(d, supply, { ...startLab, area: 'QQQ' }, [entry])).toThrow()
  })
  it('calcula rangos, empates y cuantiles sin agregados ni ponderaciones', () => {
    const comparison = compare(entry, names, 'ESP', 'PRT', '2021', others)
    expect(comparison.values.map((v) => v.rank)).toEqual([1, 1, 3, 4, 4, 6])
    expect(comparison.distribution).toEqual({
      low: 0,
      q25: 20,
      median: 25,
      q75: 45,
      high: 50,
    })
    expect(marker(25, comparison.distribution)).toBe(50)
    expect(marker(null, comparison.distribution)).toBeNull()
    expect(marker(-2, comparison.distribution)).toBe(0)
    expect(compare(entry, names, 'ESP', '', '2020', others).distribution).toBeNull()
    expect(analyze(d, supply, { ...startLab, group: 'eu' }, [entry]).active.values).toHaveLength(5)
  })
  it('separa en la cita y en el CSV datos, marcas, supuestos y resultados', () => {
    const test = analyze(d, supply, { ...startLab, panel: 'test' }, [entry])
    const plain = analyze(d, supply, startLab, [entry])
    expect(scenario(plain)).toBeNull()
    expect(scenario(test)?.area?.residual).toBe(0)
    expect(scenario(test)?.peer?.residual).toBeCloseTo(3)
    const note = labEvidence(test)
    expect(note.facts.join(' ')).toContain('Hipótesis')
    expect(note.facts.join(' ')).toContain('Estimación')
    expect(note.references[0]).toContain(testSource.url)
    const rows = labRows(test, 'abc')
    expect(rows.slice(1).every((row) => row[2] === '2021' && row.length === rows[0].length)).toBe(true)
    expect(rows.filter((r) => typeof r[21] === 'number')).toHaveLength(2)
    expect(
      labRows(plain, 'abc')
        .slice(1)
        .every((row) => row[21] === null),
    ).toBe(true)
  })
})
describe('Laboratorio · hipótesis', () => {
  it('convierte puntos básicos y admite flujos brutos superiores al PIB', () => {
    expect(simulate('interest', 110, 200, 75)?.residual).toBeCloseTo(0.55)
    expect(simulate('sales', 150, 10, 20)?.residual).toBeCloseTo(12)
    expect(simulate('price', 20, 50, 0)?.residual).toBeCloseTo(10)
    expect(simulate('remit', 5, 50, 20)?.residual).toBeCloseTo(2)
    expect(simulate('supply', 80, 30, 50)?.residual).toBeCloseTo(12)
    for (const initial of [-8, 100.001, Infinity, NaN, null])
      expect(simulate('supply', initial, 10, 10)).toBeNull()
    expect(simulate('price', 90, 250, 10)).toBeNull()
    expect(simulate('sales', 90, 30, -1)).toBeNull()
  })
  it('conserva el importe expuesto en los extremos y al mover cada control', () => {
    for (const s of studies) {
      if (!s.shock) continue
      const { max, step } = experiments[s.shock].change
      for (let f = 0; f <= max; f += step) {
        let prior = Infinity
        for (let fraction = 0; fraction <= 100; fraction += 10) {
          const x = simulate(s.shock, 45.3, f, fraction)!
          expect(x.absorbed + x.residual).toBeCloseTo(x.initial, 9)
          expect(x.residual).toBeLessThanOrEqual(prior)
          expect(x.residual).toBeGreaterThanOrEqual(0)
          if (fraction === 100) expect(x.residual).toBe(0)
          prior = x.residual
        }
      }
    }
  })
})

describe('Balance eléctrico', () => {
  it('respeta el signo de las exportaciones netas y distingue huecos de diferencias', () => {
    expect(reconcile(100, -12, 88, [20, 30, 50])).toMatchObject({
      gap: 0,
      discrepancy: false,
      residual: 0,
    })
    expect(reconcile(20, 5, 25.01, [10, 5, 5]).discrepancy).toBe(false)
    expect(reconcile(20, 5, 25.1, [10, 5, null])).toMatchObject({
      discrepancy: true,
      residual: null,
    })
    expect(reconcile(null, 1, 1, [2, 3, 4]).gap).toBeNull()
    expect(reconcile(0, 0, 0, [0, 0, 0])).toMatchObject({
      gap: 0,
      residual: 0,
    })
  })
})
