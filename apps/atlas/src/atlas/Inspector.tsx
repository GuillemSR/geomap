import { jumpPoint } from '../corridors/launch'
import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  GitFork,
  MapPin,
  MoveRight,
  Waypoints,
} from 'lucide-react'
import type { Catalogue, Entity, Facility, Plant, PlantDetail } from '../lib/model'
import {
  assetLabel,
  coordLabel,
  countryName,
  distance,
  distanceLabel,
  entityKind,
  number,
  originName,
  pilotIds,
  SINES_PLANT,
  SINES_PORT,
  MEDGAZ,
  technologies,
} from '../lib/model'
import { change, focusEntity, go, modal, notify, relate, searchCountry, useAtlas } from '../lib/store'
import { noFilters } from '../lib/scene'
import { useTable } from '../lib/data'
import { PinButton, Reference } from './Reference'
import { Close, Loading } from '../ui/common'
import { center } from '../map/control'

function near(item: Entity, data: Catalogue, caseStudy: boolean) {
  if (caseStudy && pilotIds.includes(item.id)) {
    return [data.byId.get(item.id === SINES_PORT ? SINES_PLANT : SINES_PORT) as Facility]
  }
  return [...data.plants, ...data.ports]
    .filter((f) => f.id !== item.id && Math.abs(f.coord[1] - item.coord[1]) < 1.6)
    .map((f) => ({ f, km: distance(item.coord, f.coord) }))
    .filter((a) => a.km <= 100)
    .sort((a, b) => a.km - b.km)
    .slice(0, 4)
    .map((n) => n.f)
}

export function Marker({ kind }: { kind: 'plant' | 'port' | 'line' }) {
  return <span aria-hidden className={'marker ' + kind} />
}
export function PlantSeries({ plant }: { plant: Plant }) {
  const data = useAtlas((s) => s.data)
  const {
    data: group,
    error,
    retry,
  } = useTable<Record<string, PlantDetail>>(data.manifest, 'power-' + (plant.index % data.shards))
  const [estimated, estimate] = useState(false)
  const record = group?.[plant.id]
  if (error)
    return (
      <div className="notice">
        No se pudo leer la serie. <button onClick={retry}>Reintentar</button>
      </div>
    )
  if (!record) return <Loading>Consultando series…</Loading>
  const [owner, origin, year, reporter, , observed, estimates] = record
  const series = estimated ? estimates : observed
  const rows = series.map((value, i) => ({ year: i + 2013, value })).filter((row) => row.value !== null)
  const max = Math.max(1, ...series.map((v) => Math.abs(v ?? 0)))
  return (
    <section className="production">
      <div className="facts">
        {owner && (
          <div>
            <dt>Titular en WRI</dt>
            <dd>{owner}</dd>
          </div>
        )}
        {year && (
          <div>
            <dt>Año de potencia</dt>
            <dd>{year}</dd>
          </div>
        )}
        {origin && (
          <div>
            <dt>Origen en WRI</dt>
            <dd>{origin}</dd>
          </div>
        )}
      </div>
      <h3>
        Generación anual <small>GWh</small>
      </h3>
      <div className="mini-tabs">
        <button aria-pressed={!estimated} onClick={() => estimate(false)}>
          Declarada
        </button>
        <button aria-pressed={estimated} onClick={() => estimate(true)}>
          Estimada
        </button>
      </div>
      {!rows.length ? (
        <p>Sin valores {estimated ? 'estimados' : 'declarados'} en esta edición.</p>
      ) : (
        rows.map(({ year, value }) => (
          <div className="generation-row" key={year}>
            <span>{year}</span>
            <meter min={0} max={max} value={Math.abs(value!)} aria-label={`Generación en ${year}`} />
            <b>{number(value!, 2)}</b>
          </div>
        ))
      )}
      {rows.length > 0 && (
        <small>Fuente · {estimated ? 'Modelo de WRI' : reporter || 'WRI'}. Solo años con datos.</small>
      )}
    </section>
  )
}

export function Inspector({ item, outside }: { item: Entity; outside: boolean }) {
  const data = useAtlas((s) => s.data)
  const pilot = useAtlas((s) => s.scene.filters.scope === 'sines')
  const [expanded, expand] = useState(false)
  const [showSeries, loadSeries] = useState(false)
  const nearby = useMemo(() => near(item, data, pilot), [item, data, pilot])
  const match = data.links[item.id]
  const isSines = pilotIds.includes(item.id)
  const simple = isSines && pilot && item.kind === 'port'
  const name = countryName(data.countries, item.country)
  function showAround() {
    change({ filters: noFilters, camera: { lon: item.coord[0], lat: item.coord[1], zoom: 9.5 } })
  }
  return (
    <aside id="atlas-inspector" aria-label="Ficha de selección" className="inspector">
      <div className="closeable">
        <p className="eyebrow">
          {item.kind === 'line' ? 'INFRAESTRUCTURA' : name}
          <span>/</span>
          {entityKind(item)}
        </p>
        <Close label="Cerrar ficha" onClick={() => change({ focus: null })} />
      </div>
      <h2 tabIndex={-1} id="inspector-title">
        {assetLabel(item)}
      </h2>
      {outside && (
        <p className="notice">
          Fuera de los filtros actuales.{' '}
          <button onClick={() => focusEntity(item, true)}>Mostrar en el mapa</button>
        </p>
      )}
      <dl className="facts">
        {item.kind !== 'line' && (
          <div>
            <dt>País</dt>
            <dd>
              {data.countries[item.country] ? (
                <button
                  className="fact-link"
                  title={'Abrir ficha de ' + name}
                  onClick={() => searchCountry(item.country)}
                >
                  {name}
                </button>
              ) : (
                name
              )}
            </dd>
          </div>
        )}
        {item.kind === 'plant' && (
          <>
            <div>
              <dt>Tecnología</dt>
              <dd>{technologies[item.fuel]}</dd>
            </div>
            <div>
              <dt>Potencia histórica</dt>
              <dd>{number(item.mw, 2)} MW</dd>
            </div>
            <div>
              <dt>Inicio en WRI</dt>
              <dd>{item.year ?? 'Sin fecha'}</dd>
            </div>
            {match && (
              <>
                <div>
                  <dt>Inicio en PyPSA</dt>
                  <dd>{match.start}</dd>
                </div>
                {match.end && (
                  <div>
                    <dt>Cierre en PyPSA</dt>
                    <dd>{match.end}</dd>
                  </div>
                )}
              </>
            )}
          </>
        )}
        <div>
          <dt>Fuente</dt>
          <dd>
            {originName(item)}
            {item.kind === 'plant' && ' · 2021'}
          </dd>
        </div>
        {item.kind === 'line' && (
          <div>
            <dt>Geometría</dt>
            <dd>Esquema</dd>
          </div>
        )}
      </dl>
      <Reference item={item} />
      {item.kind === 'plant' && (
        <p className="annotation">
          {match
            ? match.start !== item.year
              ? 'Las fuentes emplean criterios de inicio distintos. Se cuenta una sola instalación.'
              : 'Ambos registros se refieren a una misma instalación.'
            : 'Inventario histórico. El estado actual de esta central no está verificado.'}
        </p>
      )}
      {item.kind === 'port' && item.origin !== 'reviewed' && (
        <p className="annotation">
          {item.origin === 'pending'
            ? 'La posición costera no basta para atribuir este puerto a un país.'
            : item.origin === 'inside'
              ? 'País estimado por intersección geográfica.'
              : 'País estimado por cercanía a una sola costa.'}
        </p>
      )}
      {item.kind === 'line' ? (
        <p className="annotation">
          Trazado orientativo del visor original. Sin medición de flujo, capacidad ni estado operativo
          verificado.
        </p>
      ) : (
        <section className="surroundings">
          <h3>En las proximidades</h3>
          {nearby.map((other) => {
            const link = data.links[other.id]
            return (
              <button
                key={other.id}
                onClick={(e) => focusEntity(other, false, !pilot, e.shiftKey)}
                className="near-item"
              >
                <Marker kind={other.kind} />
                <span>
                  <strong>{assetLabel(other)}</strong>
                  <span>
                    {other.kind === 'plant'
                      ? `${technologies[other.fuel]} · ${number(other.mw, 2)} MW históricos`
                      : 'Natural Earth · Puerto'}
                  </span>
                  {link?.end && <em>Cierre en {link.end} según PyPSA</em>}
                  {!simple && <small>A {distanceLabel(distance(other.coord, item.coord))}</small>}
                </span>
              </button>
            )
          })}
          {!nearby.length && (
            <p className="annotation">No hay otros activos registrados a menos de 100 km.</p>
          )}
        </section>
      )}
      <div className="inspector-actions">
        <button className="secondary sources-btn" onClick={() => modal('sources')}>
          <ExternalLink />
          Ver fuentes
        </button>
        <PinButton item={item} />
        <button
          className="icon-btn"
          title="Centrar en el mapa"
          aria-label="Centrar en el mapa"
          onClick={() => center(item.coord)}
        >
          <MapPin />
        </button>
        <button
          className="icon-btn"
          aria-label="Copiar coordenadas"
          title="Copiar coordenadas"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`${item.coord[1]}, ${item.coord[0]}`)
              notify('Coordenadas copiadas')
            } catch {
              notify(coordLabel(item.coord))
            }
          }}
        >
          <Copy />
        </button>
      </div>
      {item.kind === 'plant' && (
        <details
          className="production-details"
          onToggle={(e) => {
            if (e.currentTarget.open) loadSeries(true)
          }}
        >
          <summary>
            Datos de generación <ChevronDown />
          </summary>
          {showSeries && <PlantSeries plant={item} />}
        </details>
      )}
      {isSines && (
        <button
          className="open-story"
          onClick={() => change({ mode: 'book', story: 0, event: 1, storyCamera: null })}
        >
          <BookOpen />
          El carbón de Sines
          <ArrowUpRight />
        </button>
      )}
      {data.manifest.files.corridors && (item.id === MEDGAZ || item.id === SINES_PORT) && (
        <button
          className="open-story"
          onClick={() => jumpPoint(item.id === SINES_PORT ? 'LNG-00026' : 'ITP-00048')}
        >
          <Waypoints />
          Flujos de gas y escenarios
          <ArrowUpRight />
        </button>
      )}
      {item.id === MEDGAZ && (
        <button className="open-story" onClick={() => go('compare', 'gas')}>
          <ChartNoAxesColumn />
          Importaciones de gas
          <ArrowUpRight />
        </button>
      )}
      {item.kind === 'plant' && (
        <button className="open-story" onClick={() => go('compare', 'power')}>
          <ChartNoAxesColumn />
          Comparar territorios
          <ChevronRight />
        </button>
      )}
      {data.manifest.files.capital &&
        (item.id === MEDGAZ || item.kind === 'plant' || item.id === SINES_PORT) && (
          <button
            className="open-story"
            onClick={() =>
              relate({
                tab: 'ownership',
                asset: item.kind === 'plant' ? item.id : item.id === MEDGAZ ? 'P2055' : 'G100002050000',
                sector: item.kind === 'plant' ? 'plant' : item.id === MEDGAZ ? 'gas' : 'lng',
                trail: [],
              })
            }
          >
            <GitFork />
            {item.kind === 'plant'
              ? 'Titular y otras centrales'
              : item.id === MEDGAZ
                ? 'Propiedad de Medgaz'
                : 'Terminal de GNL de Sines'}
            <ArrowUpRight />
          </button>
        )}
      <button className="fold-details" aria-expanded={expanded} onClick={() => expand(!expanded)}>
        Detalles de ubicación <ChevronDown />
      </button>
      {expanded && (
        <section className="location-extra">
          <p>{coordLabel(item.coord)}</p>
          <p>{item.id}</p>
          {nearby[0] && (
            <p>
              {distanceLabel(distance(item.coord, nearby[0].coord))} en línea recta a{' '}
              {assetLabel(nearby[0])}. La proximidad no acredita una relación de suministro.
            </p>
          )}
          <button className="text-button" onClick={showAround}>
            Explorar la zona <MoveRight />
          </button>
        </section>
      )}
      {simple && data.manifest.files.corridors && !expanded && (
        <button className="atlas-case" onClick={() => modal('casebook')}>
          <span>
            <small>Casos de investigación</small>
            {data.manifest.files['ob-catalog'] ? 'Energía, economía y sociedad' : 'Gas, litio y baterías'}
          </span>
          <ArrowUpRight />
        </button>
      )}
    </aside>
  )
}
