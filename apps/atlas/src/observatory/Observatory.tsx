import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Banknote,
  BarChart3,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  ChartColumn,
  Scale,
  ChevronDown,
  ChevronRight,
  CircleEllipsis,
  Coins,
  Quote,
  ScatterChart,
  Factory,
  Globe2,
  HeartPulse,
  House,
  Landmark,
  Leaf,
  MapPin,
  MapPinned,
  PanelTop,
  ListFilter,
  ReceiptText,
  RefreshCw,
  Ship,
  Users,
  Zap,
} from 'lucide-react'
import type { Manifest } from '../lib/model'
import { Layer, AreaPicker, SeriesSource } from './Picker'
import type { Subject } from './model'
import { subjects, levelLabels } from './model'
import type { Watch, Update } from './config'
import { seriesView } from './config'
import { adapt, ordered } from './routes'
import type { EditionView } from './reader'
import { readIndex, loadView } from './reader'
import { level, nameOf, parents, resolve, topicItems } from './analysis'
import { PeriodField } from './Plot'
import { Overview } from './Overview'
import { Registry } from './Registry'
import { Territories } from './Territories'
import { Cross } from './Cross'
import { Citation } from './Citation'
import { Ages } from './Ages'
import { Monitor } from './Monitor'
import { Purchasing } from './Purchasing'
import { coverage } from './purchasing'
import './observatory.css'

const icons = {
  accounts: ChartColumn,
  work: BriefcaseBusiness,
  prices: ReceiptText,
  tax: Coins,
  public: Landmark,
  people: Users,
  living: HeartPulse,
  homes: House,
  banks: Banknote,
  energy: Zap,
  climate: Leaf,
  external: Ship,
}
type Props = {
  manifest: Manifest
  query: Watch
  write: Update
  openAtlas: (iso: string) => void
  openLab: (iso: string) => void
}
type HeaderProps = Props & { view: EditionView; pick: () => void; switchArea: (a: string) => void }
function Topline({ view, manifest, write, pick, switchArea, openAtlas, openLab }: HeaderProps) {
  const [dialog, open] = useState<'source' | 'related' | 'citation'>()
  const { q, d, m } = view
  const area = q.area
  const kind = level(area)
  const country = kind === 'world' ? area : 'ESP'
  const national = area === 'ESP'
  const trail = parents(d, area)
  const count = Object.keys(d.now[area] ?? {}).length
  const age = kind === 'world' || kind === 'region' || kind === 'province'
  const canMap = (m.ranges[kind]?.[0] ?? 0) > 1
  const inSeries = q.section === 'series' || q.section === 'overview'
  return (
    <header className="ob-topline">
      <div className="ob-row ob-start">
        <div className="ob-place-heading">
          <div className="ob-breadcrumb">
            <Globe2 size={13} />
            {!trail.length && <span>{national ? 'Observatorio nacional' : levelLabels[kind]}</span>}
            {trail.map((key) => (
              <span key={key}>
                <button type="button" onClick={() => switchArea(key)}>
                  {nameOf(d, key)}
                </button>
                <ChevronRight size={12} />
              </span>
            ))}
            {kind === 'town' && d.towns[area]?.[2] && (
              <button type="button" onClick={() => switchArea(d.towns[area][2]!)}>
                {nameOf(d, d.towns[area][2]!)}
              </button>
            )}
          </div>
          <div className="ob-title-row">
            <h1>
              <button
                type="button"
                className="ob-place-switch"
                onClick={pick}
                aria-label={'Cambiar territorio · ' + nameOf(d, area)}
              >
                <span>{nameOf(d, area)}</span>
                <ChevronDown size={22} strokeWidth={1.6} />
              </button>
            </h1>
            <span className="ob-iso">{kind === 'world' ? area : area.slice(1)}</span>
            <button
              type="button"
              className="ob-metadata"
              onClick={() =>
                write({
                  section: 'catalog',
                  filter: '',
                  topic: 'all',
                  global: false,
                  frequency: 'all',
                  review: 'all',
                })
              }
            >
              {count} series
            </button>
          </div>
        </div>
        <div className="ob-head-buttons">
          <button
            type="button"
            className="ob-action"
            onClick={() => open('citation')}
            aria-label="Citar esta vista"
          >
            <Quote size={14} />
            Citar
          </button>
          {inSeries && (
            <button type="button" className="ob-action" onClick={() => open('source')}>
              <BookOpen size={15} />
              Fuente y método
            </button>
          )}
          <button type="button" className="ob-action" onClick={() => open('related')}>
            <CircleEllipsis size={15} />
            Explorar
          </button>
          <button type="button" className="ob-action emph" onClick={pick}>
            <MapPin size={15} />
            Cambiar territorio
          </button>
        </div>
      </div>
      {q.section !== 'catalog' && (
        <div className="ob-work-modes">
          <nav aria-label="Vistas del Observatorio">
            <button
              type="button"
              aria-current={q.section === 'overview' ? 'page' : undefined}
              onClick={() => write({ section: 'overview' })}
            >
              <PanelTop size={15} />
              Resumen
            </button>
            <button
              type="button"
              aria-current={q.section === 'series' ? 'page' : undefined}
              onClick={() => write({ section: 'series' })}
            >
              <BarChart3 size={15} />
              Evolución
            </button>
            {canMap && (
              <button
                type="button"
                aria-current={q.section === 'territory' ? 'page' : undefined}
                onClick={() => write({ section: 'territory' })}
              >
                <MapPinned size={15} />
                Mapa y ranking
              </button>
            )}
            <button
              type="button"
              aria-current={q.section === 'cross' ? 'page' : undefined}
              onClick={() => write({ section: 'cross' })}
            >
              <ScatterChart size={15} />
              Cruzar indicadores
            </button>
            <button
              type="button"
              aria-current={q.section === 'monitor' ? 'page' : undefined}
              onClick={() => write({ section: 'monitor' })}
            >
              <ListFilter size={15} /> Seguimiento
            </button>
            {coverage(d, area) && (
              <button
                type="button"
                aria-current={q.section === 'purchasing' ? 'page' : undefined}
                onClick={() => write({ section: 'purchasing' })}
              >
                <Scale size={15} />
                Poder de compra
              </button>
            )}
            {age && (
              <button
                type="button"
                aria-current={q.section === 'age' ? 'page' : undefined}
                onClick={() => write({ section: 'age' })}
              >
                <Users size={15} />
                Pirámide
              </button>
            )}
          </nav>
          {inSeries && <PeriodField view={view} update={write} />}
        </div>
      )}
      {dialog === 'citation' && (
        <Citation view={view} revision={manifest.revision} close={() => open(undefined)} />
      )}
      {dialog === 'source' && (
        <Layer title={m.title} subtitle={'Ficha estadística · ' + m.unit} close={() => open(undefined)}>
          <SeriesSource area={q.area} catalog={d.catalog} m={m} />
        </Layer>
      )}
      {dialog === 'related' && (
        <Layer
          title={'Explorar ' + nameOf(d, country)}
          subtitle="En el atlas de investigación"
          close={() => open(undefined)}
        >
          <div className="ob-related">
            <button type="button" onClick={() => openAtlas(country)}>
              <MapPinned size={19} />
              <span>
                <b>Atlas de campo</b>
                <small>Localizar puertos, redes y centrales en el mapa.</small>
              </span>
              <ArrowRight size={16} />
            </button>
            <button type="button" onClick={() => openLab(country)}>
              <Factory size={19} />
              <span>
                <b>Balance energético</b>
                <small>Contrastar generación y combustibles con los datos nacionales.</small>
              </span>
              <ArrowRight size={16} />
            </button>
            {country === 'ESP' &&
              ['A09', 'P08', 'M08019']
                .filter((x) => x !== q.area)
                .map((x) => (
                  <button
                    type="button"
                    key={x}
                    onClick={() => {
                      switchArea(x)
                      open(undefined)
                    }}
                  >
                    <Building2 size={19} />
                    <span>
                      <b>{nameOf(d, x)}</b>
                      <small>{levelLabels[level(x)]}</small>
                    </span>
                    <ArrowRight size={16} />
                  </button>
                ))}
          </div>
        </Layer>
      )}
    </header>
  )
}
function Rail({ view, write }: HeaderProps) {
  const { q, d, m } = view
  const summary = q.section === 'overview'
  const catalog = q.section === 'catalog'
  function show(topic: Subject) {
    const first = ordered(d, q.area, topic)[0]
    if (!first) {
      write({ section: 'catalog', topic, global: true, filter: '', review: 'all', frequency: 'all' })
      return
    }
    write({ ...seriesView(first.id), peers: [] })
  }
  return (
    <aside className="ob-rail">
      <div className="ob-rail-top">
        <span className="ob-cap">GeoMap · 06</span>
        <h2>Observatorio</h2>
      </div>
      <nav aria-label="Temas del Observatorio">
        <button
          type="button"
          className="ob-summary-link"
          aria-current={summary ? 'page' : undefined}
          onClick={() => {
            const item = ordered(d, q.area)[0]
            if (item) write({ ...seriesView(item.id), section: 'overview', peers: [] })
          }}
        >
          <PanelTop size={16} />
          Panel general
        </button>
        <p className="ob-cap">Áreas de estudio</p>
        {subjects.map((k) => {
          const Icon = icons[k]
          const n = topicItems(d, q.area, k).length
          const active =
            q.section === 'age'
              ? 'people'
              : q.section === 'purchasing'
                ? 'prices'
                : catalog
                  ? q.topic
                  : summary || q.section === 'monitor'
                    ? ''
                    : m.topic
          return (
            <button
              type="button"
              key={k}
              className={!n ? 'ob-unavailable' : ''}
              onClick={() => show(k)}
              title={
                n
                  ? n + ' series de ' + d.catalog.topics[k]
                  : 'Sin datos aquí. Explorar el catálogo completo.'
              }
              aria-current={active === k ? 'page' : undefined}
            >
              <Icon size={16} />
              <span>{d.catalog.topics[k]}</span>
              <small>{n || '–'}</small>
            </button>
          )
        })}
      </nav>
      <div className="ob-rail-bottom">
        <button
          type="button"
          aria-current={catalog ? 'page' : undefined}
          onClick={() =>
            write({
              section: 'catalog',
              topic: 'all',
              global: false,
              filter: '',
              frequency: 'all',
              review: 'all',
            })
          }
        >
          <BookOpen size={16} />
          Catálogo de series
        </button>
        <span>Corte {d.catalog.vintage.split('-').reverse().join('/')}</span>
      </div>
    </aside>
  )
}
type State = { view?: EditionView; error?: string; forQuery?: Watch; revision?: string }
export function Observatory(props: Props) {
  const { manifest, query, write } = props
  const [state, setState] = useState<State>({})
  const [dialog, setDialog] = useState<'place' | 'coverage'>()
  const [retry, again] = useState(0)
  const [transition, setTransition] = useState('')
  const main = useRef<HTMLDivElement>(null)
  const available = Boolean(manifest.files['ob-catalog'])
  useEffect(() => {
    if (!available) return
    let current = true
    loadView(manifest, query)
      .then((view) => {
        if (current) setState({ view, forQuery: query, revision: manifest.revision })
      })
      .catch((e: unknown) => {
        if (current)
          setState({
            error: e instanceof Error ? e.message : 'No se han podido leer los datos.',
            forQuery: query,
            revision: manifest.revision,
          })
      })
    return () => {
      current = false
    }
  }, [available, query, manifest, retry])
  useEffect(() => {
    main.current?.scrollTo(0, 0)
  }, [query.id, query.section, query.area])
  const view = state.revision === manifest.revision ? state.view : undefined
  if (!available)
    return (
      <main className="ob-empty">
        Esta edición histórica es anterior al Observatorio. Abre la edición actual para consultar las
        series.
      </main>
    )
  if (state.error && state.forQuery === query && state.revision === manifest.revision)
    return (
      <main role="alert" className="ob-empty">
        <p>{state.error}</p>
        <button
          type="button"
          className="ob-action"
          onClick={() => {
            setState({})
            again((n) => n + 1)
          }}
        >
          <RefreshCw size={15} />
          Reintentar
        </button>
        <button
          type="button"
          className="ob-action"
          onClick={() =>
            write({ area: 'ESP', section: 'overview', id: 'es-growth', at: 'last', peers: [] })
          }
        >
          Volver a España
        </button>
      </main>
    )
  if (!view)
    return (
      <main className="ob-empty" role="status">
        Abriendo el Observatorio nacional…
      </main>
    )
  const { q, d, timeline, m } = view
  async function switchArea(area: string) {
    setDialog(undefined)
    try {
      const data = level(area) === 'town' && !d.now[area] ? await readIndex(manifest, true) : d
      const next = adapt(data, q, area)
      setTransition(
        next.id !== q.id &&
          q.section !== 'overview' &&
          q.section !== 'monitor' &&
          !(q.section === 'purchasing' && next.section === 'purchasing')
          ? 'La serie anterior no cubre ' +
              nameOf(data, area) +
              '. Consulta la nueva fuente antes de comparar.'
          : '',
      )
      write(next)
    } catch {
      setTransition('No se han podido leer los datos municipales. Vuelve a intentarlo.')
    }
  }
  const header = { ...props, view, pick: () => setDialog('place'), switchArea }
  const pane = { manifest, view, update: write }
  const close = () => setDialog(undefined)
  return (
    <main className="ob-theme ob-layout" aria-label="Observatorio nacional">
      <Rail {...header} />
      <div className="ob-content" ref={main} aria-busy={state.forQuery !== query}>
        <div className="ob-container">
          <Topline {...header} />
          {(transition || view.fallback) && (
            <div className="ob-warning" role="status">
              {transition || view.fallback}
              {transition && (
                <button type="button" className="ob-quiet" onClick={() => setTransition('')}>
                  Entendido
                </button>
              )}
            </div>
          )}
          {q.section === 'purchasing' ? (
            <Purchasing {...pane} />
          ) : q.section === 'monitor' ? (
            <Monitor {...pane} />
          ) : q.section === 'age' ? (
            <Ages view={view} update={write} revision={manifest.revision} />
          ) : q.section === 'territory' ? (
            <Territories
              {...pane}
              eligible={() => setDialog('coverage')}
              chooseArea={(area) =>
                write({
                  area,
                  peers: q.peers.filter((a) => a !== area),
                  at: resolve(timeline, q) || 'last',
                })
              }
            />
          ) : q.section === 'cross' ? (
            <Cross
              key={q.area + q.sample + q.id + q.against + q.crossAt + q.span + q.eu + q.district}
              view={view}
              update={write}
              revision={manifest.revision}
            />
          ) : q.section === 'catalog' ? (
            <Registry {...pane} filter={query.filter} />
          ) : (
            <Overview {...pane} />
          )}
          <footer className="ob-footer">
            <span>GeoMap 6.0 · {manifest.revision}</span>
            <span>Datos versionados · Los periodos varían según la fuente.</span>
          </footer>
        </div>
      </div>
      {dialog === 'place' && (
        <AreaPicker d={d} area={q.area} select={(a) => void switchArea(a)} close={close} />
      )}
      {dialog === 'coverage' && (
        <AreaPicker
          d={d}
          area={q.area}
          close={close}
          timeline={timeline}
          indicator={m}
          select={(a) => {
            write({
              area: a,
              eu: false,
              district: level(a) === 'town' ? 'province' : 'country',
              peers: [],
              at: 'last',
            })
            close()
          }}
        />
      )}
    </main>
  )
}
