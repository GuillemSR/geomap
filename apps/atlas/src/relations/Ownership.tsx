import { CopyText } from '../research/Contrast'
import { assetOptions, findAssets } from './assetSearch'
import { Structure } from './Structure'
import { jumpPoint } from '../corridors/launch'
import { pointKeys } from '../corridors/model'
import type { Corridors } from '../corridors/model'
import { Divider } from '../ui/Divider'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowUpRight, ChevronRight, ExternalLink, Search, X } from 'lucide-react'
import { useTable } from '../lib/data'
import { countryName, normalize, number, technologies, SINES_PLANT, coordLabel } from '../lib/model'
import type { Plant } from '../lib/model'
import { focusEntity, modal, relate, useAtlas } from '../lib/store'
import { countryBounds } from '../map/geography'
import type { Route, Mark } from '../map/geography'
import { blue, byName, frame, marker } from './geography'
import type { Sector } from './config'
import { kindName, sectors } from './config'
import type { Capital, Infrastructure, Paths } from './capital'
import {
  accuracies,
  entities,
  installed,
  isAggregate,
  labelOf,
  nameOf,
  portfolio,
  stakeLabel,
  statuses,
  trace,
} from './capital'
import {
  Block,
  Jump,
  Metric,
  Method,
  MoreRows,
  Pending,
  RelationMap,
  SearchBox,
  Segment,
  Selector,
} from './components'
import type { Voyages } from './energy'
import type { Entries } from './entries'

const defaults: Record<Sector, string> = {
  gas: 'P2055',
  oil: 'P0024',
  lng: 'G100002050000',
  plant: SINES_PLANT,
}
function browse(sector: Sector, asset = defaults[sector], trail: string[] = []) {
  relate({ sector, asset, trail })
  document.querySelector('.rd-main')?.scrollTo(0, 0)
}

function Inventory({ data }: { data: Capital }) {
  const sector = useAtlas((s) => s.scene.relations.sector)
  const selected = useAtlas((s) => s.scene.relations.asset)
  const { plants, countries } = useAtlas((s) => s.data)
  const [query, filter] = useState('')
  const [country, locate] = useState('')
  const [status, choose] = useState('')
  const [lookup, toggle] = useState<'new' | 'open' | 'closed'>('new')
  const open = lookup === 'open'
  const trigger = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) search.current?.focus()
  }, [open])
  const requested = lookup !== 'new'
  const [withOwners, owners] = useState(false)
  // The door only needs a count. Delay building thousands of search strings
  // until the user actually opens it, then keep the index for this sector.
  const count = useMemo(() => {
    if (sector === 'plant') return plants.length
    let size = 0
    for (const id in data.assets) if (data.assets[id].kind === sector) size++
    return size
  }, [data, sector, plants])
  const list = useMemo(
    () => (requested ? assetOptions(data, sector, plants, countries) : []),
    [plants, countries, data, sector, requested],
  )
  const areas = useMemo(() => {
    const keys = new Set<string>()
    const states = new Set<string>()
    for (const row of list) {
      for (const key of row.area) keys.add(key)
      if (row.status) states.add(row.status)
    }
    return { options: byName(countries, [...keys]), states: [...states] }
  }, [list, countries])
  const matches = useMemo(
    () => (open ? findAssets(list, query, country, status, withOwners) : []),
    [open, list, query, country, status, withOwners],
  )
  const labels = sector === 'plant' ? technologies : statuses
  const bar = useRef<HTMLDivElement>(null)
  const close = useCallback(() => {
    toggle('closed')
    filter('')
    locate('')
    choose('')
    owners(false)
  }, [])
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (e.target instanceof Node && !bar.current?.contains(e.target)) close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open, close])
  const dismiss = () => {
    close()
    trigger.current?.focus()
  }
  const pick = (key: string) => {
    browse(sector, key)
    dismiss()
  }
  return (
    <div
      className="rd-bar rd-inventory"
      ref={bar}
      onKeyDown={(e) => {
        if (!open || e.nativeEvent.isComposing) return
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          dismiss()
        } else if (e.key === 'Enter' && e.target === search.current && matches.length === 1) {
          e.preventDefault()
          pick(matches[0].id)
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const buttons = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>('.rd-finder .rd-rank-list button'),
          )
          const i = buttons.findIndex((b) => b === e.target)
          if (e.target !== search.current && i < 0) return
          const next = e.key === 'ArrowDown' ? buttons[i + 1] : i === 0 ? search.current : buttons[i - 1]
          if (next) {
            e.preventDefault()
            next.focus()
          }
        }
      }}
    >
      <Segment
        label="Tipo de infraestructura"
        value={sector}
        options={Object.entries(sectors).map(([key, label]) => ({ key, label }))}
        change={(k) => {
          close()
          browse(k as Sector)
        }}
      />
      <button
        ref={trigger}
        className="rd-search-door"
        aria-controls={open ? 'owner-results' : undefined}
        aria-expanded={open}
        onClick={() => toggle(open ? 'closed' : 'open')}
      >
        <Search />
        Buscar por activo, empresa o código <b>{number(count, 0)}</b>
      </button>
      {open && (
        <div className="rd-finder" id="owner-results" role="region" aria-label="Buscar en el inventario">
          <div className="rd-finder-bar">
            <SearchBox
              inputRef={search}
              value={query}
              change={(v) => {
                filter(v)
                if (!v) search.current?.focus()
              }}
              label="Activo, empresa o código"
            />
            <Selector
              label="País o territorio"
              value={country}
              options={[{ key: '', label: 'Todos' }, ...areas.options]}
              change={locate}
            />
            <Selector
              label={sector === 'plant' ? 'Tecnología' : 'Estado'}
              value={status}
              options={[
                { key: '', label: 'Todos' },
                ...areas.states.map((k) => ({
                  key: k,
                  label: labels[k] ?? k,
                })),
              ]}
              change={choose}
            />
            <button className="icon-btn" aria-label="Cerrar buscador" onClick={dismiss}>
              <X />
            </button>
          </div>
          <div className="rd-finder-bar">
            <strong role="status">
              {number(matches.length, 0)} {matches.length === 1 ? 'resultado' : 'resultados'}
            </strong>
            <span className="rd-finder-help">
              {matches.length === 1
                ? 'Intro para abrir'
                : matches.length
                  ? '↑ ↓ para recorrer'
                  : 'Prueba otro filtro'}{' '}
              · Esc para cerrar
            </span>
            <label className="check">
              <input type="checkbox" checked={withOwners} onChange={() => owners(!withOwners)} />
              Con titular en el registro
            </label>
          </div>
          <div className="rd-rank-list" key={JSON.stringify([query, country, status, withOwners])}>
            <MoreRows
              rows={matches}
              step={24}
              focusNew
              render={(v) => (
                <button
                  key={v.id}
                  className="rd-adjacent"
                  aria-pressed={v.id === selected}
                  onClick={() => pick(v.id)}
                >
                  <span>
                    {v.name}
                    <small>
                      {v.id} · {v.area.map((k) => countryName(countries, k)).join(' / ')} ·{' '}
                      {v.status ? labels[v.status] : 's/d'}
                    </small>
                    <small>{v.holder ?? 'Titular sin publicar'}</small>
                  </span>
                  <ChevronRight />
                </button>
              )}
            />
            {!matches.length && (
              <p className="rd-empty">No se han encontrado activos con estos criterios.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Holdings({ data, owner }: { data: Capital; owner: string }) {
  const reg = useAtlas((s) => s.data.countries)
  const current = useAtlas((s) => s.scene.relations.asset)
  const rows = useMemo(
    () =>
      [...portfolio(data, owner)].sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0])),
    [data, owner],
  )
  const [query, set] = useState('')
  if (isAggregate(data, owner))
    return (
      <p className="rd-empty">
        El registro utiliza una categoría colectiva o sin identificar. No se agrupan activos por esta
        etiqueta.
      </p>
    )
  const matches = rows.filter(([id]) => {
    const v = data.assets[id]
    return normalize(
      `${id} ${labelOf(v)} ${v.countries.map((k) => countryName(reg, k)).join(' ')}`,
    ).includes(normalize(query))
  })
  return (
    <Block
      title={`Activos vinculados · ${rows.length}`}
      subtitle="Una ruta por activo, hasta 12 niveles. Incluye participaciones imputadas y activos de todos los estados."
      extra={<SearchBox label="Buscar activo" value={query} change={set} />}
    >
      <div className="rd-rank-list">
        <MoreRows
          rows={matches}
          render={([id, path]) => {
            const v = data.assets[id]
            return (
              <button
                key={id}
                className="rd-adjacent"
                aria-pressed={id === current}
                onClick={() => browse(v.kind, id, path)}
              >
                <span>
                  {labelOf(v)}
                  <small>
                    {id} · {v.countries.map((k) => countryName(reg, k)).join(' / ')} ·{' '}
                    {statuses[v.status ?? ''] ?? 's/d'}
                  </small>
                </span>
                <b>{path.length === 1 ? 'Directa' : `${path.length} niveles`}</b>
                <ChevronRight />
              </button>
            )
          }}
        />
        {!matches.length && <p className="rd-empty">No hay otros resultados.</p>}
      </div>
    </Block>
  )
}

function StakePanel({ data, item }: { data: Capital; item: Infrastructure }) {
  const r = useAtlas((s) => s.scene.relations)
  const path = trace(data, r.asset, r.trail)
  const { level, chain, seen, current, product, imputed } = path
  const revision = useAtlas((s) => s.data.manifest.revision)
  const citation = [
    labelOf(item) + ' · ' + r.asset,
    ...chain.map(
      (e) => nameOf(data, e) + ' · ' + stakeLabel(e[2]) + ' · ' + e[0] + (e[3] ? ' (imputada)' : ''),
    ),
    product === null ? 'Sin producto verificable.' : 'Producto en la ruta · ' + stakeLabel(product) + '.',
    'No acredita control efectivo. ' +
      (item.kind === 'lng' ? 'GEM GGIT, septiembre de 2025.' : 'GEM GEOT, marzo de 2026.') +
      ' CC BY 4.0 · GeoMap ' +
      revision,
  ].join(' → ')
  const record = data.entities[current]
  const open = (trail: string[]) => relate({ trail, camera: r.camera })
  const last = chain.at(-1)
  return (
    <Block
      className="rd-stakes"
      title={record ? 'Participaciones en la entidad' : 'Propiedad directa'}
      subtitle={
        record
          ? 'Global Energy Ownership Tracker · marzo de 2026'
          : item.kind === 'lng'
            ? 'GGIT · septiembre de 2025'
            : 'GEOT · marzo de 2026'
      }
      extra={
        chain.length > 0 && (
          <div className="st-trail">
            <CopyText value={citation} label="Copiar ruta" />
            <button className="rd-text" onClick={() => open([])}>
              Ver activo
            </button>
          </div>
        )
      }
    >
      <div className="rd-chain">
        <button onClick={() => open([])}>{r.asset}</button>
        {chain.map((e, i) => (
          <span key={e[0]}>
            <ChevronRight />
            <button onClick={() => open(r.trail.slice(0, i + 1))}>
              {nameOf(data, e)} · {stakeLabel(e[2])}
              {e[3] ? ' *' : ''}
            </button>
          </span>
        ))}
      </div>
      {!path.valid && (
        <p className="rd-warning">
          La cadena guardada no existe íntegramente en esta edición. Se muestra el último nivel válido.
        </p>
      )}
      {record && (
        <div className="rd-company">
          <strong>{record[0]}</strong>
          <small>
            {entities[record[1] ?? ''] ?? 'Tipo sin publicar'} · {current}
          </small>
          <small>
            Registro · {record[2] ?? 's/d'} &nbsp; Sede · {record[3] ?? 's/d'}
          </small>
          {chain.length > 1 && (
            <div className="rd-interest">
              {product === null ? (
                path.conflicts.length ? (
                  'Suma excesiva en ' + path.conflicts.join(', ')
                ) : imputed ? (
                  'Ruta con imputación · sin producto de cuotas'
                ) : (
                  'Participación acumulada desconocida'
                )
              ) : (
                <>
                  {chain.map((e) => stakeLabel(e[2])).join(' × ')} = <b>{stakeLabel(product)}</b> del
                  activo por esta ruta
                </>
              )}
            </div>
          )}
        </div>
      )}
      <div className="rd-owner-list">
        {level.rows.map((edge) => {
          const [ref, id, percent, estimate] = edge
          const cycle = id && seen.has(id)
          const enabled = id && !cycle && chain.length < 12
          return (
            <button
              className="rd-owner"
              key={ref}
              aria-disabled={!enabled}
              onClick={() => {
                if (enabled) open([...chain.map((e) => e[0]), ref])
              }}
            >
              <div>
                <span>
                  {nameOf(data, edge)}
                  {estimate && <em>Imputada</em>}
                </span>
                <b>{stakeLabel(percent)}</b>
                {enabled && <ChevronRight />}
              </div>
              <small>
                {!id
                  ? 'Nombre literal · sin enlace corporativo verificado'
                  : cycle
                    ? 'Ciclo detectado · fin de la ruta'
                    : chain.length >= 12
                      ? 'Límite de 12 niveles'
                      : id +
                        ' · ' +
                        (data.graph[id]?.length
                          ? `${data.graph[id].length} participaciones en la entidad`
                          : 'Ver ficha de entidad')}
              </small>
              {percent != null && (
                <div className={estimate ? 'rd-share-bar estimated' : 'rd-share-bar'}>
                  <i style={{ width: percent + '%' }} />
                </div>
              )}
            </button>
          )
        })}
        {!level.rows.length && (
          <p className="rd-empty">
            {record
              ? 'La fuente no enlaza más accionistas. Esto no demuestra que sea el titular último.'
              : 'Sin participaciones directas vinculadas a esta ficha.'}
          </p>
        )}
      </div>
      {level.rows.length > 0 && (
        <p className="rd-note">
          Suma publicada · {stakeLabel(level.total)}
          {level.missing ? ` · ${level.missing} sin porcentaje` : ''}
          {Math.abs(level.gap) > 0.0001 ? ' · no se ha ajustado a 100 %' : ''}
          {level.guesses ? ' · * cuota imputada por GEM' : ''}.
        </p>
      )}
      {last?.[5] && (
        <details className="rd-refs">
          <summary>Referencia de la participación · fila {last[0].slice(1)}</summary>
          {last[5]}
        </details>
      )}
    </Block>
  )
}

function Details({ data, item, paths }: { data: Capital; item: Infrastructure; paths: Paths }) {
  const r = useAtlas((s) => s.scene.relations)
  const catalogue = useAtlas((s) => s.data)
  const reg = catalogue.countries
  const names = (codes: string[]) => codes.map((k) => countryName(reg, k)).join(' / ')
  const path = trace(data, r.asset, r.trail)
  const lines = paths[r.asset] ?? []
  const features: Mark[] = item.coord ? [marker(r.asset, item.name, item.coord, blue, 8)] : []
  const routes: Route[] = lines.map((line) => ({
    id: r.asset,
    path: line,
    color: blue,
    width: 3,
    type: 'pipeline',
    label: item.name,
  }))
  const points = lines.flat()
  const direct = data.graph[r.asset] ?? []
  const terminal = item.kind === 'lng'
  const lng = useTable<Voyages>(catalogue.manifest, 'voyages', terminal)
  const records = useTable<Entries>(
    catalogue.manifest,
    'entries',
    !!catalogue.manifest.files.entries && item.kind !== 'oil',
  )
  const corridors = useTable<Corridors>(
    catalogue.manifest,
    'corridors',
    !!catalogue.manifest.files.corridors && item.kind !== 'oil',
  )
  const station =
    corridors.data &&
    pointKeys(corridors.data).find((key) => corridors.data!.points[key].asset === r.asset)
  const meter = Object.entries(records.data?.points ?? {}).find(([, p]) => p.asset === r.asset)
  const place = lng.data?.stations.findIndex((q) => q.units.includes(r.asset)) ?? -1
  const connect = (kind: 'load' | 'unload') => {
    const focus = item.countries[0]
    const matches = lng.data?.legs.filter((v) => v[kind === 'load' ? 3 : 4] === place)
    if (!matches?.length) return null
    const year = +matches.at(-1)![2].slice(0, 4)
    return (
      <Jump
        onClick={() =>
          relate({
            tab: 'energy',
            energy: 'lng',
            origin: kind === 'load' ? focus : '',
            destination: kind === 'unload' ? focus : '',
            voyageYear: year,
            voyageMonth: 0,
            sailing: kind === 'load' ? place : -1,
            landing: kind === 'unload' ? place : -1,
            confidence: 1,
            voyage: '',
          })
        }
      >
        {kind === 'load' ? 'Cargas' : 'Llegadas'} en {year}
      </Jump>
    )
  }
  const related = Object.entries(data.assets).filter(
    ([id, v]) =>
      id !== r.asset &&
      v.kind === item.kind &&
      (terminal ? v.project === item.project : v.name === item.name),
  )
  const selected = data.entities[path.current]
  const acquisition = terminal
    ? 'GGIT · sep. 2025'
    : item.kind === 'oil'
      ? 'GOIT · mar. 2025'
      : 'GGIT · nov. 2025'
  const accuracy = accuracies[item.accuracy ?? ''] ?? 'Sin clasificar'
  return (
    <>
      <div className="rd-heading">
        <div>
          <h2>{item.name}</h2>
          <p>
            {item.segment && item.segment + ' · '}
            {names(item.countries) || 'País sin identificar'} · {kindName[item.kind]} · {r.asset}
          </p>
        </div>
        <div className="rd-heading-actions">
          {station && (
            <Jump
              onClick={() =>
                station === r.point
                  ? relate({ tab: 'corridor' })
                  : jumpPoint(station, r.flowYear, r.flowMonth)
              }
            >
              Flujos 2021–2026
            </Jump>
          )}
          {meter && (
            <Jump onClick={() => relate({ tab: 'energy', energy: 'entries', meter: meter[0] })}>
              Entradas de gas · {meter[1].name}
            </Jump>
          )}
          {item.wiki && (
            <a href={item.wiki} target="_blank" rel="noopener noreferrer" className="rd-jump">
              Ficha GEM <ExternalLink />
            </a>
          )}
        </div>
      </div>
      <div className="rd-metrics">
        <Metric
          title="Estado en el inventario"
          value={statuses[item.status ?? ''] ?? 's/d'}
          detail={acquisition}
        />
        <Metric
          title="Capacidad de ficha"
          value={installed(item)}
          detail={item.checked ? 'Revisión · ' + item.checked : 'Sin fecha de revisión'}
        />
        <Metric
          title={terminal ? 'Función de la unidad' : 'Longitud de ficha'}
          value={
            terminal
              ? item.role === 'import'
                ? 'Importación'
                : item.role === 'export'
                  ? 'Exportación'
                  : 's/d'
              : item.length != null
                ? number(item.length, 1) + ' km'
                : 's/d'
          }
          detail={
            terminal
              ? item.project
              : lines.length
                ? 'Precisión · ' + accuracy.toLowerCase()
                : 'Sin trazado verificado'
          }
        />
        <Metric
          accent
          title={terminal ? 'Titulares indicados' : 'Participaciones directas'}
          value={direct.length || 's/d'}
          detail={
            direct.length
              ? `${direct.filter((e) => e[3]).length} imputadas · ${direct.filter((e) => e[2] == null).length} sin cuota`
              : 'Sin desglose reconocido'
          }
        />
      </div>
      {(path.level.excess || path.conflicts.length > 0) && (
        <p role="status" className="st-warning">
          <AlertTriangle /> Suma superior al 100,5 % en{' '}
          {[...path.conflicts, ...(path.level.excess ? [path.current] : [])].join(', ')}. Se conservan las
          cuotas originales y se omiten los productos que atraviesen ese nivel.
        </p>
      )}
      <div className="rd-grid rd-capital-grid">
        <Divider />
        <RelationMap
          countries={item.countries}
          features={features}
          routes={routes}
          target={
            item.coord
              ? { lon: item.coord[0], lat: item.coord[1], zoom: 8.2 }
              : points.length
                ? frame(points, 66)
                : countryBounds(catalogue, item.countries)
          }
          onPick={() => modal('sources')}
          legend={
            <span>
              {item.coord
                ? 'Localización · ' + accuracy.toLowerCase() + ' · ' + coordLabel(item.coord)
                : lines.length
                  ? 'GEM · trazado simplificado, sin sentido de flujo'
                  : 'Solo territorios · sin geometría vinculada'}
            </span>
          }
          tools={
            <button className="rd-text" onClick={() => modal('sources')}>
              Fuente
            </button>
          }
        />
        <StakePanel data={data} item={item} />
      </div>
      <div className="rd-grid">
        <Block title="Ficha del activo" subtitle={`${acquisition} · fila ${item.row} · ${r.asset}`}>
          <dl className="rd-facts">
            <div>
              <dt>Propiedad en el inventario técnico</dt>
              <dd>{item.owner ?? 's/d'}</dd>
            </div>
            <div>
              <dt>Operador declarado</dt>
              <dd>{item.operator ?? 's/d'}</dd>
            </div>
            <div>
              <dt>Producto de la infraestructura</dt>
              <dd>{item.fuel ?? 's/d'}</dd>
            </div>
          </dl>
          <div className="rd-links">
            {place >= 0 && (
              <>
                {connect('load')}
                {connect('unload')}
              </>
            )}
            {r.asset === 'G100002050000' && <Jump onClick={() => browse('plant')}>Central de Sines</Jump>}
            {r.asset === 'P2055' && (
              <Jump
                onClick={() =>
                  relate({
                    tab: 'trade',
                    market: 'ESP',
                    peer: 'DZA',
                    product: '271121',
                    year: 2023,
                    side: 'imports',
                    additional: [],
                  })
                }
              >
                Comercio Argelia → España
              </Jump>
            )}
          </div>
          {terminal && (
            <p className="rd-note">
              {place >= 0
                ? 'La asociación con los viajes corresponde al emplazamiento, sin asignar el buque a una unidad concreta.'
                : 'Los viajes y la titularidad tienen coberturas diferentes.'}
            </p>
          )}
          {!terminal && (
            <p className="rd-note">
              La ficha técnica y GEOT proceden de ediciones distintas. La capacidad puede haber cambiado
              desde la fecha de revisión.
            </p>
          )}
        </Block>
        {selected ? (
          <Holdings data={data} owner={path.current} />
        ) : (
          <Block
            title={terminal ? 'Otras unidades del proyecto' : 'Tramos con el mismo nombre'}
            subtitle={
              terminal
                ? 'Identificador de proyecto compartido'
                : 'La coincidencia del nombre no garantiza continuidad ni el mismo titular.'
            }
          >
            <div className="rd-rank-list">
              {related.map(([id, v]) => (
                <button key={id} className="rd-adjacent" onClick={() => browse(item.kind, id)}>
                  <span>
                    {v.segment || v.name}
                    <small>
                      {id} · {names(v.countries)} · {statuses[v.status ?? ''] ?? 's/d'}
                    </small>
                  </span>
                  <b>{installed(v)}</b>
                  <ChevronRight />
                </button>
              ))}
              {!related.length && (
                <p className="rd-empty">
                  Sin otras fichas coincidentes. Elige un titular enlazado para ver sus activos.
                </p>
              )}
            </div>
          </Block>
        )}
      </div>
      <Structure data={data} key={r.asset} />
      <Method>
        Las cuotas se conservan sin normalizar. El producto de porcentajes conocidos describe una sola
        ruta, sin sumar caminos paralelos ni atribuir control efectivo. Registro, sede, propiedad y
        operación son atributos distintos.
      </Method>
    </>
  )
}

function PowerOwner({ data, plant }: { data: Capital; plant: Plant }) {
  const catalogue = useAtlas((s) => s.data)
  const link = catalogue.links[plant.id]
  const owner = data.labels[plant.id]
  const list = useMemo(
    () =>
      owner
        ? catalogue.plants.filter((p) => data.labels[p.id] === owner).sort((a, b) => b.mw - a.mw)
        : [],
    [owner, catalogue, data],
  )
  const name = (key: string) => countryName(catalogue.countries, key)
  const [query, filter] = useState('')
  const total = list.reduce((s, p) => s + p.mw, 0)
  const rows = list.filter((p) =>
    normalize([p.name, p.id, name(p.country)].join(' ')).includes(normalize(query)),
  )
  return (
    <>
      <div className="rd-heading">
        <div>
          <h2>{plant.name}</h2>
          <p>
            {name(plant.country)} · {plant.id} · WRI v1.3.0 · 2021
          </p>
        </div>
        <Jump onClick={() => focusEntity(plant, true)}>Abrir en el atlas</Jump>
      </div>
      {link?.end && (
        <p className="st-warning">
          <AlertTriangle />
          Salida en {link.end} según PyPSA. WRI recoge la titularidad y potencia históricas de esta
          central.
        </p>
      )}
      <div className="rd-metrics">
        <Metric accent title="Titular en WRI" value={owner || 's/d'} detail="Nombre literal publicado" />
        <Metric
          title="Potencia histórica"
          value={number(plant.mw, 2) + ' MW'}
          detail={technologies[plant.fuel]}
        />
        <Metric
          title="Mismo nombre de titular"
          value={list.length || 's/d'}
          detail="Centrales registradas"
        />
        <Metric
          title="Potencia en esas fichas"
          value={owner ? number(total, 2) + ' MW' : 's/d'}
          detail="Sin ponderar por propiedad"
        />
      </div>
      <div className="rd-grid rd-capital-grid">
        <Divider />
        <RelationMap
          features={(list.length ? list : [plant]).map((p) => ({
            ...marker(
              p.id,
              p.name,
              p.coord,
              p.id === plant.id ? blue : '#188170',
              p.id === plant.id ? 9 : 5,
            ),
            shape: 'plant',
          }))}
          active={plant.id}
          countries={[plant.country]}
          target={
            list.length > 1
              ? frame(
                  list.map((p) => p.coord),
                  58,
                )
              : { lon: plant.coord[0], lat: plant.coord[1], zoom: 8 }
          }
          onPick={(hit) => {
            if (hit.ids.length === 1) browse('plant', hit.ids[0])
          }}
          legend={<span>Potencia instalada registrada · selección en azul</span>}
        />
        <Block
          title="Coincidencias literales"
          subtitle="Las variantes ortográficas y las filiales se mantienen separadas."
          extra={<SearchBox label="Buscar central" value={query} change={filter} />}
        >
          <div className="rd-rank-list">
            <MoreRows
              rows={rows}
              render={(p) => (
                <button
                  key={p.id}
                  className="rd-adjacent"
                  aria-pressed={p.id === plant.id}
                  onClick={() => browse('plant', p.id)}
                >
                  <span>
                    {p.name}
                    <small>
                      {name(p.country)} · {technologies[p.fuel]} · {p.id}
                    </small>
                  </span>
                  <b>{number(p.mw, 2)} MW</b>
                  <ChevronRight />
                </button>
              )}
            />
            {!rows.length && (
              <p className="rd-empty">
                {owner
                  ? 'Sin coincidencias para este filtro.'
                  : 'La ficha no indica titular. No se agrupan los registros sin nombre.'}
              </p>
            )}
          </div>
          {plant.id === SINES_PLANT && (
            <button className="rd-text rd-clear" onClick={() => browse('lng')}>
              Terminal de GNL de Sines <ArrowUpRight />
            </button>
          )}
        </Block>
      </div>
      <Method>
        WRI · 20.868 de 34.936 centrales incluyen un nombre de titular. No se verifican la vigencia, la
        identidad societaria ni el porcentaje de participación. La suma de potencia describe las
        instalaciones asociadas a esa etiqueta.
      </Method>
    </>
  )
}
export function Ownership() {
  const r = useAtlas((s) => s.scene.relations)
  const context = useAtlas((s) => s.data)
  const info = useTable<Capital>(context.manifest, 'capital')
  const geo = useTable<Paths>(context.manifest, 'paths', r.sector === 'gas' || r.sector === 'oil')
  if (!info.data) return <Pending {...info} />
  const item = Object.hasOwn(info.data.assets, r.asset) ? info.data.assets[r.asset] : null
  const plant = context.byId.get(r.asset)
  return (
    <>
      <Inventory data={info.data} key={r.sector} />
      {r.sector === 'plant' && plant?.kind === 'plant' ? (
        <PowerOwner data={info.data} plant={plant} />
      ) : item && item.kind === r.sector ? (
        <>
          <Details data={info.data} item={item} paths={geo.data ?? {}} />
          {geo.error && <Pending {...geo} />}
        </>
      ) : (
        <Pending error="El activo no figura en esta categoría." retry={() => browse(r.sector)} />
      )}
    </>
  )
}
