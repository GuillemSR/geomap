import { ArrowLeftRight, LocateFixed, Pin, PinOff } from 'lucide-react'
import type { Entity, Facility } from '../lib/model'
import {
  assetLabel,
  countryName,
  distance,
  distanceLabel,
  isFacility,
  number,
  technologies,
} from '../lib/model'
import { change, notify, panel, setReference, useAtlas } from '../lib/store'
import { initialCamera, narrowBounds } from '../map/geography'
import { mapCanvas } from '../map/control'

function description(item: Facility) {
  return item.kind === 'plant'
    ? `${technologies[item.fuel]} · ${number(item.mw, 2)} MW · ${item.year ?? 'Sin fecha'}`
    : 'Puerto · Natural Earth'
}

export function PinButton({ item }: { item: Entity }) {
  const pinned = useAtlas((s) => s.scene.pinned)
  if (!isFacility(item)) return null
  const label =
    pinned === item.id ? 'Quitar referencia' : pinned ? 'Fijar esta referencia' : 'Fijar para comparar'
  return (
    <button
      aria-pressed={pinned === item.id}
      className="icon-btn pin-button"
      title={label}
      aria-label={label}
      onClick={() => setReference(item)}
    >
      {pinned === item.id ? <PinOff /> : <Pin />}
    </button>
  )
}

export function Reference({ item }: { item: Entity }) {
  const data = useAtlas((s) => s.data)
  const id = useAtlas((s) => s.scene.pinned)
  const ref = id ? data.byId.get(id) : undefined
  if (!isFacility(ref)) return null
  const same = ref.id === item.id
  const bothPlants = ref.kind === 'plant' && item.kind === 'plant'
  const km = distance(item.coord, ref.coord)
  const together = () => {
    const activeMap = mapCanvas()
    if (!activeMap) {
      notify('El mapa no está disponible. Se mantienen los datos de las dos fichas.')
      return
    }
    const el = activeMap.map.getContainer()
    const camera = initialCamera(
      { bounds: narrowBounds([item.coord, ref.coord]), padding: Math.min(96, el.clientWidth / 4) },
      el.clientWidth,
      el.clientHeight,
    )
    panel(null)
    change({ camera })
  }
  return (
    <section className="reference" aria-label="Referencia fijada">
      <div className="closeable">
        <strong>
          <Pin />
          Referencia fijada
        </strong>
        <button
          className="icon-btn"
          onClick={() => setReference(ref)}
          title="Desfijar"
          aria-label="Desfijar"
        >
          <PinOff />
        </button>
      </div>
      {!same && (
        <>
          <button
            className="reference-name"
            onClick={() => change({ pinned: isFacility(item) ? item.id : null, focus: ref.id })}
            title="Intercambiar selección y referencia"
          >
            {assetLabel(ref)} <ArrowLeftRight />
          </button>
          <span>
            {countryName(data.countries, ref.country)} · {description(ref)}
          </span>
        </>
      )}
      {same || !isFacility(item) ? (
        <p>Abre otro puerto o central para contrastar sus fichas.</p>
      ) : (
        <>
          <p>
            {distanceLabel(km)} en línea recta.{' '}
            {bothPlants
              ? `Diferencia de potencia histórica de ${number(Math.abs(ref.mw - item.mw), 2)} MW.`
              : 'La proximidad no acredita una conexión de suministro.'}
          </p>
          <button className="text-button" onClick={together}>
            <LocateFixed />
            Encuadrar ambos
          </button>
        </>
      )}
    </section>
  )
}
