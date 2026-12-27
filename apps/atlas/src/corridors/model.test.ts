import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { corridorEdition, pointLabels, exitPoints } from './config'
import { flowAccount, simulate, measure, balance, annualSeries, lengthOf } from './model'
import { dayState, daysByState, gasDate, calendarNote, datesText } from './model'
import type { Corridors } from './model'
import { inventory, coverageRows, focusPoint, detailSummary } from './inventory'
import { cumulative } from './chart'
import { attribution } from './drivers'
import { relationsSchema, startRelations } from '../relations/config'
import type { Relations } from '../relations/config'
import type { Entries } from '../relations/entries'
import { entryAccount } from '../relations/entries'
import { decodeScene, encodeScene, initial } from '../lib/scene'

function table<T>(key: string): T {
  const file = new URL(`../../public/editions/${corridorEdition}/${key}.bin`, import.meta.url)
  return JSON.parse(gunzipSync(readFileSync(file)).toString())
}
const data = table<Corridors>('corridors')
const r: Relations = { ...startRelations, tab: 'corridor' }
const italia = data.points['ITP-00093']
const scenario = (patch: Partial<Relations> = {}) => simulate(data, { ...r, simulation: true, ...patch })!

describe('Calendario de puntos de entrada y salida', () => {
  it('concuerda con los identificadores, direcciones y etiquetas del panel', () => {
    expect(Object.fromEntries(Object.entries(data.points).map(([k, p]) => [k, p.name]))).toEqual(
      pointLabels,
    )
    expect(
      Object.keys(data.points)
        .filter((k) => data.points[k as keyof typeof pointLabels].exit)
        .sort(),
    ).toEqual([...exitPoints].sort())
    expect(
      Object.values(data.points)
        .flatMap((p) => [...p.entry, ...(p.exit ?? [])])
        .reduce((s, row) => s + row[1], 0),
    ).toEqual(65287)
    expect(Object.values(data.storage).flat()).toHaveLength(350)
  })
  it('reconstruye Mazara con días explícitos y excluye las otras entradas incompletas', () => {
    const base = flowAccount(data, r)
    expect(base.ref).toMatchObject({ days: 365, calendar: 365, zeros: 0, complete: true })
    expect(base.ref.value).toBeCloseTo(243591.764, 4)
    expect(base.share).toBeCloseTo(0.4889951131, 9)
    expect(base.covered).toHaveLength(6)
    expect(base.peers).toHaveLength(8)
    expect(base.net).toBeNull()
    expect(base.station.neighbor).toBe('TUN')
    expect(base.station.asset).toBe('P6649')
  })
  it('distingue ausencias, días a cero y cierre anual parcial', () => {
    const a = flowAccount(data, { ...r, point: 'LNG-00082' })
    expect(a.ref).toMatchObject({ value: null, days: 0, mean: null, zeros: 0 })
    expect(a.share).toBeNull()
    const zero = measure(
      { ...italia, entry: [[0, 31, 31, 1, 31, 0, 2147483647, 2147483647, 1]] },
      { ...r, flowYear: 2021, flowMonth: 1 },
    )
    expect(zero).toMatchObject({ complete: true, value: 0, zeros: 31, mean: 0 })
    const incomplete = measure(italia, { ...r, flowYear: 2026 })
    expect(incomplete.calendar).toBe(365)
    expect(incomplete.complete).toBe(false)
    expect(incomplete.months.filter((m) => m.available)).toHaveLength(10)
    expect(scenario({ flowYear: 2026 })).toBeNull()
    expect(scenario({ point: 'LNG-00082' })).toBeNull()
  })
  it('conserva los huecos internos, los ceros y los dos extremos del máximo sin rellenar fechas', () => {
    const oct = flowAccount(data, { ...r, point: 'ITP-00048', flowYear: 2026, flowMonth: 10 })
    const day = oct.ref.months[0]
    expect(dayState(day, 1)).toBe('positive')
    expect(dayState(day, 24)).toBe('missing')
    expect(dayState(day, 28)).toBe('positive')
    expect(dayState(day, 31)).toBe('missing')
    expect(datesText(daysByState(day, 'missing'))).toBe('24–25, 29–31')
    expect(calendarNote(oct)).toContain('24–25, 29–31')
    expect(measure(italia, { ...r, flowMonth: 2 }).peakWindow).toBe('2023-02-04 a 2023-02-10')
    const end = annualSeries(italia, 'entry', 2026)
    expect(daysByState(end[10], 'outside')).toHaveLength(30)
    expect(daysByState(end[10], 'missing')).toHaveLength(0)
    expect(gasDate(37, 29)).toBe('2024-02-29')
  })
  it('reconcilia el calendario de cada mes y dirección con los 65.287 días de la muestra', () => {
    let observed = 0,
      zeros = 0,
      windows = 0,
      gaps = 0
    for (const point of Object.values(data.points)) {
      for (const side of ['entry', 'exit'] as const) {
        if (!point[side]) continue
        for (let y = 2021; y <= 2026; y++) {
          for (const m of annualSeries(point, side, y)) {
            if (!m.available) continue
            const missing = daysByState(m, 'missing')
            const zero = daysByState(m, 'zero')
            expect(missing.length + m.days).toBe(m.calendar)
            expect(zero.length).toBe(m.zeros)
            if (m.peakStart) {
              const d = m.peakStart
              expect(missing.some((v) => v >= d && v < d + 7)).toBe(false)
              windows++
            }
            if (m.first && m.last && m.days < m.last - m.first + 1) gaps++
            observed += m.calendar - missing.length
            zeros += zero.length
          }
        }
      }
    }
    expect({ observed, zeros, windows, gaps }).toEqual({
      observed: 65287,
      zeros: 9604,
      windows: 2151,
      gaps: 60,
    })
  })
  it('aplica calendario UTC, incluidos los bisiestos', () => {
    expect(annualSeries(italia, 'entry', 2024)[1].calendar).toBe(29)
    expect(lengthOf(25)).toBe(28)
    expect(measure(italia, { ...r, flowYear: 2024 }).calendar).toBe(366)
  })
  it('solo calcula el neto si las dos direcciones tienen días idénticos y completos', () => {
    const both = { ...r, point: 'ITP-00082' as const, flowYear: 2023 }
    const incoming = flowAccount(data, both)
    const outgoing = flowAccount(data, { ...both, direction: 'exit' })
    expect(incoming.net).not.toBeNull()
    expect(incoming.net).toBe(outgoing.net)
    expect(incoming.net).toBeCloseTo(incoming.ref.value! - outgoing.ref.value!, 6)
    expect(scenario({ ...both, direction: 'exit' })).toBeNull()
    expect(flowAccount(data, { ...both, flowYear: 2025 }).net).toBeNull()
    expect(flowAccount(data, { ...both, flowYear: 2026 }).net).toBeNull()
  })
  it('mantiene aislado el archivo de Almería y contrasta solo meses completos', () => {
    const old = table<Entries>('entries')
    const a = entryAccount(old.points['ITP-00048'], { ...r, meterYear: 2023 })
    expect(a.days).toBe(86)
    expect(a.change).toBeNull()
    expect(a.common?.months).toEqual(['enero', 'febrero'])
    expect(a.common?.days).toBe(59)
    expect(a.delta).toBeCloseTo(16089.605 / 18824.512 - 1, 6)
    const now = flowAccount(data, { ...r, point: 'ITP-00048' })
    expect(now.ref.days).toBe(365)
    expect(now.ref.value).toBeCloseTo(95900.112, 3)
  })
})
describe('Balance diario de un corte', () => {
  it('no suma máximos de meses distintos ni presupone acceso a toda la capacidad', () => {
    const { alt, result } = scenario()
    expect(alt.peak?.i).toBe(25)
    expect(alt.active).toHaveLength(5)
    expect(alt.margin).toBeCloseTo(179.0808774, 6)
    expect(alt.theoretical).toBeGreaterThan(alt.margin)
    expect(result.limit).toBeCloseTo(alt.margin * 0.35)
    expect(result.stock).toBeCloseTo(7968.3125, 4)
    expect(result.lost).toBeCloseTo(60063.72263, 4)
    expect(result.rerouted).toBeCloseTo(5453.01272, 4)
    expect(result.uncovered).toBeCloseTo(46642.39741, 4)
    expect(result.exhausted).toBe(13)
    expect(result.first).toBe(13)
    expect(scenario({ reroute: 60, ramp: 4, demand: 50 }).result.uncovered).toBeCloseTo(38086.22, 2)
  })
  it('mantiene la conservación del balance en todos los puntos y horizontes extremos', () => {
    let n = 0
    for (const point of Object.keys(data.points) as Relations['point'][]) {
      for (const flowYear of [2021, 2023, 2025, 2026]) {
        for (const flowMonth of [0, 2, 7]) {
          const sample = scenario({ point, flowYear, flowMonth })
          if (!sample) continue
          const { alt } = sample
          const mean = measure(data.points[point], { ...r, flowYear, flowMonth }).mean!
          for (const params of [
            { duration: 1, ramp: 0, loss: 0 },
            { duration: 180, ramp: 60, reroute: 100, stock: 100 },
            { duration: 5, stock: 0, reroute: 0, demand: 200 },
          ]) {
            const v = balance(mean, alt, { ...r, ...params })
            expect(v.lost).toBeCloseTo(v.saved + v.rerouted + v.withdrawn + v.uncovered, 6)
            expect(
              v.days.every(
                (d) =>
                  d.remaining >= 0 &&
                  d.uncovered >= 0 &&
                  d.rerouted <= v.limit + 1e-8 &&
                  d.withdrawn <= v.draw + 1e-8,
              ),
            ).toBe(true)
            expect(v.remaining + v.withdrawn).toBeCloseTo(v.stock, 6)
            expect(cumulative(v.days).at(-1)?.uncovered).toBeCloseTo(v.uncovered, 6)
            n++
          }
        }
      }
    }
    expect(n).toBeGreaterThan(500)
  })
  it('respeta rampas, topes, exclusiones y un país sin serie de reservas', () => {
    const v = scenario({ duration: 3, ramp: 3, firmLimit: 3, stock: 0 }).result
    expect(v.days.map((d) => d.rerouted)).toEqual([1, 2, 3])
    expect(scenario({ firmLimit: 0 }).result.rerouted).toBe(0)
    const restricted = scenario().alt.routes.map((t) => t.key)
    const closed = scenario({ restricted, stock: 0 })
    expect(closed.result.uncovered).toBe(closed.result.lost)
    const pt = scenario({ point: 'LNG-00026' })
    expect(pt.alt.store).toBeNull()
    expect(pt.result.withdrawn).toBe(0)
    expect(pt.result.uncovered).toBe(pt.result.lost)
  })
  it('no usa meses posteriores a la referencia ni confunde cero con falta de datos', () => {
    const { alt } = scenario({ flowYear: 2021, flowMonth: 1 })
    expect(alt.window).toEqual([0])
    expect(alt.margin).toBe(0)
    expect(scenario({ loss: 0 }).result.corrected).toBeNull()
    expect(scenario({ loss: 0 }).result.uncovered).toBe(0)
    expect(scenario({ demand: 1500 }).result.uncovered).toBe(0)
  })
  it('valida campos manipulados y conserva la selección al reconstruir una URL', () => {
    for (const proposal of [
      { duration: 0 },
      { loss: 120 },
      { stock: -1 },
      { demand: 1600 },
      { direction: 'exit' },
      { restricted: [r.point] },
      { flowYear: 2026, flowMonth: 11 },
      { firmLimit: -0.1 },
      { point: 'XXX' },
    ]) {
      expect(relationsSchema.safeParse({ ...r, ...proposal }).success).toBe(false)
    }
    const snap = {
      ...initial,
      mode: 'relations' as const,
      relations: relationsSchema.parse({
        ...r,
        simulation: true,
        duration: 151,
        restricted: ['ITP-00074'],
        firmLimit: 50,
      }),
    }
    expect(decodeScene(encodeScene(snap, corridorEdition, 'https://geo.test')).scene).toEqual(snap)
  })
})

describe('Consumo, regasificación y saldo semanal', () => {
  it('solo forma razones con consumos observados y positivos en todos los meses', () => {
    const result = scenario().result
    expect(result.consumption).toBeCloseTo((653139.7 / 365) * 90, 5)
    expect(result.fraction).toBeCloseTo(0.2896177249, 7)
    for (const point of ['ITP-00048', 'LNG-00026'] as const) {
      const account = flowAccount(data, { ...r, point, flowMonth: 8, flowYear: 2026 })
      expect(account.national.mean).toBeNull()
      expect(account.national.reason).toMatch(point === 'LNG-00026' ? /incluye/ : /cero/)
    }
    const zero = flowAccount(data, { ...r, point: 'ITP-00048', flowYear: 2026 })
    expect(zero.national.consumption[7]).toBe(0)
    expect(zero.national.value).toBeNull()
    expect(zero.national.bulletin).toBeNull()
  })
  it('usa una sola vez el disponible conjunto de TVB y conserva cada definición', () => {
    const params = { point: 'ITP-00048', flowYear: 2025, reroute: 100 } as const
    const base = scenario(params)
    const b = base.alt.national.bulletin!
    expect(b.almeria).toBe(107179)
    expect(b.tarifa).toBe(-10375)
    expect(b.total).toBe(709925)
    expect(b.available).toBe(490175)
    expect(base.result.limit).toBeCloseTo(77.7383, 4)
    const limited = scenario({ ...params, lngAccess: 5 })
    expect(limited.result.constraint?.allowed).toBeCloseTo((490175 / 365) * 0.05, 6)
    expect(limited.result.limit).toBeCloseTo(67.14726, 5)
    expect(limited.result.uncovered).toBeGreaterThan(base.result.uncovered)
    expect(scenario({ ...params, lngAccess: 5, firmLimit: 4 }).result.limit).toBe(4)
    expect(scenario({ ...params, lngAccess: 0 }).result.limit).toBeCloseTo(0, 6)
    expect(scenario({ ...params, flowYear: 2023, lngAccess: 0 }).result.constraint).toBeNull()
    expect(scenario({ lngAccess: 0 }).result.constraint).toBeNull()
    expect(scenario({ ...params, flowYear: 2026, flowMonth: 7 }).alt.national.bulletin?.pages).toBe('16')
  })
  it('la banda semanal suma el total diario y la semana incompleta conserva su duración', () => {
    for (const duration of [1, 2, 7, 9, 90, 180]) {
      const { weeks, result, sensitivity } = scenario({ duration, reroute: 27 })
      expect(weeks).toHaveLength(Math.ceil(duration / 7))
      expect(weeks.at(-1)?.through).toBe(duration)
      expect(weeks.reduce((acc, w) => acc + w.selected, 0)).toBeCloseTo(result.uncovered, 6)
      expect(weeks.reduce((acc, w) => acc + w.high, 0)).toBeCloseTo(sensitivity[0].result.uncovered, 6)
      expect(weeks.reduce((acc, w) => acc + w.low, 0)).toBeCloseTo(
        sensitivity.at(-1)!.result.uncovered,
        6,
      )
      expect(weeks.every((w) => w.low <= w.selected + 1e-8 && w.selected <= w.high + 1e-8)).toBe(true)
    }
  })
})

describe('Aportes al saldo de un mismo corte', () => {
  const left = { ...r, simulation: true }
  const right = { ...left, reroute: 60, ramp: 4, demand: 50 }
  function contrast(a: Relations, b: Relations) {
    return attribution(measure(data.points[a.point], a).mean!, a, b, scenario(a).alt, scenario(b).alt)
  }
  it('reparte las interacciones y reproduce las ocho combinaciones de Mazara', () => {
    const result = contrast(left, right)!
    expect(result.values).toHaveLength(8)
    expect(result.drivers.map((d) => d.key)).toEqual(['demand', 'reroute', 'ramp'])
    expect(result.drivers[0].amount).toBeCloseTo(-4500, 5)
    expect(result.drivers[1].amount).toBeCloseTo(-3928.58675, 5)
    expect(result.drivers[2].amount).toBeCloseTo(-127.59513, 5)
    expect(result.drivers[2].isolated).toBeCloseTo(-94.01746, 5)
    expect(result.drivers.reduce((s, d) => s + d.amount, 0)).toBeCloseTo(result.delta, 8)
    for (const [mask, value] of result.values.entries()) {
      expect(scenario(result.scenario(mask)).result.uncovered).toBeCloseTo(value, 8)
    }
    expect(result.scenario(0)).toEqual(left)
    expect(result.scenario(result.all)).toEqual(right)
  })
  it('recalcula simultaneidad y topes con las rutas elegidas en las 256 combinaciones', () => {
    const a: Relations = { ...left, point: 'ITP-00048', flowYear: 2025 }
    const b: Relations = {
      ...a,
      loss: 74,
      demand: 18,
      restricted: ['LNG-00013', 'ITP-00082'],
      reroute: 87,
      ramp: 14,
      firmLimit: 50,
      lngAccess: 2,
      stock: 1,
    }
    const f = contrast(a, b)!,
      back = contrast(b, a)!
    expect(f.values).toHaveLength(256)
    for (const [mask, value] of f.values.entries()) {
      expect(scenario(f.scenario(mask)).result.uncovered).toBeCloseTo(value, 8)
      expect(f.values[mask]).toBeCloseTo(back.values[f.all - mask], 8)
    }
    for (const item of f.drivers) {
      expect(item.amount).toBeCloseTo(-back.drivers.find((v) => v.key === item.key)!.amount, 8)
    }
    expect(f.drivers.reduce((s, d) => s + d.amount, 0)).toBeCloseTo(f.delta, 8)
    expect(contrast(b, { ...b, restricted: b.restricted.slice().reverse() })).toBeUndefined()
  })
  it('omite cambios de base y atribuye cero a un supuesto inactivo', () => {
    expect(contrast(left, { ...right, duration: 1 })).toBeUndefined()
    expect(contrast(left, { ...right, flowYear: 2022 })).toBeUndefined()
    expect(contrast(left, { ...right, point: 'ITP-00048' })).toBeUndefined()
    expect(contrast(left, left)).toBeUndefined()
    const result = contrast({ ...left, firmLimit: 0 }, { ...left, firmLimit: 0, ramp: 0 })!
    expect(result.drivers[0].amount).toBe(0)
    expect(result.delta).toBe(0)
  })
})

describe('Cobertura conjunta por punto y sentido', () => {
  const q = { direction: 'entry', flowYear: 2023, zone: '', search: '' } as const
  it('solo cuenta meses del archivo y conserva las 65.287 observaciones al exportar', () => {
    let n = 0,
      zeros = 0,
      observed = 0,
      simulations = 0,
      outside = 0
    const years = [],
      months = []
    for (let y = 2021; y <= 2026; y++)
      for (const d of ['entry', 'exit'] as const) {
        const view = inventory(data, { ...q, flowYear: y, direction: d })
        expect(view.rows).toHaveLength(d === 'entry' ? 30 : 5)
        expect(view.periods).toBe(view.rows.length * (y === 2026 ? 10 : 12))
        if (d === 'entry') {
          years.push(view.completeYears)
          months.push(view.completeMonths)
        }
        const [header, ...cells] = coverageRows(view, d, corridorEdition)
        const ad = header.indexOf('dias_medidos'),
          az = header.indexOf('dias_a_cero')
        const out = header.indexOf('dias_fuera_del_archivo'),
          valid = header.indexOf('simulacion_mensual')
        expect(cells).toHaveLength(view.rows.length * 12)
        for (const row of cells) {
          if (!row[out]) n++
          zeros += Number(row[az])
          observed += Number(row[ad])
          outside += Number(row[out])
          if (row[valid] === 'Sí') simulations++
        }
      }
    expect({ n, zeros, observed, simulations, outside }).toEqual({
      n: 2450,
      zeros: 9604,
      observed: 65287,
      simulations: 1781,
      outside: 2135,
    })
    expect(years).toEqual([22, 22, 24, 27, 25, 0])
    expect(months).toEqual([275, 277, 311, 335, 331, 252])
  })
  it('separa salidas, filtra por operador y detalle, y distingue dos tipos de ausencia de una medida cero', () => {
    expect(inventory(data, { ...q, zone: 'ITA' })).toMatchObject({ completeYears: 6, periods: 96 })
    expect(inventory(data, { ...q, zone: 'ITA', search: 'ITP-00048' }).rows).toHaveLength(0)
    expect(inventory(data, { ...q, direction: 'exit', zone: 'ESP' }).rows.map((s) => s.key)).toEqual([
      'ITP-00082',
    ])
    const view = inventory(data, { ...q, flowYear: 2026, search: 'ES-TSO almeria' })
    const rows = view.rows
    expect(rows).toHaveLength(1)
    expect(rows[0].key).toBe('ITP-00048')
    const months = rows[0].year.months
    expect(view.outside).toBe(61)
    expect(detailSummary(months[8])).toContain('A cero · 18–21')
    expect(detailSummary(months[9])).toContain('Sin medida · 24–25, 29–31')
    expect(detailSummary(months[10])).toBe('Fuera del archivo')
    const [names, ...table] = coverageRows(view, 'entry', corridorEdition)
    expect(table[8][names.indexOf('lista_a_cero')]).toBe('18|19|20|21')
    expect(table[9][names.indexOf('lista_sin_medida')]).toBe('24|25|29|30|31')
    expect(table[10][names.indexOf('dias_sin_medida')]).toBe(0)
    expect(table[10][names.indexOf('dias_fuera_del_archivo')]).toBe(30)
  })
  it('reajusta las exclusiones y topes únicamente al cambiar de punto', () => {
    const previous: Relations = {
      ...r,
      restricted: ['ITP-00074', 'ITP-00136'],
      firmLimit: 50,
      lngAccess: 0,
    }
    expect(focusPoint(data, previous, r.point)).toEqual({ camera: r.camera })
    expect(focusPoint(data, previous, 'ITP-00136')).toMatchObject({
      restricted: ['ITP-00074'],
      firmLimit: null,
      lngAccess: null,
    })
    expect(focusPoint(data, previous, 'ITP-00048')).toMatchObject({
      direction: 'entry',
      restricted: [],
      firmLimit: null,
      lngAccess: null,
    })
  })
})
