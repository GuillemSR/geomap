import { purchasing, type Reading } from './purchasing'
import { registerNames } from '../lib/statisticalNotes'
import type { Manifest } from '../lib/model'
import { labelAreas } from '../lib/areaNames'
import { readTable } from '../lib/data'
import type { Catalog, DeskData, Indicator, Pyramid, Snapshot, Timeline, ZoneList } from './model'
import type { Watch } from './config'
import { hasArea, level, peerAreas } from './analysis'
import { leading, ordered } from './routes'
import { makeBoard, type Board } from './tracking'
import { candidates, paired } from './joint'
import type { Group } from './joint'

export type EditionView = {
  d: DeskData
  q: Watch
  m: Indicator
  timeline: Timeline
  ages?: Pyramid
  board?: Board
  buying?: Reading
  joint?: { metric: Indicator; data: Timeline; group: Group }
  fallback?: string
}
// Share work when the summary, the notebook and a second navigation read the same edition.
// Rejecting a fetch must leave a real retry path.
const indices = new WeakMap<Manifest, Promise<DeskData>>()
const municipal = new WeakMap<Manifest, Promise<DeskData>>()
export function readIndex(manifest: Manifest, withTowns = false): Promise<DeskData> {
  const cache = withTowns ? municipal : indices
  const existing = cache.get(manifest)
  if (existing) return existing
  const result = fetchIndex(manifest, withTowns).catch((error: unknown) => {
    cache.delete(manifest)
    throw error
  })
  cache.set(manifest, result)
  return result
}
// Seventeen pairs of Spanish municipalities share a name. Keep the province
// in chart legends, exported worksheets and notebook titles, even outside the picker.
function duplicateNames(towns: ZoneList, zones: ZoneList) {
  const first = new Map<string, string>()
  const repeated = new Set<string>()
  for (const id of Object.keys(towns)) {
    const name = towns[id][0]
    const other = first.get(name)
    if (other) {
      repeated.add(id)
      repeated.add(other)
    } else first.set(name, id)
  }
  const labeled: Record<string, string> = {}
  for (const id of repeated) {
    const [name, province] = towns[id]
    labeled[id] = name + ' (' + (zones[province]?.[0] ?? province) + ')'
  }
  return labeled
}
async function fetchIndex(manifest: Manifest, withTowns: boolean): Promise<DeskData> {
  const [catalog, now, towns, other] = await Promise.all([
    readTable<Catalog>(manifest, 'ob-catalog'),
    readTable<Snapshot>(manifest, 'ob-latest-country'),
    readTable<ZoneList>(manifest, 'ob-towns'),
    withTowns ? readTable<Snapshot>(manifest, 'ob-latest-town') : undefined,
  ])
  const d = {
    catalog: { ...catalog, areas: labelAreas(catalog.areas) },
    now: other ? { ...now, ...other } : now,
    towns,
    townLabels: duplicateNames(towns, catalog.zones),
  }
  registerNames(manifest, d)
  return d
}
export function readSeries(manifest: Manifest, id: string) {
  return readTable<Timeline>(manifest, 'ob-s-' + id)
}
export async function loadView(
  manifest: Manifest,
  request: Watch,
  index?: DeskData,
): Promise<EditionView> {
  if (!manifest.files['ob-catalog'])
    throw new Error('El Observatorio está disponible desde la edición 6.0.')
  const scope = level(request.area)
  const d =
    index && (scope !== 'town' || index.now[request.area])
      ? index
      : await readIndex(manifest, scope === 'town')
  if (!hasArea(d, request.area)) throw new Error('El territorio no se encuentra en esta edición.')
  const national = scope === 'world'
  const requested = d.catalog.indicators.find((m) => m.id === request.id)
  const valid =
    requested?.ranges[scope] && (d.now[request.area]?.[request.id] || request.section === 'territory')
  const m = valid ? requested : ordered(d, request.area)[0]
  if (!m) throw new Error('El territorio carece de observaciones para este corte.')
  const ageSource = national && request.area !== 'ESP' ? 'world' : national ? request.ageSource : 'spain'
  const q: Watch = {
    ...request,
    id: m.id,
    ageSource,
    eu: request.eu && d.catalog.eu.includes(request.area),
  }
  if (scope === 'town') {
    if (q.district === 'county' && !d.towns[q.area]?.[2]) q.district = 'province'
  } else if (scope !== 'province' || q.district !== 'region') q.district = 'country'
  if (q.section === 'age' && (scope === 'town' || scope === 'county')) q.section = 'overview'
  if (!valid) {
    q.peers = []
    q.at = 'last'
    q.crossAt = 'last'
    q.against = ''
    q.surface = 'value'
    q.transform = 'level'
  }
  const options = q.section === 'cross' ? candidates(d, q, m) : []
  const second = options.find((n) => n.id === q.against) ?? options[0]
  if (second) {
    q.against = second.id
    if ((m.ranges[scope]?.[0] ?? 0) < 2 || (second.ranges[scope]?.[0] ?? 0) < 2) {
      q.sample = 'time'
    } else if (
      !request.against &&
      (m.ranges[scope]?.[1] === m.ranges[scope]?.[2] ||
        second.ranges[scope]?.[1] === second.ranges[scope]?.[2])
    ) {
      q.sample = 'places'
    }
  }
  const [timeline, ages, secondary, buying, board] = await Promise.all([
    readSeries(manifest, m.id),
    q.section === 'age' ? readTable<Pyramid>(manifest, 'ob-pyramid-' + q.ageSource) : undefined,
    second ? readSeries(manifest, second.id) : undefined,
    q.section === 'purchasing' ? purchasing(d, q, (id) => readSeries(manifest, id)) : undefined,
    q.section === 'monitor' ? makeBoard(d, q, (id) => readSeries(manifest, id)) : undefined,
  ])
  const kept = peerAreas(timeline, q).slice(1)
  const lost = q.peers.length !== kept.length
  q.peers = kept
  if (!kept.length && q.at === 'common') q.at = 'last'
  const fallback =
    q.id !== request.id
      ? 'La serie elegida no cubre el territorio. Se muestra «' + m.title + '».'
      : lost
        ? 'Se han excluido las referencias duplicadas, de otro nivel o sin datos en esta serie.'
        : undefined
  const joint =
    second && secondary
      ? { metric: second, data: secondary, group: paired(d, q, timeline, secondary) }
      : undefined
  const alternate = !!(request.against && second && second.id !== request.against)
  return {
    d,
    q,
    m,
    timeline,
    ages,
    joint,
    board,
    buying,
    fallback:
      q.section === 'monitor' || q.section === 'purchasing'
        ? undefined
        : (fallback ??
          (alternate
            ? 'La otra serie no está disponible en este territorio. Se propone «' + second.title + '».'
            : undefined)),
  }
}

export function previewIndicators(view: EditionView) {
  const { q, m, d } = view
  const picks = leading(d, q.area, 5, q.section === 'overview' ? undefined : m.topic)
  if (picks.some((p) => p.id === m.id)) return picks
  // If a second source measures the same topic, do not displace
  // another area of study just to show two releases of the same statistic.
  const rest =
    q.section === 'overview'
      ? [...picks.filter((p) => p.topic !== m.topic), ...picks.filter((p) => p.topic === m.topic)]
      : picks
  return [m, ...rest.slice(0, 4)]
}
