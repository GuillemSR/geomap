import type { BoardQuery, Watch } from './config'
import type { DeskData, Indicator, Observation, Timeline, Cell } from './model'
import { freqLabels, originalCode, subjects } from './model'
import {
  details,
  annualPeriod,
  formatDelta,
  hasBreak,
  level,
  lookup,
  metricUnit,
  nameOf,
  point,
  quantity,
  reason,
  stamp,
} from './analysis'
import { leading, ordered } from './routes'
import type { Evidence } from './evidence'
import type { ExportValue } from './download'
import type { EditionView } from './reader'

export const presets = {
  general: 'Vista general',
  profile: 'Panorama por áreas',
  world: 'Comparación internacional',
  households: 'Hogares y vivienda',
  state: 'Presupuesto e impuestos',
  industry: 'Producción y empleo',
  energy: 'Electricidad',
  climate: 'Energía y medio ambiente',
  custom: 'Mi selección',
} as const
type Preset = BoardQuery['preset']
const profiles: Record<Exclude<Preset, 'general' | 'custom' | 'profile'>, string[]> = {
  world: [
    'growth-imf',
    'person-imf',
    'inflation-imf',
    'unemployment',
    'gov-balance',
    'debt',
    'current-imf',
    'energy-dependence',
    'greenhouse-pc',
    'population',
  ],
  households: [
    'es-earnings',
    'es-cpi',
    'es-core',
    'es-saving',
    'es-hpi',
    'es-home-sales',
    'es-affordability',
    'es-effort',
    'es-euribor',
    'es-term',
    'es-pension-avg',
  ],
  state: [
    'es-gdp',
    'es-revenue-eur',
    'es-spending-eur',
    'es-balance',
    'es-debt',
    'es-tax',
    'es-tax-irpf',
    'es-tax-vat',
    'es-tax-profits',
    'es-contributions-eur',
  ],
  industry: [
    'es-growth',
    'es-industry-change',
    'es-services-change',
    'es-construction-change',
    'es-farm-change',
    'es-employed',
    'es-unemployment',
    'es-affiliated',
    'es-contracts',
    'es-permanent',
  ],
  energy: [
    'power-generated',
    'power-demand',
    'power-net',
    'power-clean-share',
    'power-renew-share',
    'power-intensity',
  ],
  climate: [
    'energy-dependence',
    'energy-intensity',
    'clean-final',
    'primary-use',
    'power-use',
    'greenhouse-pc',
    'industry-carbon',
    'transport-carbon',
    'stress',
    'forest',
  ],
}
// One explicit first choice per subject, with the territory's usual order for sparse coverage.
export function panorama(d: DeskData, area: string) {
  const preferred =
    area === 'ESP'
      ? [
          'es-growth',
          'es-unemployment',
          'es-cpi',
          'es-tax',
          'es-debt',
          'es-pop',
          'es-saving',
          'es-hpi',
          'es-euribor',
          'es-gen-solar',
          'es-water',
          'es-current',
        ]
      : [
          'growth-imf',
          'unemployment',
          'inflation-imf',
          'tax-ratio',
          'debt',
          'population',
          'life',
          'water-access',
          'credit',
          'energy-dependence',
          'greenhouse-pc',
          'current',
        ]
  const choices = ordered(d, area)
  return subjects.flatMap((topic) => {
    const candidates = choices.filter((m) => m.topic === topic)
    const m = candidates.find((item) => preferred.includes(item.id)) ?? candidates[0]
    return m ? [m.id] : []
  })
}
function list(d: DeskData, area: string, preset: Preset) {
  if (preset === 'profile') return panorama(d, area)
  if (preset === 'general') {
    if (area === 'ESP')
      return [
        'es-growth',
        'es-unemployment',
        'es-affiliated',
        'es-cpi',
        'es-core',
        'es-hpi',
        'es-debt',
        'es-tax',
        'es-pop',
        'es-gen-solar',
      ]
    return leading(d, area, 10).map((m) => m.id)
  }
  if (preset === 'custom') return []
  if (area === 'ESP' && preset === 'energy')
    return [
      'es-gen-wind',
      'es-gen-hydro',
      'es-gen-solar',
      'es-gen-thermal',
      'es-gen-nuclear',
      'es-gen-combined',
      'es-gen-coal',
      'power-generated',
      'power-clean-share',
      'power-net',
    ]
  if (area !== 'ESP') {
    if (preset === 'state')
      return [
        'gov-income',
        'gov-expense',
        'gov-balance',
        'debt',
        'primary-balance',
        'tax-ratio',
        'tax-oecd-income',
        'tax-oecd-social',
        'tax-oecd-property',
        'tax-oecd-products',
      ]
    if (preset === 'industry')
      return [
        'growth-imf',
        'manufacturing',
        'industry',
        'agriculture',
        'services',
        'employment',
        'unemployment',
        'youth',
        'participation',
        'productivity',
      ]
    if (preset === 'households')
      return [
        'households',
        'consumption-ppp-pc',
        'real-person',
        'eu-median-pps',
        'eu-heat',
        'eu-crowding',
        'bis-real',
        'eu-hpi',
        'inflation',
        'credit',
        'gini',
        'poverty-high',
      ]
  }
  return profiles[preset]
}
export function identifiers(d: DeskData, area: string, query: BoardQuery) {
  if (query.preset === 'custom') return query.series
  const ids = list(d, area, query.preset).filter((id) => d.now[area]?.[id])
  if (query.preset === 'general' && !ids.length) return leading(d, area, 10).map((m) => m.id)
  return ids
}
export function cutMonth(period: string) {
  if (!period) return ''
  if (period.length === 4) return period + '-12'
  return period[5] === 'Q' ? period.slice(0, 5) + String(+period[6] * 3).padStart(2, '0') : period
}
const ageInMonths = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7))
const interval = { A: 12, Q: 3, M: 1 }
export type TrackingRow = {
  m: Indicator
  t: Timeline
  own: Observation
  peer?: Observation
  gap: Cell
  gapUnit: string
  explanation: string
  latest: string
  lag: boolean
  window: Cell[]
  breaks: number[]
}
export function trackingRow(
  t: Timeline,
  m: Indicator,
  area: string,
  peer: string,
  cut: string,
  align: boolean,
): TrackingRow {
  const allowed = (i: number) => cutMonth(t.periods[i]) <= cut && lookup(t, area, i) !== null
  const last = t.periods.findLastIndex((_, i) => allowed(i))
  const common =
    align && peer ? t.periods.findLastIndex((_, i) => allowed(i) && lookup(t, peer, i) !== null) : -1
  const index = common >= 0 ? common : last
  const own = point(t, m, area, index)
  const comparison = peer ? point(t, m, peer, index) : undefined
  const latest = t.periods[last] ?? ''
  const lag = !!latest && ageInMonths(cut) - ageInMonths(cutMonth(latest)) >= 2 * interval[m.freq]
  const explanation =
    own.value === null
      ? 'Sin dato al cierre'
      : !comparison
        ? ''
        : comparison.value === null
          ? 'Sin dato en el mismo periodo'
          : /[dy]/.test(own.flags + comparison.flags)
            ? 'Definición o año de referencia distintos'
            : m.unit.includes('moneda local')
              ? 'Unidades monetarias diferentes'
              : ''
  const gap =
    own.value !== null && !explanation && comparison?.value != null ? own.value - comparison.value : null
  const gapUnit = m.unit.startsWith('%') ? 'pp' : m.unit.endsWith(' = 100') ? 'puntos' : m.unit
  const start = Math.max(0, index + 1 - 60 / interval[m.freq])
  const window = t.values[area]?.slice(start, index + 1) ?? []
  const breaks = t.periods.slice(start, index + 1).flatMap((p, i) => (hasBreak(t, m, area, p) ? [i] : []))
  return { m, t, own, peer: comparison, lag, gap, gapUnit, explanation, latest, window, breaks }
}
export type Board = {
  rows: TrackingRow[]
  unavailable: string[]
  peer: string
  cut: string
  ids: string[]
  issues: string[]
}
export async function makeBoard(
  d: DeskData,
  q: Watch,
  read: (id: string) => Promise<Timeline>,
): Promise<Board> {
  const b = q.board,
    area = q.area
  const max = d.catalog.vintage.slice(0, 7)
  const cut = b.cut === 'last' || b.cut > max ? max : b.cut
  const issues: string[] = []
  if (b.cut !== 'last' && b.cut > max)
    issues.push('El cierre posterior a la edición se ha limitado a ' + stamp(cut) + '.')
  const peer =
    b.peer !== area &&
    d.now[b.peer] &&
    (level(area) === level(b.peer) || (level(area) === 'world' && level(b.peer) === 'aggregate'))
      ? b.peer
      : ''
  if (b.peer && !peer) issues.push('La referencia no es compatible con el territorio principal.')
  const ids = identifiers(d, area, b)
  const metrics = ids.flatMap((id) => d.catalog.indicators.filter((m) => m.id === id))
  const unavailable = ids.filter((id) => !metrics.some((m) => m.id === id))
  if (unavailable.length)
    issues.push('Códigos ausentes en esta edición · ' + unavailable.join(', ') + '.')
  const rows = await Promise.all(
    metrics.map(async (m) => trackingRow(await read(m.id), m, area, peer, cut, b.policy === 'common')),
  )
  return { rows, peer, cut, ids, unavailable, issues }
}
export function monitorEvidence(view: EditionView, source: (m: Indicator) => string): Evidence {
  const { d, q } = view
  const { rows, cut, peer, issues } = view.board!
  const peerName = peer && nameOf(d, peer)
  const facts = rows.map(({ m, own, peer: b, gap, gapUnit, explanation, latest, lag }) => {
    const print = (v: Observation) =>
      [quantity(v.value, m.digits, m.unit), details(d.catalog, v.flags)].filter(Boolean).join(' · ')
    return [
      m.title,
      own.period ? stamp(own.period) : 'Sin dato al cierre',
      own.value !== null && print(own),
      own.delta !== null && 'Interanual ' + formatDelta(own.delta, m),
      b && b.value !== null && peerName + ' ' + print(b),
      gap !== null
        ? 'Diferencia ' + quantity(gap, m.digits, gapUnit, false, true)
        : b && own.period && explanation,
      latest && latest !== own.period && 'Último dato propio ' + stamp(latest),
      lag && 'Al menos dos periodos de distancia al cierre',
    ]
      .filter(Boolean)
      .join(' · ')
  })
  return {
    title: 'Seguimiento · ' + [nameOf(d, q.area), peerName].filter(Boolean).join(' y '),
    subtitle: presets[q.board.preset] + ' · Hasta ' + stamp(cut),
    facts,
    caveats: [
      'El límite se refiere al fin del periodo, con las revisiones de esta edición. Cada serie conserva su frecuencia.',
      ...(peer
        ? [
            q.board.policy === 'common'
              ? 'Último periodo compartido por fila. Si no existe, solo se muestra el dato principal.'
              : 'Último dato principal por fila. La referencia usa exactamente el mismo periodo.',
            'Diferencia = territorio principal menos referencia. Una distancia entre porcentajes se expresa en puntos porcentuales.',
          ]
        : []),
      ...issues,
    ],
    references: [...new Set(rows.map((r) => source(r.m)))],
  }
}
export function monitorCSV(view: EditionView, revision: string): ExportValue[][] {
  const { d, q } = view,
    { rows, cut, peer } = view.board!
  return [
    [
      'Edición',
      'Cierre',
      'Regla',
      'Serie',
      'Indicador',
      'Frecuencia',
      'Unidad',
      'Territorio',
      'Nombre',
      'Periodo',
      'Valor',
      'Estado',
      'Último periodo propio',
      'Año anterior',
      'Valor año anterior',
      'Cambio anual',
      'Unidad del cambio',
      'Motivo sin cambio',
      'Referencia',
      'Nombre de referencia',
      'Valor de referencia',
      'Estado de referencia',
      'Diferencia',
      'Unidad de diferencia',
      'Motivo sin diferencia',
      'Proveedor',
      'Código original',
      'Código de referencia',
      'Edición del proveedor',
      'Fuente',
      'Definición',
      'Archivos SHA-256',
    ],
    ...rows.map(({ m, own, peer: b, gap, gapUnit, explanation, latest }) => {
      const credit = d.catalog.sources[m.source]
      return [
        revision,
        cut,
        peer && q.board.policy === 'common' ? 'Último común' : 'Último propio',
        m.id,
        m.title,
        freqLabels[m.freq],
        m.unit,
        q.area,
        nameOf(d, q.area),
        own.period,
        own.value,
        details(d.catalog, own.flags),
        latest,
        own.period ? annualPeriod(own.period) : '',
        own.previous,
        own.delta,
        metricUnit(m),
        reason(own, m),
        peer,
        peer && nameOf(d, peer),
        b?.value ?? null,
        (b && details(d.catalog, b.flags)) || '',
        gap,
        gapUnit,
        explanation,
        credit.provider,
        originalCode(m, q.area),
        peer && originalCode(m, peer),
        credit.edition,
        m.url ?? credit.url,
        m.note,
        (m.inputs ?? credit.inputs)
          .map((name) => d.catalog.pins[name]?.sha256)
          .filter(Boolean)
          .join(' '),
      ]
    }),
  ]
}
