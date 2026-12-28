import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { nameOf } from './analysis'
import { subjects } from './model'
import { seriesWindow, sheet } from './sheet'
import { startWatch, boardSchema } from './config'
import type { BoardQuery } from './config'
import { cutMonth, trackingRow, monitorCSV } from './tracking'
import { loadView } from './reader'
import { citation } from './evidence'
import type { Indicator, Timeline } from './model'
import type { Manifest } from '../lib/model'
import { initial, publicScene, decodeScene, encodeScene } from '../lib/scene'
import { statisticalDifference } from '../notebook/statisticalDifference'

const m: Indicator = {
  id: 'test',
  title: 'Prueba',
  unit: '%',
  freq: 'A',
  digits: 2,
  source: 'wdi',
  code: 'XX',
  topic: 'energy',
  note: '',
  change: 'pp',
  first: '2017',
  last: '2025',
  count: 9,
  ranges: {},
}
const t: Timeline = {
  periods: ['2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'],
  values: { ESP: [0, null, 0, 1, 1, 2, null, 4, 0], PRT: [1, null, 1, null, 1, 2, 3, null, null] },
  flags: { ESP: { '2021': 'b' }, PRT: { '2019': 'd' } },
}

describe('Seguimiento · cierres y periodos propios', () => {
  it('cuenta los trimestres y los ejercicios al final del periodo', () => {
    expect(['2025', '2025-Q1', '2025-Q2', '2025-Q3', '2025-Q4', '2025-03', ''].map(cutMonth)).toEqual([
      '2025-12',
      '2025-03',
      '2025-06',
      '2025-09',
      '2025-12',
      '2025-03',
      '',
    ])
    const q = { periods: ['2025-Q1', '2025-Q2', '2025-Q3'], values: { ESP: [1, 2, 3] } }
    expect(trackingRow(q, { ...m, freq: 'Q' }, 'ESP', '', '2025-05', true).own.value).toBe(1)
    expect(trackingRow(q, { ...m, freq: 'Q' }, 'ESP', '', '2025-06', true).own.value).toBe(2)
    expect(trackingRow(t, m, 'ESP', '', '2017-11', true).own.value).toBeNull()
    expect(trackingRow(t, m, 'ESP', '', '2017-12', true).own.value).toBe(0)
  })
  it('mantiene ceros, periodos sin referencia, rupturas y definiciones diferentes', () => {
    const latest = trackingRow(t, m, 'ESP', 'PRT', '2025-12', false)
    expect(latest.own.value).toBe(0)
    expect(latest.own.delta).toBe(-4)
    expect(latest.gap).toBeNull()
    expect(latest.window).toEqual([1, 2, null, 4, 0])
    expect(latest.breaks).toEqual([0])
    const aligned = trackingRow(t, m, 'ESP', 'PRT', '2025-12', true)
    expect(aligned.gap).toBe(0)
    expect(aligned.gapUnit).toBe('pp')
    expect(aligned.own.period).toBe('2022')
    expect(aligned.latest).toBe('2025')
    const window = seriesWindow(aligned, 'ESP', 'PRT')
    expect(window.periods).toEqual(['2018', '2019', '2020', '2021', '2022'])
    expect(window.lines[0].values).toEqual([null, 0, 1, 1, 2])
    expect(window.lines[0].breaks).toEqual([false, false, false, true, false])
    expect(window.lines[1].flags[1]).toBe('d')
    const before = trackingRow(t, m, 'ESP', 'PRT', '2016-12', true)
    expect(seriesWindow(before, 'ESP', 'PRT')).toEqual({ periods: [], lines: [] })
    expect(trackingRow(t, m, 'ESP', 'PRT', '2019-12', true).gap).toBeNull()
    expect(trackingRow(t, m, 'ESP', '', '2021-12', true).own.delta).toBeNull()
    expect(trackingRow(t, m, 'ESP', 'FRA', '2024-12', true).own.period).toBe('2024')
    expect(trackingRow(t, m, 'ESP', 'FRA', '2024-12', true).gap).toBeNull()
    expect(trackingRow(t, { ...m, unit: 'moneda local' }, 'ESP', 'PRT', '2022-12', true).gap).toBeNull()
  })
  it('dibuja cinco años de cada frecuencia', () => {
    for (const [freq, n] of [
      ['A', 5],
      ['Q', 20],
      ['M', 60],
    ] as const) {
      const periods = Array.from({ length: 108 }, (_, i) =>
        freq === 'A'
          ? String(1910 + i)
          : freq === 'M'
            ? 2000 + Math.floor(i / 12) + '-' + String(1 + (i % 12)).padStart(2, '0')
            : 2000 + Math.floor(i / 4) + '-Q' + (1 + (i % 4)),
      )
      const row = trackingRow(
        { periods, values: { ESP: periods.map((_, i) => i) } },
        { ...m, freq },
        'ESP',
        '',
        '2026-12',
        false,
      )
      expect(row.window).toHaveLength(n)
      expect(row.window.at(-1)).toBe(107)
    }
  })
  it('mantiene el panel privado al compartir otra vista y rechaza selecciones duplicadas', () => {
    for (const board of [
      { series: ['es-cpi', 'es-cpi'] },
      { series: Array.from({ length: 13 }, (_, i) => 'id-' + i) },
      { cut: '2024-13' },
      { cut: '2025-Q4' },
    ])
      expect(boardSchema.safeParse(board).success).toBe(false)
    const watch = {
      ...startWatch,
      board: boardSchema.parse({ series: ['es-core'], preset: 'custom', peer: 'PRT', cut: '2024-05' }),
      filter: 'búsqueda privada',
    }
    const base = { ...initial, mode: 'observatory' as const, watch }
    expect(publicScene(base).watch.board.series).toEqual([])
    expect(publicScene(base).watch.filter).toBe('')
    expect(publicScene({ ...base, watch: { ...watch, section: 'catalog' } }).watch.filter).toBe(
      'búsqueda privada',
    )
    const board = publicScene({ ...base, watch: { ...watch, section: 'monitor' } })
    expect(board.watch.board.series).toEqual(['es-core'])
    expect(board.watch.filter).toBe('')
    expect(decodeScene(encodeScene(board, 'abcd12345678', 'file:///GeoMap.html')).scene.watch).toEqual(
      board.watch,
    )
  })
})

const asset = (url: string) => readFileSync(new URL('../../public' + url, import.meta.url))
const current: Manifest = JSON.parse(asset('/editions/current.json').toString())
const view = (patch: Partial<BoardQuery>, area = 'ESP') => ({
  ...initial,
  mode: 'observatory' as const,
  watch: { ...startWatch, section: 'monitor' as const, area, board: boardSchema.parse(patch) },
})
describe.runIf(!!current.files['ob-catalog'])('Panel integrado con el cuaderno y el CSV', () => {
  beforeAll(() => {
    vi.stubGlobal('fetch', async (path: string) => {
      if (!/^\/editions\/[0-9a-f]{12}\/[\w.-]+$/.test(path)) throw Error('Ruta inválida')
      return new Response(new Uint8Array(asset(path)))
    })
  })
  afterAll(() => vi.unstubAllGlobals())
  it('distingue municipios y territorios homónimos también al exportar el informe', async () => {
    const file = await loadView(
      current,
      view({ preset: 'custom', peer: 'M33037', series: ['town-pop'] }, 'M17105').watch,
    )
    const { d } = file
    const names = (codes: string[]) => new Set(codes.map((k) => nameOf(d, k))).size
    expect(names(Object.keys(d.towns))).toBe(Object.keys(d.towns).length)
    expect(names(Object.keys(d.catalog.areas))).toBe(Object.keys(d.catalog.areas).length)
    expect([nameOf(d, 'MAF'), nameOf(d, 'SXM')]).toEqual([
      'San Martín (Francia)',
      'San Martín (Países Bajos)',
    ])
    const line = monitorCSV(file, current.revision)[1]
    expect(line).toContain('Mieres (Girona)')
    expect(line).toContain('Mieres (Asturias)')
    expect(sheet(file, current.revision).html).toContain(
      'Mieres (Girona) <span>y Mieres (Asturias)</span>',
    )
    expect(d.towns.M17105[0]).toBe('Mieres')
  })
  it('selecciona una sola serie por área y conserva la cobertura propia del territorio', async () => {
    for (const [area, n] of [
      ['ESP', 12],
      ['PRT', 12],
      ['P08', 2],
      ['M08019', 5],
    ] as const) {
      const file = await loadView(current, view({ preset: 'profile' }, area).watch)
      const rows = file.board!.rows
      const topics = rows.map((r) => r.m.topic)
      expect(topics).toEqual(subjects.filter((key) => topics.includes(key)))
      expect(rows).toHaveLength(n)
      expect(rows.every((r) => r.own.value !== null)).toBe(true)
      if (area === 'ESP') expect(rows.every((r) => r.m.id.startsWith('es-'))).toBe(true)
      if (area === 'PRT') expect(rows.some((r) => r.m.id.startsWith('es-'))).toBe(false)
    }
  })
  it('protege el informe ante nombres con marcas, enlaces inseguros y campos no compartidos', async () => {
    const file = await loadView(current, {
      ...view({ preset: 'profile' }).watch,
      filter: 'nunca compartir',
    })
    const rows = file.board!.rows
    const m = { ...rows[0].m, title: 'Prueba <script>1</script>', url: 'javascript:alert(1)' }
    const saved = sheet(
      { ...file, board: { ...file.board!, rows: [{ ...rows[0], m }] } },
      current.revision,
    )
    expect(saved.html).toContain('Prueba &lt;script&gt;1&lt;/script&gt;')
    expect(saved.html).not.toMatch(/<script>|href="javascript:|nunca( |%20)compartir/)
    expect(() => sheet({ ...file, board: { ...file.board!, rows: [] } }, current.revision)).toThrow(
      'Elige al menos una serie',
    )
  })
  it('respeta cada frecuencia del corte sin incorporar observaciones posteriores', async () => {
    const base = view({ preset: 'custom', series: ['es-growth', 'es-cpi', 'es-debt'], cut: '2024-05' })
    const file = await loadView(current, base.watch)
    expect(file.board?.rows.map((r) => r.own.period)).toEqual(['2024-Q1', '2024-05', '2023'])
    const rows = monitorCSV(file, current.revision)
    expect(rows).toHaveLength(4)
    for (const row of rows.slice(1)) expect(row).toHaveLength(rows[0].length)
    const text = citation(file, current.revision)
    expect(text).toContain('may 2024')
    expect(text).toContain('Eurostat')
    expect(text).toContain('INE')
    const other = view({ ...base.watch.board, cut: '2024-12' })
    const diff = await statisticalDifference(current, base, other)
    expect(diff.metrics).toHaveLength(3)
    expect(diff.metrics[1].delta).toBeCloseTo(diff.metrics[1].right - diff.metrics[1].left)
  })
  it('compara solo las observaciones en común de los territorios del mismo nivel', async () => {
    const a = view({ preset: 'world', cut: '2023-12', peer: 'PRT' })
    const f = await loadView(current, a.watch)
    expect(f.board?.rows).toHaveLength(10)
    const b = view({ ...a.watch.board, peer: 'ESP' }, 'PRT')
    const d = await statisticalDifference(current, a, b)
    expect(d.metrics.length).toBe(10)
    expect(f.board!.rows[0].gap).toBeCloseTo(-d.metrics[0].delta)
    const u = view(
      { preset: 'custom', series: ['es-cpi', 'es-hpi', 'es-unemployment'], cut: '2025-11', peer: 'A13' },
      'A09',
    )
    const r = await loadView(current, u.watch)
    expect(r.board?.peer).toBe('A13')
    expect(citation(r, current.revision)).toContain('IPC294107')
    expect((await statisticalDifference(current, u, b)).metrics).toEqual([])
    const x = view({ peer: 'PRT', cut: '2099-12' }, 'M08019')
    const p = await loadView(current, x.watch)
    expect(p.board?.issues).toHaveLength(2)
    expect(p.board?.cut).toBe(p.d.catalog.vintage.slice(0, 7))
  })
})
