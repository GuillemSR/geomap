import { useState } from 'react'
import { ArrowRight, ArrowUpRight, ChevronDown, Gauge, Scale, Waves } from 'lucide-react'
import { countryName, number } from '../lib/model'
import { relate, useAtlas } from '../lib/store'
import type { Relations } from '../relations/config'
import { bulletinArchive, consumptionUrl } from './config'
import type { FlowAccount, Simulation } from './model'
import { energyText, rateText, shareText } from './model'
import './national.css'

type Props = { a: FlowAccount; r: Relations; s?: Simulation }
function Bulletin({ a, r, s }: Props) {
  const b = a.national.bulletin
  if (a.station.country !== 'ESP') return null
  if (!b)
    return (
      <div className="cp-bulletin-link">
        <span>
          El boletín español cubre de enero de 2025 a julio de 2026. Para este período faltan meses.
        </span>
        <button onClick={() => relate({ flowYear: 2025, flowMonth: 0, lngAccess: null })}>
          Ver 2025 completo <ArrowRight />
        </button>
      </div>
    )
  const balance = r.point === 'ITP-00048' ? b.almeria : r.point === 'ITP-00082' ? b.tarifa : null
  const sales = s?.result.constraint
  const canLimit = s?.alt.hasLNG
  const changed =
    sales && s && sales.margin < Math.min(r.firmLimit ?? Infinity, (s.alt.margin * r.reroute) / 100)
  return (
    <section className="cp-bulletin">
      <div>
        <div className="cp-national-title">
          <h3>
            <Waves /> Regasificación en España
          </h3>
          <a href={bulletinArchive} rel="noreferrer" target="_blank">
            Boletín de Enagás <ArrowUpRight />
          </a>
        </div>
        <div className="cp-bulletin-rail" aria-hidden="true">
          <i style={{ width: (b.contracted / b.total) * 100 + '%' }} />
        </div>
        <div className="cp-bulletin-values">
          <span>
            Contratada<strong>{energyText(b.contracted)}</strong>
          </span>
          <span>
            Disponible<strong>{energyText(b.available)}</strong>
          </span>
          <span>
            Total del período<strong>{energyText(b.total)}</strong>
          </span>
        </div>
        <p>
          Tanque Virtual de Balance (TVB), agregado del sistema. La disponibilidad publicada equivale a{' '}
          {rateText(b.daily)}. No implica acceso firme, barcos ni gas asegurados.
        </p>
      </div>
      <div>
        {balance != null && (
          <p className="cp-reconcile">
            <b>
              <Scale /> {a.station.name} · saldo de Enagás {energyText(balance)}
            </b>
            {r.point === 'ITP-00048'
              ? 'ENTSOG recoge ' +
                energyText(a.ref.value, 3) +
                ' de entrada. El saldo del boletín y la entrada bruta tienen definiciones distintas.'
              : a.net !== null
                ? 'El neto de ENTSOG para este período es ' +
                  energyText(a.net, 3) +
                  '. Los saldos negativos indican salida neta.'
                : 'ENTSOG carece de ambos sentidos completos. Se omite la comparación de saldos.'}
          </p>
        )}
        {canLimit && (
          <div className="cp-access">
            <label>
              <input
                type="checkbox"
                checked={!!sales}
                onChange={() => relate({ lngAccess: sales ? null : 5, camera: r.camera })}
              />{' '}
              Limitar el GNL al que se tendría acceso
            </label>
            {sales && (
              <>
                <div>
                  <input
                    aria-label="Acceso al disponible de regasificación"
                    aria-valuetext={sales.access + ' %'}
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={sales.access}
                    onChange={(e) => relate({ lngAccess: +e.target.value, camera: r.camera }, false)}
                  />
                  <strong>
                    {sales.access} % · {rateText(sales.allowed)}
                  </strong>
                </div>
                <p>
                  Un único tope para el aumento de todas las terminales elegidas.{' '}
                  {changed ? 'Reduce' : 'No reduce'} la sustitución. Límite tras la rampa de{' '}
                  {rateText(s!.result.limit)}.
                </p>
              </>
            )}
          </div>
        )}
        <p className="cp-subsource">
          Transcripción automática de las páginas 11 y {b.pages} por AnderCortaTH12. Verifica los datos en
          el original antes de utilizarlos.
        </p>
      </div>
    </section>
  )
}

export function National({ a, r, s }: Props) {
  const countries = useAtlas((u) => u.data.countries)
  const { mean, value, reason } = a.national
  const consumption = s?.result.consumption
  return (
    <>
      <section className="cp-nation">
        <div>
          <h3>
            <Gauge /> Consumo interior · {countryName(countries, a.station.country)}
          </h3>
          <p>
            {a.period} ·{' '}
            <a target="_blank" rel="noreferrer" href={consumptionUrl}>
              Eurostat IC_OBS <ArrowUpRight />
            </a>
          </p>
        </div>
        {mean !== null ? (
          <>
            <div>
              <small>Gas natural · PCS</small>
              <strong>{energyText(value, 1)}</strong>
              <small>{rateText(mean)}</small>
            </div>
            {s && consumption ? (
              <>
                <div>
                  <small>Saldo sin cubrir / consumo de referencia</small>
                  <strong>{shareText(s.result.fraction)}</strong>
                  <small>
                    Media × {r.duration} {r.duration === 1 ? 'día' : 'días'} ·{' '}
                    {energyText(consumption, 1)}
                  </small>
                </div>
                <div className="cp-demand-options">
                  <small>Fijar ahorro sobre esa media</small>
                  <div>
                    {[0, 2, 5, 10].map((rate) => {
                      const amount = Math.round((mean * rate) / 100)
                      return (
                        <button
                          key={rate}
                          aria-label={'Ahorrar ' + rate + ' % de la demanda media'}
                          title={rateText(amount)}
                          aria-pressed={amount === r.demand}
                          onClick={() => relate({ demand: amount, camera: r.camera })}
                        >
                          {rate} %
                        </button>
                      )
                    })}
                  </div>
                </div>
                <p>
                  El porcentaje da una escala al saldo del ejercicio. No estima el consumo nacional que
                  quedaría desatendido. El ahorro se redondea a GWh/día y se limita al menor entre el
                  corte y la demanda media.
                </p>
              </>
            ) : (
              <p>
                Consumo observado en poder calorífico superior. Incluye la demanda atendida por el
                conjunto del sistema. No equivale al flujo por este punto ni al total de entradas de la
                muestra.
              </p>
            )}
          </>
        ) : (
          <p>{reason}</p>
        )}
      </section>
      <Bulletin a={a} r={r} s={s} />
    </>
  )
}

type Week = Simulation['weeks'][number]
const days = (w: Week) => (w.from === w.through ? 'Día ' + w.from : 'Días ' + w.from + '–' + w.through)

export function Weekly({ s, r }: { s: Simulation; r: Relations }) {
  const [picked, select] = useState<number>()
  const firstGap = Math.floor(((s.result.first ?? 1) - 1) / 7)
  const current = Math.min(picked ?? firstGap, s.weeks.length - 1)
  const value = s.weeks[current]
  const max = Math.max(1, ...s.weeks.map((v) => v.high))
  return (
    <section className="cp-weekly">
      <div className="cp-national-title">
        <h3>Saldo semanal sin cubrir</h3>
        <span className="cp-bounds">
          <i /> Rango de sustitución <b /> Escenario elegido
        </span>
      </div>
      <p>
        Se prueba del 0 al 100 % del margen alternativo, manteniendo el resto de supuestos. Los extremos
        describen hipótesis y no probabilidades.
      </p>
      <div className="cp-weeks">
        <div className="cp-week-bars" role="group" aria-label="Explorar semanas del corte">
          <div aria-hidden="true">
            <span>{number(max, 1)}</span>
            <span>{number(max / 2, 1)}</span>
            <span>0 GWh</span>
          </div>
          {s.weeks.map((w, i) => (
            <button
              key={w.from}
              aria-pressed={current === i}
              aria-label={
                'Semana ' + (i + 1) + ' · ' + days(w) + ', ' + energyText(w.selected) + ' sin cubrir'
              }
              onClick={() => select(i)}
              onFocus={() => select(i)}
              onMouseEnter={() => select(i)}
              onKeyDown={(e) => {
                const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
                if (!step) return
                e.preventDefault()
                const node =
                  step > 0 ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling
                if (node instanceof HTMLButtonElement) node.focus()
              }}
            >
              <i aria-hidden="true">
                <span
                  style={{
                    bottom: (w.low * 100) / max + '%',
                    height: ((w.high - w.low) * 100) / max + '%',
                  }}
                />
                <b style={{ bottom: (w.selected * 100) / max + '%' }} />
              </i>
              <small>{i + 1}</small>
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <strong>
            Semana {current + 1} · {days(value).toLowerCase()}
          </strong>
          <span>
            Con el 100 % <b>{energyText(value.low, 1)}</b>
          </span>
          <span>
            Elegido · {r.reroute} % <b>{energyText(value.selected, 1)}</b>
          </span>
          <span>
            Con el 0 % <b>{energyText(value.high, 1)}</b>
          </span>
        </div>
      </div>
      <details className="cp-daily">
        <summary>
          Tabla por semanas · GWh <ChevronDown />
        </summary>
        <div role="region" aria-label="Balance por semana en GWh" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {[
                  'Semana',
                  'Período',
                  'Con el 100 %',
                  'Con el ' + r.reroute + ' % · elegido',
                  'Con el 0 %',
                ].map((t) => (
                  <th key={t} scope="col">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.weeks.map((w, i) => (
                <tr key={w.from}>
                  <th scope="row">{i + 1}</th>
                  <td>{days(w)}</td>
                  <td>{number(w.low, 3)}</td>
                  <td>{number(w.selected, 3)}</td>
                  <td>{number(w.high, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
