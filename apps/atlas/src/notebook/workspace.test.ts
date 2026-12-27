import { it, expect, vi, beforeAll, afterAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { archive, notebookSchema, savedSchema, initial, validLink, encodeScene } from '../lib/scene'
import { italianCase } from './case'
import { spanishCase } from './spanishCase'
import { batteryCase } from './batteries'
import { sides, pairViews, difference, formatValue } from './difference'
import { matchesText } from './workspace'
import { corridorEdition } from '../corridors/config'
import { reportPages } from '../lib/report'
import { loadCatalogue } from '../lib/data'
import type { Catalogue } from '../lib/model'
import { researchMemo } from '../relations/memo'

const examples = italianCase()
let data: Catalogue
beforeAll(async () => {
  vi.stubGlobal('fetch', async (path: string) => {
    if (!/^\/editions\/[0-9a-f]{12}\/[\w.-]+$/.test(path)) throw Error('URL inesperada')
    return new Response(new Uint8Array(readFileSync(new URL('../../public' + path, import.meta.url))))
  })
  data = await loadCatalogue(corridorEdition)
})
afterAll(() => {
  vi.unstubAllGlobals()
})

it('recupera cuadernos previos y exporta únicamente la consulta por defecto', () => {
  const old = {
    format: 'geomap/1',
    entries: [
      {
        title: 'Histórico',
        id: 'anterior',
        date: examples[0].date,
        scene: initial,
        revision: corridorEdition,
      },
    ],
  }
  expect(notebookSchema.parse(old).entries[0]).toMatchObject({ note: '', caveat: '' })
  const study = examples[0].study!
  const row = {
    ...examples[0],
    note: 'confidencial',
    caveat: 'privado',
    study: { ...study, project: 'Proyecto secreto' },
  }
  expect(matchesText(row, 'confidencial')).toBe(true)
  expect(matchesText(row, 'contrasta')).toBe(true)
  expect(matchesText(row, 'secreto')).toBe(true)
  const output = archive([row])
  expect(output.exportedWith).toMatchObject({
    application: 'GeoMap',
    version: '6.0.0',
    method: '2026.12.2',
  })
  expect(output.exportedWith.cartography['cartography/earth.pmtiles']).toMatch(/^[a-f0-9]{64}$/)
  expect(notebookSchema.parse(output).entries).toHaveLength(1)
  const pub = JSON.stringify(output)
  expect(pub).not.toMatch(/Proyecto secreto|confidencial|privado|comments/)
  expect(output.entries[0]).not.toHaveProperty('study')
  expect(JSON.stringify(archive([row], true))).toContain('Proyecto secreto')
  expect(decodeURIComponent(encodeScene(row.scene, row.revision, 'https://ejemplo.test'))).not.toMatch(
    /secreto|confidencial|privado/,
  )
})
it('guarda ambas escenas sin introducir referencias a objetos privados ni comparaciones anidadas', () => {
  const [a, b] = examples.slice(5, 7)
  const pair = pairViews(
    { ...a, note: 'oculta' },
    { ...b, note: 'oculta', caveat: 'no publicar' },
    'A y B',
  )
  expect(JSON.stringify(pair)).not.toMatch(/oculta|no publicar|comments/)
  expect(() => pairViews(pair, b, 'anidada')).toThrow()
  expect(() => pairViews(a, a, 'repetida')).toThrow()
  const restored = archive([pair]).entries[0]
  expect(sides(restored)[1]?.scene).toEqual(b.scene)
  expect(sides(restored)[0].title).toEqual(a.title)
  expect(sides(restored)[0].id).not.toBe(a.id)
  expect(savedSchema.safeParse({ ...a, scene: { ...a.scene, workspace: true } }).success).toBe(false)
})
it('admite referencias web sin credenciales y rechaza enlaces activos y texto desmesurado', () => {
  expect(validLink('https://www.entsog.eu/')).toBe(true)
  for (const url of [
    'file:///tmp/x',
    'javascript:alert(1)',
    'data:text/html,test',
    'http://name:pw@test.invalid',
  ]) {
    expect(validLink(url)).toBe(false)
    const v = examples[0],
      study = v.study!
    expect(
      savedSchema.safeParse({ ...v, study: { ...study, comments: [{ ...study.comments[0], url }] } })
        .success,
    ).toBe(false)
  }
  expect(savedSchema.safeParse({ ...examples[0], study: { tags: ['a'.repeat(29)] } }).success).toBe(false)
})
it('limita las comparaciones de horizontes, unidades y revisiones diferentes', async () => {
  const [a, b] = examples.slice(5, 7)
  const d = await difference(data, a, b)
  expect(d.metrics).toHaveLength(8)
  expect(d.metrics.find((m) => m.name === 'Saldo / consumo de referencia')!.delta).toBeCloseTo(-5.3128, 3)
  const gap = d.metrics.find((m) => m.name === 'Sin cubrir')!
  expect(gap.delta).toBeCloseTo(-8556.18, 2)
  expect(formatValue(d.metrics.at(-1)!, 'delta')).toContain('pp')
  const shorter = { ...b, scene: { ...b.scene, relations: { ...b.scene.relations, duration: 30 } } }
  expect((await difference(data, a, shorter)).metrics).toHaveLength(2)
  expect((await difference(data, a, examples[3])).metrics).toHaveLength(0)
  expect((await difference(data, a, { ...b, revision: '0123456789ab' })).metrics).toHaveLength(0)
  expect((await difference(data, examples[1], examples[3])).metrics).toHaveLength(0)
})
it('aplica una única escala a las cuotas y excluye rupturas interanuales', async () => {
  const a = examples[0],
    b = structuredClone(a)
  b.scene.comparison.gasYear = 2024
  const d = await difference(data, a, b)
  expect(d.metrics.find((m) => m.name === 'Cuota bilateral')!.left).toBeCloseTo(41.56, 2)
  const c = structuredClone(a)
  c.scene.comparison = { ...a.scene.comparison, reporter: 'BEL', gasYear: 2016 }
  const e = structuredClone(c)
  e.scene.comparison.gasYear = 2019
  expect((await difference(data, c, e)).metrics).toHaveLength(0)
})
it('reconstruye las ocho páginas con el mismo origen, nombre y edición', async () => {
  const read = reportPages(data)
  const pages = await Promise.all(examples.map((v) => read(v)))
  expect(pages).toHaveLength(8)
  expect(pages.every((p) => p.findings.length > 0 && p.sources.length > 0)).toBe(true)
  expect(pages[0].findings.join(' ')).toContain('37,59 pp')
  expect(pages[2].findings.join(' ')).toContain('10 conexiones')
  expect(pages[7].findings.join(' ')).toContain('8.556,18 GWh')
  expect(pages[7].findings.join(' ')).toContain('valor de Shapley')
  expect(pages[7].findings.join(' ')).toContain('3.928,59 GWh')
  for (const v of examples.slice(1, 7)) {
    const result = await researchMemo(data, v.scene.relations)
    const rows = result.rows()
    expect(
      rows.slice(1).every((row) => row.length === rows[0].length && row.includes(corridorEdition)),
    ).toBe(true)
  }
})

it('mantiene las dos investigaciones de gas importables y las tres colecciones sin colisiones', () => {
  const all = [...examples, ...spanishCase(), ...batteryCase()]
  expect(all).toHaveLength(27)
  expect(new Set(all.map((v) => v.id)).size).toBe(all.length)
  expect(notebookSchema.parse(archive(all, true)).entries).toEqual(all)
  expect(all.filter((v) => v.pair)).toHaveLength(4)
  for (const [name, views] of [
    ['mediterraneo', examples],
    ['almeria', spanishCase()],
  ] as const) {
    const fixture = JSON.parse(
      readFileSync(new URL(`../../../../docs/geomap-v4/${name}.json`, import.meta.url), 'utf8'),
    )
    // Historical fixtures remain byte-for-byte unchanged. Apply the schema defaults
    // introduced in GeoMap 6 before comparing every field of the restored views.
    expect(fixture.exportedWith).toMatchObject({ version: '4.0.0', method: '2026.12.1' })
    expect(notebookSchema.parse(fixture).entries).toEqual(views)
    expect(notebookSchema.parse(archive(views, true))).toEqual(notebookSchema.parse(fixture))
  }
})
it('contrasta la misma partida en valor y mantiene separados los indicadores de red', async () => {
  const b = batteryCase()
  const byValue = await difference(data, b[2], b[3])
  const pct = byValue.metrics.find((m) => m.name === 'Cuota en el mercado')!
  expect(pct.left).toBeCloseTo((2070781940 / 2885364549) * 100, 10)
  expect(pct.right).toBeCloseTo((991938475 / 1840415953) * 100, 10)
  expect(pct.delta).toBeCloseTo(-17.87, 2)
  expect(formatValue(pct, 'delta')).toContain('pp')
  expect(byValue.metrics.find((m) => m.name.includes('HHI'))).toBeUndefined()
  expect(byValue.reason).toContain('S19')
  const net = await difference(data, b[5], b[6])
  expect(net.metrics.map((m) => m.name)).not.toContain('Saldo directo sin cubrir')
  expect(net.metrics[0].left).toBeCloseTo(13.383, 3)
  expect(net.metrics[0].right).toBeCloseTo(25.293, 3)
  expect(net.metrics[1].delta).toBeCloseTo(net.metrics[0].delta * 0.4, 9)
  expect(net.metrics[4]).toMatchObject({ left: 67, right: 71 })
  const direct = await difference(data, b[5], b[8])
  expect(direct.metrics).toHaveLength(0)
  expect(direct.reason).toContain('directa')
})
it('solo resta aportes de un mismo intermediario con operación publicada en ambos años', async () => {
  const b = batteryCase()
  const adjust = (changes: Partial<(typeof b)[5]['scene']['relations']>) =>
    savedSchema.parse({
      ...b[5],
      scene: { ...b[5].scene, relations: { ...b[5].scene.relations, ...changes } },
    })
  const standard = await difference(data, b[5], b[6])
  expect(standard.metrics.some((m) => m.name.startsWith('Aporte vía'))).toBe(false)
  const through = await difference(data, adjust({ via: 'DEU' }), b[6])
  const via = through.metrics.at(-1)!
  expect(via.name).toBe('Aporte vía DEU')
  expect(via.right).toBeCloseTo(7.141839, 5)
  expect(via.unit).toBe('pp')
  expect((await difference(data, adjust({ additional: ['USA'] }), b[6])).metrics).toHaveLength(0)
  expect(
    (await difference(data, adjust({ peer: 'S19' }), adjust({ peer: 'S19', year: 2024 }))).metrics,
  ).toHaveLength(0)
  const missing = await difference(data, adjust({ market: 'ZZZ' }), adjust({ market: 'ZZZ', year: 2024 }))
  expect(missing.metrics).toHaveLength(0)
  expect(missing.reason).toContain('ausencia')
})

it('reparte solo las conexiones comunes por el punto medio y separa entradas y salidas del registro', async () => {
  const b = batteryCase()
  const net = (await difference(data, b[5], b[6])).network!
  const reversed = (await difference(data, b[6], b[5])).network!
  expect(net.total).toBeCloseTo(11.91, 2)
  expect(net.nA + net.common).toBe(67)
  expect(net.nB + net.common).toBe(71)
  expect(net.nB).toBeGreaterThan(0)
  expect(net.first + net.second + net.onlyA + net.onlyB).toBeCloseTo(net.total, 10)
  expect(net.first).toBeCloseTo(-reversed.first, 10)
  expect(net.second).toBeCloseTo(-reversed.second, 10)
  expect(net.onlyA).toBeCloseTo(-reversed.onlyB, 10)
  expect(net.onlyB).toBeCloseTo(-reversed.onlyA, 10)
  for (const x of net.rows) {
    if (x.a && x.b) {
      expect(x.first! + x.second!).toBeCloseTo(x.net, 11)
      expect(x.net).toBeCloseTo(x.b.weight - x.a.weight, 11)
    } else {
      expect(x.first).toBeUndefined()
      expect(x.second).toBeUndefined()
      expect(x.net).toBe(x.a ? -x.a.weight : x.b!.weight)
    }
  }
})
