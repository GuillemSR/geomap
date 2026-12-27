import { useState } from 'react'
import { ArrowRight, BookOpen, Download, Search, X } from 'lucide-react'
import type { Manifest } from '../lib/model'
import type { Update } from './config'
import { seriesView } from './config'
import type { EditionView } from './reader'
import { readSeries } from './reader'
import type { Indicator, Timeline } from './model'
import { freqLabels, labels } from './model'
import { decimal, details, level, nameOf, readout, stamp } from './analysis'
import { availableTargets, catalogRows, localStatus } from './routes'
import { AreaPicker, Choices, Field, Layer, SeriesSource } from './Picker'
import { downloadCatalog } from './download'

export function Registry({
  manifest,
  view,
  update,
  filter,
}: {
  manifest: Manifest
  view: EditionView
  update: Update
  filter: string
}) {
  const [detail, setDetail] = useState<Indicator>()
  const [pick, setPick] = useState<{ item: Indicator; timeline: Timeline }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [limit, more] = useState(60)
  const { q, d } = view
  const { catalog: c } = d
  const rows = catalogRows(d, q)
  const place = nameOf(d, q.area)
  async function open(item: Indicator) {
    if (d.now[q.area]?.[item.id]) {
      update({ ...seriesView(item.id), peers: [], filter: '' })
      return
    }
    setError('')
    setBusy(true)
    try {
      const data = await readSeries(manifest, item.id)
      setPick({ item, timeline: data })
    } catch {
      setError('La serie no se ha podido abrir. Vuelve a intentarlo.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="ob-card ob-registry">
      <div className="ob-row ob-start">
        <div>
          <p className="ob-cap">
            Edición {c.version} · Corte {c.vintage.split('-').reverse().join('/')}
          </p>
          <h2>Catálogo de series</h2>
        </div>
        <div className="ob-actions">
          <button
            type="button"
            className="ob-quiet"
            onClick={() => downloadCatalog(view, manifest.revision)}
          >
            <Download size={15} />
            Catálogo completo · CSV
          </button>
          <button
            type="button"
            className="ob-action"
            disabled={!rows.length}
            onClick={() => downloadCatalog(view, manifest.revision, rows)}
          >
            <Download size={15} />
            Selección · CSV
          </button>
        </div>
      </div>
      <div className="ob-registry-stats">
        <div>
          <strong>{decimal(c.indicators.length, 0)}</strong> indicadores
        </div>
        <div>
          <strong>{decimal(c.totals.observations, 0)}</strong> observaciones
        </div>
        <div>
          <strong>{c.totals.countries}</strong> países y territorios
        </div>
        <div>
          <strong>{decimal(c.totals.towns, 0)}</strong> municipios
        </div>
      </div>
      <div className="ob-filters">
        <div className="ob-search">
          <Search size={16} />
          <input
            aria-label="Buscar series"
            type="text"
            value={filter}
            maxLength={80}
            placeholder="Busca un indicador, proveedor o código"
            onChange={(e) => {
              update({ filter: e.currentTarget.value })
              more(60)
            }}
          />
          {filter && (
            <button
              type="button"
              aria-label="Borrar filtro"
              className="ob-icon"
              onClick={() => update({ filter: '' })}
            >
              <X size={14} />
            </button>
          )}
        </div>
        <Field
          label="Tema del catálogo"
          value={q.topic}
          onChange={(topic) => {
            update({ topic })
            more(60)
          }}
          options={[
            { id: 'all', label: 'Todos los temas' },
            ...Object.entries(c.topics).map(([id, label]) => ({ id: id as typeof q.topic, label })),
          ]}
        />
        <Choices
          compact
          label="Disponibilidad de la serie"
          value={q.global ? 'all' : 'here'}
          items={[
            { id: 'here', label: place },
            { id: 'all', label: 'Todo el catálogo' },
          ]}
          action={(k) => {
            update({ global: k === 'all' })
            more(60)
          }}
        />
      </div>
      <div className="ob-filters ob-audit">
        <Choices
          compact
          label="Frecuencia estadística"
          value={q.frequency}
          action={(frequency) => {
            update({ frequency })
            more(60)
          }}
          items={[
            { id: 'all', label: 'Todas' },
            { id: 'A', label: 'Anual' },
            { id: 'Q', label: 'Trimestral' },
            { id: 'M', label: 'Mensual' },
          ]}
        />
        <Field
          label="Cobertura del territorio"
          value={q.review}
          onChange={(review) => {
            update({ review })
            more(60)
          }}
          options={[
            { id: 'all', label: 'Todas las publicaciones' },
            { id: 'current', label: 'Alcanzan el último periodo' },
            { id: 'lag', label: 'Terminan antes' },
            { id: 'flag', label: 'Con nota estadística' },
          ]}
        />
        {(q.review !== 'all' || q.frequency !== 'all' || q.topic !== 'all' || filter) && (
          <button
            type="button"
            className="ob-quiet"
            onClick={() => {
              update({ filter: '', topic: 'all', frequency: 'all', review: 'all' })
              more(60)
            }}
          >
            Limpiar filtros
          </button>
        )}
      </div>
      <div className="ob-note-line">
        <span role="status">{rows.length} series</span>
        <span>El último periodo se compara dentro de la misma serie y nivel territorial.</span>
      </div>
      {error && (
        <p role="alert" className="ob-warning">
          {error}
        </p>
      )}
      <div className="ob-registry-table">
        <table>
          <caption className="ob-sr">Cobertura y fuente de las series</caption>
          <thead>
            <tr>
              <th>Indicador</th>
              <th>Fuente y frecuencia</th>
              <th>Cobertura total</th>
              <th>Último valor</th>
              <th>Ficha</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((m) => {
              const last = localStatus(d, m, q.area)
              const provider = c.sources[m.source].provider
              const coverage = availableTargets(m)
                .map((scope) => {
                  const n = m.ranges[scope]![0]
                  return scope === 'world'
                    ? n === 1
                      ? '1 país'
                      : n + ' países'
                    : labels[scope] + ' · ' + decimal(n, 0)
                })
                .join(' / ')
              return (
                <tr key={m.id}>
                  <th>
                    <button type="button" onClick={() => void open(m)} disabled={busy}>
                      {m.title}
                      <ArrowRight size={14} />
                    </button>
                    <small>
                      {c.topics[m.topic]} · {m.unit}
                    </small>
                  </th>
                  <td>
                    {provider}
                    <small>{freqLabels[m.freq]}</small>
                  </td>
                  <td>
                    {stamp(m.first)}
                    {m.last !== m.first ? ' – ' + stamp(m.last) : ''}
                    <small>{coverage}</small>
                  </td>
                  <td>
                    {last ? (
                      <>
                        <b>{readout(last.value, m)}</b>
                        <small>{stamp(last.period)}</small>
                        {last.behind && (
                          <small className="ob-lag">Serie hasta {stamp(last.through)}</small>
                        )}
                        {last.flags && <small>{details(c, last.flags)}</small>}
                      </>
                    ) : (
                      <button
                        className="ob-quiet"
                        type="button"
                        disabled={busy}
                        onClick={() => void open(m)}
                      >
                        Ver cobertura
                      </button>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ob-icon"
                      aria-label={'Ficha de ' + m.title + ' · ' + provider}
                      onClick={() => setDetail(m)}
                    >
                      <BookOpen size={16} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!rows.length && (
          <div className="ob-empty">
            Ninguna serie coincide con la selección.
            <button
              type="button"
              className="ob-quiet"
              onClick={() =>
                update({ filter: '', topic: 'all', global: true, review: 'all', frequency: 'all' })
              }
            >
              Ver todo el catálogo
            </button>
          </div>
        )}
        {rows.length > limit && (
          <button type="button" className="ob-more" onClick={() => more(limit + 80)}>
            Mostrar más series
          </button>
        )}
      </div>
      {detail && (
        <Layer
          title={detail.title}
          subtitle={c.topics[detail.topic] + ' · ' + detail.unit}
          close={() => setDetail(undefined)}
        >
          <SeriesSource area={q.area} catalog={c} m={detail} />
        </Layer>
      )}
      {pick && (
        <AreaPicker
          d={d}
          area={q.area}
          timeline={pick.timeline}
          indicator={pick.item}
          close={() => setPick(undefined)}
          select={(a) => {
            update({
              ...seriesView(pick.item.id),
              area: a,
              eu: false,
              district: level(a) === 'town' ? 'province' : 'country',
              filter: '',
              peers: [],
            })
            setPick(undefined)
          }}
        />
      )}
    </section>
  )
}
