import type { Registry, Coord } from '../lib/model'
import { countryName } from '../lib/model'
import { narrowBounds } from '../map/geography'
import type { ViewTarget, Mark } from '../map/geography'

export const blue = '#1546c7',
  rust = '#c24826',
  teal = '#007865'
export const byName = (countries: Registry, codes: string[]) =>
  codes
    .map((key) => ({
      key,
      label: key === 'EU27' ? 'UE-27 fija · exterior' : countryName(countries, key),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'))
export function anchor(reg: Registry, key: string): Coord | null {
  if (key === 'EU27') return [10.45, 50.75]
  if (!reg[key]) return null
  return [reg[key].lon, reg[key].lat]
}
export const marker = (id: string, label: string, coord: Coord, color: string, size = 7): Mark => ({
  id,
  label,
  coord,
  color,
  shape: 'node',
  size,
})
export function frame(points: Coord[], padding = 49): ViewTarget {
  if (!points.length) return 'world'
  if (points.length === 1) return { lon: points[0][0], lat: points[0][1], zoom: 5 }
  const [west, south, east, north] = narrowBounds(points)
  return { bounds: [west, Math.max(-85, south - 0.18), east, Math.min(85, north + 0.18)], padding }
}
