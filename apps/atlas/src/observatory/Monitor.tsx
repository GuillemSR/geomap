import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartSpline,
  Check,
  ChevronRight,
  Download,
  FileText,
  Info,
  Layers3,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react'
import type { Manifest } from '../lib/model'
import type { BoardQuery, Update } from './config'
import { seriesView } from './config'
import type { EditionView } from './reader'
import type { Indicator, Subject } from './model'
import { freqLabels, subjects, originalCode } from './model'
import { clean, details, formatDelta, nameOf, quantity, reason, stamp } from './analysis'
import { ordered } from './routes'
import { AreaPicker, Choices, Field, Layer, SeriesSource } from './Picker'
import { Spark } from './Plot'
import { exportCsv } from './download'
import { identifiers, monitorCSV, presets, type TrackingRow } from './tracking'
import './monitor.css'

type Props = { view: EditionView; manifest: Manifest; update: Update }
type Configure = (value: Partial<BoardQuery>) => void
type Dialog = 'choose' | 'reference' | 'method' | Indicator
const max = 12

function Editor({
  view,
  close,
  apply,
}: {
  view: EditionView
  close: () => void
  apply: (ids: string[]) => void
}) {
  const { d, q, board } = view
  const [selection, set] = useState(board!.rows.map((r) => r.m.id))
  const [topic, filterTopic] = useState<'all' | Subject>('all')
  const [input, filter] = useState('')
  const available = ordered(d, q.area)
  const terms = clean(input).split(/\s+/).filter(Boolean)
  const candidates = available.filter((m) => {
    if (topic !== 'all' && m.topic !== topic) return false
    const words = clean(
      [
        m.title,
        m.short,
        d.catalog.topics[m.topic],
        m.id,
        d.catalog.sources[m.source].provider,
        originalCode(m, q.area),
      ].join(' '),
    )
    return terms.every((t) => words.includes(t))
  })
  const selected = selection.flatMap((id) => d.catalog.indicators.filter((m) => m.id === id))
  const toggle = (id: string) =>
    set(
      selection.includes(id)
        ? selection.filter((k) => k !== id)
        : selection.length < max
          ? [...selection, id]
          : selection,
    )
  const move = (i: number, by: number) => {
    const copy = selection.slice()
    const item = copy.splice(i, 1)[0]
    copy.splice(i + by, 0, item)
    set(copy)
  }
  return (
    <Layer wide title="Elegir indicadores" subtitle={'Seguimiento · ' + nameOf(d, q.area)} close={close}>
      <p className="ob-citation-help">
        Elige hasta doce series. Con las flechas puedes cambiar el orden en que se verán en el panel y el
        CSV.
      </p>
      <div className="mn-edit">
        <div>
          <div className="ob-search" role="search">
            <Search size={16} />
            <input
              data-autofocus
              aria-label="Buscar indicador para seguimiento"
              placeholder="Nombre, código o fuente…"
              value={input}
              onChange={(e) => filter(e.target.value)}
            />
            {input && (
              <button
                className="ob-icon"
                aria-label="Borrar búsqueda de indicadores"
                onClick={() => filter('')}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="mn-filter">
            <Field
              label="Tema de seguimiento"
              value={topic}
              options={[
                { id: 'all', label: 'Todos los temas' },
                ...subjects
                  .filter((k) => available.some((m) => m.topic === k))
                  .map((k) => ({ id: k, label: d.catalog.topics[k] })),
              ]}
              onChange={filterTopic}
            />
            <small role="status">{candidates.length} series</small>
          </div>
          <div className="mn-checks" role="group" aria-label="Series para añadir">
            {candidates.map((m) => {
              const chosen = selection.includes(m.id)
              return (
                <button
                  key={m.id}
                  disabled={!chosen && selection.length >= max}
                  onClick={() => toggle(m.id)}
                  aria-pressed={chosen}
                >
                  <span>
                    {m.title}
                    <small>
                      {d.catalog.sources[m.source].provider} · {m.unit} · {freqLabels[m.freq]}
                    </small>
                  </span>
                  {chosen ? <Check size={16} /> : <Plus size={16} />}
                </button>
              )
            })}
            {!candidates.length && <p>No hay series con esos términos en este territorio.</p>}
          </div>
        </div>
        <div>
          <div className="mn-filter">
            <strong>
              Mi selección · {selection.length} / {max}
            </strong>
            <button className="ob-link" onClick={() => set([])} disabled={!selection.length}>
              Vaciar
            </button>
          </div>
          <ol className="mn-order" aria-label="Orden de las series">
            {selected.map((m, i) => (
              <li key={m.id}>
                <small>{String(i + 1).padStart(2, '0')}</small>
                <span>
                  {m.title}
                  {!d.now[q.area]?.[m.id] && <small>Sin cobertura aquí</small>}
                </span>
                <button aria-label={'Subir ' + m.title} onClick={() => move(i, -1)} disabled={i === 0}>
                  <ArrowUp size={14} />
                </button>
                <button
                  aria-label={'Bajar ' + m.title}
                  onClick={() => move(i, 1)}
                  disabled={i === selected.length - 1}
                >
                  <ArrowDown size={14} />
                </button>
                <button aria-label={'Quitar ' + m.title} onClick={() => toggle(m.id)}>
                  <X size={14} />
                </button>
              </li>
            ))}
          </ol>
          {!selected.length && <p>Añade al menos una serie de la lista.</p>}
        </div>
      </div>
      <div className="mn-bottom">
        <button className="ob-action" onClick={close}>
          Cancelar
        </button>
        <button className="ob-action emph" onClick={() => apply(selection)} disabled={!selection.length}>
          <Check size={14} /> Aplicar selección
        </button>
      </div>
    </Layer>
  )
}
function Controls({
  view,
  configure,
  show,
}: {
  view: EditionView
  configure: Configure
  show: (v: Dialog) => void
}) {
  const { q, d } = view,
    { peer, cut } = view.board!
  const b = q.board
  const options = (Object.keys(presets) as BoardQuery['preset'][]).flatMap((id) => {
    const n = identifiers(d, q.area, { ...b, preset: id }).length
    return id === b.preset || n >= (id === 'custom' ? 1 : 2) ? [{ id, label: presets[id] }] : []
  })
  const last = d.catalog.vintage.slice(0, 7)
  const years = Array.from({ length: Number(last.slice(0, 4)) - 1989 }, (_, i) =>
    String(Number(last.slice(0, 4)) - i),
  )
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).filter(
    (m) => cut.slice(0, 4) + '-' + m <= last,
  )
  const close = b.cut === 'last' ? 'last' : cut.slice(0, 4)
  const reference = peer ? nameOf(d, peer) : ''
  return (
    <>
      <div className="mn-toolbar">
        <div className="mn-personal">
          <Field
            label="Panel de indicadores"
            value={b.preset}
            options={options}
            onChange={(preset) => configure({ preset })}
          />
          <button className="ob-action" onClick={() => show('choose')}>
            <SlidersHorizontal size={14} />
            Personalizar
          </button>
        </div>
        <div className="mn-calendar">
          <CalendarDays size={15} />
          <span>Cierre</span>
          <Field
            label="Año de cierre"
            value={close}
            options={[
              { id: 'last', label: 'Último disponible' },
              ...years.map((y) => ({ id: y, label: y })),
            ]}
            onChange={(y) => {
              const value = y + '-' + (close === 'last' ? '12' : cut.slice(5, 7))
              configure({ cut: y === 'last' ? y : value > last ? last : value })
            }}
          />
          {close !== 'last' && (
            <Field
              label="Mes de cierre"
              value={cut.slice(5)}
              options={months.map((m) => ({ id: m, label: stamp('2000-' + m).split(' ')[0] }))}
              onChange={(m) => configure({ cut: close + '-' + m })}
            />
          )}
        </div>
      </div>
      <div className="mn-context">
        <div>
          <span className="mn-own">{nameOf(d, q.area)}</span>
          <button
            className={peer ? 'mn-peer' : 'ob-link'}
            aria-label={peer ? 'Cambiar referencia · ' + reference : 'Añadir referencia'}
            onClick={() => show('reference')}
          >
            {peer ? (
              <>
                <span>{reference}</span>
                <ChevronRight size={14} />
              </>
            ) : (
              <>
                <Users size={15} />
                Añadir referencia
              </>
            )}
          </button>
          {peer && (
            <button
              className="ob-icon"
              aria-label="Quitar referencia de seguimiento"
              onClick={() => configure({ peer: '' })}
            >
              <X size={14} />
            </button>
          )}
        </div>
        {peer ? (
          <Choices
            label="Alineación de las series"
            compact
            value={b.policy}
            items={[
              { id: 'common', label: 'Último común' },
              { id: 'latest', label: 'Último propio' },
            ]}
            action={(policy) => configure({ policy })}
          />
        ) : (
          <span>El cierre limita el periodo observado. Cada serie conserva su frecuencia.</span>
        )}
      </div>
    </>
  )
}
function MonitorRow({
  view,
  r,
  update,
  show,
}: {
  view: EditionView
  r: TrackingRow
  update: Update
  show: (v: Dialog) => void
}) {
  const { d } = view,
    { peer } = view.board!
  const { m, own, peer: b, gap, gapUnit, explanation, lag, latest } = r
  const name = d.catalog.sources[m.source].provider
  const aligned = latest && latest !== own.period
  const warning =
    own.value === null
      ? 'Sin dato al cierre'
      : aligned
        ? 'Último propio · ' + stamp(latest)
        : lag
          ? 'Dato más antiguo'
          : ''
  const critical = details(d.catalog, own.flags)
  const delta = own.delta
  return (
    <tr>
      <th scope="row">
        <button
          className="mn-open"
          onClick={() =>
            update({
              ...seriesView(m.id),
              at: own.period || 'last',
              peers: b?.value != null ? [peer] : [],
            })
          }
          disabled={!r.t.values[view.q.area] || !own.period}
        >
          <span className="sr-only">Abrir evolución de </span>
          <strong>
            {m.title}
            <ArrowUpRight size={12} />
          </strong>
          <small>
            {name} · {freqLabels[m.freq]}
          </small>
        </button>
      </th>
      <td>
        <span>{own.period ? stamp(own.period) : '—'}</span>
        {warning && <small className="mn-flag">{warning}</small>}
      </td>
      <td className="mn-amount" title={quantity(own.value, m.digits, m.unit)}>
        <strong>{quantity(own.value, m.digits, m.unit, true)}</strong>
        {critical && <small className="mn-flag">{critical}</small>}
      </td>
      <td title={reason(own, m)}>
        <span
          className={
            'mn-delta ' + (delta === null ? 'mn-null' : delta > 0 ? 'mn-up' : delta < 0 ? 'mn-down' : '')
          }
        >
          {delta === null ? 'Sin base' : formatDelta(delta, m)}
        </span>
      </td>
      <td className="mn-trend">
        {r.window.filter((n) => n !== null).length > 1 ? (
          <Spark values={r.window} breaks={r.breaks} />
        ) : (
          <small>Sin serie</small>
        )}
      </td>
      {peer && (
        <>
          <td title={quantity(b?.value ?? null, m.digits, m.unit)}>
            {quantity(b?.value ?? null, m.digits, m.unit, true)}
            {b?.flags && <small className="mn-flag">{details(d.catalog, b.flags)}</small>}
          </td>
          <td title={explanation}>
            {gap === null ? (
              <small>{explanation === 'Sin dato en el mismo periodo' ? 'Sin par' : explanation}</small>
            ) : (
              quantity(gap, m.digits, gapUnit, true, true)
            )}
          </td>
        </>
      )}
      <td>
        <button
          className="ob-icon"
          aria-label={'Fuente de ' + m.title}
          title="Fuente y definición"
          onClick={() => show(m)}
        >
          <BookOpen size={14} />
        </button>
      </td>
    </tr>
  )
}

function Report({ view, revision }: { view: EditionView; revision: string }) {
  const [state, set] = useState<'ready' | 'loading' | 'failed'>('ready')
  const active = state === 'loading'
  async function download() {
    set('loading')
    try {
      const { savePanel } = await import('./sheet')
      savePanel(view, revision)
      set('ready')
    } catch {
      set('failed')
    }
  }
  return (
    <>
      {state === 'failed' && (
        <span role="alert" className="ob-hint">
          No se pudo generar el informe.
        </span>
      )}
      <button
        type="button"
        className="ob-action"
        disabled={active || !view.board?.rows.length}
        title="Descargar el panel como informe HTML con gráficos y fuentes"
        aria-label="Descargar informe del panel"
        onClick={() => void download()}
      >
        <FileText size={15} />
        {active ? 'Preparando…' : state === 'failed' ? 'Reintentar' : 'Informe'}
      </button>
    </>
  )
}

export function Monitor({ view, manifest, update }: Props) {
  const [dialog, show] = useState<Dialog>()
  const { d, q } = view,
    b = q.board
  const { peer, rows, cut, issues } = view.board!
  const configure: Configure = (patch) => update({ board: { ...b, ...patch } })
  const close = () => show(undefined)
  const valid = rows.filter((r) => r.own.value !== null).length
  const pairs = rows.filter((r) => r.gap !== null).length
  const shifts = rows.filter((r) => r.own.delta !== null).length
  const providers = new Set(rows.map((r) => d.catalog.sources[r.m.source].provider)).size
  const pct = rows.length ? Math.round((valid * 100) / rows.length) : 0
  return (
    <section className="mn-board" aria-label="Panel de seguimiento">
      <header>
        <div>
          <p className="ob-cap">Seguimiento · Hasta {stamp(cut)}</p>
          <h2>Panel de indicadores</h2>
        </div>
        <div className="ob-actions">
          <button className="ob-action" onClick={() => show('method')}>
            <Info size={15} />
            Cómo se lee
          </button>
          <Report view={view} revision={manifest.revision} />
          <button
            className="ob-action"
            disabled={!rows.length}
            onClick={() =>
              exportCsv(
                'Seguimiento-' + q.area + '-' + cut + '-' + manifest.revision,
                monitorCSV(view, manifest.revision),
              )
            }
          >
            <Download size={15} />
            CSV
          </button>
        </div>
      </header>
      <Controls view={view} configure={configure} show={show} />
      <div className="mn-score" aria-label="Cobertura al cierre" role="group">
        <div>
          <Layers3 size={18} />
          <span>
            <b>
              {valid} de {rows.length}
            </b>{' '}
            con dato
          </span>
          <div className="mn-rail" aria-hidden="true">
            <i style={{ width: pct + '%' }} />
          </div>
        </div>
        <div>
          <ChartSpline size={18} />
          <span>
            <b>{shifts}</b> con variación interanual
          </span>
        </div>
        {peer ? (
          <div>
            <Users size={18} />
            <span>
              <b>{pairs}</b> {pairs === 1 ? 'diferencia comparable' : 'diferencias comparables'}
            </span>
          </div>
        ) : (
          <div>
            <BookOpen size={18} />
            <span>
              <b>{providers}</b> {providers === 1 ? 'proveedor' : 'proveedores'}
            </span>
          </div>
        )}
      </div>
      {issues.map((message) => (
        <p key={message} className="ob-warning" role="status">
          {message}
        </p>
      ))}
      {rows.length ? (
        <div className="mn-table" tabIndex={0} role="region" aria-label="Valores y comparaciones">
          <table className={peer ? 'paired' : ''}>
            <thead>
              <tr>
                <th scope="col">Indicador · fuente</th>
                <th scope="col">Periodo</th>
                <th scope="col">{nameOf(d, q.area)}</th>
                <th scope="col">Δ anual</th>
                <th scope="col" className="mn-trend">
                  Hasta 5 años
                </th>
                {peer && (
                  <>
                    <th scope="col">{nameOf(d, peer)}</th>
                    <th scope="col">Diferencia</th>
                  </>
                )}
                <th scope="col">
                  <span className="ob-sr">Método</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <MonitorRow view={view} r={r} key={r.m.id} update={update} show={show} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mn-none">
          <strong>Este panel no tiene series disponibles en el territorio.</strong>
          <button className="ob-action" onClick={() => configure({ preset: 'general' })}>
            Ver la selección general
          </button>
        </div>
      )}
      <p className="mn-hint">
        {peer
          ? 'La diferencia resta la referencia al valor principal en el mismo periodo. «Sin par» indica que falta una de las observaciones. '
          : ''}
        Elige un indicador para abrir su evolución. Las líneas muestran hasta cinco años de la serie
        principal con escala propia.
      </p>
      {dialog === 'choose' && (
        <Editor
          view={view}
          close={close}
          apply={(series) => {
            configure({ preset: 'custom', series })
            close()
          }}
        />
      )}
      {dialog === 'reference' && (
        <AreaPicker
          d={d}
          area={q.area}
          sameLevel
          omit={[q.area]}
          close={close}
          select={(id) => {
            configure({ peer: id })
            close()
          }}
        />
      )}
      {dialog === 'method' && (
        <Layer title="Cómo leer el seguimiento" subtitle="Fuentes y comparabilidad" close={close}>
          <article className="ob-source">
            <h3>Panorama por áreas</h3>
            <p>
              Elige esta opción para ver una serie de cada tema disponible. Da prioridad a las fuentes
              españolas para España y a las internacionales para otros países. En municipios y provincias
              se adapta al catálogo local. Personalizar permite conservar una lista fija al cambiar de
              territorio.
            </p>
            <p>
              Informe descarga un documento autónomo con los valores al cierre, hasta cinco años de
              historia por serie y las fuentes. Incluye la tabla CSV y una copia de la consulta para
              importar en el cuaderno.
            </p>
            <h3>Cierre de periodo</h3>
            <p>
              Un mes de cierre limita los periodos según su fecha final. En junio entran el segundo
              trimestre y los meses hasta junio. Una cifra anual entra en diciembre. El panel usa los
              valores revisados de la edición {manifest.revision}. Puede incluir revisiones realizadas
              después del cierre.
            </p>
            <h3>Una fecha por indicador</h3>
            <p>
              «Último común» retrocede hasta el dato más reciente de ambos territorios en cada fila. Si no
              hay observaciones compartidas, muestra únicamente el dato principal. «Último propio»
              conserva siempre la fecha del territorio principal y busca una referencia en esa misma
              fecha.
            </p>
            <p>
              «Dato más antiguo» indica que han pasado al menos dos intervalos de la frecuencia de la
              serie desde la última cifra propia. Los calendarios de cada productor pueden variar. El
              panel no rellena los huecos.
            </p>
            <h3>Dos diferencias distintas</h3>
            <p>
              Δ anual compara con el mismo periodo del año anterior. La diferencia territorial resta al
              valor principal el de la referencia. Para tasas se expresa en puntos porcentuales. Entre
              monedas locales diferentes o definiciones incompatibles, se omite.
            </p>
            <h3>Comprobar el origen</h3>
            <p>
              Usa el libro de cada fila para abrir el código, la definición y los ficheros de origen. El
              CSV conserva los valores sin abreviar.
            </p>
          </article>
        </Layer>
      )}
      {dialog && typeof dialog === 'object' && (
        <Layer title={dialog.title} subtitle={'Ficha estadística · ' + dialog.unit} close={close}>
          <SeriesSource catalog={d.catalog} m={dialog} area={q.area} />
        </Layer>
      )}
    </section>
  )
}
