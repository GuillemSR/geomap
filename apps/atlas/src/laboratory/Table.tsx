import { useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronRight, Search } from 'lucide-react'
import type { Observation, Indicator } from '../observatory/model'
import { clean, details, readout } from '../observatory/analysis'
import { Layer, SeriesSource } from '../observatory/Picker'
import { PlotFigure } from '../observatory/Plot'
import { startWatch } from '../observatory/config'
import { marker } from './analysis'
import type { Comparison, Dossier } from './analysis'
import type { WriteLab } from './config'

type Props = {
  file: Dossier
  write: WriteLab
  revision: string
  observe: (area: string, id: string, period: string, peer?: string) => void
}

function Spread({ row }: { row: Comparison }) {
  const { distribution: d, primary, reference } = row
  if (!d) return <span className="lab-no-spread">Menos de 5</span>
  const lo = marker(d.q25, d)!
  const hi = marker(d.q75, d)!
  const a = marker(primary.value, d)
  const b = marker(reference?.value ?? null, d)
  const reasons = [primary.value, reference?.value].some((n) => n != null && (n < d.low || n > d.high))
  return (
    <div className="lab-spread" aria-hidden="true">
      <i className="lab-extent" />
      <i className="lab-middle" style={{ left: lo + '%', width: hi - lo + '%' }} />
      <i className="lab-median" style={{ left: marker(d.median, d) + '%' }} />
      {a !== null && <i className="lab-a" style={{ left: a + '%' }} />}
      {b !== null && <i className="lab-b" style={{ left: b + '%' }} />}
      {reasons && <span>*</span>}
    </div>
  )
}
function CellValue({ obs, m, file }: { obs: Observation; m: Indicator; file: Dossier }) {
  const { flags, value } = obs
  return (
    <>
      {readout(value, m)}
      {flags && <small>{details(file.d.catalog, flags)}</small>}
    </>
  )
}
function Ranking({ file, write }: { file: Dossier; write: WriteLab }) {
  const { d, q, active } = file
  const [filter, setFilter] = useState('')
  const m = active.metric
  const needle = clean(filter)
  const names = d.catalog.areas
  const list = active.values.filter((r) => clean(names[r.area] + ' ' + r.area).includes(needle))
  return (
    <section className="lab-box lab-ranking" aria-label="Clasificación del grupo">
      <div className="lab-subhead">
        <h3>Posición en el grupo</h3>
        <span>
          {active.values.length} de {file.universe.length}
        </span>
      </div>
      <p>
        {m.unit} · {q.group === 'world' ? 'Mundo' : 'UE-27'} · {file.period}
      </p>
      <label className="lab-search">
        <Search size={14} />
        <input
          aria-label="Filtrar clasificación"
          placeholder="Filtrar por país"
          value={filter}
          onChange={(e) => setFilter(e.currentTarget.value)}
          maxLength={70}
        />
      </label>
      <div className="lab-list">
        {list.map((r) => (
          <button
            type="button"
            key={r.area}
            aria-pressed={q.peer === r.area}
            disabled={q.area === r.area}
            title={q.area === r.area ? 'País de estudio' : 'Comparar con ' + names[r.area]}
            onClick={() => write({ peer: r.area, period: file.period })}
          >
            <span>{r.rank}</span>
            <span>
              {names[r.area]}
              {r.flags && <small>{details(d.catalog, r.flags)}</small>}
            </span>
            <b>{readout(r.value, m)}</b>
          </button>
        ))}
        {!list.length && <p>No hay resultados en este grupo.</p>}
      </div>
      <small>
        Elige una fila para cambiar la referencia y mantener el año. Los empates comparten posición.
      </small>
    </section>
  )
}

export function Matrix({ file, write, observe, revision }: Props) {
  const { d, q, period, active, comparisons } = file
  const [show, setShow] = useState<Indicator>()
  const names = d.catalog.areas
  const m = active.metric
  const peers = q.peer && active.data.values[q.peer] ? [q.peer] : []
  const beyond = comparisons.some(
    ({ primary, reference, distribution: s }) =>
      s && [primary.value, reference?.value].some((n) => n != null && (n < s.low || n > s.high)),
  )
  const plot = {
    d,
    m,
    timeline: active.data,
    q: {
      ...startWatch,
      area: q.area,
      id: m.id,
      at: period,
      peers,
      span: '20' as const,
    },
  }
  const stat = active.distribution
  const who = active.primary.value !== null ? q.area : active.reference?.value != null ? q.peer : ''
  return (
    <>
      <section className="lab-box lab-matrix" aria-label="Indicadores comparables">
        <table>
          <thead>
            <tr>
              <th>Indicador · {period || 'sin año'}</th>
              <th>
                <i className="lab-a" />
                {names[q.area]}
              </th>
              {q.peer && (
                <th>
                  <i className="lab-b" />
                  {names[q.peer]}
                </th>
              )}
              <th>Distribución</th>
              <th>Mediana</th>
              <th>Con dato</th>
              <th aria-label="Documentación" />
            </tr>
          </thead>
          <tbody>
            {comparisons.map((row) => {
              const { metric, primary, reference, distribution } = row
              const selected = metric.id === m.id
              return (
                <tr key={metric.id} data-selected={selected}>
                  <th scope="row">
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => write({ focus: metric.id })}
                    >
                      <ChevronRight size={14} />
                      <span>
                        {metric.title}
                        <small>{metric.unit}</small>
                      </span>
                    </button>
                  </th>
                  <td>
                    <CellValue obs={primary} m={metric} file={file} />
                  </td>
                  {reference && (
                    <td>
                      <CellValue obs={reference} m={metric} file={file} />
                    </td>
                  )}
                  <td>
                    <Spread row={row} />
                  </td>
                  <td>{readout(distribution?.median ?? null, metric)}</td>
                  <td>
                    {row.values.length} <small>de {file.universe.length}</small>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ob-icon"
                      aria-label={'Fuente de ' + metric.title}
                      onClick={() => setShow(metric)}
                    >
                      <BookOpen size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="lab-key">
          <i aria-hidden="true" />
          La banda abarca la mitad central. La línea marca la mediana sin ponderar. Cada fila tiene su
          propia escala de mínimo a máximo.
          {beyond ? ' * Los valores exteriores al grupo se sitúan en el extremo de la escala.' : ''}
        </p>
      </section>
      <div className="lab-two">
        <section className="lab-box lab-plot" aria-label="Evolución y contexto">
          <div className="lab-subhead">
            <h3>{m.title}</h3>
            <button
              type="button"
              className="ob-link"
              disabled={!who}
              onClick={() => observe(who, m.id, period, who === q.area ? peers[0] : undefined)}
            >
              Observatorio <ArrowUpRight size={14} />
            </button>
          </div>
          {active.data.periods.includes(period) ? (
            <PlotFigure view={plot} revision={revision} />
          ) : (
            <p className="ob-empty">La serie no incluye el año seleccionado.</p>
          )}
          {stat && (
            <div className="lab-quartiles">
              {['Mínimo', 'P25', 'Mediana', 'P75', 'Máximo'].map((label, i) => (
                <span key={label}>
                  <small>{label}</small>
                  {readout([stat.low, stat.q25, stat.median, stat.q75, stat.high][i], m)}
                </span>
              ))}
            </div>
          )}
          <p className="lab-method">{m.note}</p>
        </section>
        <Ranking key={m.id + '-' + q.group} file={file} write={write} />
      </div>
      {show && (
        <Layer title={show.title} close={() => setShow(undefined)}>
          <SeriesSource catalog={d.catalog} m={show} />
        </Layer>
      )}
    </>
  )
}
