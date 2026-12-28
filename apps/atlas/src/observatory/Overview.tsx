import { useMemo, useState } from 'react'
import { ArrowRight, BookOpen, ChartNoAxesCombined, ChevronRight, MapPinned } from 'lucide-react'
import type { Manifest } from '../lib/model'
import { useTable } from '../lib/data'
import type { Watch, Update } from './config'
import { seriesView } from './config'
import {
  latestChange,
  readout,
  clean,
  decimal,
  formatDelta,
  level,
  matchingAreas,
  observations,
  quantity,
  ranked,
  resolve,
  stamp,
} from './analysis'
import { freqLabels, labels, subjects } from './model'
import type { DeskData, Indicator, Scope, Timeline } from './model'
import { previewIndicators } from './reader'
import type { EditionView } from './reader'
import { leading, ordered } from './routes'
import { Layer, SeriesSource } from './Picker'
import { Plot, Shift, Spark } from './Plot'
import { ThematicMap } from './Map'

export type PaneProps = { manifest: Manifest; view: EditionView; update: Update }
const cardLabels: Record<string, string> = {
  'es-pop': 'Población residente',
  'es-gdp-index': 'PIB por habitante',
  'es-debt': 'Deuda de Maastricht',
  'es-unemployment': 'Tasa de paro · EPA',
  'es-pension-avg': 'Pensión media',
  'es-seniors': 'Población de 65 años o más',
}
function ChangeCard({
  d,
  area,
  m,
  manifest,
  current,
  select,
}: {
  d: DeskData
  area: string
  m: Indicator
  manifest: Manifest
  current: boolean
  select: () => void
}) {
  const [p, v] = d.now[area][m.id]
  const { data } = useTable<Timeline>(manifest, 'ob-s-' + m.id)
  const gap = m.freq === 'A' ? 1 : m.freq === 'Q' ? 4 : 12
  const delta = latestChange(m, d.now[area][m.id])
  const end = (data?.periods.indexOf(p) ?? -1) + 1
  const start = Math.max(0, end - Math.min(60, gap * 10))
  const values = data?.values[area]?.slice(start, end)
  const breaks = data?.periods
    .slice(start, end)
    .flatMap((date, j) =>
      m.breaks?.includes(date) || data.flags?.[area]?.[date]?.includes('b') ? [j] : [],
    )
  return (
    <button
      type="button"
      className={'ob-kpi' + (current ? ' current' : '')}
      onClick={select}
      aria-pressed={current}
      title={
        m.title + ' · ' + d.catalog.sources[m.source].provider + ' · ' + quantity(v, m.digits, m.unit)
      }
    >
      <span className="ob-kpi-label">{m.short ?? cardLabels[m.id] ?? m.title}</span>
      <strong>
        {readout(v, m)} <small>{m.unit}</small>
      </strong>
      <div>
        {delta !== null ? (
          <Shift value={delta} m={m} label="" />
        ) : (
          <span className="ob-na">Sin base anual</span>
        )}
        {values && values.length > 1 && <Spark values={values} breaks={breaks} active={current} />}
      </div>
      <small>
        {stamp(p)} · {d.catalog.sources[m.source].provider}
      </small>
    </button>
  )
}
function LevelCard({
  manifest,
  view,
  update,
}: {
  manifest: Manifest
  view: EditionView
  update: Update
}) {
  const { d, m, q, timeline: t } = view
  const [detail, showDetail] = useState(false)
  const at = resolve(t, q)
  const quick = useMemo(() => {
    const kind = level(q.area)
    if (q.section === 'overview' && q.area === 'ESP') {
      const id = ['es-unemployment', 'es-cpi', 'es-gdp-index', 'es-seniors'].find((k) => d.now.A09?.[k])
      if (id) return { id, area: 'A09', title: 'Comunidades · España', kind: 'region' as Scope }
    }
    const count = m.ranges[kind]?.[0] ?? 0
    if (count <= 1 || kind === 'aggregate') return null
    return {
      id: m.id,
      area: q.area,
      kind,
      title: q.eu && kind === 'world' ? 'Unión Europea' : labels[kind],
    }
  }, [m, d, q])
  const mini = useTable<Timeline>(manifest, 'ob-s-' + quick?.id, Boolean(quick && quick.id !== m.id))
  const spec = d.catalog.indicators.find((x) => x.id === quick?.id)
  const comparable = quick?.id === m.id
  const dataset = comparable ? t : mini.data
  const query: Watch = {
    ...q,
    id: spec?.id ?? m.id,
    area: quick?.area ?? q.area,
    surface: 'value',
    peers: [],
    at: comparable ? at : 'last',
    section: 'territory',
  }
  const when = dataset ? resolve(dataset, query) : ''
  const rows =
    dataset && spec && quick && when ? observations(dataset, spec, matchingAreas(d, query), when) : []
  const r = ranked(d, rows, 'value', 'high')
  const go = (area: string) =>
    update({ section: 'territory', area, id: query.id, at: when || 'last', surface: 'value', peers: [] })
  const ref = q.section === 'overview' && q.area === 'ESP'
  return (
    <aside className="ob-card ob-side">
      {quick && spec && dataset && r.count > 1 ? (
        <>
          <div className="ob-row ob-start">
            <div>
              <p className="ob-cap">
                {quick.title} · {stamp(when)}
              </p>
              <h3>{ref ? spec.title : 'Distribución territorial'}</h3>
            </div>
            <MapPinned size={18} aria-hidden />
          </div>
          <ThematicMap manifest={manifest} d={d} m={spec} q={query} rows={rows} select={go} compact />
          <div className="ob-map-summary side">
            <div>
              <span>Mediana</span>
              <strong>{quantity(r.median, spec.digits, spec.unit, true)}</strong>
            </div>
            <div>
              <span>Con dato</span>
              <strong>
                {decimal(r.count, 0)} / {decimal(r.total, 0)}
              </strong>
            </div>
          </div>
          <div className="ob-row">
            <span>{d.catalog.sources[spec.source].provider}</span>
            <button type="button" className="ob-link" onClick={() => go(query.area)}>
              Mapa y clasificación <ArrowRight size={14} />
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="ob-cap">Criterio estadístico</p>
          <h3>Cómo leer esta serie</h3>
          <p className="ob-definition">{m.note}</p>
          <dl className="ob-age-metrics">
            <div>
              <dt>Fuente</dt>
              <dd>{d.catalog.sources[m.source].provider}</dd>
            </div>
            <div>
              <dt>Frecuencia</dt>
              <dd>{freqLabels[m.freq]}</dd>
            </div>
            <div>
              <dt>Calendario</dt>
              <dd>
                {stamp(m.first)} – {stamp(m.last)}
              </dd>
            </div>
          </dl>
          <button type="button" className="ob-link" onClick={() => showDetail(true)}>
            Abrir la ficha <ArrowRight size={14} />
          </button>
        </>
      )}
      {detail && (
        <Layer close={() => showDetail(false)} title={m.title} subtitle="Fuentes y método">
          <SeriesSource area={q.area} catalog={d.catalog} m={m} />
        </Layer>
      )}
    </aside>
  )
}
function OtherTopics({ view, update }: { view: EditionView; update: Update }) {
  const { q, d } = view
  const suggestions = subjects.flatMap((subject) => {
    const lead = leading(d, q.area, 1, subject)[0]
    return lead ? [lead] : []
  })
  return (
    <section className="ob-secondary">
      <div className="ob-row">
        <h2>Explorar por tema</h2>
        <div className="ob-actions">
          <button
            type="button"
            className="ob-link"
            onClick={() =>
              update({
                section: 'monitor',
                board: { ...q.board, peer: '', cut: 'last', preset: 'profile' },
              })
            }
          >
            Panorama por áreas <ArrowRight size={15} />
          </button>
          <button
            type="button"
            className="ob-quiet"
            onClick={() =>
              update({
                section: 'catalog',
                topic: 'all',
                global: false,
                filter: '',
                frequency: 'all',
                review: 'all',
              })
            }
          >
            <BookOpen size={15} />
            Todas las series
          </button>
        </div>
      </div>
      <div className="ob-topic-grid">
        {suggestions.map((m) => {
          const [date, n] = d.now[q.area][m.id]
          return (
            <button type="button" key={m.id} onClick={() => update({ ...seriesView(m.id), peers: [] })}>
              <div className="ob-row">
                <strong>{d.catalog.topics[m.topic]}</strong>
                <ChevronRight size={15} />
              </div>
              <div>{m.title}</div>
              <div className="ob-row">
                <b>{quantity(n, m.digits, m.unit, true)}</b>
                <span>{stamp(date)}</span>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
function TopicSeries({ view, update }: { view: EditionView; update: Update }) {
  const { d, m, q } = view
  const [query, filter] = useState('')
  const entries = ordered(d, q.area, m.topic).filter((item) =>
    clean([item.title, item.code, d.catalog.sources[item.source].provider].join(' ')).includes(
      clean(query),
    ),
  )
  return (
    <section className="ob-secondary ob-card">
      <div className="ob-row">
        <h2>
          {d.catalog.topics[m.topic]} · {entries.length} series
        </h2>
        <label className="ob-search">
          <input
            type="search"
            maxLength={70}
            value={query}
            aria-label="Filtrar las series del tema"
            placeholder="Indicador o fuente…"
            onChange={(event) => filter(event.currentTarget.value)}
          />
        </label>
      </div>
      <div className="ob-series-table">
        <table>
          <thead>
            <tr>
              <th>Indicador</th>
              <th>Proveedor</th>
              <th>Periodo más reciente</th>
              <th>Valor</th>
              <th>Δ anual</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((item) => {
              const [date, n] = d.now[q.area][item.id]
              const diff = latestChange(item, d.now[q.area][item.id])
              return (
                <tr key={item.id} className={m.id === item.id ? 'selected' : ''}>
                  <th>
                    <button type="button" onClick={() => update({ ...seriesView(item.id), peers: [] })}>
                      <ChartNoAxesCombined size={15} />
                      {item.title}
                    </button>
                  </th>
                  <td>{d.catalog.sources[item.source].provider}</td>
                  <td>{stamp(date)}</td>
                  <td>{quantity(n, item.digits, item.unit, true)}</td>
                  <td>{formatDelta(diff, item)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!entries.length && <p className="ob-empty">Ninguna serie de este tema coincide con el filtro.</p>}
    </section>
  )
}
export function Overview(props: PaneProps) {
  const { d, q, m } = props.view
  const list = previewIndicators(props.view)
  const summary = q.section === 'overview'
  return (
    <>
      <div className="ob-row ob-headline">
        <p className="ob-cap">
          {summary ? 'Indicadores principales' : d.catalog.topics[m.topic] + ' · series destacadas'}
        </p>
        <span>Último dato de cada serie · variación interanual</span>
      </div>
      <section
        className="ob-kpis"
        aria-label="Indicadores destacados"
        style={{ gridTemplateColumns: 'repeat(' + Math.max(3, list.length) + ', minmax(0,1fr))' }}
      >
        {list.map((item) => (
          <ChangeCard
            key={item.id}
            m={item}
            manifest={props.manifest}
            area={q.area}
            d={d}
            current={m.id === item.id}
            select={() => props.update({ ...seriesView(item.id), section: q.section, peers: [] })}
          />
        ))}
      </section>
      <div className="ob-dashboard">
        <Plot view={props.view} update={props.update} revision={props.manifest.revision} />
        <LevelCard {...props} />
      </div>
      {summary ? (
        <OtherTopics view={props.view} update={props.update} />
      ) : (
        <TopicSeries key={m.topic} view={props.view} update={props.update} />
      )}
    </>
  )
}
