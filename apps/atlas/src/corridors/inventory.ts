import type { PointKey } from './config'
import { corridorCredit } from './config'
import { datesText, daysByState, gasDate, measure, pointKeys } from './model'
import type { Corridors, ObservedMonth } from './model'
import type { Relations } from '../relations/config'
import { startRelations } from '../relations/config'
import { normalize } from '../lib/model'

export type InventoryQuery = Pick<Relations, 'flowYear' | 'direction'> & {
  zone: string
  search: string
}
export function inventory(data: Corridors, q: InventoryQuery) {
  const criteria = normalize(q.search).split(/\s+/).filter(Boolean)
  const rows = pointKeys(data)
    .flatMap((key) => {
      const station = data.points[key]
      if (!station[q.direction] || (q.zone && station.country !== q.zone)) return []
      const fields = normalize(
        [
          key,
          station.name,
          station.label,
          station.operator,
          station.operatorName,
          station.country,
          station.neighbor,
          station.asset,
        ].join(' '),
      )
      if (!criteria.every((term) => fields.includes(term))) return []
      const year = measure(station, {
        ...startRelations,
        flowMonth: 0,
        flowYear: q.flowYear,
        direction: q.direction,
      })
      return [{ key, station, year }]
    })
    .sort(
      (a, b) =>
        a.station.country.localeCompare(b.station.country) ||
        a.station.name.localeCompare(b.station.name, 'es'),
    )
  const months = rows.flatMap((row) => row.year.months)
  const archived = months.filter((m) => m.available)
  const complete = archived.filter((m) => m.complete)
  return {
    rows,
    completeYears: rows.filter((row) => row.year.complete).length,
    periods: archived.length,
    completeMonths: complete.length,
    maxRate: Math.max(0, ...complete.map((m) => m.mean ?? 0)),
    zeros: archived.reduce((n, m) => n + m.zeros, 0),
    missing: archived.reduce((n, m) => n + m.calendar - m.days, 0),
    outside: months.reduce((n, m) => n + (m.available ? 0 : m.calendar), 0),
  }
}
export type Inventory = ReturnType<typeof inventory>
export type StationPeriod = Inventory['rows'][number]
export type Slot = { key: PointKey; month: number }

export function focusPoint(data: Corridors, r: Relations, point: PointKey): Partial<Relations> {
  if (r.point === point) return { camera: r.camera }
  return {
    point,
    direction: r.direction === 'exit' && data.points[point].exit ? 'exit' : 'entry',
    restricted:
      data.points[point].country === data.points[r.point].country
        ? r.restricted.filter((k) => k !== point)
        : [],
    firmLimit: null,
    lngAccess: null,
  }
}

export function detailSummary(m: ObservedMonth) {
  if (!m.available) return 'Fuera del archivo'
  const zeros = datesText(daysByState(m, 'zero'))
  const missing = datesText(daysByState(m, 'missing'))
  return [
    m.days + ' de ' + m.calendar + ' días',
    zeros && 'A cero · ' + zeros,
    missing && 'Sin medida · ' + missing,
  ]
    .filter(Boolean)
    .join('   /   ')
}

// Include partial and empty periods explicitly. An absent row must not be
// confused with either a zero or an observation outside the publication.
export function coverageRows(group: Inventory, direction: Relations['direction'], revision: string) {
  return [
    [
      'pais',
      'id_entsog',
      'punto',
      'id_operador',
      'operador',
      'red_vecina_o_gnl',
      'activo_gem',
      'sentido',
      'mes',
      'estado',
      'dias_del_mes',
      'dias_medidos',
      'dias_a_cero',
      'dias_sin_medida',
      'dias_fuera_del_archivo',
      'lista_a_cero',
      'lista_sin_medida',
      'gwh_medidos',
      'gwh_por_dia_medido',
      'max_media_7d_gwh_dia',
      'desde_max_7d',
      'hasta_max_7d',
      'simulacion_mensual',
      'edicion',
      'fuente',
    ],
    ...group.rows.flatMap(({ key, station, year }) =>
      year.months.map((m) => {
        const label = (d: number) => String(d).padStart(2, '0')
        return [
          station.country,
          key,
          station.name,
          station.operator,
          station.operatorName,
          station.neighbor,
          station.asset,
          direction === 'entry' ? 'Entrada' : 'Salida',
          gasDate(m.i, 1).slice(0, 7),
          !m.available
            ? 'Fuera del archivo'
            : m.complete
              ? 'Completo'
              : m.days
                ? 'Parcial'
                : 'Sin medida',
          m.calendar,
          m.days,
          m.zeros,
          m.available ? m.calendar - m.days : 0,
          m.available ? 0 : m.calendar,
          daysByState(m, 'zero').map(label).join('|'),
          daysByState(m, 'missing').map(label).join('|'),
          m.value,
          m.mean,
          m.peak,
          m.peakStart ? gasDate(m.i, m.peakStart) : null,
          m.peakStart ? gasDate(m.i, m.peakStart + 6) : null,
          direction === 'entry' && m.complete ? 'Sí' : 'No',
          revision,
          corridorCredit,
        ]
      }),
    ),
  ]
}
