import { useMemo, useRef, useState } from 'react'
import { ArrowDownUp, ArrowLeftRight, Download, Info, Search } from 'lucide-react'
import type { Update } from './config'
import type { EditionView } from './reader'
import type { Indicator } from './model'
import type { Group, Pair } from './joint'
import { candidates } from './joint'
import { labels, freqLabels } from './model'
import {
  axisLabel,
  clean,
  decimal,
  details,
  level,
  nameOf,
  quantity,
  readout,
  stamp,
  topicItems,
} from './analysis'
import { niceAxis } from './geometry'
import { Choices, Field, Layer, SeriesSource } from './Picker'
import { downloadPairs } from './download'

type Axis = 'x' | 'y'
type Props = { view: EditionView; update: Update; revision: string }
const label = (p: Pair, time: boolean, v: EditionView) => (time ? stamp(p.period) : nameOf(v.d, p.area))
const fmt = (v: number | null, m: Indicator) => quantity(v, m.digits, m.unit, true)
const key = (p: Pair) => p.area + '-' + p.period

function Dots({
  view,
  group,
  current,
  highlight,
  yMetric,
}: {
  view: EditionView
  group: Group
  current: Pair
  highlight: (point: Pair) => void
  yMetric: Indicator
}) {
  const { m, d, q } = view
  const ref = useRef<SVGSVGElement>(null)
  const time = q.sample === 'time'
  const { points, midX, midY } = group
  const drawing = useMemo(() => {
    const ax = niceAxis(points.map((p) => p.x)),
      ay = niceAxis(points.map((p) => p.y))
    if (!ax || !ay) return
    const px = (v: number) => 87 + ((v - ax.low) * 570) / (ax.high - ax.low)
    const py = (v: number) => 325 - ((v - ay.low) * 286) / (ay.high - ay.low)
    const coords = points.map((p) => [px(p.x), py(p.y)])
    const r = points.length > 1800 ? 1.65 : points.length > 180 ? 2.45 : 3.85
    // A single SVG path keeps maps of thousands of municipalities lightweight.
    const path = coords
      .map(
        ([x, y]) =>
          'M' +
          (x - r).toFixed(2) +
          ' ' +
          y.toFixed(2) +
          'a' +
          r +
          ',' +
          r +
          ' 0 1,0 ' +
          2 * r +
          ',0a' +
          r +
          ',' +
          r +
          ' 0 1,0 ' +
          -2 * r +
          ',0Z',
      )
      .join('')
    return { ax, ay, px, py, coords, path }
  }, [points])
  if (!drawing) return null
  const { ax, ay, px, py, coords, path } = drawing
  const title = label(current, time, view)
  const cx = px(current.x),
    cy = py(current.y)
  function hover(x: number, y: number) {
    const ctm = ref.current?.getScreenCTM()
    if (!ctm) return
    const screen = new DOMPoint(x, y).matrixTransform(ctm.inverse())
    let ix = -1,
      dist = 20 ** 2
    coords.forEach(([a, b], i) => {
      const candidate = (a - screen.x) ** 2 + (b - screen.y) ** 2
      if (candidate < dist) {
        dist = candidate
        ix = i
      }
    })
    if (ix >= 0) highlight(points[ix])
  }
  const textWidth = Math.min(250, Math.max(52, title.length * 7 + 18))
  const tx = Math.max(2, Math.min(cx - textWidth / 2, 710 - textWidth))
  const ty = cy < 80 ? cy + 12 : cy - 37
  return (
    <div className="ob-dot-area">
      <svg
        viewBox="0 0 720 385"
        ref={ref}
        role="img"
        aria-label={
          'Diagrama de dispersión. ' +
          m.title +
          ' y ' +
          yMetric.title +
          '. ' +
          points.length +
          ' observaciones. Los datos pueden recorrerse en la tabla.'
        }
        onPointerMove={(e) => hover(e.clientX, e.clientY)}
        onClick={(e) => hover(e.clientX, e.clientY)}
      >
        <text x="12" y="16" className="ob-dot-title">
          Y · {yMetric.unit}
        </text>
        {ay.ticks.map((v) => (
          <g key={v}>
            <line x1="87" x2="657" y1={py(v)} y2={py(v)} stroke={v === 0 ? '#aabfbb' : '#e5eceb'} />
            <text x="76" y={py(v) + 4} textAnchor="end">
              {axisLabel(v, ay.step, yMetric.unit)}
            </text>
          </g>
        ))}
        {ax.ticks.map((v) => (
          <g key={v}>
            <line x1={px(v)} x2={px(v)} y1="39" y2="325" stroke={v === 0 ? '#aabfbb' : '#e5eceb'} />
            <text x={px(v)} y="346" textAnchor="middle">
              {axisLabel(v, ax.step, m.unit)}
            </text>
          </g>
        ))}
        {midX !== null && (
          <line x1={px(midX)} x2={px(midX)} y1="39" y2="325" stroke="#79918e" strokeDasharray="4 4" />
        )}
        {midY !== null && (
          <line x1="87" x2="657" y1={py(midY)} y2={py(midY)} stroke="#79918e" strokeDasharray="4 4" />
        )}
        <text x="657" y="376" textAnchor="end" className="ob-dot-title">
          X · {m.unit}
        </text>
        <path d={path} fill="#107a71" fillOpacity={points.length > 600 ? 0.53 : 0.75} />
        {!time &&
          points
            .filter((p) => p.area === q.area)
            .map((p) => (
              <circle
                key={key(p)}
                cx={px(p.x)}
                cy={py(p.y)}
                r="6"
                fill="#152f38"
                stroke="#fff"
                strokeWidth="1.5"
              />
            ))}
        <circle cx={cx} cy={cy} r="9" stroke="#a64220" fill="#fff" strokeWidth="1.5" />
        <circle cx={cx} cy={cy} r="4.5" fill="#b45129" />
        <rect x={tx} y={ty} height="24" width={textWidth} rx="5" fill="#15373b" />
        <text x={tx + textWidth / 2} y={ty + 16} textAnchor="middle" style={{ fill: '#fff' }}>
          {title.length > 31 ? title.slice(0, 30) + '…' : title}
        </text>
      </svg>
      <div className="ob-row ob-dot-key">
        <span>Líneas discontinuas · medianas</span>
        <span>{time ? nameOf(d, q.area) : stamp(current.period)}</span>
      </div>
    </div>
  )
}

function AxisPicker({
  axis,
  view,
  select,
  close,
}: {
  axis: Axis
  view: EditionView
  select: (m: Indicator) => void
  close: () => void
}) {
  const [query, filter] = useState('')
  const { d, q, m } = view
  const options = axis === 'x' ? topicItems(d, q.area) : candidates(d, q, m)
  const words = clean(query).split(/\s+/)
  const shown = options.filter((i) =>
    words.every((w) =>
      clean(
        [i.title, i.code, d.catalog.sources[i.source].provider, d.catalog.topics[i.topic]].join(' '),
      ).includes(w),
    ),
  )
  return (
    <Layer
      title={axis === 'x' ? 'Serie horizontal · X' : 'Serie vertical · Y'}
      subtitle={axis === 'x' ? 'Elegir un indicador' : 'Misma frecuencia · ' + freqLabels[m.freq]}
      close={close}
    >
      <div className="ob-search">
        <Search size={16} />
        <input
          aria-label="Buscar indicador del cruce"
          data-autofocus
          value={query}
          onChange={(e) => filter(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && shown[0]) select(shown[0])
          }}
          placeholder="Busca por indicador, tema o fuente"
        />
      </div>
      <p className="ob-picker-count">
        {shown.length} series disponibles en {nameOf(d, q.area)}
      </p>
      <div className="ob-places ob-axis-pick">
        {shown.map((i) => (
          <button type="button" className="ob-place" key={i.id} onClick={() => select(i)}>
            <span>
              <strong>{i.title}</strong>
              <small>
                {d.catalog.sources[i.source].provider} · {d.catalog.topics[i.topic]} ·{' '}
                {freqLabels[i.freq]}
              </small>
            </span>
            <b>{i.unit}</b>
          </button>
        ))}
        {!shown.length && <p className="ob-empty">Prueba otro indicador o cambia la primera serie.</p>}
      </div>
    </Layer>
  )
}

export function Cross({ view, update, revision }: Props) {
  const { q, d, m, joint } = view
  const [axis, setAxis] = useState<Axis>()
  const [source, showSource] = useState<Indicator>()
  const [hover, setHover] = useState<Pair>()
  const [search, filter] = useState('')
  const [order, sort] = useState<'x' | 'y' | 'label'>('label')
  const [limit, more] = useState(35)
  const second = joint?.metric
  const group = joint?.group
  const time = q.sample === 'time'
  const kind = level(q.area)
  const scope = kind === 'aggregate' ? 'world' : kind
  const principal = kind === 'town' ? d.towns[q.area]?.[1] : q.area
  const areaParent =
    q.district === 'region'
      ? d.catalog.zones[principal]?.[1]
      : q.district === 'county'
        ? d.towns[q.area]?.[2]
        : q.district === 'province'
          ? principal
          : undefined
  const detail =
    areaParent && (kind === 'province' || kind === 'town') ? ' · ' + nameOf(d, areaParent) : ''
  const title = time ? nameOf(d, q.area) : q.eu ? 'UE-27' : labels[scope] + detail
  const canMap = (m.ranges[scope]?.[0] ?? 0) > 1 && (second?.ranges[scope]?.[0] ?? 0) > 1
  const current =
    hover ??
    (time ? group?.points.at(-1) : (group?.points.find((p) => p.area === q.area) ?? group?.points[0]))
  const pick = (which: Axis, i?: Indicator) => (
    <div className="ob-axis">
      <button
        type="button"
        className="ob-axis-main"
        onClick={() => setAxis(which)}
        aria-label={'Cambiar serie ' + which.toUpperCase() + ' · ' + (i?.title ?? 'Seleccionar')}
      >
        <span>{which.toUpperCase()}</span>
        <div>
          <b>{i?.title ?? 'Elegir serie'}</b>
          <small>{i ? d.catalog.sources[i.source].provider + ' · ' + i.unit : 'Misma frecuencia'}</small>
        </div>
      </button>
      {i && (
        <button
          type="button"
          className="ob-icon"
          aria-label={'Fuente de ' + which.toUpperCase()}
          onClick={() => showSource(i)}
        >
          <Info size={15} />
        </button>
      )}
    </div>
  )
  const filtered = useMemo(() => {
    if (!group) return []
    const needle = clean(search)
    const list = group.points.filter(
      (p) => !needle || clean([p.area, p.period, label(p, time, view)].join(' ')).includes(needle),
    )
    if (order === 'label')
      return time
        ? list.reverse()
        : list.sort((a, b) => nameOf(d, a.area).localeCompare(nameOf(d, b.area), 'es'))
    return list.sort((a, b) => b[order] - a[order])
  }, [d, view, group, order, search, time])
  return (
    <section className="ob-cross" aria-label="Cruce de indicadores">
      <div className="ob-dual">
        {pick('x', m)}
        <button
          type="button"
          className="ob-icon"
          disabled={!second}
          aria-label="Intercambiar ejes"
          onClick={() => second && update({ id: second.id, against: m.id, peers: [], at: 'last' })}
        >
          <ArrowLeftRight size={16} />
        </button>
        {pick('y', second)}
      </div>
      {group && second ? (
        <>
          <div className="ob-row ob-pair-settings">
            <div className="ob-actions">
              {canMap ? (
                <Choices
                  compact
                  label="Muestra del cruce"
                  items={[
                    { id: 'time', label: 'Evolución' },
                    { id: 'places', label: 'Territorios' },
                  ]}
                  value={q.sample}
                  action={(sample) =>
                    update({ sample, crossAt: sample === 'time' ? 'last' : 'widest', against: second.id })
                  }
                />
              ) : (
                <strong>{title} · Evolución</strong>
              )}
              {time && (
                <Choices
                  compact
                  label="Años del cruce"
                  items={[
                    { id: '5', label: '5 a' },
                    { id: '10', label: '10 a' },
                    { id: '20', label: '20 a' },
                    { id: 'all', label: 'Todo' },
                  ]}
                  value={q.span}
                  action={(span) => update({ span })}
                />
              )}
              {!time && (kind === 'town' || kind === 'province') && (
                <Field
                  value={q.district}
                  label="Ámbito del cruce"
                  options={[
                    { id: 'country', label: 'Toda España' },
                    { id: 'region', label: 'Mi comunidad' },
                    ...(kind === 'town' ? [{ id: 'province' as const, label: 'Mi provincia' }] : []),
                    ...(d.towns[q.area]?.[2] ? [{ id: 'county' as const, label: 'Mi comarca' }] : []),
                  ]}
                  onChange={(district) => update({ district })}
                />
              )}
              {!time && d.catalog.eu.includes(q.area) && (
                <Choices
                  compact
                  label="Países del cruce"
                  items={[
                    { id: 'all', label: 'Mundo' },
                    { id: 'eu', label: 'UE-27' },
                  ]}
                  value={q.eu ? 'eu' : 'all'}
                  action={(k) => update({ eu: k === 'eu' })}
                />
              )}
            </div>
            <div className="ob-actions">
              <Field
                label="Periodo del cruce"
                value={q.crossAt}
                onChange={(crossAt) => update({ crossAt })}
                options={[
                  { id: 'last', label: time ? 'Último común' : 'Último con datos' },
                  ...(!time ? [{ id: 'widest', label: 'Mayor cobertura' }] : []),
                  ...group.coverage
                    .slice()
                    .reverse()
                    .map((v) => ({
                      id: v.period,
                      label: (time ? 'Hasta ' : '') + stamp(v.period) + (time ? '' : ' · ' + v.count),
                    })),
                ]}
              />
              <button
                type="button"
                className="ob-action"
                disabled={!current}
                onClick={() => downloadPairs(view, revision)}
              >
                <Download size={15} />
                Exportar cruce
              </button>
            </div>
          </div>
          {current ? (
            <div className="ob-cross-grid">
              <div className="ob-card">
                <div className="ob-row ob-start">
                  <div>
                    <p className="ob-cap">
                      {title} · {stamp(group.first)}
                      {group.last !== group.first ? ' – ' + stamp(group.last) : ''}
                    </p>
                    <h2>{decimal(group.points.length, 0)} pares completos</h2>
                  </div>
                  <div className="ob-rho">
                    r de Pearson <b>{group.rho === null ? 'Sin cálculo' : decimal(group.rho, 3, true)}</b>
                  </div>
                </div>
                <Dots view={view} group={group} yMetric={second} current={current} highlight={setHover} />
                <p className="ob-hint">
                  {group.rho === null ? 'Se necesitan tres pares y variación en ambos ejes. ' : ''}
                  La correlación describe la asociación lineal de la muestra. Las tendencias comunes y los
                  valores extremos pueden alterarla. No implica causalidad.
                </p>
              </div>
              <aside className="ob-card ob-pair-list">
                <div className="ob-current">
                  <h3>{label(current, time, view)}</h3>
                  <div className="ob-row">
                    <span>X · {fmt(current.x, m)}</span>
                    <span>Y · {fmt(current.y, second)}</span>
                  </div>
                  {(current.xf || current.yf) && (
                    <small>
                      {[details(d.catalog, current.xf), details(d.catalog, current.yf)]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  )}
                </div>
                <label className="ob-search">
                  <Search size={14} />
                  <input
                    type="search"
                    aria-label="Buscar en los pares"
                    value={search}
                    placeholder={time ? 'Buscar periodo…' : 'Buscar territorio…'}
                    onChange={(e) => {
                      filter(e.currentTarget.value)
                      more(35)
                    }}
                  />
                </label>
                <div className="ob-pair-scroll">
                  <table>
                    <caption className="ob-sr">
                      Pares completos por {time ? 'fecha' : 'territorio'}
                    </caption>
                    <thead>
                      <tr>
                        {(['label', 'x', 'y'] as const).map((column) => (
                          <th key={column}>
                            <button type="button" onClick={() => sort(column)}>
                              {column === 'label'
                                ? time
                                  ? 'Fecha'
                                  : 'Territorio'
                                : column.toUpperCase()}{' '}
                              <ArrowDownUp size={12} />
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(0, limit).map((p) => (
                        <tr key={key(p)} className={p === current ? 'selected' : ''}>
                          <th>
                            <button type="button" onFocus={() => setHover(p)} onClick={() => setHover(p)}>
                              {label(p, time, view)}
                            </button>
                          </th>
                          <td>{readout(p.x, m)}</td>
                          <td>{readout(p.y, second)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filtered.length > limit && (
                    <button type="button" className="ob-more" onClick={() => more(limit + 80)}>
                      Mostrar más
                    </button>
                  )}
                  {!filtered.length && <p className="ob-empty">Sin coincidencias.</p>}
                </div>
                <p className="ob-hint">
                  Se excluyen {decimal(group.total - group.points.length, 0)} de {decimal(group.total, 0)}{' '}
                  filas. Faltan solo X en {group.dropped.noX}, solo Y en {group.dropped.noY} y ambas en{' '}
                  {group.dropped.both}.
                </p>
              </aside>
            </div>
          ) : (
            <p className="ob-empty">
              No hay observaciones coincidentes. Amplía el intervalo o elige otra pareja de series.
            </p>
          )}
        </>
      ) : (
        <p className="ob-empty">
          Esta serie carece de una referencia de igual frecuencia y calendario compatible. Elige otra
          serie X.
        </p>
      )}
      {axis && (
        <AxisPicker
          view={view}
          axis={axis}
          select={(next) => {
            const changed = axis === 'x' ? { id: next.id, against: '' } : { against: next.id }
            update({
              ...changed,
              crossAt: 'last',
              peers: [],
              at: 'last',
              surface: 'value',
              transform: 'level',
            })
            setAxis(undefined)
          }}
          close={() => setAxis(undefined)}
        />
      )}
      {source && (
        <Layer title={source.title} close={() => showSource(undefined)}>
          <SeriesSource area={q.area} catalog={d.catalog} m={source} />
        </Layer>
      )}
    </section>
  )
}
