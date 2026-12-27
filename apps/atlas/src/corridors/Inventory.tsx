import { memo, useMemo, useRef, useState, useLayoutEffect } from 'react'
import type { KeyboardEvent } from 'react'
import { Download, CircleCheck, Info, Search } from 'lucide-react'
import { countryName, number } from '../lib/model'
import { useTable } from '../lib/data'
import { state, useAtlas, modal, relate } from '../lib/store'
import { csv, asFile } from '../lib/exports'
import { Pending } from '../relations/components'
import { energyPeriods } from '../relations/config'
import { energyText, rateText, pointKeys } from './model'
import type { Corridors } from './model'
import type { PointKey } from './config'
import { inventory, coverageRows, focusPoint, detailSummary } from './inventory'
import type { InventoryQuery, Inventory, StationPeriod, Slot } from './inventory'
import './inventory.css'

type Measure = 'days' | 'rate'
const keyOf = (year: number, month: number) =>
  month ? energyPeriods[month] + ' de ' + year : String(year)
function compact(n: number) {
  return n > 0 && n < 1 ? '<1' : number(n, 0)
}
function detail(row: StationPeriod, month: number) {
  const part = month ? row.year.months[month - 1] : row.year
  const outside = row.year.months.reduce((sum, m) => sum + (m.available ? 0 : m.calendar), 0)
  return month
    ? detailSummary(row.year.months[month - 1])
    : [
        part.days + ' de ' + part.calendar + ' días',
        part.zeros + ' a cero',
        part.calendar - part.days - outside + ' sin medida',
        outside > 0 && outside + ' fuera del archivo',
      ]
        .filter(Boolean)
        .join('   /   ')
}
type BrowserProps = {
  data: Corridors
  source: Inventory
  query: InventoryQuery
  at: Slot
  scale: Measure
  inspect: (slot: Slot | null) => void
}

function open(data: Corridors, key: PointKey, query: InventoryQuery, month: number) {
  const r = state().scene.relations
  relate({
    ...focusPoint(data, r, key),
    flowYear: query.flowYear,
    direction: query.direction,
    flowMonth: month,
    simulation: false,
  })
  modal(null)
  document.querySelector('.rd-main')?.scrollTo(0, 0)
}

const CalendarTable = memo(function CalendarTable({
  data,
  source,
  query,
  at,
  scale,
  inspect,
}: BrowserProps) {
  const { rows, maxRate } = source
  const year = query.flowYear
  const { countries } = useAtlas((s) => s.data)
  const currentQuery = useAtlas(
    (s) =>
      s.scene.relations.flowYear === query.flowYear && s.scene.relations.direction === query.direction,
  )
  const columns = year === 2026 ? 10 : 12
  const table = useRef<HTMLTableElement>(null)
  const [roving, setRoving] = useState(at)
  const active = rows.find((r) => r.key === roving.key)?.key ?? rows[0]?.key
  const activeMonth = roving.month > columns ? 0 : roving.month
  const first = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = first.current
    const selected = box?.querySelector<HTMLButtonElement>('[tabindex="0"]')
    if (!box || !selected) return
    const offset = selected.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (offset > box.clientHeight - 38) {
      const row = selected.closest('tr')
      const body = row?.parentElement
      const start = row && body ? body.children[Math.max(0, row.sectionRowIndex - 3)] : null
      if (start && body)
        box.scrollTop = start.getBoundingClientRect().top - body.getBoundingClientRect().top
    }
  }, [])
  function move(e: KeyboardEvent<HTMLButtonElement>, i: number, month: number) {
    let x = month || columns + 1,
      y = i
    switch (e.key) {
      case 'ArrowLeft':
        x--
        break
      case 'ArrowRight':
        x++
        break
      case 'ArrowDown':
        y++
        break
      case 'ArrowUp':
        y--
        break
      case 'PageDown':
        y += 7
        break
      case 'PageUp':
        y -= 7
        break
      case 'Home':
        x = 1
        if (e.ctrlKey) y = 0
        break
      case 'End':
        x = columns + 1
        if (e.ctrlKey) y = rows.length - 1
        break
      default:
        return
    }
    e.preventDefault()
    const m = Math.min(columns + 1, Math.max(1, x))
    const row = Math.min(rows.length - 1, Math.max(0, y))
    const button = table.current?.tBodies[0].rows[row].cells[m > columns ? 13 : m].querySelector('button')
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function cell(row: StationPeriod, i: number, month: number) {
    const { key, station, year: annual } = row
    const v = month ? annual.months[month - 1] : annual
    if (month > columns)
      return (
        <td key={month}>
          <span className="cv-out" aria-label="Fuera del archivo">
            —
          </span>
        </td>
      )
    const gap = !v.complete
    const rate = v.mean ?? 0
    const amount = scale === 'rate'
    const flag = gap
      ? v.days
        ? 'partial'
        : 'empty'
      : amount
        ? 'rate-' + (maxRate ? Math.round((rate / maxRate) * 4) : 0)
        : 'complete'
    const value = !v.days ? 's/d' : amount ? (gap ? '…' : compact(rate)) : v.days
    const label = [
      station.name,
      keyOf(year, month),
      ...(!v.days ? ['s/d, sin medida'] : amount && !gap ? [String(value) + ' GWh/día en la tabla'] : []),
      detail(row, month),
      energyText(v.value, 3),
      rateText(v.mean),
    ].join('. ')
    const spot = { key, month }
    return (
      <td key={month}>
        <button
          type="button"
          className={'cv-cell ' + flag}
          tabIndex={active === key && activeMonth === month ? 0 : -1}
          aria-label={label}
          aria-current={currentQuery && at.key === key && at.month === month ? true : undefined}
          onKeyDown={(e) => move(e, i, month)}
          onFocus={() => {
            setRoving(spot)
            inspect(spot)
          }}
          onMouseEnter={() => inspect(spot)}
          onClick={() => open(data, key, query, month)}
        >
          {value}
          {v.zeros > 0 && <i aria-hidden />}
        </button>
      </td>
    )
  }
  if (!rows.length)
    return (
      <p className="cv-none" role="status">
        No hay puntos con estos filtros. Prueba otro término o cambia el país.
      </p>
    )
  return (
    <div
      className="cv-table"
      ref={first}
      onMouseLeave={() => inspect(first.current?.contains(document.activeElement) ? roving : null)}
    >
      <table
        ref={table}
        aria-label={
          'Puntos por mes de ' + year + ' · ' + (scale === 'days' ? 'Días medidos' : 'Media diaria')
        }
        aria-describedby="cv-help"
      >
        <thead>
          <tr>
            <th scope="col">País / Punto</th>
            {energyPeriods.slice(1, 13).map((name) => (
              <th key={name} scope="col">
                {name.slice(0, 3)}
              </th>
            ))}
            <th scope="col">Año</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={row.key}
              className={i && row.station.country !== rows[i - 1].station.country ? 'cv-border' : ''}
            >
              <th scope="row">
                <span title={countryName(countries, row.station.country)}>{row.station.country}</span>
                {row.station.name}
              </th>
              {Array.from({ length: 12 }, (_, m) => cell(row, i, m + 1))}
              {cell(row, i, 0)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})
function Browser({ data }: { data: Corridors }) {
  const r = useAtlas((s) => s.scene.relations)
  const { countries, manifest } = useAtlas((s) => s.data)
  const [query, update] = useState<InventoryQuery>({
    flowYear: r.flowYear,
    direction: r.direction,
    zone: '',
    search: '',
  })
  const [scale, change] = useState<Measure>('days')
  const [inspect, highlight] = useState<Slot | null>(null)
  const { zone, direction, flowYear, search } = query
  const zones = useMemo(
    () =>
      Array.from(
        new Set(
          pointKeys(data)
            .filter((k) => data.points[k][direction])
            .map((k) => data.points[k].country),
        ),
      ).sort((a, b) => countryName(countries, a).localeCompare(countryName(countries, b), 'es')),
    [data, direction, countries],
  )
  const source = useMemo(() => inventory(data, query), [data, query])
  const { rows, completeYears, completeMonths, periods, zeros, missing } = source
  const at = useMemo(() => ({ key: r.point, month: r.flowMonth }), [r.point, r.flowMonth])
  function set(patch: Partial<InventoryQuery>) {
    update({ ...query, ...patch })
    highlight(null)
  }
  const current = inspect ?? at
  const row = rows.find((p) => p.key === current.key) ?? rows[0]
  const month = flowYear === 2026 && current.month > 10 ? 0 : current.month
  const v = row && (month ? row.year.months[month - 1] : row.year)
  const file = () =>
    asFile(
      new Blob([csv(coverageRows(source, direction, manifest.revision))], {
        type: 'text/csv;charset=utf-8',
      }),
      'geomap-cobertura-' + (direction === 'entry' ? 'entradas' : 'salidas') + '-' + flowYear + '.csv',
    )
  return (
    <div className="cv">
      <div className="cv-options">
        <label>
          Año de cobertura
          <select
            aria-label="Año de cobertura"
            value={flowYear}
            onChange={(e) => set({ flowYear: Number(e.target.value) })}
          >
            {[2026, 2025, 2024, 2023, 2022, 2021].map((y) => (
              <option key={y} value={y}>
                {y === 2026 ? '2026 · parcial' : y}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sentido del flujo
          <select
            aria-label="Sentido del flujo"
            value={direction}
            onChange={(e) => {
              const next = e.target.value === 'entry' ? 'entry' : 'exit'
              set({
                direction: next,
                zone: pointKeys(data).some((k) => data.points[k].country === zone && data.points[k][next])
                  ? zone
                  : '',
              })
            }}
          >
            <option value="entry">Entradas</option>
            <option value="exit">Salidas</option>
          </select>
        </label>
        <label>
          Zona de red
          <select aria-label="Zona de red" value={zone} onChange={(e) => set({ zone: e.target.value })}>
            <option value="">Todos los países</option>
            {zones.map((k) => (
              <option key={k} value={k}>
                {countryName(countries, k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Buscar punto u operador
          <span>
            <Search aria-hidden />
            <input
              type="search"
              aria-label="Buscar punto u operador"
              autoComplete="off"
              placeholder="Nombre o código"
              value={search}
              onChange={(e) => set({ search: e.target.value })}
            />
          </span>
        </label>
        <button
          className="cv-export"
          onClick={file}
          disabled={!rows.length}
          title="Descargar todos los meses de la selección"
        >
          <Download />
          CSV de la selección
        </button>
      </div>
      <div className="cv-stats" role="status">
        <div>
          <span>Puntos con año completo</span>
          <strong>
            {completeYears} <small>de {rows.length}</small>
          </strong>
        </div>
        <div>
          <span>Meses completos</span>
          <strong>
            {number(completeMonths, 0)} <small>de {number(periods, 0)}</small>
          </strong>
        </div>
        <div>
          <span>Días con flujo cero</span>
          <strong>{number(zeros, 0)}</strong>
        </div>
        <div>
          <span>Días sin medida</span>
          <strong>{number(missing, 0)}</strong>
        </div>
      </div>
      <div className="cv-legend">
        <div role="group" aria-label="Magnitud de la tabla">
          <button aria-pressed={scale === 'days'} onClick={() => change('days')}>
            Días medidos
          </button>
          <button aria-pressed={scale === 'rate'} onClick={() => change('rate')}>
            GWh/día
          </button>
        </div>
        {scale === 'days' ? (
          <span>
            <i className="complete" />
            Completo
          </span>
        ) : (
          <span title="Escala común para todos los puntos visibles. Solo se colorean períodos completos.">
            0<i className="cv-gradient" />
            {rateText(source.maxRate)}
          </span>
        )}
        <span>
          <i className="partial" />
          Parcial
        </span>
        <span>
          <i className="empty" />
          Sin medida
        </span>
        <span>
          <i className="cv-dot" />
          Incluye ceros
        </span>
        {flowYear === 2026 && (
          <span>
            <b>—</b> Fuera del archivo
          </span>
        )}
      </div>
      <CalendarTable
        key={[flowYear, direction, zone, search].join('|')}
        data={data}
        query={query}
        at={at}
        source={source}
        scale={scale}
        inspect={highlight}
      />
      {row && v && (
        <div className="cv-readout">
          <div>
            <strong>
              {row.station.name} · {keyOf(flowYear, month)}
            </strong>
            <span>
              {row.key} · {row.station.operatorName}
            </span>
          </div>
          <div>
            <strong>
              {energyText(v.value, 3)}
              {v.mean != null && ' · ' + rateText(v.mean)}
            </strong>
            <span>{detail(row, month)}</span>
          </div>
          {v.complete && direction === 'entry' ? (
            <div className="cv-valid">
              <CircleCheck aria-hidden />
              Admite simulación
            </div>
          ) : (
            <div className="cv-valid cv-view">
              <Info aria-hidden />
              Solo consulta
            </div>
          )}
        </div>
      )}
      <div id="cv-help">
        <p>
          Abre una medición con un clic o con las flechas e Intro.{' '}
          {direction === 'entry'
            ? 'Solo se puede simular con todos los días medidos.'
            : 'Las salidas sirven para observar el sentido contrario.'}{' '}
          {scale === 'rate' &&
            'Escala común para períodos completos. El detalle incluye medias de días medidos.'}
        </p>
        <p>
          ENTSOG TP · 26-12-2026 · Archivo de L. Arbolino. Los meses y días se suman por punto.
          {flowYear === 2026 ? ' Noviembre y diciembre quedan fuera del archivo.' : ''}
        </p>
      </div>
    </div>
  )
}

export function CoverageBrowser() {
  const manifest = useAtlas((s) => s.data.manifest)
  const records = useTable<Corridors>(manifest, 'corridors')
  return records.data ? <Browser data={records.data} /> : <Pending {...records} />
}
