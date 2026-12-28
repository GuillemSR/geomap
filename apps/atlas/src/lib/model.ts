export type Coord = [lon: number, lat: number]
export type Bounds = [west: number, south: number, east: number, north: number]
export type Camera = { lon: number; lat: number; zoom: number }
export type Country = {
  name: string
  iso2: string
  region: string
  lon: number
  lat: number
  rank: number
  bounds: Bounds
}
export type Registry = Record<string, Country>
export const technologies: Record<string, string> = {
  Gas: 'Gas',
  Hydro: 'Hidráulica',
  Wind: 'Eólica',
  Solar: 'Solar',
  Coal: 'Carbón',
  Nuclear: 'Nuclear',
  Oil: 'Petróleo',
  Biomass: 'Biomasa',
  Waste: 'Residuos',
  Geothermal: 'Geotérmica',
  Storage: 'Almacenamiento',
  Cogeneration: 'Cogeneración',
  Petcoke: 'Coque de petróleo',
  'Wave and Tidal': 'Energía marina',
  Other: 'Otras',
}
export const materials = {
  copper: 'Cobre',
  lithium: 'Litio',
  cobalt: 'Cobalto',
  nickel: 'Níquel',
  'rare-earths': 'Tierras raras',
}
export type Mineral = keyof typeof materials
export const networkLabels = {
  gas_pipeline: 'Gasoducto',
  oil_pipeline: 'Oleoducto',
  shipping_route: 'Ruta marítima',
}
export type NetworkKind = keyof typeof networkLabels
export const layerNames = {
  port: 'Puertos',
  plant: 'Centrales eléctricas',
  gas_pipeline: 'Gasoductos',
  oil_pipeline: 'Oleoductos',
  shipping_route: 'Rutas marítimas',
}
export type Layer = keyof typeof layerNames
export type Origin = 'reviewed' | 'inside' | 'coast' | 'pending'
export interface Basic {
  id: string
  name: string
  country: string
  coord: Coord
}
export type Port = Basic & { kind: 'port'; origin: Origin; evidence: string; original: string }
export type Place = Basic & { kind: 'place'; rank: number; original: string }
export type Plant = Basic & {
  kind: 'plant'
  fuel: string
  mw: number
  year: number | null
  index: number
}
export type Network = Basic & { kind: 'line'; type: NetworkKind; path: Coord[] }
export type Facility = Plant | Port
export function isFacility(e: Entity | null | undefined): e is Facility {
  return e?.kind === 'port' || e?.kind === 'plant'
}
export type Asset = Facility | Network
export type Entity = Asset | Place
export type Match = { row: number; start: number; end: number | null }
export type PlantDetail = [
  owner: string | null,
  provider: string | null,
  year: string | null,
  source: string | null,
  rawYear: string | null,
  reported: (number | null)[],
  estimated: (number | null)[],
]
export type Manifest = {
  layer?: 'observatory'
  parent?: string
  schema: number
  revision: string
  files: Record<string, string>
  sources?: Record<string, { credit: string; license: string; sha256: string }>
}
export type WireCatalogue = {
  countries: Registry
  plants: [string, string, string, number, number, string, number, number | null][]
  ports: [string, string, string, number, number, Origin, string, string][]
  networks: [string, string, NetworkKind, Coord[]][]
  links: Record<string, Match>
  shards: number
}
export type PlaceRow = [string, string, string, number, number, number, string]
export type Catalogue = {
  /** Asset-backed screens must load the full catalogue before mounting. */
  directoryOnly?: true
  manifest: Manifest
  countries: Registry
  plants: Plant[]
  ports: Port[]
  places: Place[]
  lines: Network[]
  assets: Asset[]
  byId: Map<string, Entity>
  links: Record<string, Match>
  shards: number
}
export type GasData = {
  series: Record<string, Record<string, Record<string, number>>>
  members: string[]
  membership?: Record<string, string[]>
  uk?: Record<string, Record<string, number>>
  breaks?: Record<string, Record<string, string[]>>
  codes: Record<string, string>
}
export type MineralData = Record<Mineral, Record<string, [number, number, number | null, number | null]>>
export const SINES_PORT = 'NE_1730088897'
export const SINES_PLANT = 'WRI1023227'
export const MEDGAZ = 'gas_pipeline-18'
export const SINES_PLACE = 'PT_SINES'
export const pilotIds = [SINES_PORT, SINES_PLANT]

export function assetLabel(entity: Entity) {
  if (entity.kind === 'port') return `Puerto de ${entity.name}`
  if (entity.id === SINES_PLANT) return 'Central de Sines'
  if (entity.id === 'WRI1023234') return 'Central de Pego'
  if (entity.id === MEDGAZ) return 'Gasoducto Medgaz'
  return entity.name
}

export function entityKind(entity: Entity) {
  switch (entity.kind) {
    case 'plant':
      return 'Central eléctrica'
    case 'port':
      return 'Puerto'
    case 'place':
      return 'Localidad'
    case 'line':
      return networkLabels[entity.type]
  }
}

export function originName(entity: Entity) {
  if (entity.kind === 'plant') return 'WRI'
  if (entity.kind === 'line') return 'GeoMap'
  if (entity.id === SINES_PLACE) return 'OpenStreetMap'
  return 'Natural Earth'
}

const extra: Record<string, string> = {
  EU27: 'Unión Europea',
  TKL: 'Tokelau',
  CCK: 'Islas Cocos',
  BES: 'Caribe neerlandés',
  S19: 'Otras economías de Asia sin especificar',
  MYT: 'Mayotte',
  CXR: 'Isla de Navidad',
  SCG: 'Serbia y Montenegro',
  ANT: 'Antillas Neerlandesas',
  JPDA: 'Zona conjunta de desarrollo petrolero',
  GLP: 'Guadalupe',
  MTQ: 'Martinica',
  EUH: 'UE histórica',
  WORLD: 'Mundo',
  OTHER: 'Otros países',
  TOTAL: 'Total',
  AFR_OTH: 'Resto de África',
  AME_OTH: 'Resto de América',
  ASI_NME_OTH: 'Otros países de Asia',
  EUR_OTH: 'Resto de Europa',
  EX_SU_OTH: 'Antigua URSS, otros',
  NSP: 'Origen sin especificar',
}

export function countryName(registry: Registry, key: string) {
  return Object.hasOwn(registry, key)
    ? registry[key].name
    : Object.hasOwn(extra, key)
      ? extra[key]
      : 'Por revisar'
}

const formatters = new Map<number, Intl.NumberFormat>()
export function number(n: number, digits = 1): string {
  if (!formatters.has(digits))
    formatters.set(
      digits,
      new Intl.NumberFormat('es-ES', { maximumFractionDigits: digits, useGrouping: 'always' }),
    )
  return formatters.get(digits)!.format(n)
}
export function normalize(text: string) {
  const lower = text.toLowerCase()
  if (!/[^\p{ASCII}]/u.test(lower)) return lower.trim()
  return lower
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}
// Latin prefixes should start at a word boundary. Numeric fragments of
// identifiers and queries in scripts without spaces can also occur inside a
// name. Both inputs have already been normalised by the search index.
export function matchesTerm(text: string, word: string) {
  let index = text.indexOf(word)
  while (index >= 0) {
    if (index === 0 || !/^[a-z]/.test(word) || !/[\p{L}\p{N}]/u.test(text[index - 1])) return true
    index = text.indexOf(word, index + 1)
  }
  return false
}
export function distance(a: Coord, b: Coord) {
  const k = Math.PI / 180
  const d =
    Math.sin(((b[1] - a[1]) * k) / 2) ** 2 +
    Math.cos(a[1] * k) * Math.cos(b[1] * k) * Math.sin(((b[0] - a[0]) * k) / 2) ** 2
  return 12742.0176 * Math.asin(Math.sqrt(Math.min(1, d)))
}
export function distanceLabel(km: number) {
  return km < 1 ? `${number(km * 1000, 0)} m` : `${number(km, km < 10 ? 2 : 1)} km`
}
export function normalizeLon(lon: number) {
  return ((((lon + 180) % 360) + 360) % 360) - 180
}
export function coordLabel([x, y]: Coord) {
  x = normalizeLon(x)
  return `${number(Math.abs(y), 4)}° ${y >= 0 ? 'N' : 'S'}  ·  ${number(Math.abs(x), 4)}° ${x >= 0 ? 'E' : 'O'}`
}
export function inBounds([x, y]: Coord, [w, s, e, n]: Bounds) {
  if (y < s || y > n) return false
  if (w > e) e += 360
  const wrapped = x + 360 * Math.ceil((w - x) / 360)
  return wrapped <= e
}

// Clip a polyline against a viewport that may cross the antimeridian. A
// segment can traverse the whole viewport without a single vertex in it.
export function crossesBounds(path: Coord[], [w, s, e, n]: Bounds) {
  if (e < w) e += 360
  if (path.some((pt) => inBounds(pt, [w, s, e, n]))) return true
  const center = (w + e) / 2
  for (let i = 1; i < path.length; i++) {
    const [lon, y] = path[i - 1],
      [next, v] = path[i]
    if (Math.max(v, y) < s || Math.min(v, y) > n) continue
    const dx = normalizeLon(next - lon)
    const x = lon + 360 * Math.round((center - lon - dx / 2) / 360)
    const clip = (start: number, delta: number, lo: number, hi: number) => {
      if (delta === 0) return start >= lo && start <= hi ? [0, 1] : [1, 0]
      const a = (lo - start) / delta,
        b = (hi - start) / delta
      return [Math.min(a, b), Math.max(a, b)]
    }
    const [x0, x1] = clip(x, dx, w, e),
      [y0, y1] = clip(y, v - y, s, n)
    if (Math.max(0, x0, y0) <= Math.min(1, x1, y1)) return true
  }
  return false
}
