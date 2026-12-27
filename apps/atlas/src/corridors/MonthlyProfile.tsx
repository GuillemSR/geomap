import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, CalendarRange } from 'lucide-react'
import { relate } from '../lib/store'
import { number } from '../lib/model'
import { energyPeriods } from '../relations/config'
import type { Relations } from '../relations/config'
import type { FlowAccount } from './model'
import { annualSeries, rateText, energyText, shareText, dateOf } from './model'

export function MonthlyProfile({ a, r }: { a: FlowAccount; r: Relations }) {
  const [inspect, hover] = useState<number>()
  const { station } = a
  const months = annualSeries(station, r.direction, r.flowYear)
  const before = r.flowYear > 2021 ? annualSeries(station, r.direction, r.flowYear - 1) : []
  const peak = Math.max(0, ...[...months, ...before].map((m) => m.mean ?? 0))
  const cap =
    peak === 0
      ? 1
      : Math.ceil(peak / (peak > 100 ? 100 : peak > 10 ? 10 : 1)) *
        (peak > 100 ? 100 : peak > 10 ? 10 : 1)
  const i =
    inspect ??
    (r.flowMonth
      ? r.flowMonth - 1
      : Math.max(
          0,
          months.findLastIndex((m) => m.days > 0),
        ))
  const m = months[i],
    prior = before[i]
  const diff = m.complete && prior?.complete && prior.mean ? m.mean! / prior.mean - 1 : null
  const select = (index: number) => relate({ flowMonth: index, camera: r.camera })
  return (
    <section className="cp-profile" aria-label="Perfil mensual">
      <header>
        <div>
          <h3>Ritmo mensual</h3>
          <span>Media diaria · GWh/día</span>
        </div>
        <div className="cp-profile-key">
          <b />
          {r.flowYear}
          {!!before.length && (
            <>
              <i />
              {r.flowYear - 1}
            </>
          )}
        </div>
      </header>
      <div className="cp-profile-bars">
        {[0, 0.5, 1].map((f) => (
          <div key={f} className="cp-scale" style={{ bottom: f * 100 + '%' }}>
            <span>{number(cap * f, 1)}</span>
          </div>
        ))}
        {months.map((d, j) => {
          const abbr = energyPeriods[j + 1].slice(0, 3)
          const label =
            (d.mean == null ? (d.available ? 's/d ' : '– ') : '') +
            abbr +
            ' · ' +
            dateOf(d.i) +
            ' · ' +
            rateText(d.mean) +
            ' · ' +
            d.days +
            '/' +
            d.calendar +
            ' días'
          return (
            <button
              key={j}
              className={d.complete ? '' : d.value == null ? 'empty' : 'partial'}
              aria-pressed={r.flowMonth === j + 1}
              aria-label={label}
              data-preview={i === j || undefined}
              disabled={!d.available}
              onPointerEnter={() => hover(j)}
              onPointerLeave={() => hover(undefined)}
              onFocus={() => hover(j)}
              onBlur={() => hover(undefined)}
              onClick={() => select(r.flowMonth === j + 1 ? 0 : j + 1)}
            >
              {d.mean == null ? (
                <em>{d.available ? 's/d' : '–'}</em>
              ) : (
                <b style={{ height: (100 * d.mean) / cap + '%' }} />
              )}
              {before[j]?.complete && <i style={{ bottom: (100 * before[j].mean!) / cap + '%' }} />}
              <span>{abbr}</span>
            </button>
          )
        })}
      </div>
      <div className="cp-readout">
        <div>
          <span>
            {energyPeriods[i + 1]} · {m.days}/{m.calendar} días
          </span>
          <strong>{rateText(m.mean)}</strong>
        </div>
        <div>
          <span>Total observado</span>
          <strong>{energyText(m.value, 1)}</strong>
        </div>
        <div>
          <span>{r.flowYear === 2021 ? 'Días a cero' : 'Var. interanual'}</span>
          <strong>
            {r.flowYear === 2021 ? (
              m.value === null ? (
                '—'
              ) : (
                m.zeros
              )
            ) : diff !== null ? (
              <>
                {diff >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}
                {shareText(Math.abs(diff))}
              </>
            ) : (
              '—'
            )}
          </strong>
        </div>
      </div>
      <footer>
        <span>
          {months.some((m) => m.available && !m.complete)
            ? 'Rayado o s/d · faltan días'
            : 'Elige un mes para aislarlo'}
        </span>
        <button onClick={() => select(0)} disabled={!r.flowMonth}>
          <CalendarRange /> Volver al año
        </button>
      </footer>
    </section>
  )
}
