import { citeSource } from './references'
import type { SavedView, Study } from '../lib/scene'
import { studySchema, stages } from '../lib/scene'
import { saveEntries } from '../lib/store'
import { normalize } from '../lib/model'
import { titles } from '../relations/config'
import type { PageContent } from '../lib/report'

export const displayDate = (date: string, long = false) =>
  new Date(date).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: long ? 'long' : 'short',
    year: 'numeric',
  })
export const kindOf = (v: SavedView) => {
  if (v.pair) return 'Comparación guardada'
  const s = v.scene
  if (s.mode === 'observatory') return 'Observatorio'
  if (s.mode === 'laboratory' && s.lab.panel === 'goods') return 'Comercio · HS22'
  if (s.mode === 'laboratory') return s.lab.panel === 'test' ? 'Escenario · Laboratorio' : 'Laboratorio'
  if (s.mode === 'atlas') return 'Atlas'
  if (s.mode === 'relations')
    return s.relations.tab === 'corridor' && s.relations.simulation
      ? 'Escenario'
      : titles[s.relations.tab]
  if (s.mode === 'book') return 'Historia'
  return {
    power: 'Electricidad',
    monthly: 'Gas mensual',
    gas: 'Gas anual',
    minerals: 'Minerales',
    suppliers: 'Proveedores',
  }[s.comparison.topic]
}
export const studyOf = (item: SavedView) => item.study ?? studySchema.parse({})
export const matchesText = (v: SavedView, q: string) => {
  const t = studyOf(v)
  return normalize(
    [
      v.title,
      v.note,
      v.caveat,
      kindOf(v),
      v.revision,
      v.pair?.label,
      v.pair?.right.title,
      t.project,
      stages[t.stage],
      ...t.tags,
      ...t.comments.flatMap((c) => [c.text, c.quote, c.url]),
    ].join(' '),
  ).includes(normalize(q.trim()))
}
export const citation = (v: SavedView, p: PageContent, only?: string) =>
  [
    p.heading,
    ...(only ? [only] : p.findings),
    p.limit,
    ...p.sources.map(citeSource),
    'GeoMap · ' + v.revision + ' · ' + displayDate(v.date, true),
  ].join('\n')
export async function revise(item: SavedView, update: (value: Study) => Study | string) {
  return saveEntries((entries) => {
    const live = entries.find((e) => e.id === item.id)
    if (
      !live ||
      live.revision !== item.revision ||
      JSON.stringify(live.scene) !== JSON.stringify(item.scene)
    ) {
      return 'Esta vista cambió en otra pestaña. Se ha conservado la última versión.'
    }
    const next = update(studyOf(live))
    if (typeof next === 'string') return next
    const study = { ...next, updated: new Date().toISOString() }
    return entries.map((e) => (e.id === live.id ? { ...e, study } : e))
  })
}
