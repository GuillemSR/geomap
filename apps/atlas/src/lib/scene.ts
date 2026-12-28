import { labSchema, startLab } from '../laboratory/config'
import { observatorySchema, startWatch } from '../observatory/config'
import { release } from './release'
import { portable } from './embedded'
import { sessionKey } from './opening'
import { z } from 'zod'
import { relationsSchema, startRelations } from '../relations/config'
import { layerNames, materials, SINES_PORT, technologies, normalizeLon } from './model'
import type { Bounds } from './model'

const safeId = z.string().regex(/^[A-Za-z0-9_-]{1,60}$/)
const numericYear = z.number().int().min(1896).max(2020)
const iso = z.string().regex(/^[A-Z0-9_]{2,14}$/)
const mw = z.number().min(0).max(22500)
const fuel = z.enum(Object.keys(technologies) as [string, ...string[]])
const camera = z
  .object({
    lon: z.number().min(-540).max(540),
    lat: z.number().min(-85.1).max(85.1),
    zoom: z.number().min(0).max(17),
  })
  .nullable()
const longitude = z.number().min(-540).max(540)
const latitude = z.number().min(-90).max(90)
const rectangle = z
  .tuple([longitude, latitude, longitude, latitude])
  .refine(
    ([west, south, east, north]) => west < east && east - west < 360.000001 && south < north,
    'El rectángulo geográfico no es válido.',
  )
const filters = z
  .object({
    scope: z.enum(['sines', 'world']),
    layers: z.array(z.enum(Object.keys(layerNames) as [keyof typeof layerNames])).max(5),
    territory: z.string().regex(/^(?:[A-Z0-9]{3}|unknown)?$/),
    region: z.enum([
      '',
      'Antártida',
      'Asia',
      'Europa',
      'Norteamérica',
      'Oceanía',
      'Otros',
      'Sudamérica',
      'África',
    ]),
    fuels: z.array(fuel).max(20).nullable(),
    dates: z.enum(['all', 'range', 'unknown']),
    from: numericYear,
    to: numericYear,
    minimum: mw,
    maximum: mw,
    visible: z.boolean(),
    area: rectangle.nullable().default(null),
  })
  .refine((value) => !value.visible || !value.area, 'Elige un área fija o el área visible.')
const comparison = z
  .object({
    topic: z.enum(['power', 'gas', 'minerals', 'monthly', 'suppliers']),
    monthlyPartner: iso.default('DZA'),
    monthlyReporter: z.enum(['ESP', 'FRA', 'ITA', 'BEL', 'NLD', 'EU27']).default('ESP'),
    monthlyYear: z.number().int().min(2019).max(2025).default(2023),
    monthlyPeriod: z.number().int().min(0).max(12).default(0),
    monthlyMeasure: z.enum(['all', 'lng', 'other']).default('lng'),
    a: iso,
    b: iso,
    fuel: z.union([z.literal(''), fuel]),
    gasMetric: z.enum(['ratio', 'value', 'hhi']).default('ratio'),
    reporter: iso,
    partner: iso,
    showNetwork: z.boolean(),
    gasYear: z.number().int().min(1990).max(2024),
    gasStart: z.number().int().min(1990).max(2023).default(2021),
    gasEnd: z.number().int().min(1991).max(2024).default(2024),
    synced: z.boolean().default(true),
    secondCamera: camera.default(null),
    external: z.boolean(),
    mineral: z.enum(Object.keys(materials) as [keyof typeof materials]),
    producer: iso,
    reference: iso,
    mineralYear: z.union([z.literal(2024), z.literal(2025)]),
    process: z.enum(['mine', 'refinery']),
    list: z.enum(['all', 'selection']),
    marked: z.array(safeId).max(100),
    sort: z.enum(['name', 'country', 'fuel', 'mw', 'source', 'year', 'default']),
    desc: z.boolean(),
    camera,
    linked: z.boolean(),
    inView: z.boolean(),
    area: rectangle.nullable().default(null),
  })
  .refine((value) => value.gasStart < value.gasEnd, 'Elige dos años en orden cronológico.')
  .refine((value) => !value.inView || !value.area, 'Solo se admite un ámbito geográfico.')
  .refine(
    (value) =>
      value.a !== value.b &&
      value.producer !== value.reference &&
      value.partner !== 'TOTAL' &&
      value.monthlyPartner !== 'TOTAL',
    'Elige dos territorios distintos y un socio concreto.',
  )
const sceneSchema = z.object({
  mode: z.enum(['atlas', 'compare', 'book', 'relations', 'observatory', 'laboratory']),
  workspace: z.boolean().default(false),
  relations: relationsSchema.default(startRelations),
  watch: observatorySchema.default(startWatch),
  lab: labSchema.default(startLab),
  profile: z.boolean().default(false),
  focus: safeId.nullable(),
  pinned: safeId.nullable().default(null),
  camera,
  filters,
  comparison,
  map: z.object({ roads: z.boolean(), depth: z.boolean(), places: z.boolean(), relief: z.boolean() }),
  story: z.number().int().min(0).max(2),
  event: z.union([z.literal(0), z.literal(1)]),
  storyCamera: camera,
})
export type Scene = z.infer<typeof sceneSchema>
export type Filters = z.infer<typeof filters>
export type Comparison = z.infer<typeof comparison>
export type Topic = Comparison['topic']
export type Mode = Scene['mode']
// Use the very same key order as readNotebook. Draft conflict detection
// compares serialized snapshots, including a statistical view’s inactive defaults.
export const initial: Scene = sceneSchema.parse({
  mode: 'atlas',
  workspace: false,
  relations: startRelations,
  watch: startWatch,
  lab: startLab,
  profile: false,
  focus: SINES_PORT,
  pinned: null,
  camera: null,
  filters: {
    scope: 'sines',
    layers: ['port', 'plant'],
    territory: '',
    region: '',
    fuels: null,
    dates: 'all',
    from: 1896,
    to: 2020,
    minimum: 0,
    maximum: 22500,
    visible: false,
    area: null,
  },
  comparison: {
    monthlyPartner: 'DZA',
    monthlyReporter: 'ESP',
    monthlyYear: 2023,
    monthlyPeriod: 0,
    monthlyMeasure: 'lng',
    topic: 'power',
    a: 'ESP',
    b: 'PRT',
    fuel: '',
    reporter: 'ESP',
    partner: 'DZA',
    gasMetric: 'ratio',
    showNetwork: false,
    gasYear: 2023,
    gasStart: 2021,
    gasEnd: 2024,
    synced: true,
    secondCamera: null,
    external: true,
    mineral: 'copper',
    producer: 'CHL',
    reference: 'PER',
    mineralYear: 2025,
    process: 'mine',
    marked: [],
    list: 'all',
    sort: 'default',
    desc: false,
    camera: null,
    linked: false,
    inView: false,
    area: null,
  },
  map: { roads: true, depth: true, places: true, relief: true },
  story: 0,
  event: 1,
  storyCamera: null,
} satisfies Scene)

// A world copy can extend beyond ±180°. Keep western longitude canonical,
// and let the eastern edge extend past the dateline for Pacific selections.
export function studyArea([left, bottom, right, top]: Bounds): Bounds {
  const west = normalizeLon(left)
  const span = right < left ? right + 360 - left : right - left
  return [west, bottom, west + Math.min(span, 360), top]
}

// Public snapshots exclude searches and selections from inactive statistical desks.
// Browser history retains them, so switching sections during research stays useful.
export function publicScene(scene: Scene): Scene {
  if (scene.mode === 'observatory') {
    const { watch } = scene
    if (watch.section === 'purchasing') {
      const income =
        watch.income.basis === 'world' || (watch.income.basis === 'auto' && watch.area !== 'ESP')
          ? { ...watch.income, deflator: initial.watch.income.deflator }
          : { ...watch.income, peer: '' }
      return {
        ...initial,
        mode: scene.mode,
        watch: { ...initial.watch, area: watch.area, id: watch.id, section: watch.section, income },
      }
    }
    const safe =
      watch.section === 'monitor'
        ? {
            ...initial.watch,
            area: watch.area,
            id: watch.id,
            section: watch.section,
            board: watch.board.preset === 'custom' ? watch.board : { ...watch.board, series: [] },
          }
        : {
            ...watch,
            ...(watch.section === 'catalog'
              ? {}
              : {
                  filter: '',
                  topic: 'all' as const,
                  frequency: 'all' as const,
                  review: 'all' as const,
                  global: false,
                }),
            board: initial.watch.board,
            income: initial.watch.income,
          }
    return { ...initial, mode: scene.mode, watch: safe }
  }
  if (scene.mode === 'laboratory') {
    const lab =
      scene.lab.panel === 'goods'
        ? { ...initial.lab, panel: scene.lab.panel, goods: scene.lab.goods }
        : { ...scene.lab, goods: initial.lab.goods }
    return { ...initial, mode: scene.mode, lab }
  }
  return { ...scene, watch: initial.watch, lab: initial.lab }
}
export function fixedScene(scene: Scene, bounds?: Bounds): Scene {
  if (!bounds) return scene
  const area = studyArea(bounds)
  if (scene.mode === 'atlas' && scene.filters.visible) {
    return { ...scene, filters: { ...scene.filters, visible: false, area } }
  }
  if (scene.mode === 'compare' && scene.comparison.topic === 'power' && scene.comparison.inView) {
    return { ...scene, comparison: { ...scene.comparison, inView: false, area } }
  }
  return scene
}

export function profileCode(s: Scene) {
  return s.mode === 'atlas' && s.profile && !s.focus && s.filters.territory !== 'unknown'
    ? s.filters.territory
    : ''
}

const revisionSchema = z.string().regex(/^[0-9a-f]{12}$/)
export const noteKinds = {
  fact: 'Hallazgo',
  question: 'Pregunta',
  hypothesis: 'Hipótesis',
  source: 'Referencia',
} as const
export const stages = { draft: 'En estudio', check: 'Por contrastar', reviewed: 'Revisada' } as const
export const validLink = (value: string) => {
  try {
    const u = new URL(value)
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password
  } catch {
    return false
  }
}
const annotation = z.object({
  id: safeId,
  date: z.string().datetime(),
  kind: z.enum(['fact', 'question', 'hypothesis', 'source']),
  text: z.string().trim().min(1).max(2400),
  quote: z.string().max(2400).optional(),
  url: z
    .string()
    .max(1400)
    .refine(validLink, 'Usa una dirección web HTTP o HTTPS sin credenciales.')
    .optional(),
})
export const studySchema = z.object({
  project: z.string().trim().max(64).default(''),
  starred: z.boolean().default(false),
  tags: z.array(z.string().trim().min(1).max(28)).max(12).default([]),
  stage: z.enum(['draft', 'check', 'reviewed']).default('draft'),
  comments: z
    .array(annotation)
    .max(80)
    .refine((v) => new Set(v.map((c) => c.id)).size === v.length)
    .default([]),
  updated: z.string().datetime().optional(),
})
export type Study = z.infer<typeof studySchema>
export type Annotation = z.infer<typeof annotation>
const savedSnapshot = z.object({
  bounds: z
    .tuple([z.number(), latitude, z.number(), latitude])
    .refine(([w, s, e, n]) => n > s && e > w && e - w < 3600)
    .optional(),
  title: z.string().trim().min(1).max(96),
  date: z.string().datetime(),
  revision: revisionSchema,
  scene: sceneSchema.refine((s) => !s.workspace, 'Guarda una consulta, no el índice.'),
})
export const savedSchema = savedSnapshot.extend({
  id: safeId,
  note: z.string().max(5000).default(''),
  caveat: z.string().max(1000).default(''),
  study: studySchema.optional(),
  pair: z.object({ label: z.string().trim().min(1).max(96), right: savedSnapshot }).optional(),
})
export const maxEntries = 300
export const maxArchiveBytes = 16_000_000
export function newViewId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
export const notebookSchema = z
  .object({ format: z.literal('geomap/1'), entries: z.array(savedSchema).max(maxEntries) })
  .refine(
    ({ entries }) => new Set(entries.map((row) => row.id)).size === entries.length,
    'Vistas repetidas',
  )
export type SavedView = z.infer<typeof savedSchema>
export const localKey = 'geomap.notebook.v1'
export { sessionKey }
const delta = <T extends object>(s: T, d: T) =>
  Object.fromEntries(
    Object.entries(s).filter(([k, v]) => JSON.stringify(d[k as keyof T]) !== JSON.stringify(v)),
  )

export function encodeScene(scene: Scene, revision: string, base: string) {
  const u = new URL(base)
  u.hash = ''
  u.search = ''
  u.searchParams.set('v', revisionSchema.parse(revision))
  const safe = sceneSchema.parse(scene)
  const d = delta(safe, initial)
  if (d.filters) d.filters = delta(safe.filters, initial.filters)
  if (d.comparison) d.comparison = delta(safe.comparison, initial.comparison)
  if (d.relations) d.relations = delta(safe.relations, initial.relations)
  if (d.watch) {
    const w = delta(safe.watch, initial.watch)
    if (w.board) w.board = delta(safe.watch.board, initial.watch.board)
    if (w.income) w.income = delta(safe.watch.income, initial.watch.income)
    d.watch = w
  }
  if (d.lab) {
    const lab = delta(safe.lab, initial.lab)
    if (lab.goods) lab.goods = delta(safe.lab.goods, initial.lab.goods)
    d.lab = lab
  }
  for (const key of ['map', 'comparison', 'filters', 'relations', 'watch', 'lab'])
    if (d[key] && !Object.keys(d[key]).length) delete d[key]
  if (Object.keys(d).length) u.searchParams.set('vista', JSON.stringify(d))
  if (u.protocol === 'file:' || portable) {
    u.hash = u.search.slice(1)
    u.search = ''
  }
  return u.toString()
}

export function decodeScene(url: string): { revision?: string; scene: Scene } {
  const u = new URL(url)
  if ((u.protocol === 'file:' || portable) && u.hash) u.search = u.hash.slice(1)
  const raw = u.searchParams.get('vista')
  if ((raw?.length ?? 0) > 10000) throw new Error('Vista demasiado larga')
  const s = raw ? JSON.parse(raw) : {}
  if (typeof s !== 'object' || s === null || Array.isArray(s)) throw new Error('Vista inválida')
  const scene = sceneSchema.parse({
    ...initial,
    ...s,
    filters: { ...initial.filters, ...s.filters },
    comparison: { ...initial.comparison, ...s.comparison },
  })
  return {
    scene,
    revision: u.searchParams.has('v') ? revisionSchema.parse(u.searchParams.get('v')) : undefined,
  }
}
export const noFilters: Filters = { ...initial.filters, scope: 'world' }

export function readNotebook(): SavedView[] {
  const s = localStorage.getItem(localKey)
  return s ? notebookSchema.parse(JSON.parse(s)).entries : []
}

export function readStart(): { scene: Scene; revision?: string; error?: string } {
  try {
    if (
      !((location.protocol === 'file:' || portable) && location.hash) &&
      !new URL(location.href).searchParams.has('v') &&
      !new URL(location.href).searchParams.has('vista')
    ) {
      const url = localStorage.getItem(sessionKey)
      if (url) return decodeScene(url)
    }
    return decodeScene(location.href)
  } catch {
    return { scene: initial, error: 'No se pudo interpretar la vista. Se ha abierto Sines.' }
  }
}
export function archive(entries: SavedView[], withNotes = false) {
  const checked = notebookSchema.parse({
    format: 'geomap/1',
    entries: entries.map(({ note, caveat, study, ...item }) =>
      withNotes ? { ...item, note, caveat, ...(study ? { study } : {}) } : item,
    ),
  })
  for (const entry of checked.entries) {
    entry.scene = publicScene(entry.scene)
    if (entry.pair) entry.pair.right.scene = publicScene(entry.pair.right.scene)
  }
  return { ...checked, exportedWith: release }
}
