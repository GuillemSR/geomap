import { useMemo, useState } from 'react'
import { ChartColumn, ChevronLeft, ChevronRight, Download, TableProperties } from 'lucide-react'
import { compare, notify, useAtlas } from '../lib/store'
import { gasHistory } from '../lib/queries'
import { countryName, number } from '../lib/model'
import type { GasData } from '../lib/model'
import { asFile, csv, exportGasHistory } from '../lib/exports'
import './history.css'

type Sample = ReturnType<typeof gasHistory>[number]
type Metric = 'ratio' | 'value' | 'hhi'

function reading(sample: Sample, metric: Metric) {
  if (metric === 'hhi') return sample.hhi === null ? 'No calculable' : number(sample.hhi, 4)
  if (sample.excluded) return 'Socio interno'
  if (sample.value == null) return 'Sin dato'
  if (metric === 'value') return number(sample.value / 1000, 3) + ' millones de m³'
  return sample.ratio === null ? 'No calculable' : number(sample.ratio, 2) + ' %'
}

function discontinuity(row: Sample) {
  return row.membershipChange ? 'Cambio de composición' : 'Ruptura de serie'
}

export function GasHistory({ gas }: { gas: GasData }) {
  const catalog = useAtlas((s) => s.data)
  const { reporter, partner, external, gasYear, gasMetric: metric } = useAtlas((s) => s.scene.comparison)
  const setMetric = (gasMetric: Metric) => compare({ gasMetric })
  const [table, setTable] = useState(false)
  const [hover, inspect] = useState<number>()
  const rows = useMemo(
    () => gasHistory(gas, reporter, partner, external),
    [gas, reporter, partner, external],
  )
  const index = rows.findIndex((r) => r.year === gasYear)
  const selected = rows[index]
  if (!selected) return null
  const breaks = rows.filter((s) => s.breakInSeries && !s.membershipChange)
  const calendar = rows.filter((s) => s.membershipChange).map((row) => String(row.year))
  const current = rows.find((r) => r.year === hover) ?? selected
  const peak = Math.max(1, ...rows.map((row) => row[metric] ?? 0))
  const max = metric === 'ratio' ? Math.ceil(peak / 10) * 10 : peak
  const prev = rows[index - 1]
  function difference() {
    if (!prev || selected.breakInSeries || prev.year !== selected.year - 1) return
    const a = prev[metric],
      b = selected[metric]
    if (a == null || b == null) return
    const variation = metric === 'value' ? (b - a) / 1000 : b - a
    if (metric === 'hhi')
      return `${variation > 0 ? '+' : ''}${number(variation, 4)} frente a ${prev.year}`
    return `${variation > 0 ? '+' : ''}${number(variation, metric === 'ratio' ? 2 : 3)} ${metric === 'ratio' ? 'puntos porcentuales' : 'millones de m³'} frente a ${prev.year}`
  }
  const jump = (n: number) => {
    if (!rows[n]) return
    inspect(undefined)
    compare({ gasYear: rows[n].year })
  }
  const download = () => {
    const lines = exportGasHistory(catalog, gas, reporter, partner, external)
    asFile(
      new Blob([csv(lines)], { type: 'text/csv;charset=utf-8' }),
      `geomap-gas-${partner}-${reporter}-${catalog.manifest.revision}.csv`,
    )
    notify(`Serie de ${rows.length} años preparada.`)
  }
  return (
    <section className="gas-history" aria-label="Evolución anual del gas">
      <header>
        <h2>Evolución de las importaciones</h2>
        <div className="history-switch">
          <button aria-pressed={metric === 'ratio'} onClick={() => setMetric('ratio')}>
            Cuota
          </button>
          <button aria-pressed={metric === 'value'} onClick={() => setMetric('value')}>
            Volumen
          </button>
          <button aria-pressed={metric === 'hhi'} onClick={() => setMetric('hhi')}>
            Concentración HHI
          </button>
        </div>
        <span className="spacer" />
        <button className="text-button" onClick={() => setTable(!table)}>
          {table ? (
            <>
              <ChartColumn />
              Ver gráfico
            </>
          ) : (
            <>
              <TableProperties />
              Ver serie en tabla
            </>
          )}
        </button>
        <button className="text-button" onClick={download}>
          <Download />
          Serie CSV
        </button>
      </header>
      <div className="history-readout">
        <button
          className="icon-btn"
          aria-label="Año anterior"
          disabled={index <= 0}
          onClick={() => jump(index - 1)}
        >
          <ChevronLeft />
        </button>
        <strong>{current.year}</strong>
        <button
          className="icon-btn"
          aria-label="Año siguiente"
          disabled={index === rows.length - 1}
          onClick={() => jump(index + 1)}
        >
          <ChevronRight />
        </button>
        <span className="history-pair">
          {metric === 'hhi' ? 'Todos los orígenes' : countryName(catalog.countries, partner)} →{' '}
          {countryName(catalog.countries, reporter)}
        </span>
        <b>{reading(current, metric)}</b>
        {metric === 'hhi' && current.hhi !== null && (
          <span>
            · Por volumen · 0–1 · equivale a {number(current.hhi * 10000, 0)} / 10.000 ·{' '}
            {current.supplierCount} {current.supplierCount === 1 ? 'origen' : 'orígenes'}
          </span>
        )}
        {current === selected && (
          <span className="variation">
            {selected.breakInSeries ? discontinuity(selected) : difference()}
          </span>
        )}
      </div>
      {metric === 'hhi' && (
        <p className="index-help">
          El índice Herfindahl-Hirschman suma los cuadrados de las cuotas de cada país entre 0 y 1. Un
          único proveedor obtiene 1. Dos con igual cuota obtienen 0,5. Si faltan países identificados o el
          reparto no coincide con el total, se omite el indicador.
        </p>
      )}
      {table ? (
        <div className="annual-data">
          <table className="research-table">
            <thead>
              <tr>
                <th>Año</th>
                <th>Origen · millones de m³</th>
                <th>Total · millones de m³</th>
                <th>Cuota</th>
                <th>HHI</th>
                <th>Observación</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.year} aria-selected={row === selected} onClick={() => jump(i)}>
                  <td>
                    <button>{row.year}</button>
                  </td>
                  <td>{row.value == null ? 'Sin dato' : number(row.value / 1000, 3)}</td>
                  <td>{row.total == null ? 'Sin dato' : number(row.total / 1000, 3)}</td>
                  <td>{reading(row, 'ratio')}</td>
                  <td>{reading(row, 'hhi')}</td>
                  <td>
                    {row.breakInSeries
                      ? discontinuity(row)
                      : row.excluded
                        ? 'Socio interno'
                        : row.value === 0
                          ? 'Cero publicado'
                          : row.value == null
                            ? 'Sin observación'
                            : reporter === 'EUH'
                              ? 'Suma nacional'
                              : 'Eurostat'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="annual-plot"
          role="group"
          aria-label="Serie anual. Usa las flechas y pulsa Intro para cambiar el año."
          onMouseLeave={() => inspect(undefined)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) inspect(undefined)
          }}
        >
          <div className="value-labels" aria-hidden>
            {[max, max / 2, 0].map((n) => (
              <span key={n}>
                {metric === 'hhi'
                  ? number(n, 2)
                  : metric === 'ratio'
                    ? number(n) + ' %'
                    : number(n / 1000, 1)}
              </span>
            ))}
          </div>
          <div className="annual-columns">
            {rows.map((row, i) => {
              const value = row[metric]
              const desc = `${row.year} · ${reading(row, metric)}${row.breakInSeries ? ' · ' + discontinuity(row) : ''}`
              return (
                <button
                  key={row.year}
                  aria-pressed={row === selected}
                  aria-label={desc}
                  title={desc}
                  className={row.breakInSeries ? 'break-year' : ''}
                  tabIndex={row === selected ? 0 : -1}
                  onClick={() => jump(i)}
                  onMouseEnter={() => inspect(row.year)}
                  onFocus={() => inspect(row.year)}
                  onKeyDown={(e) => {
                    const target = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: rows.length - 1 }[
                      e.key
                    ]
                    if (target === undefined) return
                    e.preventDefault()
                    const el = e.currentTarget.parentElement?.children.item(target)
                    if (el instanceof HTMLButtonElement) el.focus()
                  }}
                >
                  {value == null ? (
                    <span aria-hidden className="missing">
                      –
                    </span>
                  ) : (
                    <i
                      aria-hidden
                      className={value === 0 ? 'zero-value' : ''}
                      style={{ height: Math.max(0.7, (value / max) * 100) + '%' }}
                    />
                  )}
                  {(i === 0 || row.year % 5 === 0 || i === rows.length - 1) && <small>{row.year}</small>}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <p className="method">
        Eurostat ·{' '}
        {metric === 'hhi'
          ? 'Concentración del volumen importado en una escala de 0 a 1'
          : metric === 'ratio'
            ? 'Porcentaje del volumen total importado'
            : 'Millones de m³'}
        .{' '}
        {(reporter === 'EU27' || reporter === 'EUH') && external
          ? 'Se excluyen los intercambios internos del grupo. '
          : ''}
        {!!calendar.length && (
          <span>Cambios de composición en {new Intl.ListFormat('es').format(calendar)}. </span>
        )}
        {breaks.map((row) => (
          <span key={row.year}>
            {discontinuity(row)} en {row.year}.{' '}
          </span>
        ))}
        {!table &&
          (metric === 'hhi'
            ? 'Una raya indica que el índice no es calculable.'
            : 'Una raya indica un dato ausente o una cuota no calculable. La línea azul en la base indica un cero publicado.')}
      </p>
    </section>
  )
}
