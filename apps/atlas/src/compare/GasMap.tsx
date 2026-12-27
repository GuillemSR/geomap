import { cameraChanged, compare, focusEntity, modal, useAtlas } from '../lib/store'
import { countryName, MEDGAZ, number } from '../lib/model'
import type { Coord } from '../lib/model'
import { narrowBounds, tradeArc } from '../map/geography'
import type { Mark, Route, ViewTarget } from '../map/geography'
import { isUnion as unionCode } from '../lib/queries'
import { blue, coral } from '../map/paint'

import { MapView } from '../map/SafeMap'

type Props = {
  reporter: string
  partner: string
  value?: number | null
  caption?: string
  cohort?: string[]
}
export function GasMap({ reporter, partner, value, caption, cohort }: Props) {
  const data = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const reg = data.countries
  const importer = countryName(reg, reporter)
  const label = countryName(reg, partner)
  const relation = reporter === 'ESP' && partner === 'DZA'
  const isUnion = unionCode(reporter)
  const network = data.byId.get(MEDGAZ)
  const providesGeo = !!reg[partner] && partner !== reporter
  const end: Coord = isUnion ? [10.45, 50.75] : [reg[reporter].lon, reg[reporter].lat]
  const start: Coord = providesGeo ? [reg[partner].lon, reg[partner].lat] : end
  const routes: Route[] = []
  const points: Mark[] = [
    {
      id: reporter,
      label: cohort ? `UE · ${cohort.length} miembros` : importer,
      shape: 'node',
      coord: end,
      color: blue,
      size: 8,
    },
  ]
  if (providesGeo && value) {
    routes.push({
      id: 'imports',
      label: `${label} → ${importer} · ${number(value / 1000, 3)} millones de m³`,
      type: 'trade',
      color: '#2050c5',
      path: tradeArc(start, end),
    })
    points.push({ id: partner, label, coord: start, shape: 'node', color: coral, size: 8 })
  }
  const networkOption = relation && c.topic === 'gas'
  if (networkOption && c.showNetwork && network?.kind === 'line')
    routes.push({
      id: network.id,
      label: 'Medgaz · Trazado esquemático',
      type: 'sketch',
      color: '#a84d14',
      path: network.path,
    })
  const target: ViewTarget = relation
    ? { bounds: [-10.7, 25, 5.25, 46.6], padding: 18 }
    : !providesGeo || !value
      ? isUnion
        ? { bounds: [-11, 34, 32, 63] }
        : { bounds: reg[reporter].bounds }
      : {
          bounds: narrowBounds(isUnion ? [...routes[0].path, [-10, 36], [32, 64]] : routes[0].path),
          padding: isUnion ? 52 : 85,
        }
  return (
    <div className="comparison-map">
      <MapView
        palette="compare"
        countries={[partner, reporter]}
        cohort={cohort}
        catalogue={data}
        features={points}
        routes={routes}
        target={target}
        camera={c.camera}
        onMove={(camera, _, manual) => {
          if (manual) cameraChanged(camera, 'compare')
        }}
        onPick={(hit) => {
          if (hit.ids[0] === MEDGAZ && network) focusEntity(network, true)
          else modal('sources')
        }}
      />

      <div className="map-meaning">
        <span>
          {!!value && providesGeo && <i />}
          {caption ?? 'Importación declarada · origen y destino'}
        </span>
        {cohort && <span className="cohort-key">Miembros del grupo</span>}
        {networkOption && (
          <label className="check">
            <input
              type="checkbox"
              checked={c.showNetwork}
              onChange={() => compare({ showNetwork: !c.showNetwork })}
            />
            Medgaz · Esquema
          </label>
        )}
      </div>
    </div>
  )
}
