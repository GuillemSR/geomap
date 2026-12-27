import type { Bounds, Coord } from '../lib/model'
import { studyArea } from '../lib/scene'
import { change, notify, panel, setUI, state } from '../lib/store'
import { cameraOf, mapCanvas } from '../map/control'
import { initialCamera } from '../map/geography'

export function setStudyArea(bounds?: Bounds, live = false) {
  const active = mapCanvas()
  if (!bounds || !active) {
    notify('Espera a que el mapa esté disponible para definir la zona.')
    return
  }
  const filters = state().scene.filters
  change({
    camera: cameraOf(active.map),
    filters: { ...filters, scope: 'world', visible: live, area: live ? null : studyArea(bounds) },
  })
  if (!live) panel(null)
}

export function markCorner([x, y]: Coord) {
  const { corner } = state()
  if (!corner) {
    setUI({ corner: [x, y] })
    return
  }
  const [lon, lat] = corner
  if (lon === x || lat === y) {
    notify('Elige la esquina opuesta para delimitar una superficie.')
    return
  }
  setStudyArea([Math.min(x, lon), Math.min(y, lat), Math.max(x, lon), Math.max(y, lat)])
}

export function fitStudyArea(bounds: Bounds) {
  const live = mapCanvas()
  if (!live) return
  const screen = live.map.getContainer()
  change({ camera: initialCamera({ bounds, padding: 74 }, screen.clientWidth, screen.clientHeight) })
  panel(null)
}
