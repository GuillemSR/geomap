import { guides, guideKeys, type GuideKey } from '../lib/guides'
import { guidedCase } from './guidedCases'
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { initial, savedSchema, encodeScene, decodeScene, notebookSchema, archive } from '../lib/scene'
import { loadCatalogue } from '../lib/data'
import { sceneTitle } from '../lib/evidence'
import { reportPages } from '../lib/report'
import { kindOf } from './workspace'
import { difference, formatValue, pairViews } from './difference'
import { loadView } from '../observatory/reader'
import { csvRows } from '../observatory/download'
import { observations } from '../observatory/analysis'
import type { Manifest, Catalogue } from '../lib/model'
import type { Watch } from '../observatory/config'
import type { LabQuery } from '../laboratory/config'

const publicData = (path: string) => readFileSync(new URL('../../public' + path, import.meta.url))
const current: Manifest = JSON.parse(publicData('/editions/current.json').toString())
const row = (id: string, watch?: Partial<Watch>, lab?: Partial<LabQuery>) =>
  savedSchema.parse({
    id,
    title: 'Consulta ' + id,
    date: '2026-12-27T18:00:00Z',
    revision: current.revision,
    note: 'Comentario personal',
    scene: { ...initial, mode: lab ? 'laboratory' : 'observatory', watch, lab },
  })
describe.runIf(!!current.files['ob-catalog'])('Cuaderno de investigación nacional', () => {
  let data: Catalogue
  beforeAll(async () => {
    vi.stubGlobal('fetch', async (path: string) => {
      if (!/^\/editions\/[0-9a-f]{12}\/[\w.-]+$/.test(path)) throw Error('Ruta inesperada')
      return new Response(new Uint8Array(publicData(path)))
    })
    data = await loadCatalogue(current.revision)
  })
  afterAll(() => vi.unstubAllGlobals())
  for (const key of guideKeys) {
    it.runIf(!!current.files[guides[key].requires])(
      'publica y resta con datos verificables · ' + key,
      async () => {
        const entries = guidedCase(key, current.revision)
        const saved = archive(entries, true)
        const reloaded = notebookSchema.parse(JSON.parse(JSON.stringify(saved))).entries
        expect(JSON.stringify(reloaded)).toEqual(JSON.stringify(saved.entries))
        const pages = reportPages(data)
        const readings = []
        for (const item of reloaded) {
          expect(item.study?.project).toBe(guides[key].title)
          expect(item.study?.comments).toHaveLength(1)
          if (item.scene.mode === 'observatory') {
            const view = await loadView(current, item.scene.watch)
            expect(view.fallback, item.title).toBeUndefined()
            if (view.buying) expect(view.buying.issue, item.title).toBe('')
            if (view.joint) expect(view.joint.group.points.length).toBeGreaterThan(10)
            if (view.board)
              expect(
                view.board.rows.every((r) => r.own.value !== null),
                item.title,
              ).toBe(true)
          }
          const report = await pages(item)
          expect(report.sources.length).toBeGreaterThan(0)
          expect(report.findings.length, item.title).toBeGreaterThan(0)
          expect(report.findings.join(' '), item.title).not.toMatch(
            /\bNaN\b|\bundefined\b|Sin operación publicada|Sin periodos coincidentes|Sin observaciones|sin cobertura/i,
          )
          if (item.pair) {
            expect(
              'comparison' in report && report.comparison.metrics.length,
              item.title,
            ).toBeGreaterThan(0)
            if ('comparison' in report) readings.push(report.comparison.metrics)
          }
        }
        const deltas: Record<GuideKey, number[]> = {
          'households-case': [455.79],
          'income-case': [-2.6881256],
          'fiscal-case': [30622.102, 0.402052],
          'population-case': [13.71441072],
          'electric-case': [1.83],
          'water-case': [23.2380536],
          'olive-case': [],
        }
        for (const [index, delta] of deltas[key].entries())
          expect(readings[index][0].delta).toBeCloseTo(delta, 4)
        if (key === 'olive-case') {
          expect(readings[0][0].right).toBe(4986595676)
          const exposure = readings[1].find((m) => m.name.includes('sin cubrir'))!
          expect(exposure.left).toBeGreaterThan(0)
          expect(exposure.right).toBeCloseTo(exposure.left / 2, 4)
        }
        expect(archive(entries).entries.every((e) => !e.study)).toBe(true)
        expect(guidedCase(key, 'abcdef123456').some((e) => entries.some((v) => v.id === e.id))).toBe(
          false,
        )
      },
    )
  }
  it('conserva la consulta territorial, el código original, la edición y la privacidad', async () => {
    const a = row('ipc', { area: 'A09', id: 'es-cpi', section: 'series', peers: ['A13'], at: '2025-11' })
    const result = await reportPages(data)(a)
    expect(kindOf(a)).toBe('Observatorio')
    expect(sceneTitle(data, a.scene)).toContain('Cataluña · Inflación general')
    expect(result.heading).toContain('nov 2025')
    expect(result.findings.join(' ')).toContain('Madrid')
    expect(result.sources.join(' ')).toContain('IPC294107')
    expect(result.sources.join(' ')).toContain(current.revision)
    const view = await loadView(current, a.scene.watch)
    const cells = observations(view.timeline, view.m, ['A09', 'A13'], '2025-11')
    const csv = csvRows(view, current.revision, cells)
    expect(csv[1]).toContain('IPC294107')
    expect(csv[2]).not.toContain('IPC294107')
    expect(JSON.stringify(archive([a]))).not.toContain(a.note)
    const b = row('historia', { filter: 'consulta previa' }, { panel: 'power' })
    expect(JSON.stringify(archive([b]))).not.toContain('consulta previa')
    expect(archive([b]).entries[0].scene.lab.panel).toBe('power')
    for (const base of ['file:///GeoMap.html', 'http://localhost:4210/']) {
      const url = encodeScene(a.scene, current.revision, base)
      expect(decodeScene(url).scene.watch).toEqual(a.scene.watch)
    }
  })
  it('resta solo observaciones compatibles y expresa las diferencias en puntos porcentuales', async () => {
    const ipc = (id: string, area: string, at: string) =>
      row(id, { id: 'es-cpi', area, section: 'series', at })
    const a = ipc('cataluna', 'A09', '2025-11')
    const b = ipc('madrid', 'A13', '2025-11')
    const d = await difference(data, a, b)
    expect(d.metrics).toHaveLength(1)
    const m = d.metrics[0]
    expect(m.delta).toBeCloseTo(m.right - m.left, 8)
    expect(formatValue(m, 'delta')).toContain('pp')
    expect((await difference(data, a, ipc('tiempo', 'A13', '2024-11'))).metrics).toEqual([])
    expect((await difference(data, a, ipc('nivel', 'ESP', '2025-11'))).metrics).toEqual([])
    const report = await reportPages(data)(pairViews(a, b, 'Autonomías'))
    expect('comparison' in report && report.comparison.metrics).toEqual(d.metrics)
  })
  it('separa pirámides, cruces, balances y simulaciones', async () => {
    const page = reportPages(data)
    expect((await page(row('edad', { section: 'age' }))).findings.join(' ')).toContain('65 años')
    const r = await page(row('cruce', { section: 'cross', id: 'es-cpi', against: 'es-cpi-energy' }))
    expect(r.findings.join(' ')).toContain('Correlación')
    const a = row('base', undefined, { panel: 'test', change: 30, offset: 10 })
    const b = row('reserva', undefined, { panel: 'test', change: 30, offset: 50 })
    const c = row('generacion', undefined, { panel: 'power' })
    expect(kindOf(a)).toContain('Laboratorio')
    expect((await page(a)).findings.join(' ')).toContain('Hipótesis')
    expect((await page(c)).heading).toContain('Balance eléctrico')
    expect((await difference(data, a, b)).metrics[0].delta).toBeLessThan(0)
    expect((await difference(data, a, c)).metrics).toEqual([])
  })
})
