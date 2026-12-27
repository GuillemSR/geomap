import { useState } from 'react'
import {
  SlidersHorizontal,
  RotateCcw,
  ChevronDown,
  CircleAlert,
  ArrowDown,
  ArrowRight,
} from 'lucide-react'
import { number } from '../lib/model'
import { relate } from '../lib/store'
import { Block, Method, Metric } from '../relations/components'
import { startRelations } from '../relations/config'
import type { Relations } from '../relations/config'
import { dateOf, energyText, rateText, shareText } from './model'
import type { FlowAccount, Simulation } from './model'
import { National, Weekly } from './National'
import { BalanceChart } from './BalanceChart'

function Adjust({
  label,
  unit = '%',
  value,
  max = 100,
  min = 0,
  change,
  disabled = false,
}: {
  label: string
  unit?: string
  value: number
  max?: number
  min?: number
  change: (n: number) => void
  disabled?: boolean
}) {
  const [edit, set] = useState<string>()
  const valid = (n: number) => Math.max(min, Math.min(max, Math.round(n)))
  return (
    <div className="cp-adjust" aria-disabled={disabled}>
      <label>
        {label}
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          aria-valuetext={value + ' ' + unit}
          disabled={disabled}
          onChange={(e) => {
            set(undefined)
            change(valid(+e.target.value))
          }}
        />
      </label>
      <div>
        <input
          type="number"
          aria-label={label + ' · ' + unit}
          min={min}
          max={max}
          value={edit ?? value}
          disabled={disabled}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onChange={(e) => {
            const t = e.target.value
            set(t)
            if (t !== '' && +t === valid(+t)) change(+t)
          }}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            if (e.target.value !== '') change(valid(+e.target.value))
            set(undefined)
          }}
        />
        <span>{unit}</span>
      </div>
    </div>
  )
}
function Controls({ r, s }: { r: Relations; s: Simulation }) {
  const { alt } = s
  const update = (patch: Partial<Relations>) => relate({ ...patch, camera: r.camera }, false)
  const reset = () => {
    const { loss, duration, stock, reroute, ramp, demand, firmLimit } = startRelations
    relate({
      loss,
      duration,
      stock,
      reroute,
      ramp,
      demand,
      firmLimit,
      lngAccess: null,
      restricted: [],
      camera: r.camera,
    })
  }
  return (
    <section className="cp-controls">
      <header>
        <h3>
          <SlidersHorizontal /> Supuestos
        </h3>
        <button onClick={reset}>
          <RotateCcw />
          Valores iniciales
        </button>
      </header>
      <div>
        <Adjust label="Corte de la entrada" value={r.loss} change={(loss) => update({ loss })} />
        <Adjust
          label="Duración"
          unit="días"
          value={r.duration}
          min={1}
          max={180}
          change={(duration) => update({ duration })}
        />
        <Adjust
          label="Uso del margen alternativo"
          value={r.reroute}
          change={(reroute) => update({ reroute })}
          disabled={!alt.margin}
        />
        <Adjust
          label="Reserva nacional asignada"
          value={r.stock}
          change={(stock) => update({ stock })}
          disabled={!alt.store}
        />
        <Adjust
          label="Tiempo de activación"
          value={r.ramp}
          max={60}
          unit="días"
          change={(ramp) => update({ ramp })}
          disabled={!alt.margin || !r.reroute}
        />
        <Adjust
          label="Reducción de demanda"
          value={r.demand}
          max={1500}
          unit="GWh/d"
          change={(demand) => update({ demand })}
        />
      </div>
      <footer>
        <a
          href="#cp-routes"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('cp-routes')?.focus()
          }}
        >
          Elegir rutas y fijar un tope <ArrowDown />
        </a>
        <b>
          {alt.active.length}/{alt.routes.length} rutas
        </b>
      </footer>
    </section>
  )
}

function AlternativePanel({ s, r }: { s: Simulation; r: Relations }) {
  const { alt, result } = s
  return (
    <section className="cp-alt" id="cp-routes" tabIndex={-1}>
      <header>
        <div>
          <h3>Otras entradas</h3>
          <p>
            Ventana de {dateOf(alt.window[0]).toLowerCase()} a {dateOf(alt.window.at(-1)!).toLowerCase()}{' '}
            · {alt.history.length} meses completos en común
          </p>
        </div>
        <button
          className="text-button"
          disabled={!r.restricted.length}
          onClick={() => relate({ restricted: [] })}
        >
          Incluir todas
        </button>
      </header>
      {alt.routes.length ? (
        <div className="cp-choices">
          <div>
            <span>Incluir en el cálculo</span>
            <span>Base diaria</span>
            <span>Máx. mensual</span>
            <span>Margen individual</span>
          </div>
          {alt.routes.map((p) => (
            <label key={p.key}>
              <span>
                <input
                  type="checkbox"
                  checked={p.enabled}
                  disabled={!p.complete}
                  onChange={() =>
                    relate({
                      restricted: p.enabled
                        ? [...r.restricted, p.key]
                        : r.restricted.filter((k) => k !== p.key),
                    })
                  }
                />
                {p.point.name}
              </span>
              {p.complete ? (
                <>
                  <span>{number(p.mean!, 1)}</span>
                  <span title={dateOf(p.best!.i)}>{number(p.best!.mean!, 1)}</span>
                  <span>{rateText(p.margin)}</span>
                </>
              ) : (
                <em>
                  Fuera del cálculo · {p.days}/{p.calendar} días
                </em>
              )}
            </label>
          ))}
        </div>
      ) : (
        <p>No hay otros puntos de entrada del país en la muestra.</p>
      )}
      <div className="cp-concurrent">
        <span>
          Media conjunta<strong>{alt.active.length ? rateText(alt.baseline) : '—'}</strong>
        </span>
        <span>
          Máximo simultáneo<strong>{alt.peak ? rateText(alt.peak.mean) : '—'}</strong>
        </span>
        <span>
          Margen simultáneo<strong>{rateText(alt.margin)}</strong>
        </span>
      </div>
      <p>
        {alt.peak ? 'El máximo se observó en ' + dateOf(alt.peak.i).toLowerCase() + '. ' : ''}
        Se usa el mayor promedio mensual conjunto. Sumar los márgenes individuales daría{' '}
        {rateText(alt.theoretical)} y podría mezclar máximos de meses distintos.
      </p>
      <div className="cp-limit">
        <label>
          <input
            type="checkbox"
            checked={r.firmLimit !== null}
            onChange={() =>
              relate({
                firmLimit: r.firmLimit == null ? Math.ceil((alt.margin * r.reroute) / 100) : null,
              })
            }
          />
          Aplicar un tope propio
        </label>
        <b>{rateText(result.limit)} tras la rampa</b>
      </div>
      {r.firmLimit != null && (
        <Adjust
          label="Tope de las otras entradas"
          unit="GWh/d"
          value={r.firmLimit}
          max={5000}
          change={(firmLimit) => relate({ firmLimit }, false)}
        />
      )}
    </section>
  )
}
export function Scenario({ a, s, r }: { a: FlowAccount; s: Simulation; r: Relations }) {
  const { result: v, alt, sensitivity } = s
  return (
    <>
      <div className="rd-metrics cp-metrics">
        <Metric
          title="Flujo interrumpido"
          value={energyText(v.lost, 1)}
          detail={r.duration + (r.duration === 1 ? ' día · ' : ' días · ') + rateText(v.loss)}
        />
        <Metric
          title="Otras entradas"
          value={energyText(v.rerouted, 1)}
          detail={alt.active.length ? rateText(v.limit) + ' tras la rampa' : 'Sin rutas en el cálculo'}
        />
        <Metric
          title="Reservas utilizadas"
          value={alt.store ? energyText(v.withdrawn, 1) : 'Sin datos'}
          detail={
            alt.store ? 'De ' + energyText(v.stock, 1) + ' asignados' : 'Sin aporte en el escenario'
          }
        />
        <Metric
          title="Saldo sin cubrir"
          value={energyText(v.uncovered, 1)}
          detail={
            v.first
              ? 'Primer déficit el día ' +
                v.first +
                ' · ' +
                shareText(v.uncovered / v.lost) +
                ' del corte'
              : v.loss
                ? 'Se cubre todo el corte'
                : 'Sin pérdida de flujo'
          }
          accent
        />
      </div>
      <div className="cp-experiment">
        <Controls r={r} s={s} />
        <BalanceChart v={v} />
      </div>
      <div className="rd-anchor cp-anchor">
        <strong>
          {a.station.name} · {a.period}
        </strong>
        <span>
          Corte del {r.loss} % · {r.duration} {r.duration === 1 ? 'día' : 'días'}
        </span>
        <b>Sin cubrir · {energyText(v.uncovered, 2)}</b>
        <button
          onClick={() => {
            document.querySelector('.cp-experiment')?.scrollIntoView({ block: 'center' })
            document.querySelector<HTMLInputElement>('.cp-controls input')?.focus({ preventScroll: true })
          }}
        >
          Revisar supuestos <SlidersHorizontal />
        </button>
      </div>
      <div className="cp-assumptions">
        <CircleAlert />
        <span>
          <b>Simulación histórica.</b> El margen de {rateText(alt.margin)} se basa en flujos observados.
          No garantiza capacidad libre. El balance se limita a la muestra de {a.station.name} y las demás
          entradas seleccionadas.
        </span>
        <span>
          Ahorro <b>{energyText(v.saved, 1)}</b>
        </span>
      </div>
      <National a={a} r={r} s={s} />
      <div className="cp-bottom">
        <AlternativePanel r={r} s={s} />
        <div>
          <Block
            title="Sensibilidad del saldo"
            subtitle="Flujo sin cubrir según el uso del margen alternativo. Selecciona una fila para cambiar el supuesto."
            className="cp-sensitivity"
          >
            {sensitivity.map(({ rate, result }) => (
              <button
                key={rate}
                aria-pressed={r.reroute === rate}
                onClick={() => relate({ reroute: rate })}
                disabled={!alt.margin}
              >
                <span>{rate} %</span>
                <i>
                  <b
                    style={{ width: (result.lost ? (100 * result.uncovered) / result.lost : 0) + '%' }}
                  />
                </i>
                <strong>{energyText(result.uncovered, 1)}</strong>
                <ArrowRight />
              </button>
            ))}
          </Block>
          <Block title="Límite de extracción" className="cp-store">
            {alt.store ? (
              <>
                <div className="cp-concurrent">
                  <span>
                    Existencias<strong>{energyText(alt.store.stock, 1)}</strong>
                  </span>
                  <span>
                    Máx. semanal<strong>{rateText(alt.store.peak)}</strong>
                  </span>
                  <span>
                    Adicional<strong>{rateText(v.draw)}</strong>
                  </span>
                </div>
                <p>
                  Se resta la extracción media de {rateText(alt.store.mean)} al máximo semanal del
                  período. No se suponen recargas ni acceso garantizado a las existencias nacionales.
                </p>
              </>
            ) : (
              <p>Sin serie de existencias para este país. No se simulan extracciones.</p>
            )}
          </Block>
        </div>
      </div>
      <Weekly s={s} r={r} />
      <details className="cp-daily">
        <summary>
          Tabla diaria · {r.duration} {r.duration === 1 ? 'día' : 'días'} en GWh <ChevronDown />
        </summary>
        <div role="region" aria-label="Balance por día en GWh" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {[
                  'Día',
                  'Corte',
                  'Ahorro',
                  'Otras entradas',
                  'Extracción',
                  'Saldo sin cubrir',
                  'Reserva restante',
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {v.days.map((d) => (
                <tr key={d.day}>
                  <th>{d.day}</th>
                  {[
                    d.lost,
                    d.saved,
                    d.rerouted,
                    d.withdrawn,
                    d.uncovered,
                    alt.store ? d.remaining : null,
                  ].map((n, i) => (
                    <td key={i}>{n === null ? '—' : number(n, 3)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <Method>
        Se aplica el corte al flujo medio de entrada, constante durante el horizonte elegido. Primero se
        resta el ahorro, luego las otras entradas con activación lineal y, al final, las extracciones
        asignadas. El consumo interior sirve de referencia para el ahorro y el saldo. El modelo no estima
        la demanda futura, la hidráulica de la red, el tránsito ni los precios.
      </Method>
    </>
  )
}
