import { useId, useMemo, useRef, useState } from 'react'
import {
  ArrowDownRight,
  ArrowRight,
  Globe2,
  ArrowUpRight,
  CirclePlus,
  Download,
  Expand,
  Info,
  ListPlus,
  ListChecks,
  Minus,
  Table2,
  X,
} from 'lucide-react'
import type { Chart } from './analysis'
import type { Update } from './config'
import { seriesView } from './config'
import { cutMonth } from './tracking'
import { internationalAlternatives } from './routes'
import type { EditionView } from './reader'
import type { Cell, Indicator } from './model'
import { freqLabels } from './model'
import {
  axisLabel,
  readScale,
  chart,
  decimal,
  details,
  formatDelta,
  hasBreak,
  level,
  reason,
  lookup,
  nameOf,
  peerAreas,
  point,
  quantity,
  resolve,
  stamp,
} from './analysis'
import { coordinates, niceAxis, palette, timeTicks } from './geometry'
import { AreaPicker, Choices, Field, Layer, SeriesSource } from './Picker'
import { downloadHistory, saveSVG } from './download'

export function Shift({ value, m, label = 'interanual' }: { value: Cell; m: Indicator; label?: string }) {
  if (value === null) return <span className="ob-change na">Sin variación calculable</span>
  const Arrow = value === 0 ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={'ob-change ' + (value > 0 ? 'up' : value < 0 ? 'down' : 'same')}>
      <Arrow size={14} strokeWidth={2} aria-hidden />
      {formatDelta(value, m)}
      {label && <small>{label}</small>}
    </span>
  )
}
export function Spark({
  values,
  breaks = [],
  active = false,
}: {
  values: Cell[]
  breaks?: number[]
  active?: boolean
}) {
  const valid = values.filter((v): v is number => v !== null)
  if (!valid.length) return null
  const min = Math.min(...valid),
    max = Math.max(...valid)
  const x = (i: number) => (values.length < 2 ? 50 : 3 + (94 * i) / (values.length - 1))
  const y = (n: number) => (max === min ? 13 : 24 - (21 * (n - min)) / (max - min))
  const { path, isolated } = coordinates(values, x, y, (i) => breaks.includes(i))
  const last = values.findLastIndex((n) => n !== null)
  return (
    <svg
      viewBox="0 0 100 27"
      aria-hidden="true"
      fill="none"
      style={{ color: active ? '#97e3ce' : '#13776d' }}
    >
      <path
        d={path}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {[...new Set([...isolated, last])].map((i) => (
        <circle key={i} cx={x(i)} cy={y(values[i]!)} r={2.2} fill="currentColor" />
      ))}
    </svg>
  )
}
export function PlotFigure({
  view,
  big = false,
  revision,
  derived,
}: {
  view: EditionView
  big?: boolean
  derived?: { chart: Chart; title: string; indicators: Indicator[] }
  revision: string
}) {
  const { d, q, timeline: t, m } = view
  const [cursor, setCursor] = useState<number | null>(null)
  const root = useRef<SVGSVGElement>(null)
  const c = useMemo(() => derived?.chart ?? chart(t, m, q), [t, m, q, derived])
  const label = (area: string) => (derived ? area : nameOf(d, area))
  const axis = niceAxis(
    c.lines.flatMap((s) => s.values),
    c.transform === 'change',
  )
  const description = useId()
  const n = c.periods.length
  if (!axis || !n)
    return (
      <div className="ob-empty">
        {c.transform === 'index'
          ? 'Falta un periodo común con valores positivos para fijar la base. Amplía el intervalo o elimina una referencia.'
          : 'No hay observaciones para este periodo y transformación.'}
      </div>
    )
  const i = Math.max(0, Math.min(n - 1, cursor ?? n - 1))
  const period = c.periods[i]
  const width = big ? 1130 : 740,
    height = big ? 405 : 242,
    left = 90,
    right = 32,
    top = 15,
    bottom = 35
  const w = width - left - right,
    h = height - top - bottom
  const x = (j: number) => left + (n === 1 ? w / 2 : (w * j) / (n - 1))
  const y = (v: number) => top + h - (h * (v - axis.low)) / (axis.high - axis.low)
  const xpos = x(i)
  const cuts = (area: string, j: number) => !derived && hasBreak(t, m, area, c.periods[j])
  const markers = c.periods.map((_, j) => j).filter((j) => c.lines.some((l) => cuts(l.area, j)))
  const shown = c.lines.map((l) => label(l.area) + ' ' + quantity(l.values[i], c.digits, c.unit))
  return (
    <div className={'ob-plot' + (big ? ' full' : '')}>
      <div className="ob-chart-key">
        <time>{stamp(period)}</time>
        {c.lines.map((l, k) => (
          <span key={l.area}>
            <i style={{ background: palette[k] }} />
            {label(l.area)} <b>{readScale(l.values[i], c.digits, c.unit)}</b>
          </span>
        ))}
      </div>
      <div className="ob-chart-body" onPointerLeave={() => setCursor(null)}>
        <svg
          ref={root}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={'0 0 ' + width + ' ' + height}
          role="img"
          aria-label={
            (derived?.title ?? m.title) +
            ' · ' +
            c.unit +
            ' · ' +
            stamp(c.periods[0]) +
            ' a ' +
            stamp(c.periods[n - 1])
          }
          fontFamily="Inter, Arial, sans-serif"
          fontSize="13"
        >
          {axis.ticks.map((v) => (
            <g key={v}>
              <line
                x1={left}
                x2={width - right}
                y1={y(v)}
                y2={y(v)}
                stroke={v === 0 ? '#99b1ae' : '#e0e8e7'}
                strokeDasharray={v === 0 ? '' : '3 3'}
              />
              <text x={left - 11} y={y(v) + 4} textAnchor="end" fill="#546d74">
                {axisLabel(v, axis.step, c.unit)}
              </text>
            </g>
          ))}
          {timeTicks(n, big ? 10 : 6).map((j) => (
            <text
              key={j}
              x={x(j)}
              y={height - 9}
              textAnchor={j === 0 ? 'start' : j === n - 1 ? 'end' : 'middle'}
              fill="#546d74"
            >
              {stamp(c.periods[j])}
            </text>
          ))}
          {markers.map((j) => (
            <line
              key={j}
              x1={x(j)}
              x2={x(j)}
              y1={top}
              y2={height - bottom}
              stroke="#9e7034"
              strokeDasharray="4 4"
            />
          ))}
          {c.lines.map((l, k) => {
            const geometry = coordinates(l.values, x, y, (j) => cuts(l.area, j))
            const selected = l.values[i]
            return (
              <g key={l.area} stroke={palette[k]}>
                <path
                  d={geometry.path}
                  fill="none"
                  strokeWidth={k === 0 ? 2.8 : 2.1}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={
                    derived && k > 0 ? (k === 1 ? '7 3' : '2 4') : k > 2 ? '6 3' : undefined
                  }
                />
                {geometry.isolated.map((j) => (
                  <circle key={j} cx={x(j)} cy={y(l.values[j]!)} r={3} fill={palette[k]} />
                ))}
                {selected !== null && (
                  <circle
                    cx={xpos}
                    cy={y(selected)}
                    r="4.3"
                    stroke="#fff"
                    strokeWidth="2"
                    fill={palette[k]}
                  />
                )}
              </g>
            )
          })}
          <line
            x1={xpos}
            x2={xpos}
            y1={top}
            y2={height - bottom}
            stroke="#60817c"
            strokeOpacity="0.5"
            strokeDasharray="3 4"
          />
        </svg>
        <input
          type="range"
          min={0}
          max={Math.max(0, n - 1)}
          step={1}
          value={i}
          aria-label="Explorar periodos del gráfico"
          aria-valuetext={stamp(period) + ' · ' + shown.join(' · ')}
          aria-describedby={description}
          style={{
            left: (100 * left) / width + '%',
            width: (100 * w) / width + '%',
            bottom: (100 * bottom) / height + '%',
          }}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            setCursor(Math.round(((n - 1) * (event.clientX - rect.left)) / rect.width))
          }}
          onBlur={() => setCursor(null)}
          onChange={(event) => setCursor(event.currentTarget.valueAsNumber)}
        />
      </div>
      <div className="ob-figure-caption" id={description}>
        <span>
          {c.transform === 'change' ? 'Cambio anual · ' : ''}
          {c.unit}
          {c.base ? ' · ' + stamp(c.base) + ' = 100' : ''}
          {c.gaps ? ' · ' + c.gaps + ' periodos sin valor' : ''}
          {markers.length ? ' · Trazo vertical en rupturas' : ''}
        </span>
        <button
          type="button"
          className="ob-quiet"
          onClick={() => root.current && saveSVG(root.current, view, c, revision, derived)}
        >
          <Download size={14} />
          SVG
        </button>
      </div>
    </div>
  )
}
export function PeriodField({ view, update }: { view: EditionView; update: Update }) {
  const { q, timeline } = view
  const choices = [
    { id: 'last', label: 'Último disponible' },
    ...(q.peers.length ? [{ id: 'common', label: 'Último común' }] : []),
    ...timeline.periods
      .slice()
      .reverse()
      .map((p) => ({ id: p, label: stamp(p) })),
  ]
  return (
    <Field
      label="Periodo de referencia"
      value={q.at}
      options={choices}
      onChange={(at) => update({ at })}
    />
  )
}
function History({ view, revision }: { view: EditionView; revision: string }) {
  const { d, m, q, timeline: t } = view
  const areas = peerAreas(t, q)
  return (
    <>
      <div className="ob-note-line">
        <span>
          Serie original · {m.unit} · {t.periods.length} periodos
        </span>
        <button type="button" className="ob-action" onClick={() => downloadHistory(view, revision)}>
          <Download size={15} />
          Exportar CSV
        </button>
      </div>
      <div className="ob-history">
        <table>
          <caption className="ob-sr">
            {m.title} en {m.unit}
          </caption>
          <thead>
            <tr>
              <th>Periodo</th>
              {areas.map((a) => (
                <th key={a}>{nameOf(d, a)}</th>
              ))}
              <th>Δ anual · {nameOf(d, q.area)}</th>
            </tr>
          </thead>
          <tbody>
            {t.periods
              .map((p, i) => {
                const row = point(t, m, q.area, i)
                return (
                  <tr key={p}>
                    <th>{stamp(p)}</th>
                    {areas.map((a) => (
                      <td key={a}>
                        {decimal(lookup(t, a, i), m.digits)}
                        <small>{details(d.catalog, t.flags?.[a]?.[p])}</small>
                      </td>
                    ))}
                    <td title={reason(row, m)}>
                      {formatDelta(row.delta, m)}
                      {row.broken && <small>Ruptura</small>}
                    </td>
                  </tr>
                )
              })
              .reverse()}
          </tbody>
        </table>
      </div>
    </>
  )
}
export function Plot({
  view,
  update,
  revision,
}: {
  view: EditionView
  update: Update
  revision: string
}) {
  const { q, d, m, timeline: t } = view
  const [dialog, setDialog] = useState<null | 'source' | 'history' | 'expand' | 'peer' | 'international'>(
    null,
  )
  const at = resolve(t, q)
  const obj = point(t, m, q.area, t.periods.indexOf(at))
  const peers = peerAreas(t, q)
  const refs = Object.keys(t.values).filter(
    (a) =>
      !peers.includes(a) &&
      (level(a) === level(q.area) || (level(q.area) === 'world' && level(a) === 'aggregate')),
  )
  const provider = d.catalog.sources[m.source].provider
  const tracked = q.board.series.includes(m.id)
  const full = !tracked && q.board.series.length >= 12
  const panelLabel = full
    ? 'Selección completa. Edita el panel en Seguimiento'
    : tracked
      ? 'Abrir mi selección en Seguimiento'
      : 'Añadir a mi selección de seguimiento'
  const alternatives = refs.length || peers.length > 1 ? [] : internationalAlternatives(d, q)
  const close = () => setDialog(null)
  const controls = (
    <div className="ob-plot-controls">
      <Choices
        label="Magnitud del gráfico"
        value={q.transform}
        action={(transform) => update({ transform })}
        items={[
          { id: 'level', label: 'Valor' },
          { id: 'change', label: 'Δ anual' },
          { id: 'index', label: 'Base 100' },
        ]}
        compact
      />
      <Choices
        label="Intervalo temporal"
        value={q.span}
        action={(span) => update({ span })}
        compact
        items={[
          { id: '5', label: '5 a' },
          { id: '10', label: '10 a' },
          { id: '20', label: '20 a' },
          { id: 'all', label: 'Todo' },
        ]}
      />
    </div>
  )
  return (
    <section className="ob-card ob-chart" aria-label="Evolución y comparaciones">
      <div className="ob-row ob-start">
        <div>
          <p className="ob-cap">
            {freqLabels[m.freq]} · {provider}
          </p>
          <h2>{m.title}</h2>
        </div>
        <div className="ob-actions">
          <button
            type="button"
            className="ob-icon"
            aria-label={panelLabel}
            title={panelLabel}
            disabled={full}
            onClick={() =>
              update({
                section: 'monitor',
                board: {
                  ...q.board,
                  preset: 'custom',
                  series: tracked ? q.board.series : [...q.board.series, m.id],
                  ...(!q.board.series.length
                    ? {
                        peer: q.board.peer || q.peers[0] || '',
                        cut: /^\d/.test(q.at) ? cutMonth(q.at) : q.board.cut,
                      }
                    : {}),
                },
              })
            }
          >
            {tracked ? <ListChecks size={16} /> : <ListPlus size={16} />}
          </button>
          <button
            type="button"
            className="ob-icon"
            aria-label="Ver ficha de la serie"
            title="Fuente y definición"
            onClick={() => setDialog('source')}
          >
            <Info size={16} />
          </button>
          <button
            type="button"
            className="ob-icon"
            aria-label="Tabla histórica"
            title="Tabla histórica"
            onClick={() => setDialog('history')}
          >
            <Table2 size={16} />
          </button>
          <button
            type="button"
            className="ob-icon"
            aria-label="Ampliar gráfico"
            title="Ampliar gráfico"
            onClick={() => setDialog('expand')}
          >
            <Expand size={16} />
          </button>
        </div>
      </div>
      <div className="ob-amount-row">
        <b>{quantity(obj.value, m.digits, m.unit, true)}</b>
        {obj.delta === null ? (
          <span className="ob-change na">{reason(obj, m)}</span>
        ) : (
          <Shift value={obj.delta} m={m} label="anual" />
        )}
        <span>{at ? stamp(at) : q.at === 'common' ? 'Sin periodo común' : 'Fuera del intervalo'}</span>
      </div>
      {obj.flags && <span className="ob-status">{details(d.catalog, obj.flags)}</span>}
      {controls}
      <PlotFigure key={q.transform + q.span + q.at} view={view} revision={revision} />
      <div className="ob-chart-peers">
        {peers.slice(1).map((a, i) => (
          <button
            type="button"
            key={a}
            onClick={() =>
              update({
                peers: q.peers.filter((x) => x !== a),
                at: q.at === 'common' && q.peers.length === 1 ? 'last' : q.at,
              })
            }
            aria-label={'Quitar ' + nameOf(d, a)}
          >
            <i style={{ background: palette[i + 1] }} />
            {nameOf(d, a)}
            <X size={12} />
          </button>
        ))}
        {peers.length < 5 && refs.length > 0 && (
          <button type="button" className="ob-quiet" onClick={() => setDialog('peer')}>
            <CirclePlus size={15} />
            Añadir referencia
          </button>
        )}
        {q.peers.length > 0 && q.at !== 'common' && (
          <button type="button" className="ob-quiet" onClick={() => update({ at: 'common' })}>
            Último común
          </button>
        )}
        {!!alternatives.length && (
          <button type="button" className="ob-quiet" onClick={() => setDialog('international')}>
            <Globe2 size={15} />
            Comparar con otros países
          </button>
        )}
        {!refs.length && !alternatives.length && peers.length === 1 && (
          <span>Serie exclusiva de este territorio</span>
        )}
      </div>
      {dialog === 'international' && (
        <Layer title="Comparar con otros países" subtitle={m.title + ' · ' + provider} close={close}>
          <p className="ob-citation-help">
            Elige una fuente común para todos los países. Se abrirá otra serie en su último periodo
            compartido. La unidad, la frecuencia y la definición pueden cambiar.
          </p>
          <div className="ob-related ob-alternatives">
            {alternatives.map(({ item, peers: others }) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  update({
                    ...seriesView(item.id),
                    peers: others,
                    at: 'common',
                    eu: false,
                  })
                  close()
                }}
              >
                <Globe2 size={17} />
                <span>
                  <b>
                    {item.title} · {d.catalog.sources[item.source].provider}
                  </b>
                  <small>
                    {freqLabels[item.freq]} · {item.unit} ·{' '}
                    {['ESP', ...others].map((a) => nameOf(d, a)).join(' / ')}
                  </small>
                  <small>{item.note}</small>
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
        </Layer>
      )}
      {dialog === 'peer' && (
        <AreaPicker
          d={d}
          area={q.area}
          timeline={t}
          close={close}
          omit={peers}
          select={(a) => {
            update({
              peers: [...peers.slice(1), a],
              at: q.at === 'last' ? 'common' : q.at,
            })
            close()
          }}
        />
      )}
      {dialog === 'source' && (
        <Layer title={m.title} subtitle="Ficha de la serie" close={close}>
          <SeriesSource area={q.area} catalog={d.catalog} m={m} />
        </Layer>
      )}
      {(dialog === 'expand' || dialog === 'history') && (
        <Layer wide title={m.title} subtitle={nameOf(d, q.area) + ' · ' + provider} close={close}>
          {dialog === 'expand' ? (
            <div className="ob-pop-chart">
              {controls}
              <PlotFigure big view={view} revision={revision} />
            </div>
          ) : (
            <History view={view} revision={revision} />
          )}
        </Layer>
      )}
    </section>
  )
}
