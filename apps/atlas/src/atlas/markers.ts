import type { Asset, Catalogue, Facility, Port } from '../lib/model'
import { assetLabel } from '../lib/model'
import type { Mark } from '../map/geography'
import { projectedX, projectedY } from '../map/worldGroups'

type AtlasSymbols = { plants: Mark[]; ports: WeakMap<Port, Mark> }

// A plant's numeric index belongs to its own immutable catalogue. Do not mix
// positions when switching between a stored edition and the current data.
const layers = new WeakMap<Catalogue, AtlasSymbols>()

function marker(item: Facility, pilot: boolean): Mark {
  return {
    id: item.id,
    coord: item.coord,
    label: assetLabel(item),
    shape: item.kind,
    size: pilot ? 8.1 : 6.4,
    worldX: pilot ? undefined : projectedX(item.coord[0]),
    worldY: pilot ? undefined : projectedY(item.coord[1]),
  }
}

// Reuse symbols, not query results. An input change still recomputes every
// visible group in order, even when its centre or first member has changed.
export function markersFor(data: Catalogue, items: Asset[], pilot: boolean) {
  let symbols = layers.get(data)
  if (!symbols) {
    symbols = { plants: [], ports: new WeakMap() }
    layers.set(data, symbols)
  }
  const { plants, ports } = symbols
  const markers: Mark[] = []
  for (const item of items) {
    if (item.kind === 'line') continue
    if (pilot) {
      markers.push(marker(item, true))
    } else if (item.kind === 'plant') {
      markers.push((plants[item.index] ??= marker(item, false)))
    } else {
      let point = ports.get(item)
      if (!point) {
        point = marker(item, false)
        ports.set(item, point)
      }
      markers.push(point)
    }
  }
  return markers
}
