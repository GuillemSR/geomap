import type { BaseMap } from './renderer'
import Supercluster from 'supercluster'
import { clusterRadius as radiusPx, worldGroups, type FeatureIndex } from './worldGroups'
import { number, SINES_PLANT, SINES_PORT, SINES_PLACE } from '../lib/model'
import type { Bounds, Coord } from '../lib/model'
import type { ChartProps, Mark, Pick, Route } from './geography'
import { normalizeLon } from './geography'

export const teal = '#49efd7',
  amber = '#ffb136',
  blue = '#164bea',
  coral = '#f36b5f'
const serif = '"Source Serif 4",Georgia,serif'
const sans = 'Inter,Arial,sans-serif'
const depths: [number, number, number][] = [
  [-9.97757, 39.15, 200],
  [-9.93227, 38.67, 1000],
  [-9.67775, 38.105, 2000],
  [-10.19775, 37.68, 3000],
  [-10.71475, 37.3, 4000],
]
const seas: [string, number, number, number, number][] = [
  ['OCÉANO|ATLÁNTICO', -9.85, 38.33, 7.3, 9],
  ['OCÉANO|ATLÁNTICO', -8.94, 37.906, 9, 13],
  ['OCÉANO|ATLÁNTICO', -9.72, 41.45, 5, 7.3],
  ['MAR|MEDITERRÁNEO', 2.24, 38.15, 5, 7.4],
  ['OCÉANO|ATLÁNTICO', -33, 24, 1, 5],
  ['OCÉANO|ÍNDICO', 77, -18, 1, 5],
  ['OCÉANO|PACÍFICO', -128, -18, 1, 5],
  ['OCÉANO|PACÍFICO', -78, -19, 4, 7],
  ['MAR DEL NORTE', 2, 57, 4, 7],
  ['MAR NEGRO', 34, 43, 4, 7],
]
const priorityTowns: Record<string, [number, number]> = {
  Lisboa: [-0.4, -1],
  Évora: [0.5, -1],
  Setúbal: [1.45, -1],
  Beja: [1.18, -0.9],
  Sines: [1.47, -1.16],
  Faro: [1.3, -1],
  Oporto: [1.5, -0.4],
}
const chartCities = new Set([
  'Madrid',
  'Barcelona',
  'Lisboa',
  'Oporto',
  'Sevilla',
  'Valencia',
  'Málaga',
  'Bilbao',
  'A Coruña',
  'La Coruña',
])
export type Hit = Pick & {
  x: number
  y: number
  r: number
  path?: Path2D
  group?: number
  box?: [number, number, number, number]
}
// A filter needs just the active zoom. Creating the entire pyramid here
// would hold up the table and search while a user types in a numeric field.
export function featureIndex(items: Mark[], zoom: number): FeatureIndex {
  if (zoom >= 0 && zoom <= 4 && items.length >= 512) return worldGroups(items, zoom)
  const tree = new Supercluster<Mark>({
    radius: radiusPx,
    minZoom: zoom,
    maxZoom: zoom,
    minPoints: 2,
  })
  tree.load(
    items.map((point) => ({
      type: 'Feature',
      properties: point,
      geometry: { type: 'Point', coordinates: point.coord },
    })),
  )
  return tree
}
export function lookup(ctx: CanvasRenderingContext2D, hits: Hit[], x: number, y: number) {
  return hits.findLast(
    (h) =>
      (!h.path && Math.hypot(x - h.x, y - h.y) < h.r + 4) ||
      (h.box && x >= h.box[0] && x <= h.box[2] && y >= h.box[1] && y <= h.box[3]) ||
      (h.path && ctx.isPointInStroke(h.path, x, y)),
  )
}
type TextOptions = {
  color?: string
  weight?: number
  size: number
  family?: string
  halo?: string
  anchor?: CanvasTextAlign
  spacing?: number
  italic?: boolean
}
export function paint(
  canvas: HTMLCanvasElement,
  map: BaseMap,
  p: ChartProps,
  index: FeatureIndex | null,
  hot?: string,
  cursor?: Coord,
) {
  const ratio = Math.min(2, devicePixelRatio)
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const hits: Hit[] = []
  if (!w || !h) return hits
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  }
  const c = canvas.getContext('2d')!
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, w, h)
  const center = map.getCenter(),
    zoom = map.getZoom(),
    span = 512 * 2 ** zoom
  const yAt = (lat: number) => Math.asinh(Math.tan((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180))
  const y0 = yAt(center.lat)
  const pos = ([lon, lat]: Coord) => ({
    x: w / 2 + (span * normalizeLon(lon - center.lng)) / 360,
    y: h / 2 + ((y0 - yAt(lat)) * span) / (2 * Math.PI),
  })
  const isAtlas = p.palette === 'atlas',
    paper = p.palette === 'book',
    chart = p.palette === 'compare'
  const textColor = isAtlas ? '#f7f8f6' : paper ? '#122d1b' : '#1b2431'
  const halo = isAtlas ? 'rgba(13,28,37,.82)' : paper ? 'rgba(251,249,230,.95)' : 'rgba(255,255,255,.92)'
  const factor = Math.max(0.78, Math.min(1.12, w / 1116, h / 900))
  c.lineCap = 'round'
  c.lineJoin = 'round'
  function text(s: string, x: number, y: number, opt: TextOptions) {
    c.font = `${opt.italic ? 'italic ' : ''}${opt.weight || 500} ${opt.size}px ${opt.family || sans}`
    c.textAlign = opt.anchor ?? 'center'
    c.textBaseline = 'middle'
    c.letterSpacing = `${opt.spacing ?? 0}px`
    if (opt.halo !== undefined ? opt.halo : halo) {
      c.strokeStyle = opt.halo ?? halo
      c.lineWidth = opt.size > 16 ? 3.5 : 2.5
      c.strokeText(s, x, y)
    }
    c.fillStyle = opt.color ?? textColor
    c.fillText(s, x, y)
    return c.measureText(s).width
  }
  function dot(x: number, y: number, r: number, fill: string, stroke?: string, width = 1.5) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke()
    }
  }

  const occupied: [number, number, number, number][] = []
  function reserve(x: number, y: number, ww: number, hh: number, force = false) {
    if (!force && (x - ww / 2 < 3 || x + ww / 2 > w - 3 || y < 8 || y > h - (isAtlas ? 66 : 34)))
      return false
    const l = x - ww / 2,
      t = y - hh / 2,
      r = x + ww / 2,
      b = y + hh / 2
    if (!force && occupied.some(([a, q, d, f]) => l < d && r > a && t < f && b > q)) return false
    occupied.push([l, t, r, b])
    return true
  }
  const mapBounds = map.getBounds()
  const groups =
    index?.getClusters(
      [mapBounds.getWest(), mapBounds.getSouth(), mapBounds.getEast(), mapBounds.getNorth()],
      Math.floor(zoom),
    ) ?? []
  const clusterRadius = (count: number) => Math.min(25, 11 + Math.log2(count) * 1.32)
  for (const item of groups) {
    const { x, y } = pos(item.geometry.coordinates as Coord)
    const r = 'cluster' in item.properties ? clusterRadius(item.properties.point_count) : 6
    occupied.push([x - r - 2, y - r - 2, x + r + 2, y + r + 2])
  }
  const symbolScale = chart ? Math.min(1, Math.max(0.63, w / 754)) : 1
  if (isAtlas) {
    occupied.push([0, 8, 66, 294])
    if (index) occupied.push([w / 2 - 145, 0, w / 2 + 145, 72])
  } else occupied.push([0, h - 66, Math.min(264, 68 + w * 0.25), h])
  if (paper) occupied.push([0, 0, 131, 136])
  if (chart && !p.symbolLabels && p.features.some((f) => f.shape === 'node' || f.shape === 'mine'))
    occupied.push([0, 0, Math.min(w - 32, p.routes?.length ? 495 : 275), 72])
  const sines = pos([-8.86702, 37.942778])
  const closeSines = sines.x > -100 && sines.y > -60 && sines.x < w + 100 && sines.y < h + 50 && zoom >= 7
  const selected = p.active ? p.features.find((f) => f.id === p.active) : undefined
  if (selected && isAtlas) {
    const point = pos(selected.coord)
    const side = point.x > w * 0.35 ? -1 : 1
    reserve(point.x + side * 156 * factor, point.y - 59 * factor, 277 * factor, 51 * factor, true)
  }
  function line(route: Route) {
    if (route.path.length < 2) return
    const stroke = new Path2D()
    const { x, y } = pos(route.path[0])
    stroke.moveTo(x, y)
    let last = x,
      finalY = y,
      angle = 0
    let minX = x,
      maxX = x,
      minY = y,
      maxY = y
    for (let i = 1; i < route.path.length; i++) {
      const point = pos(route.path[i])
      const xx = point.x + Math.round((last - point.x) / span) * span
      if (i === route.path.length - 1) angle = Math.atan2(point.y - finalY, xx - last)
      last = xx
      finalY = point.y
      minX = Math.min(minX, xx)
      maxX = Math.max(maxX, xx)
      minY = Math.min(minY, finalY)
      maxY = Math.max(maxY, finalY)
      stroke.lineTo(xx, finalY)
    }
    if (minY > h + 8 || maxY < -8) return
    // A trans-Pacific line is continuous, but either or both sides may
    // be on screen. Copy the path at world intervals, including for hit tests.
    const path = new Path2D()
    const start = Math.ceil((-8 - maxX) / span),
      end = Math.floor((w + 8 - minX) / span)
    if (start > end) return
    for (let k = start; k <= end; k++) path.addPath(stroke, new DOMMatrix().translate(k * span, 0))
    c.save()
    c.strokeStyle = isAtlas ? '#001723' : paper ? '#f8f2de' : '#fff'
    c.lineWidth = route.width ? route.width + 2 : 5
    c.globalAlpha = (route.opacity ?? 1) * 0.72
    c.stroke(path)
    const selected = p.active === route.id || hot === route.id
    c.globalAlpha = selected ? 1 : (route.opacity ?? 1)
    c.lineWidth = selected ? Math.max(3.4, route.width ?? 0) : (route.width ?? 2.15)
    if (route.type === 'sketch') c.setLineDash([6, 6])
    c.strokeStyle = route.color
    c.stroke(path)
    if (route.type === 'trade') {
      for (let k = start; k <= end; k++) {
        c.save()
        c.translate(last + k * span - 10 * Math.cos(angle), finalY - 10 * Math.sin(angle))
        c.rotate(angle)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(-10, -5)
        c.lineTo(-10, 5)
        c.closePath()
        c.fillStyle = route.color
        c.fill()
        c.restore()
      }
    }
    c.restore()
    if (route.type !== 'ruler')
      hits.push({
        path,
        ids: [route.id],
        label: route.label,
        x,
        y,
        r: 0,
        coord: route.path[Math.floor(route.path.length / 2)],
      })
  }
  // Project the unwrapped selection once per visible copy, so Pacific study
  // areas keep their actual footprint when the camera crosses the dateline.
  function selection([west, south, east, north]: Bounds, draft = false) {
    const y = pos([0, north]).y,
      height = pos([0, south]).y - y
    const width = (span * (east - west)) / 360
    const left = pos([west, 0]).x
    c.save()
    c.strokeStyle = isAtlas ? teal : blue
    c.lineWidth = 1.7
    c.fillStyle = isAtlas ? 'rgba(75,239,215,0.07)' : 'rgba(22,75,234,0.06)'
    c.setLineDash(draft ? [4, 4] : [10, 5])
    for (let i = Math.ceil((-width - left) / span); i <= (w - left) / span; i++) {
      const x = left + i * span
      c.fillRect(x, y, width, height)
      c.strokeRect(x, y, width, height)
    }
    c.restore()
  }
  if (p.area && !p.selecting) selection(p.area)
  if (p.selecting && p.corner) {
    const [lon, lat] = p.corner
    if (cursor)
      selection(
        [
          Math.min(lon, cursor[0]),
          Math.min(lat, cursor[1]),
          Math.max(lon, cursor[0]),
          Math.max(lat, cursor[1]),
        ],
        true,
      )
    const { x, y } = pos(p.corner)
    dot(x, y, 5, teal, '#01273a')
  }
  p.routes?.forEach(line)
  if (p.options?.places !== false) {
    if (zoom < 6.2 || chart || paper) {
      if (selected && chart) {
        const point = pos(selected.coord)
        reserve(point.x, point.y, (selected.size ?? 8) * 2.4, (selected.size ?? 8) * 2.4, true)
      }
      if (chart)
        for (const feature of p.features) {
          if (feature.shape !== 'node' && feature.shape !== 'mine') continue
          const point = pos(feature.coord)
          const r = (feature.size ?? 8) + 3
          reserve(point.x, point.y, r * 2, r * 2, true)
          if (feature.shape === 'node' && !p.catalogue.countries[feature.id]) {
            const size = Math.max(12, Math.min(16, w * 0.021))
            const ww = feature.label.length * size * 0.61
            for (const [x, y] of [
              [point.x, point.y - r - 15],
              [point.x + ww / 2 + r + 6, point.y],
              [point.x, point.y + r + 15],
            ]) {
              if (reserve(x, y, ww, size + 10)) {
                text(feature.label, x, y, { size, weight: 730, color: '#153984', family: sans })
                break
              }
            }
          }
        }
      const important = p.symbolLabels ?? p.countries ?? []
      const maxRank = zoom < 1.6 ? 1 : zoom < 2.8 ? 2 : zoom < 3.6 ? 3 : zoom < 4.2 ? 4 : 5
      for (const k of Object.keys(p.catalogue.countries).sort((a, b) =>
        p.symbolLabels
          ? a === p.active
            ? -1
            : b === p.active
              ? 1
              : important.indexOf(a) - important.indexOf(b)
          : Number(important.includes(b)) - Number(important.includes(a)),
      )) {
        const country = p.catalogue.countries[k]
        const primary = important.includes(k)
        if (p.symbolLabels) {
          if (!primary || zoom > 8.5) continue
          const point = p.features.find((f) => f.id === k)
          const { x, y } = pos([country.lon, country.lat])
          const r = (point?.size ?? 0) + 6
          const size = k === p.active ? 15 : 12.5
          const lineWidth = country.name.length * size * 0.62 + 4
          for (const [tx, ty] of [
            [x, y - r - 10],
            [x, y + r + 10],
            [x + r + lineWidth / 2 + 1, y],
            [x - r - lineWidth / 2 - 1, y],
          ]) {
            if (reserve(tx, ty, lineWidth, size + 8)) {
              text(country.name, tx, ty, { size, weight: k === p.active ? 740 : 620 })
              break
            }
          }
          continue
        }
        if ((!primary && (country.rank > maxRank || chart || (paper && zoom > 6))) || zoom > 8.5) continue
        const title = country.name.toLocaleUpperCase('es')
        const countryMark = chart
          ? p.features.find((q) => q.id === k && (q.shape === 'mine' || q.shape === 'node'))
          : undefined
        const pt = pos([country.lon, country.lat])
        const x = pt.x,
          y = pt.y - (countryMark ? (countryMark.size ?? 8) + 18 : 0)
        const size = primary ? Math.min(19, Math.max(12, w * 0.024)) : zoom < 3 ? 11 : 13
        const spacing = primary ? size * 0.15 : 1.6
        if (reserve(x, y, (size * 0.69 + spacing) * title.length, size + 11))
          text(title, x, y, { weight: primary ? 770 : 640, size, spacing, family: paper ? serif : sans })
      }
    }
    if (isAtlas && p.options?.depth !== false && zoom >= 7.2 && zoom < 9.5) {
      for (const [lon, lat, m] of depths) {
        const { x, y } = pos([lon, lat])
        if (reserve(x, y, 68, 22))
          text(number(m) + ' m', x, y, {
            color: '#76d4d7',
            halo: '#042534',
            size: Math.max(12, 14 * factor),
            italic: true,
          })
      }
    }
    for (const [title, lon, lat, zmin, zmax] of seas) {
      if (zoom < zmin || zoom >= zmax) continue
      const { x, y } = pos([lon, lat])
      const size = chart
        ? Math.max(10, w * 0.0155)
        : zoom < 7
          ? 14
          : Math.round((paper ? 24 : 23) * factor)
      const spacing = size * (chart ? 0.31 : 0.44)
      const parts = title.split('|')
      if (reserve(x, y, size * (zoom >= 7 ? 9.8 : 7.3), size * parts.length * 1.6)) {
        parts.forEach((s, i) =>
          text(s, x, y + size * 1.6 * (i - (parts.length - 1) / 2), {
            family: chart ? sans : serif,
            italic: true,
            weight: chart ? 600 : 450,
            size,
            spacing,
            color: chart ? '#205d87' : paper ? '#103a2c' : '#76d4dc',
            halo: chart ? '' : paper ? '#9abbac' : '#00202d',
          }),
        )
      }
    }
    if (paper && closeSines && zoom > 9) {
      text('PORTUGAL', w * 0.815, h * 0.18, {
        family: serif,
        size: Math.min(26, w * 0.027),
        color: '#173320',
        spacing: Math.min(8, w * 0.008),
        weight: 650,
      })
    }
    const items =
      p.symbolLabels && zoom < 4
        ? []
        : p.catalogue.places
            .filter(
              (q) =>
                q.coord[1] >= mapBounds.getSouth() &&
                q.coord[1] <= mapBounds.getNorth() &&
                (isAtlas
                  ? q.rank <= zoom + 0.5 || (closeSines && Object.hasOwn(priorityTowns, q.name))
                  : paper
                    ? q.rank <= zoom - 1 || q.id === SINES_PLACE
                    : zoom < 5
                      ? q.rank <= 2
                      : chartCities.has(q.name) || q.rank <= zoom - 2),
            )
            .sort(
              (a, b) => Number(b.id === SINES_PLACE) - Number(a.id === SINES_PLACE) || a.rank - b.rank,
            )
    for (const q of items) {
      const { x, y } = pos(q.coord)
      if (x < 0 || x > w || y < 0 || y > h) continue
      const home = q.id === SINES_PLACE
      const special = closeSines && !chart && !!priorityTowns[q.name]
      const big = isAtlas && special && !home
      const size = big
        ? (q.name === 'Lisboa' ? 28 : 23) * factor
        : home && paper
          ? 25 * factor
          : home
            ? 18 * factor
            : chart
              ? Math.min(15, Math.max(12, w * 0.017))
              : zoom < 4
                ? 12
                : 15
      const [xOffset, yOffset] = special
        ? paper && home
          ? [1.0, -1.05]
          : priorityTowns[q.name]
        : [0.6, -1]
      const xx = x + xOffset * size,
        yy = y + yOffset * size
      if (!reserve(xx, yy, (q.name.length * 0.54 + 1) * size, size * 1.32)) continue
      if (!home || paper) dot(x, y, big ? 4.7 * factor : 3.5, textColor, halo, 1.3)
      text(q.name, xx, yy, { size, weight: special ? 600 : 520, family: big || paper ? serif : sans })
      if (chart) reserve(x, y, 10, 10, true)
      if (!chart)
        hits.push({
          ids: [q.id],
          coord: q.coord,
          label: q.name,
          x,
          y,
          r: 5,
          box: [
            xx - q.name.length * size * 0.26,
            yy - size * 0.6,
            xx + q.name.length * size * 0.26,
            yy + size * 0.6,
          ],
        })
    }
  }

  function pointer(f: Mark, x: number, y: number) {
    const label = paper ? (f.id === SINES_PLANT ? 'Central térmica' : f.label) : f.label
    const size = paper ? 22 * factor : Math.max(16, 22.2 * factor)
    c.font = `${paper ? 550 : 660} ${size}px ${paper ? serif : sans}`
    c.letterSpacing = '0px'
    const raw = c.measureText(label).width
    let s = label
    if (raw > w * 0.42) s = label.slice(0, Math.floor(((w * 0.4) / raw) * label.length)) + '…'
    const tw = c.measureText(s).width
    const side = (paper ? f.id !== SINES_PORT : x < tw + 142) ? 1 : -1
    const dy = y < 110 ? 1 : -1
    const ly = y + dy * (paper ? 84 : 55) * factor
    const dx = Math.min(104, Math.max(48, w * 0.098)) * factor
    const end = Math.max(16, Math.min(w - 16 - tw, x + (side < 0 ? -dx - tw : dx)))
    const corner = side < 0 ? end + tw : end
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(corner, ly)
    if (!paper) c.lineTo(side < 0 ? end : end + tw, ly)
    if (!paper) {
      c.strokeStyle = '#0c2430'
      c.lineWidth = 3.35
      c.stroke()
    }
    c.strokeStyle = paper ? '#a43a16' : '#f1f5f4'
    c.lineWidth = paper ? 3 : 1.4
    c.stroke()
    if (paper) {
      c.fillStyle = '#ab3915'
      c.fillRect(end - 9, ly - size * 0.87, tw + 18, size * 1.74)
      c.lineWidth = 1.4
      c.strokeStyle = '#fff9e8'
      c.strokeRect(end - 9, ly - size * 0.87, tw + 18, size * 1.74)
    }
    const ty = paper ? ly : ly + dy * (size * 0.88)
    text(s, end, ty, {
      size,
      weight: paper ? 550 : 660,
      color: '#fff',
      anchor: 'left',
      family: paper ? serif : sans,
      halo: paper ? '' : '#091823',
    })
    return [end - 6, ty - size, end + tw + 6, ty + size] as [number, number, number, number]
  }

  function mark(f: Mark) {
    const { x, y } = pos(f.coord)
    if (x < -25 || y < -25 || x > w + 25 || y > h + 25) return
    const focused = p.active === f.id
    const mouse = hot === f.id
    let r =
      (focused && isAtlas ? 8.8 : (f.size ?? (focused ? 9 : 8))) *
      (f.shape === 'bubble' || f.shape === 'mine' ? symbolScale : 1)
    const color = f.color ?? (f.shape === 'port' ? teal : amber)
    const annotation = (paper && [SINES_PORT, SINES_PLANT].includes(f.id)) || (isAtlas && focused)
    const box = annotation ? pointer(f, x, y) : undefined
    if (!chart && closeSines && zoom < 7.8 && !paper) r *= 0.83
    if (mouse || (focused && !isAtlas && !paper))
      dot(x, y, r + 3.2, '#ffffff8a', chart ? '#1a283b' : '#fff', 1.8)
    if (f.shape === 'bubble' || f.shape === 'node') {
      dot(x, y, r, color, chart || paper ? '#fff' : '#0a1a2c', 1.35)
    } else if (paper && annotation) dot(x, y, 6, '#ac3b13', '#fffbec', 1.7)
    else if (f.shape === 'mine') {
      c.save()
      c.translate(x, y)
      c.rotate(Math.PI / 4)
      c.fillStyle = color
      c.fillRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6)
      c.strokeStyle = chart ? '#fff' : '#112b36'
      c.lineWidth = 1.3
      c.strokeRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6)
      c.restore()
    } else if (f.shape === 'port') {
      c.save()
      c.lineJoin = 'miter'
      c.fillStyle = '#082532ad'
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
      c.strokeStyle = '#001d29'
      c.lineWidth = 5
      c.strokeRect(x - r, y - r, 2 * r, 2 * r)
      c.strokeStyle = color
      c.lineWidth = focused ? 3.3 : 2.6
      c.strokeRect(x - r, y - r, 2 * r, 2 * r)
      c.restore()
    } else {
      dot(x, y, r, '#17273299', '#0b1c28', 5)
      dot(x, y, r, 'transparent', color, focused ? 3.2 : 2.8)
    }
    hits.push({ ids: [f.id], coord: f.coord, x, y, r, label: f.label, box })
  }
  if (index) {
    for (const item of groups) {
      const q = item.properties
      if ('cluster' in q) {
        const coord = item.geometry.coordinates as Coord
        const { x, y } = pos(coord)
        const r = clusterRadius(q.point_count)
        dot(x, y, r + 1.5, '#001721bb')
        dot(x, y, r, hot === String(q.cluster_id) ? '#216170' : '#0a3846', '#76dcd0', 1.55)
        const count = number(q.point_count, 0)
        text(count, x, y, { size: 12.5, weight: 680, halo: '', color: '#dcfff6' })
        hits.push({
          group: q.cluster_id,
          coord,
          x,
          y,
          r,
          label: `${count} activos · Ver lista`,
          ids: [],
          // featureIndex only builds this level. Asking Supercluster for
          // the expansion zoom would enumerate every child on each frame.
          expand: Math.floor(zoom) + 1,
        })
      } else if (q.id !== p.active) mark(q)
    }
  } else if (chart && p.features.length > 120) {
    // Within each symbol cell, draw the largest observation. Zoom or use the
    // linked table to see the rest. No aggregation of capacities in the map.
    const cells = new Set<string>()
    const grid = zoom > 8 ? 17 : Math.max(25, w / 20)
    for (const f of p.features) {
      const { x, y } = pos(f.coord)
      if (x < 0 || x > w || y < 0 || y > h || f.id === p.active) continue
      const k = `${Math.floor(x / grid)}-${Math.floor(y / grid)}`
      const r = (f.size ?? 4) * symbolScale
      if (
        occupied.some(
          ([a, t, b, low]) => x + r + 2 > a && x - r - 2 < b && y + r + 1 > t && y - r - 1 < low,
        )
      )
        continue
      if (hits.some((q) => !q.path && Math.hypot(q.x - x, q.y - y) < r + q.r + 4)) continue
      if (!cells.has(k)) {
        cells.add(k)
        mark(f)
      }
    }
  } else
    p.features.forEach((f) => {
      if (f.id !== p.active) mark(f)
    })
  if (p.reference && p.reference.id !== p.active) {
    const ref = pos(p.reference.coord)
    const radius = 14
    dot(ref.x, ref.y, radius, '#001c2cbb', '#f6f7fa', 1.8)
    mark(p.reference)
  }
  if (selected) mark(selected)
  if (p.ruler?.length) {
    line({ id: 'measure', type: 'ruler', label: '', color: '#eff797', path: p.ruler })
    p.ruler.forEach((q) => {
      const { x, y } = pos(q)
      dot(x, y, 4.7, '#eff797', '#243429')
    })
  }
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.lineWidth = 12
  return hits
}
