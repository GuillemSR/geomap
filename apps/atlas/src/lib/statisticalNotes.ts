import type { Manifest, Catalogue } from './model'
import type { Scene } from './scene'
import type { DeskData } from '../observatory/model'
import type { Evidence } from '../observatory/evidence'
import { powerStudy, studyById } from '../laboratory/studies'
import { releaseText } from './release'

// Avoid an extra download when naming a view. Only the edition already
// displayed can supply its territory and series names synchronously.
const known = new WeakMap<Manifest, Pick<DeskData, 'catalog' | 'towns' | 'townLabels'>>()
export function registerNames(manifest: Manifest, { catalog, towns, townLabels }: DeskData) {
  known.set(manifest, { catalog, towns, townLabels })
}
export function statistical(scene: Scene) {
  return scene.mode === 'observatory' || scene.mode === 'laboratory'
}
export function statisticalTitle(data: Catalogue, s: Scene) {
  const d = known.get(data.manifest)
  const name = (id: string) =>
    d?.catalog.areas[id] ??
    d?.catalog.aggregates[id] ??
    d?.catalog.zones[id]?.[0] ??
    d?.townLabels?.[id] ??
    d?.towns[id]?.[0] ??
    data.countries[id]?.name ??
    id
  if (s.mode === 'laboratory') {
    const { area, peer, study, panel, period } = s.lab
    if (panel === 'goods') {
      const q = s.lab.goods
      return [
        q.side === 'imports' ? 'Importaciones' : 'Exportaciones',
        name(q.market),
        'HS22 ' + (q.product || q.chapter),
        q.year,
      ].join(' · ')
    }
    const topic = panel === 'power' ? powerStudy : studyById(study)
    return [
      panel === 'test' ? 'Escenario' : '',
      topic.title,
      [name(area), peer && name(peer)].filter(Boolean).join(' y '),
      /^\d{4}$/.test(period) && period,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const q = s.watch
  if (q.section === 'purchasing') {
    const { basis, peer, start, end } = q.income
    return [
      'Poder de compra',
      name(q.area),
      basis === 'world' && peer && name(peer),
      start !== 'auto' && start,
      end !== 'auto' && end,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  if (q.section === 'monitor')
    return [
      'Seguimiento',
      name(q.area),
      q.board.peer && name(q.board.peer),
      q.board.cut !== 'last' && q.board.cut,
    ]
      .filter(Boolean)
      .join(' · ')
  const label = (id: string) => d?.catalog.indicators.find((m) => m.id === id)?.title ?? id
  const part =
    q.section === 'age'
      ? 'Pirámide de población'
      : q.section === 'catalog'
        ? 'Catálogo de series'
        : q.section === 'cross'
          ? q.against
            ? [label(q.id), label(q.against)].join(' × ')
            : 'Cruce · ' + label(q.id)
          : (q.section === 'territory' ? 'Mapa · ' : '') + label(q.id)
  const period =
    q.section === 'age'
      ? q.ageYear
      : q.section === 'cross'
        ? q.crossAt
        : q.section === 'catalog'
          ? ''
          : q.at
  return [name(q.area), part, /^\d/.test(period) && period].filter(Boolean).join(' · ')
}
export async function statisticalEvidence(manifest: Manifest, scene: Scene): Promise<Evidence> {
  if (!manifest.files['ob-catalog'])
    throw Error('Esta edición es anterior al Observatorio y al Laboratorio.')
  if (scene.mode === 'laboratory') {
    if (scene.lab.panel === 'goods') {
      const [{ goodsEvidence }, { selection }] = await Promise.all([
        import('../goods/evidence'),
        import('../goods/analysis'),
      ])
      return goodsEvidence(await selection(manifest, scene.lab.goods), manifest)
    }
    const [{ labEvidence }, { research }] = await Promise.all([
      import('../laboratory/evidence'),
      import('../laboratory/reader'),
    ])
    return labEvidence(await research(manifest, scene.lab))
  }
  const [{ evidence }, { loadView }] = await Promise.all([
    import('../observatory/evidence'),
    import('../observatory/reader'),
  ])
  return evidence(await loadView(manifest, scene.watch))
}
export async function statisticalPage(manifest: Manifest, scene: Scene) {
  const e = await statisticalEvidence(manifest, scene)
  return {
    heading: [e.title, e.subtitle].filter(Boolean).join(' · '),
    findings: e.facts,
    sources: [
      ...new Set([
        ...e.references,
        'GeoMap · ' +
          (scene.mode === 'observatory' ? 'Observatorio nacional' : 'Laboratorio') +
          ' · edición ' +
          manifest.revision,
        releaseText,
      ]),
    ],
    limit: e.caveats.filter(Boolean).join(' '),
  }
}
