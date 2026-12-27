import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import {
  archive,
  decodeScene,
  encodeScene,
  fixedScene,
  initial,
  maxEntries,
  maxArchiveBytes,
  notebookSchema,
  noFilters,
  studyArea,
} from './scene'
import type { Scene } from './scene'
import { csv, csvCell, makeEntry } from './exports'
import { readTable, loadCatalogue } from './data'
import { reportFindings } from './report'
import type { Manifest } from './model'

const origin = 'https://atlas.example/?unrelated=secret#note'
const edition = 'df88b09058db'
const scene: Scene = {
  ...initial,
  mode: 'compare',
  filters: { ...noFilters, visible: true, fuels: [], layers: [] },
  comparison: {
    ...initial.comparison,
    marked: ['WRI1023227'],
    inView: true,
    camera: { lon: -9.444, lat: 36.4, zoom: 5.41 },
  },
}
const entry = makeEntry(
  'Una vista',
  scene,
  edition,
  'apunte personal',
  'hipótesis privada',
  [-9, 36, -8, 39],
)
afterEach(() => vi.unstubAllGlobals())

describe('Vistas versionadas y notas locales', () => {
  it('conserva listas vacías, cámara, filtros y año cuando vuelves al enlace', () => {
    expect(decodeScene(encodeScene(scene, edition, origin))).toEqual({ scene, revision: edition })
    expect(encodeScene(initial, edition, origin)).toBe('https://atlas.example/?v=' + edition)
  })
  it('fija el encuadre completo al guardar, incluso en otra copia del mundo', () => {
    expect(studyArea([170, -55, -170, 30])).toEqual([170, -55, 190, 30])
    expect(studyArea([-190, -55, -170, 30])).toEqual([170, -55, 190, 30])
    const snapshot = fixedScene(scene, [-9, 36, -8, 39])
    expect(snapshot.comparison).toMatchObject({ area: [-9, 36, -8, 39], inView: false })
    expect(entry.scene).toEqual(snapshot)
    expect(fixedScene(snapshot, [11, 41, 12, 42])).toEqual(snapshot)
    expect(fixedScene({ ...scene, mode: 'atlas' }, [-9, 36, -8, 39]).filters).toMatchObject({
      area: [-9, 36, -8, 39],
      visible: false,
    })
    expect(decodeScene(encodeScene(snapshot, edition, origin)).scene).toEqual(snapshot)
    expect(() =>
      encodeScene({ ...initial, filters: { ...noFilters, area: [180, 70, 200, -10] } }, edition, origin),
    ).toThrow()
  })
  it('separa notas, salvedades y campos desconocidos de los enlaces', () => {
    const patch = {
      ...scene,
      note: entry.note,
      filters: { ...scene.filters, note: entry.note },
      comparison: { ...scene.comparison, caveat: entry.caveat },
    }
    const shared = decodeURIComponent(encodeScene(patch, edition, origin))
    expect(shared).not.toMatch(/secret|note|personal|caveat|privada/)
    const exported = archive([entry])
    expect(JSON.stringify(exported)).not.toContain('apunte personal')
    expect(exported.entries[0].bounds).toEqual([-9, 36, -8, 39])
    expect(archive([entry], true).entries[0]).toEqual(entry)
  })
  it.each([
    'null',
    '[]',
    '{"mode":"inject"}',
    '{"focus":"../unsafe"}',
    '{"comparison":{"a":"PRT"}}',
    '{"filters":{"minimum":100000}}',
    '{"filters":{"territory":"__proto__"}}',
    '{"comparison":{"partner":"TOTAL"}}',
    '{"camera":{"lat":99,"lon":3,"zoom":0}}',
  ])('rechaza una escena no válida %s', (patch) => {
    expect(() => decodeScene(origin.split('?')[0] + '/?vista=' + encodeURIComponent(patch))).toThrow()
  })
  it('rechaza archivos, enlaces y campos incompatibles al importar', () => {
    expect(() => decodeScene('https://atlas.example/?v=../data')).toThrow()
    expect(() => decodeScene('https://atlas.example/?vista=' + 'a'.repeat(10001))).toThrow()
    expect(() => notebookSchema.parse({ format: 'geomap/2', entries: [] })).toThrow()
    expect(() => archive([entry, entry])).toThrow()
    expect(() => archive([{ ...entry, title: '  ' }])).toThrow()
    expect(() => archive([{ ...entry, note: 'x'.repeat(5001) }], true)).toThrow()
  })
  it('permite reimportar un cuaderno completo cuyas notas e identificadores ocupan varios MB', () => {
    const marked = Array.from({ length: 100 }, (_, i) => String(i).padStart(60, 'A'))
    const records = Array.from({ length: maxEntries }, (_, i) => ({
      ...entry,
      id: String(i).padStart(60, 'v'),
      title: 'Á'.repeat(96),
      note: '\u0001'.repeat(5000),
      caveat: '\u0001'.repeat(1000),
      scene: { ...scene, comparison: { ...scene.comparison, marked } },
    }))
    const json = JSON.stringify(archive(records, true), null, 2)
    expect(Buffer.byteLength(json)).toBeGreaterThan(4_000_000)
    expect(Buffer.byteLength(json)).toBeLessThanOrEqual(maxArchiveBytes)
    expect(notebookSchema.parse(JSON.parse(json)).entries.at(-1)?.note).toBe(records.at(-1)?.note)
    expect(() => archive([entry, ...records])).toThrow()
  })
  it('protege las cadenas interpretables como fórmulas sin alterar los números', () => {
    for (const text of ['=1+1', '+cmd', '-111', ' @correo', '\t=otro', '\r-1'])
      expect(csvCell(text)).toMatch(/^"'/)
    expect(csvCell(-12.17)).toBe('"-12.17"')
    expect(csv([['Gas, Natural', '"Sines"', null]])).toBe('\uFEFF"Gas, Natural","""Sines""",""\r\n')
  })
})

describe('Distribución, verificación y recuperación', () => {
  it('rechaza tablas truncadas o alteradas y permite reintentar sin caché corrupta', async () => {
    const binary = gzipSync(JSON.stringify({ valid: true }))
    const manifest: Manifest = {
      revision: '123456789abc',
      schema: 1,
      files: { example: createHash('sha256').update(binary).digest('hex') },
    }
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response('html'))
      .mockResolvedValueOnce(new Response(gzipSync('{}')))
      .mockResolvedValueOnce(new Response(binary))
    vi.stubGlobal('fetch', request)
    await expect(readTable(manifest, '../unexpected')).rejects.toThrow('Tabla desconocida')
    await expect(readTable(manifest, 'example')).rejects.toThrow('comprimida')
    await expect(readTable(manifest, 'example')).rejects.toThrow('huella')
    const results = await Promise.all([readTable(manifest, 'example'), readTable(manifest, 'example')])
    expect(results).toEqual([{ valid: true }, { valid: true }])
    expect(request).toHaveBeenCalledTimes(3)
  })
  it('respeta la revisión de la URL aunque haya otra más reciente', async () => {
    vi.stubGlobal(
      'fetch',
      async () => new Response(JSON.stringify({ schema: 1, revision: 'eeeeeeeeeeee' })),
    )
    await expect(loadCatalogue(edition)).rejects.toThrow('otra versión')
    await expect(loadCatalogue('bad')).rejects.toThrow('incorrecto')
  })
  it('prepara informes desde los mismos datos, con cifras y límites', async () => {
    vi.stubGlobal(
      'fetch',
      async (path: string) => new Response(readFileSync(new URL('../../public' + path, import.meta.url))),
    )
    const data = await loadCatalogue()
    const result = async (s: Scene) => (await reportFindings(data, s)).join(' ')
    expect(await result(initial)).toMatch(/1.296 MW.*1986.*1985.*2021.*5,6/)
    expect(await result(scene)).toContain('área visible')
    const destination = {
      ...initial,
      focus: null,
      profile: true,
      filters: { ...noFilters, territory: 'DZA' },
    }
    expect(await result(destination)).toMatch(/España 11\.669,922 de 30\.166,274 · 38,69 %/)
    const fixed = fixedScene(
      { ...initial, filters: { ...noFilters, visible: true } },
      [-8.9, 37.9, -8.8, 37.99],
    )
    expect(await result(fixed)).toContain('Área de estudio')
    expect(await result({ ...initial, mode: 'book', story: 1, event: 1 })).toContain('38,69 %')
    expect(await result({ ...initial, mode: 'book', story: 2, event: 1 })).toMatch(/Refino.*1.700.*340/)
  })
})

it('guarda ambas cámaras del análisis temporal y rechaza intervalos invertidos', () => {
  const comparison = {
    ...scene.comparison,
    topic: 'suppliers' as const,
    gasStart: 2019,
    gasEnd: 2020,
    synced: false,
    secondCamera: { lon: 3, lat: 50, zoom: 5 },
  }
  const link = encodeScene({ ...scene, comparison }, edition, origin)
  expect(decodeScene(link).scene.comparison).toEqual(comparison)
  expect(() =>
    encodeScene({ ...scene, comparison: { ...comparison, gasStart: 2020 } }, edition, origin),
  ).toThrow()
})
