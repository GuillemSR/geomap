import { useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { relate } from '../lib/store'
import type { Relations } from '../relations/config'
import { annualSeries, datesText, daysByState, dayState, dateOf, rateText } from './model'
import type { FlowAccount, ObservedMonth } from './model'
import './calendar.css'

const days = Array.from({ length: 31 }, (_, i) => i + 1)
const labels = {
  outside: 'Fuera del archivo',
  missing: 'Sin medida',
  positive: 'Flujo positivo',
  zero: 'Flujo cero',
}
const signs = { outside: '–', positive: '•', missing: '×', zero: '0' }
function status(m: ObservedMonth) {
  if (!m.available) return labels.outside
  const gap = datesText(daysByState(m, 'missing'))
  const zero = datesText(daysByState(m, 'zero'))
  return [
    m.days + '/' + m.calendar + ' días',
    gap && 'Sin medida · ' + gap,
    zero && 'Flujo cero · ' + zero,
    m.peakStart &&
      'Mayor media de 7 días · del ' +
        m.peakStart +
        ' al ' +
        (m.peakStart + 6) +
        ' · ' +
        rateText(m.peak),
  ]
    .filter(Boolean)
    .join('   ·   ')
}

function Ledger({ a, r }: { a: FlowAccount; r: Relations }) {
  const [inspect, hover] = useState<number>()
  const rows = annualSeries(a.station, r.direction, r.flowYear)
  const firstGap = rows.findIndex((m) => m.available && !m.complete)
  const selected = inspect ?? (r.flowMonth ? r.flowMonth - 1 : Math.max(0, firstGap))
  const month = rows[selected]
  const select = (i: number) => {
    relate({ flowMonth: r.flowMonth === i + 1 ? 0 : i + 1, camera: r.camera })
  }
  return (
    <div className="cp-ledger">
      <div className="cp-date-key">
        {(['positive', 'zero', 'missing', 'outside'] as const).map((key) => (
          <span key={key}>
            <i aria-hidden className={key}>
              {signs[key]}
            </i>
            {labels[key]}
          </span>
        ))}
      </div>
      <div className="cp-date-grid" onMouseLeave={() => hover(undefined)}>
        <div className="cp-date-row" aria-hidden>
          <span>{r.flowYear}</span>
          {days.map((d) => (
            <span key={d}>{d}</span>
          ))}
          <span>Días</span>
        </div>
        {rows.map((m, i) => {
          const title = dateOf(m.i)
          return (
            <button
              key={i}
              className={'cp-date-row' + (selected === i ? ' inspecting' : '')}
              aria-pressed={i === r.flowMonth - 1}
              disabled={!m.available}
              onMouseMove={() => hover(i)}
              onFocus={() => hover(i)}
              onBlur={() => hover(undefined)}
              onClick={() => select(i)}
            >
              <b>
                {title.slice(0, 3)}
                <span className="sr-only">
                  {title.slice(3)}. {status(m)}
                </span>
              </b>
              {days.map((d) => {
                if (d > m.calendar) return <span key={d} />
                const kind = dayState(m, d)
                return (
                  <i
                    aria-hidden
                    key={d}
                    title={d + ' · ' + title + ' · ' + labels[kind]}
                    className={kind}
                    data-sign={signs[kind]}
                  />
                )
              })}
              <span aria-hidden>{m.available ? m.days + '/' + m.calendar : '—'}</span>
            </button>
          )
        })}
      </div>
      <p className="cp-day-readout">
        <b>{dateOf(month.i)}</b> · {status(month)}
      </p>
      <p>
        Selecciona un mes para consultar sus cifras. Vuelve a pulsarlo para ver el año. Se usa la fecha de
        inicio del día gasista en el archivo de ENTSOG. Si hay empate en la media semanal se indica el
        primer intervalo.
      </p>
    </div>
  )
}

export function CoverageCalendar({ a, r }: { a: FlowAccount; r: Relations }) {
  const [opened, toggle] = useState(false)
  const outside = a.ref.months.reduce((sum, m) => sum + (m.available ? 0 : m.calendar), 0)
  const gaps = a.ref.calendar - a.ref.days - outside
  const summary = [
    gaps
      ? gaps + (gaps === 1 ? ' día sin medida' : ' días sin medida')
      : outside
        ? 'Sin huecos hasta octubre'
        : 'Cobertura completa',
    a.ref.zeros > 0 && a.ref.zeros + (a.ref.zeros === 1 ? ' día a cero' : ' días a cero'),
    outside > 0 && outside + ' días fuera del archivo',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <section className="cp-calendar" aria-labelledby="cp-calendar-title">
      <button
        className="cp-calendar-fold"
        aria-expanded={opened}
        aria-controls="cp-observations"
        onClick={() => toggle(!opened)}
      >
        <CalendarDays />
        <span id="cp-calendar-title">Calendario de cobertura · {a.period}</span>
        <span className={gaps || outside ? 'partial' : ''}>{summary}</span>
        <ChevronDown />
      </button>
      <div id="cp-observations" hidden={!opened}>
        {opened && <Ledger a={a} r={r} />}
      </div>
    </section>
  )
}
