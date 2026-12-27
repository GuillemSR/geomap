import type { Bounds, Coord } from '../lib/model'
import { normalizeLon } from '../lib/model'
import type { Mark } from './geography'

export const clusterRadius = 57
type Group = { cluster: true; cluster_id: number; point_count: number }
type Marker = { geometry: { coordinates: number[] }; properties: Mark | Group }
export interface FeatureIndex {
  getClusters: (bounds: Bounds, level: number) => Marker[]
  getLeaves: (id: number, limit: number) => { properties: Mark }[]
}

// Keep the projection, integer precision and radius of the pinned Supercluster
// version. A point belongs to the first seed in catalogue order within 57 px.
// At world scale a fixed nearby-cell lookup avoids building and discarding a
// full point tree on every edit to the minimum power or start year.
const scale = 2 ** 30
const half = scale / 2
// Only stored positions are integers. Rounding viewport bounds to the same
// grid would include points just beyond an eastern or southern edge.
const xAt = (lon: number) => {
  const mercator = lon / 360 + 0.5
  return mercator * scale - half
}
const yAt = (lat: number) => {
  const phi = (Math.min(90, Math.max(-90, lat)) * Math.PI) / 180
  return Math.max(-half, Math.min(half, (-Math.asinh(Math.tan(phi)) * scale) / (2 * Math.PI)))
}
export const projectedX = (lon: number) => Math.trunc(xAt(lon))
export const projectedY = (lat: number) => Math.trunc(yAt(lat))
type Seed = {
  x: number
  y: number
  sumX: number
  sumY: number
  prev: number
  members: Mark[]
}

export function worldGroups(points: Mark[], zoom: number): FeatureIndex {
  if (!Number.isInteger(zoom) || zoom < 0 || zoom > 4)
    throw Error('Se requiere una escala mundial para agrupar por celdas.')
  const radius = (scale * clusterRadius) / (512 * 2 ** zoom)
  const width = Math.ceil(scale / radius) + 3
  const head = new Int32Array(width * width).fill(-1)
  const seeds: Seed[] = []
  for (const point of points) {
    const x = point.worldX ?? projectedX(point.coord[0])
    const y = point.worldY ?? projectedY(point.coord[1])
    const col = 1 + Math.floor((half + x) / radius)
    const row = 1 + Math.floor((half + y) / radius)
    const key = row * width + col
    let best = seeds.length
    for (let k = key - width; k <= key + width; k += width) {
      for (let j = k - 1; j <= k + 1; j++) {
        for (let i = head[j]; i >= 0; i = seeds[i].prev) {
          if (i >= best) continue
          const seed = seeds[i]
          const dx = x - seed.x
          const dy = y - seed.y
          if (dx * dx + dy * dy <= radius * radius) best = i
        }
      }
    }
    if (best === seeds.length) {
      seeds.push({ x, y, sumX: x, sumY: y, prev: head[key], members: [point] })
      head[key] = best
    } else {
      const seed = seeds[best]
      seed.sumX += x
      seed.sumY += y
      seed.members.push(point)
    }
  }

  const cells = seeds.map((s, i) => {
    const n = s.members.length
    const x = Math.trunc(s.sumX / n)
    const y = Math.trunc(s.sumY / n)
    const position: Coord =
      n === 1
        ? s.members[0].coord
        : [(x * 360) / scale, (Math.atan(Math.sinh((-y * 2 * Math.PI) / scale)) * 180) / Math.PI]
    const properties: Mark | Group =
      n === 1 ? s.members[0] : { cluster: true, cluster_id: i, point_count: n }
    return { x, y, properties, geometry: { coordinates: position } }
  })
  return {
    getClusters([west, south, east, north]) {
      const all = east - west >= 360
      const x0 = xAt(normalizeLon(west))
      const x1 = east === 180 ? half : xAt(normalizeLon(east))
      const y0 = yAt(north),
        y1 = yAt(south)
      return cells.filter(
        ({ x, y }) => y >= y0 && y <= y1 && (all || (x0 <= x1 ? x >= x0 && x <= x1 : x >= x0 || x <= x1)),
      )
    },
    getLeaves(id, limit) {
      const group = seeds[id].members
      return (group.length <= limit ? group : group.slice(0, limit)).map((properties) => ({ properties }))
    },
  }
}
