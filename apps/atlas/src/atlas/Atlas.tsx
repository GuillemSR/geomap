import { StatisticsLinks } from '../ui/Statistics'
import { SectionButton } from '../ui/SectionButton'
import { useMemo, useState } from 'react'
import {
  BookOpen,
  Network as NetworkIcon,
  Bookmark,
  ChartNoAxesColumn,
  Crosshair,
  Layers3,
  Globe2,
  Scan,
  Map as MapIcon,
  Ruler,
  SlidersHorizontal,
  TableProperties,
  Undo2,
  X,
} from 'lucide-react'
import {
  cameraChanged,
  change,
  filters,
  focusEntity,
  modal,
  panel,
  searchCountry,
  setUI,
  state,
  useAtlas,
} from '../lib/store'
import { selectAssets } from '../lib/queries'
import type { Coord, Network, NetworkKind } from '../lib/model'
import {
  assetLabel,
  countryName,
  distance,
  isFacility,
  distanceLabel,
  networkLabels,
  number,
} from '../lib/model'
import { initial, noFilters, profileCode } from '../lib/scene'
import { countryBounds, regionBounds } from '../map/geography'
import type { Mark, Pick, Route } from '../map/geography'
import { center, mapCanvas } from '../map/control'
import { markCorner } from './area'
import { Brand } from '../ui/common'
import { Search } from './Search'
import { Inspector, Marker } from './Inspector'
import { Panels } from './Panels'
import { PanelDivider } from './PanelDivider'
import { CountryProfile } from './CountryProfile'
import './atlas.css'

import { MapView } from '../map/SafeMap'
import { markersFor } from './markers'
const lineColors = { gas_pipeline: '#fbcc85', oil_pipeline: '#d592ef', shipping_route: '#7abefe' }

function useResults() {
  const data = useAtlas((s) => s.data)
  const f = useAtlas((s) => s.scene.filters)
  const bounds = useAtlas((s) => (s.scene.filters.visible ? s.bounds : undefined))
  return useMemo(() => selectAssets(data, f, bounds), [data, f, bounds])
}

function Tools() {
  const active = useAtlas((s) => s.panel)
  const controls = [
    { id: 'map', label: 'Opciones de mapa', Icon: MapIcon },
    { id: 'layers', label: 'Capas', Icon: Layers3 },
    { id: 'filters', label: 'Filtros', Icon: SlidersHorizontal },
    { id: 'table', label: 'Tabla de resultados', Icon: TableProperties },
    { id: 'focus', label: 'Centrar selección', Icon: Crosshair },
    { id: 'measure', label: 'Medir distancia', Icon: Ruler },
  ] as const
  return (
    <nav className="tools" aria-label="Herramientas del atlas">
      {controls.map(({ id, label, Icon }) => (
        <button
          key={id}
          title={label}
          aria-label={label}
          aria-pressed={id !== 'focus' ? active === id : undefined}
          className={!active && id === 'layers' ? 'layer-default' : ''}
          onClick={() => {
            if (id === 'focus') {
              const { scene, data } = state()
              const chosen = scene.focus ? data.byId.get(scene.focus) : null
              if (scene.filters.scope === 'sines') {
                change({ camera: null })
                center()
              } else if (chosen) center(chosen.coord, chosen.kind === 'line' ? undefined : 9)
              else center()
            } else panel(id)
          }}
        >
          <Icon />
        </button>
      ))}
    </nav>
  )
}
function Legend() {
  const { layers } = useAtlas((s) => s.scene.filters)
  const base = useAtlas((s) => s.scene.map)
  return (
    <button className="map-key" title="Leyenda y capas" onClick={() => panel('layers')}>
      <span className="sr-only">Abrir leyenda y capas</span>
      {layers.includes('port') && (
        <span>
          <Marker kind="port" />
          Puerto
        </span>
      )}
      {layers.includes('plant') && (
        <span>
          <Marker kind="plant" />
          Central eléctrica
        </span>
      )}
      {layers
        .filter((t) => t !== 'port' && t !== 'plant')
        .map((t) => (
          <span key={t}>
            <i className="route-swatch" style={{ borderColor: lineColors[t as NetworkKind] }} />
            {networkLabels[t as NetworkKind]} · esquema
          </span>
        ))}
      {layers.length < 3 && base.depth && (
        <span>
          <i className="depth-swatch" />
          Batimetría (m)
        </span>
      )}
      {layers.length < 3 && base.roads && (
        <span>
          <i className="road-swatch" />
          Red viaria principal
        </span>
      )}
      {!layers.length && <span>Sin activos</span>}
    </button>
  )
}

export function Atlas() {
  const data = useAtlas((s) => s.data)
  const { focus, camera, filters: f, map } = useAtlas((s) => s.scene)
  const active = useAtlas((s) => s.panel)
  const profile = useAtlas((s) => profileCode(s.scene))
  const territory = f.territory && data.countries[f.territory] ? f.territory : ''
  const showCountry = !!territory && !!profile
  const item = focus ? data.byId.get(focus) : undefined
  const pinned = useAtlas((s) => s.scene.pinned)
  const reference = useMemo<Mark | undefined>(() => {
    const point = pinned ? data.byId.get(pinned) : null
    if (isFacility(point))
      return {
        id: point.id,
        label: 'Fijado · ' + assetLabel(point),
        coord: point.coord,
        shape: point.kind,
        size: 7.7,
      }
  }, [pinned, data])
  const corner = useAtlas((s) => s.corner)
  const [measure, measureTo] = useState<Coord[]>([])
  const [group, selectGroup] = useState<Pick>()
  const { results, missingYears } = useResults()
  const features = useMemo(() => markersFor(data, results, f.scope === 'sines'), [data, results, f.scope])
  const routes = useMemo<Route[]>(
    () =>
      results
        .filter((a): a is Network => a.kind === 'line')
        .map((a) => ({
          id: a.id,
          label: assetLabel(a) + ' · Esquema',
          path: a.path,
          type: 'sketch',
          color: lineColors[a.type],
        })),
    [results],
  )
  const focusOutside = !!item && item.kind !== 'place' && !results.some((a) => a.id === item.id)
  const target =
    f.scope === 'sines'
      ? 'sines'
      : f.territory && data.countries[f.territory]
        ? countryBounds(data, [f.territory])
        : regionBounds(f.region)
  const selectedCountry = useMemo(() => (f.territory ? [f.territory] : []), [f.territory])
  const measureLength = measure.slice(1).reduce((sum, c, i) => sum + distance(measure[i], c), 0)
  return (
    <>
      <header className="topbar atlas-header">
        <Brand />
        <span className="separator" />
        <button
          className="brand-sub atlas-switch"
          onClick={() => {
            panel(null)
            if (f.scope === 'sines')
              change({ filters: noFilters, focus: null, profile: false, camera: null, pinned: null })
            else
              change({
                filters: initial.filters,
                focus: initial.focus,
                profile: false,
                camera: null,
                pinned: null,
              })
          }}
        >
          <Globe2 />
          {f.scope === 'sines' ? 'Ver mundo' : 'Ir a Sines'}
        </button>
        <Search />
        <nav aria-label="Secciones" className="main-actions">
          <SectionButton className="action" aria-label="Comparar" section="compare" title="Comparar">
            <ChartNoAxesColumn />
            <span>Comparar</span>
          </SectionButton>
          <SectionButton
            className="action"
            aria-label="Relaciones"
            section="relations"
            title="Relaciones de comercio, energía y propiedad"
          >
            <NetworkIcon />
            <span>Relaciones</span>
          </SectionButton>
          <StatisticsLinks atlas />
          <SectionButton className="action" aria-label="Cuaderno" section="book" title="Cuaderno">
            <BookOpen />
            <span>Cuaderno</span>
          </SectionButton>
          <span className="separator" />
          <button className="action" onClick={() => modal('save')}>
            <Bookmark />
            <span>Guardar vista</span>
          </button>
        </nav>
      </header>
      <main className="atlas-space">
        <h1 className="sr-only">GeoMap · Atlas de campo</h1>
        <section className="viewport" aria-label="Explorar el atlas">
          <div className="atlas-map">
            <MapView
              palette="atlas"
              catalogue={data}
              countries={selectedCountry}
              options={map}
              camera={camera}
              target={target}
              features={features}
              routes={routes}
              reference={reference}
              active={focusOutside ? null : focus}
              area={f.area}
              selecting={active === 'draw'}
              corner={corner}
              onCorner={markCorner}
              onMove={(camera, bounds, manual) => {
                setUI({ bounds })
                if (manual) cameraChanged(camera, 'atlas')
              }}
              onRegion={(iso) => {
                if (f.scope !== 'world') return
                if (f.territory !== iso) searchCountry(iso)
                else change({ profile: true, focus: null })
              }}
              onFallback={() => setUI({ panel: 'table' })}
              onPick={(hit) => {
                if (hit.ids.length === 1) {
                  const entity = data.byId.get(hit.ids[0])
                  if (entity) focusEntity(entity, false, false, hit.withReference)
                } else if (hit.ids.length > 1) {
                  selectGroup(hit)
                  panel('table', hit.ids)
                }
              }}
              ruler={active === 'measure' ? measure : undefined}
              onCoord={(c) => measureTo((prev) => [...prev, c])}
            />

            <Tools />
            {!active && f.scope === 'sines' && (!focus || camera) && results.length > 0 && (
              <div className="context-summary pilot-scope">
                <span>Solo Sines</span>
                <button
                  onClick={() =>
                    change({ filters: { ...f, scope: 'world' }, focus: null, profile: false })
                  }
                >
                  Ver inventario
                </button>
              </div>
            )}
            {!active && f.scope === 'world' && (
              <div className="context-summary">
                {territory && !showCountry ? (
                  <button
                    className="context-profile"
                    onClick={() => change({ profile: true, focus: null })}
                    title="Abrir ficha de país"
                  >
                    {countryName(data.countries, territory)}
                  </button>
                ) : (
                  <span>
                    {f.territory ? countryName(data.countries, f.territory) : f.region || 'Mundo'}
                  </span>
                )}
                {f.area && (
                  <button
                    className="area-pill"
                    onClick={() => panel('filters')}
                    title="Revisar el área fijada"
                  >
                    <Scan />
                    Área fijada
                  </button>
                )}
                <button onClick={() => panel('table')}>
                  {number(results.length)} {results.length === 1 ? 'resultado' : 'resultados'}
                </button>
              </div>
            )}
            {reference && !item && !active && (
              <button
                className="pin-return"
                onClick={() => focusEntity(data.byId.get(reference.id)!, true)}
              >
                {reference.label}
              </button>
            )}
            {active !== 'table' && <Panels results={results} group={group} missingYears={missingYears} />}
            {active === 'draw' && (
              <div className="ruler-info area-hint">
                <Scan />
                <span role="status">
                  {corner ? 'Marca la esquina opuesta' : 'Marca la primera esquina'}
                </span>
                <button
                  className="text-button"
                  onClick={() => {
                    const map = mapCanvas()?.map
                    if (map) markCorner(map.getCenter().toArray())
                  }}
                >
                  Usar centro
                </button>
                <button
                  className="icon-btn"
                  title="Cancelar"
                  aria-label="Cancelar selección de área"
                  onClick={() => panel(null)}
                >
                  <X />
                </button>
              </div>
            )}
            {active === 'measure' && (
              <div className="ruler-info">
                <Ruler />
                {measure.length < 2
                  ? measure.length
                    ? 'Marca el siguiente punto'
                    : 'Marca el primer punto'
                  : distanceLabel(measureLength)}
                <button
                  className="icon-btn"
                  title="Deshacer punto"
                  disabled={!measure.length}
                  onClick={() => measureTo(measure.slice(0, -1))}
                >
                  <Undo2 />
                </button>
                <button
                  className="icon-btn"
                  aria-label="Dejar de medir"
                  onClick={() => {
                    measureTo([])
                    panel(null)
                  }}
                >
                  <X />
                </button>
              </div>
            )}
            <Legend />
            {!active && !results.length && (
              <div className="empty-query">
                <b>Sin resultados</b>
                <button onClick={() => filters(noFilters)}>Restablecer filtros</button>
              </div>
            )}
          </div>
          {active === 'table' && <Panels results={results} group={group} missingYears={missingYears} />}
        </section>
        {item && <PanelDivider key={'size-' + item.id} direction="vertical" />}
        {showCountry && <PanelDivider key="country-size" direction="vertical" />}
        {showCountry && <CountryProfile key={territory} code={territory} />}
        {item && <Inspector key={item.id} item={item} outside={focusOutside} />}
      </main>
    </>
  )
}
