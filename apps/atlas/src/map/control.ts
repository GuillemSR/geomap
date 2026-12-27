import type { BaseMap } from './renderer'
import type { Camera, Coord } from '../lib/model'
export type Slot = 'primary' | 'secondary'
interface Controls {
  map: BaseMap
  canvas: HTMLCanvasElement
  reset: () => void
  jump: (position: Camera) => void
}
const maps = new Map<Slot, Controls>()
export function attach(controls: Controls, slot: Slot = 'primary') {
  maps.set(slot, controls)
  return () => {
    if (maps.get(slot) === controls) maps.delete(slot)
  }
}
export function mirror(slot: Slot, position: Camera) {
  maps.get(slot === 'primary' ? 'secondary' : 'primary')?.jump(position)
}
export const duration = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450)
export function zoom(delta: number, slot: Slot = 'primary') {
  const map = maps.get(slot)?.map
  if (map) map.zoomTo(map.getZoom() + delta, { duration: duration() * 0.6 }, { manual: true })
}
export function center(coord?: Coord, level?: number) {
  const current = maps.get('primary')
  const map = current?.map
  if (coord)
    map?.easeTo({ center: coord, zoom: level ?? map.getZoom(), duration: duration() }, { manual: true })
  else current?.reset()
}
export function mapCanvas(slot: Slot = 'primary') {
  return maps.get(slot)
}
export function cameraOf(map: BaseMap): Camera {
  const c = map.getCenter().wrap()
  return { lon: +c.lng.toFixed(5), lat: +c.lat.toFixed(5), zoom: +map.getZoom().toFixed(4) }
}
