export const subjects = [
  'accounts',
  'work',
  'prices',
  'tax',
  'public',
  'people',
  'living',
  'homes',
  'banks',
  'energy',
  'climate',
  'external',
] as const
export type Subject = (typeof subjects)[number]
export type Scope = 'world' | 'region' | 'province' | 'county' | 'town'
export type Level = Scope | 'aggregate'
export type Frequency = 'A' | 'Q' | 'M'
export type UnitChange = 'relative' | 'pp' | 'absolute'
export type Cell = number | null
export type Values = Record<string, Cell[]>
export type Indicator = {
  id: string
  topic: Subject
  title: string
  short?: string
  unit: string
  digits: number
  source: string
  code: string
  codes?: Record<string, string>
  note: string
  freq: Frequency
  change: UnitChange
  url?: string
  group?: string
  origin?: string
  breaks?: string[]
  inputs?: string[]
  first: string
  last: string
  count: number
  ranges: Partial<Record<Level, [count: number, first: string, last: string]>>
}
export function originalCode(m: Indicator, area?: string) {
  return (area && m.codes?.[area]) || m.code
}
export type Timeline = {
  periods: string[]
  values: Values
  flags?: Record<string, Record<string, string>>
}
export type RecordPoint = [period: string, value: number, previous: Cell, flags?: string]
export type Snapshot = Record<string, Record<string, RecordPoint>>
export type Credit = {
  provider: string
  title: string
  edition: string
  url: string
  credit: string
  inputs: string[]
}
export type Pin = { url: string; bytes: number; sha256: string }
export type ZoneList = Record<string, [name: string, parent: string, county?: string]>
export type AgeMeta = {
  source: string
  bins: number
  countries: number
  code: string
  note: string
}
export type Catalog = {
  version: string
  vintage: string
  parent: string
  topics: Record<Subject, string>
  flags: Record<string, string>
  areas: Record<string, string>
  eu: string[]
  aggregates: Record<string, string>
  zones: ZoneList
  sources: Record<string, Credit>
  pins: Record<string, Pin>
  audit?: Array<{
    id: string
    areas: string[]
    period?: string
    reason: string
  }>
  indicators: Indicator[]
  pyramids: Record<'world' | 'spain', AgeMeta>
  totals: {
    observations: number
    countries: number
    towns: number
    levels: Record<Exclude<Scope, 'world'>, number>
  }
}
export type Population = [men: number[], women: number[]]
export type Pyramid = Record<string, Record<string, Population>>
export type Box = [number, number, number, number]
export type Outline = [path: string, box: Box, mid: [x: number, y: number]]
export type Shapes = Record<string, Outline>
export type Maps = {
  region: Shapes
  province: Shapes
  county: Shapes
  box: Box
  missing: string[]
  insets: Record<string, Box>
}
export type DeskData = {
  catalog: Catalog
  now: Snapshot
  towns: ZoneList
  townLabels?: Record<string, string>
}
export type Observation = {
  area: string
  period: string
  value: Cell
  previous: Cell
  delta: Cell
  flags: string
  previousFlags: string
  broken: boolean
}
export type SortMode = 'high' | 'low' | 'name'
export type Transform = 'level' | 'change' | 'index'
export type Cohort = Scope | 'eu'
export const missing = 'Sin dato'
export const labels: Record<Cohort, string> = {
  world: 'Mundo',
  eu: 'Unión Europea',
  region: 'Comunidades',
  province: 'Provincias',
  county: 'Comarcas',
  town: 'Municipios',
}
export const levelLabels: Record<Level, string> = {
  world: 'País o territorio',
  aggregate: 'Agregado',
  region: 'Comunidad o ciudad autónoma',
  province: 'Provincia',
  county: 'Comarca',
  town: 'Municipio',
}
export const freqLabels: Record<Frequency, string> = {
  A: 'Anual',
  Q: 'Trimestral',
  M: 'Mensual',
}
