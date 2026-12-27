import { normalizeLon } from '../lib/model'
import type { Bounds, Camera, Catalogue, Coord } from '../lib/model'
import type { Scene } from '../lib/scene'
import type { Palette } from './style'
import type { Slot } from './control'

export type Mark = {
  id: string
  coord: Coord
  label: string
  // Integer map positions of immutable Atlas points, independent of zoom.
  worldX?: number
  worldY?: number
  shape: 'plant' | 'port' | 'bubble' | 'node' | 'mine'
  color?: string
  size?: number
  weight?: number
}
export type Route = {
  id: string
  path: Coord[]
  label: string
  color: string
  type: 'sketch' | 'trade' | 'ruler' | 'pipeline'
  width?: number
  opacity?: number
}
export type Pick = {
  ids: string[]
  coord: Coord
  label: string
  expand?: number
  withReference?: boolean
}
export type ViewTarget =
  Camera | { bounds: Bounds; padding?: number } | 'sines' | 'harbour' | 'world' | 'iberia'
export type ChartProps = {
  palette: Palette
  slot?: Slot
  linked?: boolean
  catalogue: Catalogue
  camera: Camera | null
  target: ViewTarget
  features: Mark[]
  routes?: Route[]
  active?: string | null
  reference?: Mark
  options?: Scene['map']
  countries?: string[]
  symbolLabels?: string[]
  cohort?: string[]
  area?: Bounds | null
  selecting?: boolean
  corner?: Coord
  onCorner?: (coord: Coord) => void
  ruler?: Coord[]
  small?: boolean
  className?: string
  onMove?: (cam: Camera, bounds: Bounds, manual: boolean) => void
  onPick?: (pick: Pick) => void
  onCoord?: (value: Coord) => void
  onFallback?: () => void
  onRegion?: (iso: string) => void
}
export { normalizeLon }
export function narrowBounds(points: Coord[]): Bounds {
  if (!points.length) return [-156, -54, 176, 73]
  let south = 90,
    north = -90
  const lons = points
    .map(([lon, lat]) => {
      south = Math.min(south, lat)
      north = Math.max(north, lat)
      return normalizeLon(lon)
    })
    .sort((a, b) => a - b)
  let gap = 0,
    west = lons[0],
    east = lons.at(-1)!
  for (let i = 0; i < lons.length; i++) {
    const current = lons[i],
      next = lons[i + 1] ?? lons[0] + 360
    if (next - current > gap) {
      gap = next - current
      west = normalizeLon(next)
      east = current < west ? current + 360 : current
    }
  }
  return [west, south, east, north]
}

// Initial framing only. Coverage always follows the geographical filter.
const regions: Record<string, Bounds> = {
  Europa: [-21, 34, 45, 71],
  Asia: [29, -10, 152, 62],
  África: [-21, -36, 53, 38],
  Norteamérica: [-168, 5, -51, 72],
  Sudamérica: [-84, -56, -32, 13],
  Oceanía: [109, -50, 199, 15],
  Antártida: [-172, -84, 172, -58],
}
export function regionBounds(region: string): ViewTarget {
  return Object.hasOwn(regions, region) ? { bounds: regions[region], padding: 26 } : 'world'
}

export function countryBounds(data: Catalogue, codes: string[]): ViewTarget {
  if (codes.includes('ESP') && codes.includes('PRT') && codes.length === 2) return 'iberia'
  const boxes = codes.map((k) => data.countries[k]?.bounds).filter(Boolean)
  if (!boxes.length) return 'world'
  if (boxes.length === 1) return { bounds: boxes[0] }
  const all = boxes.flatMap(
    ([l, b, r, t]) =>
      [
        [l, b],
        [r, t],
        [l, t],
        [(l + r) / 2, b],
      ] as Coord[],
  )
  return { bounds: narrowBounds(all), padding: 40 }
}
export function initialCamera(target: ViewTarget, width: number, height: number): Camera {
  if (target === 'sines') {
    const scale = Math.min(width / 1120, height / 996)
    const zoom = 7.98 + Math.log2(Math.max(0.68, scale))
    // Keep the port clear of the scale bar with a tall results drawer.
    const inset = Math.min(1, Math.max(0, (height - 270) / 270))
    return { lon: -8.86702, lat: 37.97 + 0.235 * inset, zoom }
  }
  if (target === 'harbour') {
    const zoom = 11.46 + Math.log2(Math.max(0.61, Math.min(width / 960, height / 950)))
    return { lon: -8.85, lat: 37.956, zoom }
  }
  if (target === 'world') return { lon: 6, lat: 22, zoom: Math.max(0.5, Math.log2(width / 520)) }
  if (target === 'iberia') target = { bounds: [-10.45, 35.65, 4.0, 44.22], padding: 10 }
  if ('bounds' in target) {
    const [west, south, east, north] = target.bounds
    const px = target.padding ?? Math.min(70, height * 0.12)
    const w = Math.max(100, width - 2 * px),
      h = Math.max(100, height - 2 * px)
    const toY = (n: number) => Math.asinh(Math.tan((Math.max(-85, Math.min(85, n)) * Math.PI) / 180))
    const y = toY(north),
      z = toY(south)
    const zoom = Math.log2(
      Math.min((w * 360) / Math.max(0.0001, east - west), (h * 2 * Math.PI) / Math.max(0.00001, y - z)) /
        512,
    )
    return {
      lon: normalizeLon((west + east) / 2),
      lat: (Math.atan(Math.sinh((y + z) / 2)) * 180) / Math.PI,
      zoom: Math.min(12, Math.max(0.3, zoom)),
    }
  }
  return target
}
export function tradeArc(start: Coord, end: Coord) {
  const [lon, lat] = start,
    dx = normalizeLon(end[0] - lon),
    dy = end[1] - lat
  return Array.from({ length: 51 }, (_, i): Coord => {
    const f = i / 50
    return [lon + dx * f, Math.min(81, lat + dy * f + Math.sin(Math.PI * f) * Math.hypot(dx, dy) * 0.145)]
  })
}
