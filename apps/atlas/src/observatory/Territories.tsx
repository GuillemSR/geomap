import { useMemo, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import type { Manifest } from '../lib/model'
import type { Watch, Update } from './config'
import type { EditionView } from './reader'
import {
  decimal,
  formatDelta,
  level,
  matchingAreas,
  metricUnit,
  nameOf,
  observations,
  quantity,
  readout,
  ranked,
  resolve,
  stamp,
  clean,
} from './analysis'
import { ThematicMap } from './Map'
import { PeriodField } from './Plot'
import { Choices, Field } from './Picker'
import { labels } from './model'
import { downloadTerritory } from './download'
import { availableTargets } from './routes'

type Props = {
  view: EditionView
  manifest: Manifest
  update: Update
  chooseArea: (a: string) => void
  eligible: () => void
}
const perPage = 30
export function Territories({ view, manifest, update, chooseArea, eligible }: Props) {
  const [offset, setOffset] = useState(0)
  const [search, query] = useState('')
  const { q, m, d, timeline: t } = view
  const area = q.area
  const kind = level(area)
  const field = q.surface === 'change' ? 'delta' : 'value'
  const selected = resolve(t, q)
  const period = selected || t.periods.at(-1)!
  const codes = useMemo(() => matchingAreas(d, q), [d, q])
  const rows = useMemo(() => observations(t, m, codes, period), [t, m, codes, period])
  const r = useMemo(() => ranked(d, rows, field, q.order), [d, rows, field, q.order])
  const filter = clean(search)
  const filtered = filter
    ? r.display.filter((row) => clean([nameOf(d, row.area), row.area].join(' ')).includes(filter))
    : r.display
  const page = Math.min(offset, Math.max(0, Math.floor((filtered.length - 1) / perPage)))
  const shown = filtered.slice(page * perPage, (page + 1) * perPage)
  const max = Math.max(Math.abs(r.maximum ?? 0), Math.abs(r.minimum ?? 0), 1e-10)
  const current = rows.find((row) => row.area === area)
  const show = (v: number | null) =>
    field === 'delta' ? formatDelta(v, m) : quantity(v, m.digits, m.unit, true)
  const scope = kind === 'aggregate' ? 'world' : kind
  const scopes = availableTargets(m)
  const district: Array<{ id: Watch['district']; label: string }> = [
    { id: 'country', label: 'Toda España' },
    { id: 'region', label: 'Mi comunidad' },
  ]
  if (kind === 'town') {
    district.push({ id: 'province', label: 'Mi provincia' })
    if (d.towns[area]?.[2]) district.push({ id: 'county', label: 'Mi comarca' })
  }
  const goToArea = () => {
    query('')
    setOffset(Math.max(0, Math.floor(r.display.findIndex((row) => row.area === area) / perPage)))
  }
  const Sort = q.order === 'low' ? ArrowUp : ArrowDown
  const unit = field === 'value' ? m.unit : metricUnit(m)
  return (
    <>
      <div className="ob-territory-controls">
        <div>
          <p className="ob-cap">
            {labels[scope]} · {d.catalog.sources[m.source].provider}
          </p>
          <h2>{m.title}</h2>
        </div>
        {kind === 'world' && d.catalog.eu.includes(area) && (
          <Choices
            compact
            label="Universo de países"
            value={q.eu ? 'eu' : 'all'}
            items={[
              { id: 'all', label: 'Mundo' },
              { id: 'eu', label: 'UE-27' },
            ]}
            action={(i) => {
              setOffset(0)
              update({ eu: i === 'eu' })
            }}
          />
        )}
        {(kind === 'town' || kind === 'province') && (
          <Field
            value={q.district}
            label="Ámbito territorial"
            options={district}
            onChange={(district) => {
              setOffset(0)
              update({ district })
            }}
          />
        )}
        {scopes.length > 1 && (
          <button type="button" className="ob-action" onClick={eligible}>
            Cambiar nivel
          </button>
        )}
        <Choices
          compact
          label="Variable cartografiada"
          value={q.surface}
          action={(surface) => update({ surface })}
          items={[
            { id: 'value', label: 'Valor' },
            { id: 'change', label: 'Δ anual' },
          ]}
        />
        <PeriodField view={view} update={update} />
      </div>
      {!selected && (
        <p className="ob-warning" role="status">
          No hay observación en la referencia seleccionada. El mapa y la tabla muestran {stamp(period)},
          último periodo de la serie.
        </p>
      )}
      <div className="ob-territory-grid">
        <section className="ob-card ob-map-card">
          <div className="ob-row">
            <h3>
              {stamp(period)} · {unit}
            </h3>
            <span>
              {decimal(r.count, 0)} de {decimal(r.total, 0)} con dato
            </span>
          </div>
          <ThematicMap d={d} q={q} manifest={manifest} m={m} rows={rows} select={chooseArea} />
          <div className="ob-map-summary">
            <div>
              <span>Mediana territorial</span>
              <strong>{show(r.median)}</strong>
            </div>
            <div>
              <span>{nameOf(d, area)}</span>
              <strong>{show(current?.[field] ?? null)}</strong>
            </div>
            <div>
              <span>Posición por valor</span>
              <strong>
                {r.positions.get(area) ? r.positions.get(area) + ' / ' + decimal(r.count, 0) : 'Sin dato'}
              </strong>
            </div>
          </div>
          <p className="ob-hint">
            Cada territorio aporta una observación a la mediana. Se excluyen los agregados y los huecos.
            La posición 1 corresponde al mayor valor, con empates.
          </p>
        </section>
        <section className="ob-card ob-rank">
          <div className="ob-row">
            <label className="ob-search">
              <Search size={16} aria-hidden />
              <input
                aria-label="Filtrar clasificación"
                type="search"
                value={search}
                placeholder="Buscar por nombre o código"
                maxLength={70}
                onChange={(e) => {
                  query(e.currentTarget.value)
                  setOffset(0)
                }}
              />
            </label>
            <button
              type="button"
              className="ob-action"
              aria-label="Exportar todos los territorios a CSV"
              onClick={() => downloadTerritory(view, manifest.revision, r.display)}
            >
              <Download size={15} />
              CSV
            </button>
          </div>
          <div className="ob-note-line">
            <span>{decimal(filtered.length, 0)} territorios</span>
            <button type="button" className="ob-quiet" onClick={goToArea}>
              Localizar selección
            </button>
          </div>
          <div className="ob-rank-scroll">
            <table>
              <caption className="ob-sr">
                Clasificación por {m.title} en {stamp(period)}
              </caption>
              <thead>
                <tr>
                  <th>N.º</th>
                  <th aria-sort={q.order === 'name' ? 'ascending' : 'none'}>
                    <button
                      type="button"
                      onClick={() => {
                        update({ order: 'name' })
                        setOffset(0)
                      }}
                    >
                      Territorio
                    </button>
                  </th>
                  <th
                    aria-sort={
                      q.order === 'name' ? 'none' : q.order === 'high' ? 'descending' : 'ascending'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        update({ order: q.order === 'high' ? 'low' : 'high' })
                        setOffset(0)
                      }}
                    >
                      {field === 'delta' ? 'Δ anual' : 'Valor'} {q.order !== 'name' && <Sort size={12} />}
                    </button>
                  </th>
                  <th>{field === 'value' ? 'Δ anual' : 'Valor'}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.area} className={row.area === area ? 'selected' : ''}>
                    <td>{r.positions.get(row.area) ?? '–'}</td>
                    <th>
                      <button
                        type="button"
                        title={nameOf(d, row.area)}
                        onClick={() => chooseArea(row.area)}
                      >
                        {nameOf(d, row.area)}
                        {kind === 'town' && <span>{row.area.slice(1)}</span>}
                      </button>
                    </th>
                    <td>
                      <span
                        className="ob-table-bar"
                        style={{ width: (100 * Math.abs(row[field] ?? 0)) / max + '%' }}
                      />
                      {field === 'value' ? readout(row.value, m) : formatDelta(row.delta, m)}
                    </td>
                    <td>{field === 'delta' ? readout(row.value, m) : formatDelta(row.delta, m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p className="ob-empty">Ningún resultado para el filtro.</p>}
          </div>
          <div className="ob-page">
            <button
              type="button"
              className="ob-icon"
              aria-label="Clasificación anterior"
              disabled={!page}
              onClick={() => setOffset(page - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {filtered.length ? page * perPage + 1 : 0}–{Math.min((page + 1) * perPage, filtered.length)}{' '}
              de {decimal(filtered.length, 0)}
            </span>
            <button
              type="button"
              className="ob-icon"
              aria-label="Clasificación siguiente"
              disabled={(page + 1) * perPage >= filtered.length}
              onClick={() => setOffset(page + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </section>
      </div>
      <div className="ob-row ob-footline">
        <p>{m.note}</p>
        <button
          type="button"
          className="ob-quiet"
          disabled={current?.value == null}
          onClick={() => update({ section: 'series', at: period })}
        >
          Ver evolución <ArrowRight size={14} />
        </button>
      </div>
    </>
  )
}
