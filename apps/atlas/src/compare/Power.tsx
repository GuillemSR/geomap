import { Divider } from '../ui/Divider'
import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Filter,
  Info,
  X,
} from 'lucide-react'
import type { Plant } from '../lib/model'
import { assetLabel, countryName, number, SINES_PLANT, SINES_PORT, technologies } from '../lib/model'
import { cameraChanged, change, compare, focusEntity, modal, notify, setUI, useAtlas } from '../lib/store'
import { powerSummary } from '../lib/queries'
import type { Comparison } from '../lib/scene'
import { countriesOptions, displayRange, powerDataset } from './compareData'
import { Choice } from '../ui/Choice'
import { TopicSelect } from './Compare'
import { countryBounds } from '../map/geography'
import type { Mark } from '../map/geography'
import { blue, coral } from '../map/paint'
import { MapView } from '../map/SafeMap'

type Summary = ReturnType<typeof powerSummary>
const colors = [blue, coral]
const featured = ['Gas', 'Hydro', 'Wind', 'Solar']
function PowerChart({ groups, names }: { groups: Summary; names: string[] }) {
  const c = useAtlas((s) => s.scene.comparison)
  const [all, expand] = useState(false)
  const selected = groups.find((g) => g.key === c.fuel)
  const defaults =
    (c.a === 'ESP' && c.b === 'PRT') || (c.a === 'PRT' && c.b === 'ESP')
      ? featured.map((k) => groups.find((g) => g.key === k)).filter((g): g is Summary[number] => !!g)
      : groups.slice(0, 4)
  for (const g of groups) if (defaults.length < 4 && !defaults.includes(g)) defaults.push(g)
  if (selected && !defaults.includes(selected)) defaults.splice(3, 1, selected)
  const show = all ? groups : defaults
  const domain = displayRange(Math.max(1, ...show.flatMap((g) => g.values)))
  return (
    <section className="power-chart" aria-label="Gráfico de potencia por tecnología">
      <header>
        <h2>Potencia registrada por tecnología</h2>
        <div className="chart-key">
          {names.map((name, i) => (
            <span key={i} title={name}>
              <i style={{ background: colors[i] }} />
              {name}
            </span>
          ))}
        </div>
      </header>
      <div className="chart-sub">
        <span>MW históricos · inventario 2021</span>
        {groups.length > 4 && (
          <button className="text-button" onClick={() => expand(!all)}>
            {all ? 'Ver resumen' : `Ver las ${groups.length} tecnologías`}
          </button>
        )}
      </div>
      {!groups.length ? (
        <div className="empty-chart">Ninguna central cumple la consulta.</div>
      ) : (
        <div className={`chart-rows ${all ? 'expanded' : ''}`}>
          {show.map((g) => (
            <button
              key={g.key}
              className="power-group"
              aria-pressed={c.fuel === g.key}
              onClick={() => compare({ fuel: c.fuel === g.key ? '' : g.key })}
              title={`${g.label} · Filtrar mapa y tabla`}
            >
              <span>{g.label}</span>
              <div className="pair">
                {Array.from({ length: 5 }, (_, i) => (
                  <i aria-hidden key={i} style={{ left: `${((i + 1) / 6) * 100}%` }} />
                ))}
                {g.values.map((n, i) => {
                  const ratio = n / domain.max,
                    inside = ratio > 0.84
                  return (
                    <div key={i} className="bar-track">
                      <div
                        className={`bar ${inside ? 'inside' : ''} ${i ? 'bar-second' : ''}`}
                        style={{ width: `${ratio * 100}%`, background: colors[i] }}
                      >
                        <span>
                          <span className="sr-only">{names[i]} </span>
                          {g.counts[i] ? `${number(n, 0)} MW` : 'Sin datos'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </button>
          ))}
        </div>
      )}
      {!!groups.length && (
        <div className="axis">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>{number(i * domain.step, 2)}</span>
          ))}
        </div>
      )}
      <button className="chart-note" onClick={() => modal('sources')}>
        Cobertura parcial del inventario histórico <Info />
      </button>
    </section>
  )
}

type SortKey = Comparison['sort']
function PowerTable({
  rows,
  selected,
  onSelect,
}: {
  rows: Plant[]
  selected?: string
  onSelect: (p: Plant) => void
}) {
  const data = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const [current, to] = useState(0)
  const pages = Math.max(1, Math.ceil(rows.length / 30))
  const page = Math.min(current, pages - 1)
  const header = (label: string, key: SortKey) => (
    <th aria-sort={c.sort !== key ? 'none' : c.desc ? 'descending' : 'ascending'}>
      <button
        onClick={() => {
          to(0)
          compare({ sort: key, desc: c.sort === key ? !c.desc : key === 'mw' })
        }}
      >
        {label}
        {c.sort !== key ? <ChevronsUpDown /> : c.desc ? <ArrowDown /> : <ArrowUp />}
      </button>
    </th>
  )
  function mark(id: string) {
    const marked = c.marked.includes(id) ? c.marked.filter((k) => k !== id) : [...c.marked, id]
    if (marked.length > 100) {
      notify('Puedes marcar hasta 100 centrales por vista.')
      return
    }
    compare({ marked, list: marked.length ? c.list : 'all' }, false)
  }
  return (
    <section className="compare-table">
      <header>
        <h2>
          Centrales <small>{number(rows.length)}</small>
        </h2>
        {c.fuel && (
          <button className="tag" onClick={() => compare({ fuel: '' })}>
            {technologies[c.fuel]}
            <X />
          </button>
        )}
        {c.marked.length > 0 && (
          <button
            className="tag"
            onClick={() => compare({ list: c.list === 'all' ? 'selection' : 'all' })}
          >
            {c.list === 'all' ? `Solo marcadas (${c.marked.length})` : 'Ver todas'}
          </button>
        )}
        <span className="spacer" />
        {c.area ? (
          <button
            className="tag"
            aria-label="Quitar área fijada"
            onClick={() => compare({ area: null, camera: null })}
          >
            Área fijada
            <X />
          </button>
        ) : (
          <label className="check">
            <input type="checkbox" checked={c.inView} onChange={() => compare({ inView: !c.inView })} />
            Área visible
          </label>
        )}
        <Choice
          label="Filtrar por tecnología"
          className="table-filter"
          options={[
            { key: '', label: 'Todas las tecnologías' },
            ...Object.entries(technologies).map(([key, label]) => ({ key, label })),
          ]}
          value={c.fuel}
          onChange={(fuel) => {
            to(0)
            compare({ fuel })
          }}
        >
          <Filter />
          {c.fuel ? technologies[c.fuel] : 'Tecnología'}
        </Choice>
        <div className="pager">
          <button
            className="icon-btn"
            disabled={!page}
            aria-label="Página anterior"
            onClick={() => to(page - 1)}
          >
            <ChevronLeft />
          </button>
          {page + 1} / {pages}
          <button
            className="icon-btn"
            disabled={page === pages - 1}
            aria-label="Página siguiente"
            onClick={() => to(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </header>
      <table>
        <thead>
          <tr>
            <th>
              <span className="sr-only">Marcar</span>
            </th>
            {header('Nombre', 'name')}
            {header('País', 'country')}
            {header('Tecnología', 'fuel')}
            {header('Potencia', 'mw')}
            {header('Inicio', 'year')}
            <th>Fuente</th>
            <th>
              <span className="sr-only">Abrir en el atlas</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(page * 30, page * 30 + 30).map((p) => (
            <tr
              key={p.id}
              aria-selected={selected === p.id || c.marked.includes(p.id)}
              onClick={() => onSelect(p)}
            >
              <td onClick={(e) => e.stopPropagation()}>
                <label className="power-mark">
                  <input
                    type="checkbox"
                    aria-label={`Marcar ${p.name}`}
                    checked={c.marked.includes(p.id)}
                    onChange={() => mark(p.id)}
                  />
                </label>
              </td>
              <td>
                <button className="row-title" title={p.name}>
                  {p.id === SINES_PLANT ? 'Sines' : p.name}
                  {data.links[p.id]?.end && (
                    <span className="closed-year"> · Salida {data.links[p.id].end}</span>
                  )}
                </button>
              </td>
              <td>{countryName(data.countries, p.country)}</td>
              <td>{technologies[p.fuel]}</td>
              <td>{number(p.mw, 2)} MW</td>
              <td>{p.year ?? 'Sin fecha'}</td>
              <td>
                <button
                  className="ref-link"
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelect(p)
                    modal('sources')
                  }}
                >
                  WRI
                </button>
              </td>
              <td>
                <button
                  aria-label={`Abrir ${p.name} en el atlas`}
                  className="icon-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    focusEntity(p, true)
                  }}
                >
                  <ArrowUpRight />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <div className="table-empty">
          Sin resultados.{' '}
          <button
            className="link-btn"
            onClick={() => compare({ fuel: '', linked: false, list: 'all', inView: false, area: null })}
          >
            Quitar filtros
          </button>
        </div>
      )}
      <p className="method">
        {c.area
          ? 'Se cuentan las centrales del área fijada, aunque desplaces el mapa.'
          : 'Se incluyen todos los territorios de ambos países, salvo que actives «Área visible».'}{' '}
        Los símbolos representan la potencia. Si se solapan, se prioriza la central de mayor potencia. La
        tabla conserva todas las filas.
      </p>
    </section>
  )
}

export function PowerCompare() {
  const data = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const f = useAtlas((s) => s.scene.filters)
  const focus = useAtlas((s) => s.scene.focus)
  const bounds = useAtlas((s) => (s.scene.comparison.inView ? s.bounds : undefined))
  const codes = useMemo(() => [...new Set(data.plants.map((p) => p.country))], [data])
  const countries = useMemo(() => [c.a, c.b], [c.a, c.b])
  const names = countries.map((k) => countryName(data.countries, k))
  const {
    sorted,
    summary: groups,
    visible,
  } = useMemo(() => powerDataset(data, c, f, bounds, focus), [data, c, f, bounds, focus])
  const selected = visible.find((p) => p.id === (focus === SINES_PORT ? SINES_PLANT : focus))
  const marks = useMemo<Mark[]>(
    () =>
      [...visible]
        .sort((a, b) => b.mw - a.mw)
        .map((p) => ({
          id: p.id,
          label: `${assetLabel(p)} · ${number(p.mw)} MW`,
          coord: p.coord,
          shape: 'bubble',
          color: p.country === c.a ? '#1949e6d9' : '#f96659db',
          weight: p.mw,
          size: Math.max(4, Math.min(22, 0.455 * Math.sqrt(p.mw))),
        })),
    [visible, c.a],
  )
  const target = useMemo(
    () => (c.area ? { bounds: c.area, padding: 30 } : countryBounds(data, countries)),
    [data, countries, c.area],
  )
  if (!codes.includes(c.a) || !codes.includes(c.b))
    return (
      <div className="load-error" role="status">
        El inventario carece de datos de potencia para uno de estos territorios.
        <button
          className="link-btn"
          onClick={() =>
            compare({
              a: 'ESP',
              b: 'PRT',
              camera: null,
              fuel: '',
              list: 'all',
              area: null,
              marked: [],
              inView: false,
            })
          }
        >
          Ver España y Portugal
        </button>
        <TopicSelect />
      </div>
    )
  function choose(i: number, key: string) {
    compare({ [i === 0 ? 'a' : 'b']: key, camera: null, marked: [], list: 'all', fuel: '', area: null })
  }
  function select(p: Plant, fly = false) {
    changeSelected(
      p,
      fly ? { lon: p.coord[0], lat: p.coord[1], zoom: Math.max(c.camera?.zoom ?? 0, 7.5) } : c.camera,
    )
  }
  function changeSelected(p: Plant, camera: Comparison['camera']) {
    const prior = useAtlas.getState().scene
    const next = { ...prior.comparison, camera }
    change({ comparison: next, focus: p.id })
  }
  return (
    <>
      <div className="comparison-title">
        <h1 className="duo-title">
          <Choice
            label="Primer país"
            value={c.a}
            options={countriesOptions(data.countries, codes, c.b)}
            onChange={(k) => choose(0, k)}
          />
          <span>y</span>
          <Choice
            label="Segundo país"
            value={c.b}
            options={countriesOptions(data.countries, codes, c.a)}
            onChange={(k) => choose(1, k)}
          />
        </h1>
        <span className="separator" />
        <TopicSelect />
        <button className="edition-tag" onClick={() => modal('sources')}>
          WRI · Edición 2021
        </button>
      </div>
      {c.linked && (
        <div className="linked-info">
          Se aplican los filtros de tecnología, potencia y año del atlas.{' '}
          <button onClick={() => compare({ linked: false })}>Quitar filtros</button>
        </div>
      )}
      <div className="power-timing">
        <strong>Inventario de 2021</strong>
        <span>
          Las sumas incluyen centrales con salida documentada. La potencia actual puede diferir.
        </span>
        {selected && data.links[selected.id]?.end && (
          <button className="closed-year" onClick={() => modal('sources')}>
            {assetLabel(selected)} · salida en {data.links[selected.id].end} según PyPSA <ArrowUpRight />
          </button>
        )}
      </div>
      <div className="comparison-grid">
        <Divider desk="compare" />
        <div className="comparison-map">
          <MapView
            palette="compare"
            countries={countries}
            catalogue={data}
            camera={c.camera}
            target={target}
            features={marks}
            active={selected?.id}
            area={c.area}
            onPick={(hit) => {
              const plant = data.byId.get(hit.ids[0])
              if (plant?.kind === 'plant') select(plant)
            }}
            onMove={(camera, bounds, manual) => {
              setUI({ bounds })
              if (manual) cameraChanged(camera, 'compare')
            }}
          />
          {selected && focus !== SINES_PORT && (
            <div className="chart-callout">
              <button onClick={() => focusEntity(selected, true)}>
                {assetLabel(selected)} · {number(selected.mw, 2)} MW <ArrowUpRight />
              </button>
              <button
                className="icon-btn"
                aria-label="Deseleccionar central"
                onClick={() => change({ focus: null })}
              >
                <X />
              </button>
            </div>
          )}
        </div>
        <PowerChart groups={groups} names={names} />
      </div>
      <PowerTable
        key={`${c.a}-${c.b}-${c.fuel}-${c.list}`}
        rows={sorted}
        selected={selected?.id}
        onSelect={(p) => select(p, true)}
      />
    </>
  )
}
