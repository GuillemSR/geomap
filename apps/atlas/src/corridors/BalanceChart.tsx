import { useState, useRef, useLayoutEffect } from 'react'
import { Segment } from '../relations/components'
import { number } from '../lib/model'
import type { Result } from './model'
import { energyText } from './model'
import { components, cumulative, left, right, paintBalance } from './chart'

export function BalanceChart({ v }: { v: Result }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [acc, accumulate] = useState(false)
  const [cursor, inspect] = useState<number>()
  const day = Math.min(cursor ?? v.days.length, v.days.length)
  const row = (acc ? cumulative(v.days) : v.days)[day - 1]
  useLayoutEffect(() => {
    const el = ref.current!
    const resize = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      if (width && height)
        paintBalance(el, v, acc, width, height, Math.min(3, Math.max(1, devicePixelRatio)))
    })
    resize.observe(el)
    return () => resize.disconnect()
  }, [v, acc])
  return (
    <section className="cp-balance" aria-label="Balance del escenario">
      <header>
        <h3>
          Balance {acc ? 'acumulado' : 'diario'} <span>· GWh</span>
        </h3>
        <Segment
          value={acc ? 'sum' : 'day'}
          label="Escala del balance"
          options={[
            { key: 'day', label: 'Por día' },
            { key: 'sum', label: 'Acumulado' },
          ]}
          change={(v) => accumulate(v === 'sum')}
        />
      </header>
      <div className="cp-plot">
        <canvas
          ref={ref}
          role="img"
          aria-label={`Balance de ${v.days.length} días. Total sin cubrir ${energyText(v.uncovered)}. La tabla diaria se puede desplegar más abajo.`}
        />
        <div style={{ left, right }} className="cp-cursor">
          <i style={{ left: ((day - 0.5) * 100) / v.days.length + '%' }} />
          <input
            type="range"
            min={1}
            max={v.days.length}
            step={1}
            value={day}
            aria-label="Día del balance"
            aria-valuetext={`Día ${day} · sin cubrir ${energyText(row.uncovered)}`}
            onChange={(e) => inspect(+e.target.value)}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              inspect(
                Math.max(
                  1,
                  Math.min(
                    v.days.length,
                    Math.floor(((e.clientX - box.x) * v.days.length) / box.width) + 1,
                  ),
                ),
              )
            }}
          />
        </div>
      </div>
      <div className="cp-key">
        <span>
          <b>
            {acc ? 'Hasta el día' : 'Día'} {day}
          </b>
          {number(row.lost, 1)} GWh
        </span>
        {components.map((c) => (
          <span key={c.id}>
            <b>
              <i style={{ background: c.color }} />
              {c.name}
            </b>
            {number(row[c.id], 2)}
          </span>
        ))}
      </div>
      <footer>
        {v.stock
          ? v.exhausted
            ? 'La reserva asignada se agota el día ' + v.exhausted + '.'
            : 'Reserva asignada al final del corte · ' + energyText(v.remaining, 1)
          : 'Sin recurso a reservas.'}
        <span>Explora con el ratón o con ← →</span>
      </footer>
    </section>
  )
}
