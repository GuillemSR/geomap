import { useState } from 'react'
import { BookOpen, RotateCcw } from 'lucide-react'
import { Layer, SeriesSource } from '../observatory/Picker'
import { decimal, details, quantity } from '../observatory/analysis'
import { simulate } from './simulation'
import type { Experiment, Outcome } from './simulation'
import { scenario } from './evidence'
import type { Dossier } from './analysis'
import type { WriteLab } from './config'

function Slider({
  spec,
  value,
  update,
}: {
  spec: Experiment['change']
  value: number
  update: (x: number) => void
}) {
  return (
    <label className="lab-slider">
      <span>
        {spec.label}
        <strong>
          {value} {spec.unit}
        </strong>
      </span>
      <input
        type="range"
        min={0}
        max={spec.max}
        step={spec.step}
        aria-label={spec.label}
        value={value}
        aria-valuetext={value + ' ' + spec.unit}
        onChange={(e) => update(e.currentTarget.valueAsNumber)}
      />
      <small>
        <span>0 {spec.unit}</span>
        <span>
          {spec.max} {spec.unit}
        </span>
      </small>
    </label>
  )
}
function Result({
  name,
  outcome,
  max,
  unit,
}: {
  name: string
  outcome: Outcome | null
  max: number
  unit: string
}) {
  return (
    <div className="lab-outcome">
      <div>
        <h3>{name}</h3>
        {outcome ? (
          <strong>
            {decimal(outcome.residual, 3)} <small>{unit}</small>
          </strong>
        ) : (
          <small>Sin base válida para esta hipótesis</small>
        )}
      </div>
      {outcome && (
        <>
          <div className="lab-stack" aria-hidden="true">
            <i style={{ width: (100 * outcome.residual) / max + '%' }} />
            <i style={{ width: (100 * outcome.absorbed) / max + '%' }} />
          </div>
          <div className="lab-parts">
            <span>
              Inicial <b>{decimal(outcome.initial, 3)}</b>
            </span>
            <span>
              Compensado <b>{decimal(outcome.absorbed, 3)}</b>
            </span>
            <span>
              Saldo <b>{decimal(outcome.residual, 3)}</b>
            </span>
          </div>
        </>
      )}
    </div>
  )
}
function levels(n: number, maximum: number) {
  return Array.from(new Set([0, maximum * 0.25, maximum * 0.5, maximum * 0.75, maximum, n])).sort(
    (a, b) => a - b,
  )
}
export function WhatIf({ file, write }: { file: Dossier; write: WriteLab }) {
  const [detail, show] = useState(false)
  const model = scenario(file)
  const { q, d } = file
  const names = d.catalog.areas
  if (!model) return <p className="ob-empty">Falta la serie de partida de esta simulación.</p>
  const { entry, spec, shock, area, peer } = model
  const m = entry.metric
  const max = Math.max(area?.initial ?? 0, peer?.initial ?? 0) || 1
  const cuts = levels(q.change, spec.change.max)
  const hedges = levels(q.offset, spec.offset.max)
  return (
    <>
      <div className="lab-scenario">
        <section className="lab-box lab-controls" aria-label="Supuestos">
          <div className="lab-subhead">
            <h3>Supuestos</h3>
            <button
              type="button"
              className="ob-quiet"
              onClick={() =>
                write({
                  change: spec.change.default,
                  offset: spec.offset.default,
                })
              }
            >
              <RotateCcw size={14} />
              Restablecer
            </button>
          </div>
          <Slider spec={spec.change} value={q.change} update={(change) => write({ change })} />
          <Slider spec={spec.offset} value={q.offset} update={(offset) => write({ offset })} />
          <small>Ambos países usan los mismos supuestos.</small>
        </section>
        <section className="lab-box lab-results" aria-label="Resultado hipotético">
          <span className="ob-cap">Simulación · {file.period || 'sin año'}</span>
          <h2>{spec.result}</h2>
          <div aria-live="polite" aria-atomic="true">
            <Result name={names[q.area]} outcome={area} max={max} unit={spec.unit} />
            {q.peer && <Result name={names[q.peer]} outcome={peer} max={max} unit={spec.unit} />}
          </div>
        </section>
      </div>
      <section className="lab-box lab-observed" aria-label="Dato de partida">
        <div>
          <p className="ob-cap">Serie publicada · {file.period}</p>
          <h3>{m.title}</h3>
        </div>
        {[entry.primary, entry.reference].map(
          (p) =>
            p && (
              <div key={p.area}>
                <small>{names[p.area]}</small>
                <strong>{quantity(p.value, m.digits, m.unit)}</strong>
                {p.flags && <small>{details(d.catalog, p.flags)}</small>}
              </div>
            ),
        )}
        <button type="button" className="ob-action" onClick={() => show(true)}>
          <BookOpen size={15} />
          Fuente
        </button>
      </section>
      <section className="lab-box lab-sensitivity" aria-label="Análisis de sensibilidad">
        <h3>Sensibilidad · {names[q.area]}</h3>
        {area ? (
          <>
            <p>
              {spec.result} en {spec.unit}. Elige una celda para aplicar esa combinación al escenario.
            </p>
            <table>
              <caption>
                {spec.change.label} por fila y {spec.offset.label.toLowerCase()} por columna
              </caption>
              <thead>
                <tr>
                  <th>Variación</th>
                  {hedges.map((h) => (
                    <th key={h} scope="col">
                      {decimal(h, 0)} {spec.offset.unit}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cuts.map((f) => (
                  <tr key={f}>
                    <th scope="row">
                      {decimal(f, 0)} {spec.change.unit}
                    </th>
                    {hedges.map((h) => {
                      const residual = simulate(shock, entry.primary.value, f, h)?.residual ?? null
                      const weight = (f / spec.change.max) * (1 - h / 100)
                      return (
                        <td key={h}>
                          <button
                            type="button"
                            aria-pressed={q.change === f && q.offset === h}
                            aria-label={
                              spec.change.label +
                              ' ' +
                              f +
                              ' ' +
                              spec.change.unit +
                              ', ' +
                              spec.offset.label +
                              ' ' +
                              h +
                              ' %, resultado ' +
                              decimal(residual, 3)
                            }
                            style={{
                              background: 'rgba(193, 103, 42, ' + (weight * 0.3 + 0.03) + ')',
                            }}
                            onClick={() => write({ change: f, offset: h })}
                          >
                            {decimal(residual, 3)}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p>
            Falta un valor de partida compatible con el supuesto. Consulta los límites del cálculo o
            cambia de año.
          </p>
        )}
        <p className="lab-method">
          <b>Cálculo</b> · {spec.formula} {spec.limit}
        </p>
      </section>
      {detail && (
        <Layer title={m.title} close={() => show(false)}>
          <SeriesSource catalog={d.catalog} m={m} />
        </Layer>
      )}
    </>
  )
}
