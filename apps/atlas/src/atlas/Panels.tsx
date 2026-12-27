import { useLayoutEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSearch,
  Filter,
  Globe2,
  Keyboard,
  LocateFixed,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Scan,
  BoxSelect,
  X,
  Link2,
} from 'lucide-react'
import { center } from '../map/control'
import { portable } from '../lib/embedded'
import { useRenderer, setRenderer } from '../map/renderer'
import { fitStudyArea, setStudyArea } from './area'
import {
  change,
  filters,
  focusEntity,
  go,
  modal,
  panel,
  resetAtlas,
  setUI,
  useAtlas,
  state,
  suppressShortcuts,
} from '../lib/store'
import { noFilters } from '../lib/scene'
import type { Asset, Layer } from '../lib/model'
import {
  assetLabel,
  coordLabel,
  countryName,
  entityKind,
  layerNames,
  networkLabels,
  normalize,
  number,
  technologies,
} from '../lib/model'
import { fuelOptions, labelCountry } from '../lib/queries'
import type { Pick } from '../map/geography'
import { Close } from '../ui/common'
import { Marker } from './Inspector'
import { PanelDivider } from './PanelDivider'
import './panels.css'

const titles = { layers: 'Capas', filters: 'Filtros', map: 'Mapa', measure: 'Medir', table: 'Resultados' }
const layerList = Object.keys(layerNames) as Layer[]

function MapOptions() {
  const map = useAtlas((s) => s.scene.map)
  const renderer = useRenderer()
  const shortcuts = useAtlas((s) => s.suppressShortcuts)
  const names = {
    depth: 'Batimetría',
    relief: 'Relieve terrestre',
    roads: 'Red viaria principal',
    places: 'Nombres de lugar',
  }
  return (
    <>
      <div className="map-options">
        <button
          onClick={() => {
            change({ camera: null, focus: null, filters: noFilters })
            panel(null)
          }}
        >
          <Globe2 />
          Ver el mundo
        </button>
        <button onClick={resetAtlas}>
          <LocateFixed />
          Volver a Sines
        </button>
      </div>
      <h4>Cartografía</h4>
      {(Object.keys(map) as (keyof typeof map)[]).map((key) => (
        <label key={key} className="check">
          <input
            type="checkbox"
            checked={map[key]}
            onChange={() => change({ map: { ...map, [key]: !map[key] } })}
          />
          {names[key]}
        </label>
      ))}
      {!portable && (
        <div className="map-engine">
          <h4>Motor del mapa</h4>
          <div className="engine-choice" role="group" aria-label="Motor del mapa">
            <button
              type="button"
              aria-pressed={renderer === 'webgl'}
              onClick={() => setRenderer('webgl')}
            >
              WebGL
            </button>
            <button
              type="button"
              aria-pressed={renderer === 'canvas'}
              onClick={() => setRenderer('canvas')}
            >
              Mapa 2D
            </button>
          </div>
          <p>Si WebGL falla, prueba el mapa 2D. Solo cambia en este navegador.</p>
        </div>
      )}
      <div className="map-options">
        <button onClick={() => modal('sources')}>
          <FileSearch />
          Fuentes y atribución
        </button>
        <button onClick={() => modal('export')}>
          <Download />
          Exportar mapa y datos
        </button>
        <button onClick={() => modal('share')}>
          <Link2 />
          Compartir enlace
        </button>
        <button onClick={() => modal('library')}>
          <BookOpen />
          Mis vistas
        </button>
        <button onClick={() => modal('help')}>
          <Keyboard />
          Ayuda y atajos
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={!shortcuts} onChange={() => suppressShortcuts(!shortcuts)} />
        Atajos de una tecla
      </label>
    </>
  )
}
function Layers() {
  const data = useAtlas((s) => s.data)
  const f = useAtlas((s) => s.scene.filters)
  const counts = useMemo(
    () =>
      data.assets.reduce<Record<string, number>>((acc, item) => {
        const key = item.kind === 'line' ? item.type : item.kind
        acc[key] = (acc[key] ?? 0) + 1
        return acc
      }, {}),
    [data],
  )
  function choose(layers: Layer[]) {
    const extend = layers.some((v) => !['plant', 'port'].includes(v))
    filters({ layers, ...(extend ? { scope: 'world', region: '', territory: '' } : {}) })
  }
  return (
    <>
      <div className="mini-tabs">
        <button aria-pressed={f.scope === 'sines'} onClick={resetAtlas}>
          Caso Sines
        </button>
        <button aria-pressed={f.scope === 'world'} onClick={() => filters({ scope: 'world' })}>
          Inventario
        </button>
      </div>
      <p>
        {f.scope === 'sines'
          ? 'Vista inicial del puerto y la central. Activa Inventario para explorar el resto de activos.'
          : 'Elige qué activos quieres ver en el mapa y la tabla.'}
      </p>
      <div className="panel-title-row">
        <h4>Activos</h4>
        <button onClick={() => choose(layerList)}>Todos</button>
        <button onClick={() => choose([])}>Ninguno</button>
      </div>
      {layerList.map((key, i) => (
        <div key={key}>
          {i === 2 && <h4>Redes esquemáticas</h4>}
          <label className="check">
            <input
              type="checkbox"
              checked={f.layers.includes(key)}
              onChange={() =>
                choose(f.layers.includes(key) ? f.layers.filter((k) => k !== key) : [...f.layers, key])
              }
            />
            <Marker kind={key === 'plant' || key === 'port' ? key : 'line'} />
            {layerNames[key]}
            <small>{f.scope === 'sines' && i < 2 ? '1' : number(counts[key])}</small>
          </label>
        </div>
      ))}
      <p>
        Las líneas indican recorridos aproximados. No miden el flujo ni acreditan la operación actual.
      </p>
      <h4>Datos por país</h4>
      <div className="map-options">
        <button onClick={() => go('compare', 'gas')}>
          Importaciones de gas <ArrowUpRight />
        </button>
        <button onClick={() => go('compare', 'minerals')}>
          Producción minera <ArrowUpRight />
        </button>
      </div>
    </>
  )
}

function Filters({ missing }: { missing: number }) {
  const { countries } = useAtlas((s) => s.data)
  const f = useAtlas((s) => s.scene.filters)
  const regions = useMemo(
    () => [...new Set(Object.values(countries).map((c) => c.region))].sort(),
    [countries],
  )
  const codes = useMemo(
    () =>
      Object.keys(countries)
        .filter((k) => !f.region || countries[k].region === f.region)
        .sort((a, b) => countries[a].name.localeCompare(countries[b].name, 'es')),
    [countries, f.region],
  )
  const [tech, showTech] = useState(false)
  const patch = (value: Partial<typeof f>) => filters({ scope: 'world', ...value }, false)
  return (
    <>
      <button className="text-button" onClick={() => filters(noFilters)}>
        <RotateCcw />
        Restablecer filtros
      </button>
      <label className="form-row">
        Región
        <select
          value={f.region}
          onChange={(e) =>
            change({
              filters: { ...f, scope: 'world', region: e.target.value as typeof f.region, territory: '' },
              camera: null,
              focus: null,
            })
          }
        >
          <option value="">Todas las regiones</option>
          {regions.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label className="form-row">
        País o territorio
        <select
          value={f.territory}
          onChange={(e) =>
            change({
              filters: { ...f, scope: 'world', territory: e.target.value },
              camera: null,
              focus: null,
              profile: !!e.target.value,
            })
          }
        >
          <option value="">Todos los territorios</option>
          {!f.region && <option value="unknown">Puertos por revisar</option>}
          {codes.map((k) => (
            <option key={k} value={k}>
              {countryName(countries, k)}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={f.visible}
          onChange={() => (f.visible ? patch({ visible: false }) : setStudyArea(state().bounds, true))}
        />
        Solo el área visible
      </label>
      {f.area && (
        <section className="fixed-area">
          <div className="closeable">
            <b>Área fijada</b>
            <button
              className="icon-btn"
              title="Quitar área"
              aria-label="Quitar área"
              onClick={() => filters({ area: null })}
            >
              <X />
            </button>
          </div>
          <p>
            {coordLabel([f.area[0], f.area[1]])}
            <br />
            {coordLabel([f.area[2], f.area[3]])}
          </p>
          <button className="text-button" onClick={() => fitStudyArea(f.area!)}>
            <LocateFixed />
            Encuadrar área
          </button>
        </section>
      )}
      <div className="map-options area-options">
        <button onClick={() => setStudyArea(state().bounds)}>
          <Scan />
          Fijar área visible
        </button>
        <button onClick={() => panel('draw')}>
          <BoxSelect />
          Dibujar área
        </button>
      </div>
      {f.visible && <p>Al guardar o compartir se conservan los límites visibles en ese momento.</p>}
      <h4>Centrales eléctricas</h4>
      {!f.layers.includes('plant') ? (
        <button className="secondary" onClick={() => patch({ layers: [...f.layers, 'plant'] })}>
          <Plus />
          Activar centrales
        </button>
      ) : (
        <>
          <button className="select-tech" aria-expanded={tech} onClick={() => showTech(!tech)}>
            Tecnologías <b>{f.fuels?.length ?? 'Todas'}</b>
            <ChevronRight />
          </button>
          {tech && (
            <>
              <div className="panel-title-row">
                <button onClick={() => patch({ fuels: null })}>Todas</button>
                <button onClick={() => patch({ fuels: [] })}>Ninguna</button>
              </div>
              {fuelOptions.map((fuel) => {
                const selected = !f.fuels || f.fuels.includes(fuel)
                return (
                  <label className="check" key={fuel}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        patch({
                          fuels: selected
                            ? (f.fuels ?? fuelOptions).filter((k) => k !== fuel)
                            : [...(f.fuels ?? []), fuel],
                        })
                      }
                    />
                    {technologies[fuel]}
                  </label>
                )
              })}
            </>
          )}
          <div className="number-pair">
            <label className="form-row">
              Mínimo · MW
              <input
                type="number"
                min={0}
                max={22500}
                value={f.minimum}
                onFocus={(e) => e.target.select()}
                onChange={(e) => patch({ minimum: Math.max(0, Math.min(+e.target.value, 22500)) })}
              />
            </label>
            <label className="form-row">
              Máximo · MW
              <input
                type="number"
                min={0}
                max={22500}
                value={f.maximum}
                onFocus={(e) => e.target.select()}
                onChange={(e) => patch({ maximum: Math.max(0, Math.min(+e.target.value, 22500)) })}
              />
            </label>
          </div>
          {f.minimum > f.maximum && <p role="alert">El mínimo supera el máximo.</p>}
          <label className="form-row">
            Año de inicio
            <select value={f.dates} onChange={(e) => patch({ dates: e.target.value as typeof f.dates })}>
              <option value="all">Todos, incluidos los sin fecha</option>
              <option value="range">Intervalo de años</option>
              <option value="unknown">Sin fecha</option>
            </select>
          </label>
          {f.dates === 'range' && (
            <div className="number-pair">
              {(['from', 'to'] as const).map((field) => (
                <label className="form-row" key={field}>
                  {field === 'from' ? 'Desde' : 'Hasta'}
                  <select value={f[field]} onChange={(e) => patch({ [field]: Number(e.target.value) })}>
                    {Array.from({ length: 125 }, (_, i) => (
                      <option key={i}>{2020 - i}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          {f.dates === 'range' && f.from > f.to && <p role="alert">Revisa el orden de los años.</p>}
          <p>
            {number(missing)} {missing === 1 ? 'central' : 'centrales'} sin fecha
            {f.dates === 'range' ? ' fuera del intervalo' : ''}. El año corresponde al inicio según WRI.
          </p>
        </>
      )}
    </>
  )
}
function Results({ items, group }: { items: Asset[]; group?: Pick }) {
  const data = useAtlas((s) => s.data)
  const resultIds = useAtlas((s) => s.resultIds)
  const focus = useAtlas((s) => s.scene.focus)
  const [term, search] = useState('')
  const [expanded, expand] = useState(false)
  const [page, goTo] = useState(0)
  const [sort, setSort] = useState({ key: -1, asc: true })
  const filtered = useMemo(() => {
    const ids = resultIds ? new Set(resultIds) : null,
      q = normalize(term)
    let rows = items.filter(
      (a) =>
        (!ids || ids.has(a.id)) &&
        (!q || normalize(assetLabel(a) + ' ' + labelCountry(data, a) + ' ' + a.id).includes(q)),
    )
    function value(a: Asset) {
      switch (sort.key) {
        case 0:
          return assetLabel(a)
        case 1:
          return labelCountry(data, a)
        case 2:
          return entityKind(a)
        case 3:
          return a.kind === 'plant' ? a.mw : -1
        default:
          return a.kind === 'plant' ? (a.year ?? -1) : -1
      }
    }
    const collator = new Intl.Collator('es', { numeric: true })
    if (sort.key !== -1)
      rows = rows.sort((a, b) => {
        const x = value(a),
          y = value(b)
        return (
          (sort.asc ? 1 : -1) *
          (typeof x === 'number' && typeof y === 'number'
            ? x - y
            : collator.compare(String(x), String(y)))
        )
      })
    return rows
  }, [items, data, resultIds, term, sort])
  useLayoutEffect(() => {
    // Share exactly the sorted and filtered rows across pages. Local search
    // terms are transient and never become part of a public URL.
    setUI({ tableRows: filtered.map((row) => row.id) })
    return () => setUI({ tableRows: undefined })
  }, [filtered])
  const last = Math.max(0, Math.ceil(filtered.length / 40) - 1)
  const at = Math.min(last, page)
  const resizeLabel = expanded ? 'Volver a mostrar el mapa' : 'Ampliar tabla'
  return (
    <section
      className={expanded ? 'result-table expanded' : 'result-table'}
      id="atlas-results"
      aria-label="Resultados del atlas"
    >
      {!expanded && <PanelDivider direction="horizontal" />}
      <header>
        <h3>
          {resultIds ? 'Grupo' : 'Resultados'} <span>{number(filtered.length)}</span>
        </h3>
        {group && resultIds && (
          <button
            className="text-button"
            onClick={() => {
              center(group.coord, Math.min(14, group.expand ?? 12))
              panel(null)
            }}
          >
            Ampliar grupo
          </button>
        )}
        <input
          type="search"
          className="field"
          placeholder="Filtrar filas"
          aria-label="Filtrar filas"
          value={term}
          onChange={(e) => {
            search(e.target.value)
            goTo(0)
          }}
        />
        <span className="spacer" />
        <button
          className="icon-btn"
          title="Filtros"
          aria-label="Filtrar resultados"
          onClick={() => panel('filters')}
        >
          <Filter />
        </button>
        <button
          className="icon-btn"
          title="Exportar consulta"
          aria-label="Exportar consulta"
          onClick={() => modal('export')}
        >
          <Download />
        </button>
        <button
          className="icon-btn"
          aria-label="Página anterior"
          disabled={!at}
          onClick={() => goTo(at - 1)}
        >
          <ChevronLeft />
        </button>
        <small>
          {at + 1} / {last + 1}
        </small>
        <button
          className="icon-btn"
          aria-label="Página siguiente"
          disabled={at >= last}
          onClick={() => goTo(at + 1)}
        >
          <ChevronRight />
        </button>
        <button
          className="icon-btn expand-table"
          title={resizeLabel}
          aria-label={resizeLabel}
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
        <Close onClick={() => panel(null)} />
      </header>
      <div className="scroll-table" key={at}>
        <table>
          <thead>
            <tr>
              {['Nombre', 'País', 'Tipo', 'MW', 'Inicio'].map((name, key) => (
                <th
                  key={name}
                  aria-sort={sort.key === key ? (sort.asc ? 'ascending' : 'descending') : undefined}
                >
                  <button
                    onClick={() => {
                      setSort({ key, asc: sort.key !== key || !sort.asc })
                      goTo(0)
                    }}
                  >
                    {name}
                    {sort.key === key && (sort.asc ? <ArrowUp /> : <ArrowDown />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(at * 40, at * 40 + 40).map((a) => (
              <tr
                key={a.id}
                aria-selected={focus === a.id}
                onClick={(e) => focusEntity(a, false, true, e.shiftKey)}
              >
                <td>
                  <button>{assetLabel(a)}</button>
                </td>
                <td>{labelCountry(data, a)}</td>
                <td>
                  {a.kind === 'plant'
                    ? technologies[a.fuel]
                    : a.kind === 'port'
                      ? 'Puerto'
                      : networkLabels[a.type]}
                </td>
                <td>{a.kind === 'plant' ? number(a.mw, 2) : '—'}</td>
                <td>{a.kind === 'plant' ? (a.year ?? 'Sin fecha') : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <p>No hay filas con estos filtros.</p>}
      </div>
    </section>
  )
}

export function Panels({
  results,
  group,
  missingYears,
}: {
  results: Asset[]
  group?: Pick
  missingYears: number
}) {
  const id = useAtlas((s) => s.panel)
  if (!id || id === 'measure' || id === 'draw') return null
  if (id === 'table') return <Results items={results} group={group} />
  return (
    <aside className="panel" aria-label={titles[id]}>
      <header className="closeable">
        <h3>{titles[id]}</h3>
        <Close onClick={() => panel(null)} />
      </header>
      <div className="panel-scroll">
        {id === 'map' ? (
          <MapOptions />
        ) : id === 'filters' ? (
          <Filters missing={missingYears} />
        ) : (
          <Layers />
        )}
      </div>
      <footer>
        <button className="primary" onClick={() => panel('table')}>
          Ver {number(results.length)} {results.length === 1 ? 'resultado' : 'resultados'}
          <ChevronRight />
        </button>
      </footer>
    </aside>
  )
}
