import { bytes, portable } from '../src/lib/embedded.ts'
// Canvas uses the same style, tiles and overlays as the WebGL renderer.
// A local server supports range requests. The HTML has an in-memory archive.
import { PMTiles } from 'pmtiles'
import { VectorTile } from '@mapbox/vector-tile'
import Pbf from 'pbf'
const archives = new Map(),
  cache = new Map()
const rad = Math.PI / 180
export const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
export const norm = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180
export const yOf = (lat) =>
  0.5 - Math.asinh(Math.tan(clamp(lat, -85.05112878, 85.05112878) * rad)) / (2 * Math.PI)
export const latOf = (y) => Math.atan(Math.sinh((0.5 - clamp(y, 0, 1)) * 2 * Math.PI)) / rad
const xOf = (lng) => lng / 360 + 0.5
function expression(v, z, p) {
  if (!Array.isArray(v)) return v
  const read = (x) => expression(x, z, p)
  switch (v[0]) {
    case 'get':
      return p?.[v[1]]
    case 'zoom':
      return z
    case 'literal':
      return v[1]
    case 'in':
      return read(v[2]).includes(read(v[1]))
    case 'case':
      return read(v[1]) ? read(v[2]) : read(v[3])
    case '%':
      return read(v[1]) % read(v[2])
    case '==':
      return read(v[1]) === read(v[2])
    case 'interpolate': {
      const x = read(v[2])
      if (x <= v[3]) return read(v[4])
      for (let i = 5; i < v.length; i += 2) {
        if (x > v[i]) continue
        const a = read(v[i - 1]),
          b = read(v[i + 1]),
          f = (x - v[i - 2]) / (v[i] - v[i - 2])
        if (typeof a === 'number') return a + (b - a) * f
        const ch = (s, j) => parseInt(s.substring(j, j + 2), 16)
        return (
          'rgb(' + [1, 3, 5].map((j) => Math.round(ch(a, j) * (1 - f) + ch(b, j) * f)).join(',') + ')'
        )
      }
      return read(v.at(-1))
    }
    default:
      throw Error('Expresión desconocida: ' + v[0])
  }
}
function geometry(tile, name) {
  if (tile.paths.has(name)) return tile.paths.get(name)
  const layer = tile.layers[name],
    features = []
  if (!layer) return []
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i),
      path = new Path2D()
    for (const ring of f.loadGeometry()) {
      if (!ring.length) continue
      path.moveTo(ring[0].x, ring[0].y)
      for (let k = 1; k < ring.length; k++) path.lineTo(ring[k].x, ring[k].y)
      if (f.type === 3) path.closePath()
    }
    features.push({ path, extent: f.extent, p: f.properties })
  }
  tile.paths.set(name, features)
  return features
}
async function raster(data, paint) {
  const bitmap = await createImageBitmap(new Blob([data]))
  if (paint['raster-contrast'] == null) return bitmap
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const c = canvas.getContext('2d', { willReadFrequently: true })
  c.drawImage(bitmap, 0, 0)
  bitmap.close()
  const pixels = c.getImageData(0, 0, canvas.width, canvas.height),
    a = pixels.data
  const min = paint['raster-brightness-min'] * 255,
    contrast = 1 / (1 - paint['raster-contrast'])
  const gray = paint['raster-saturation'] === -1
  const channel = (x) => min + clamp((x - 127.5) * contrast + 127.5, 0, 255) * (1 - min / 255)
  for (let i = 0; i < a.length; i += 4)
    if (a[i + 3]) {
      if (gray) a[i] = a[i + 1] = a[i + 2] = channel((a[i] + a[i + 1] + a[i + 2]) / 3)
      else {
        a[i] = channel(a[i])
        a[i + 1] = channel(a[i + 1])
        a[i + 2] = channel(a[i + 2])
      }
    }
  c.putImageData(pixels, 0, 0)
  return canvas
}
function tileAt(src, z, x, y, paint) {
  const url = src.tiles[0].replace(/^pmtiles:\/\//, '').split('/{z}')[0]
  const key = [url, z, x, y, paint?.['raster-contrast']].join(':')
  if (cache.has(key)) {
    const hit = cache.get(key)
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  if (!archives.has(url))
    archives.set(
      url,
      portable
        ? new PMTiles({
            getKey: () => url,
            async getBytes(offset, length) {
              const path = url.slice(url.indexOf('/cartography/'))
              return { data: bytes(path, offset, offset + length).buffer }
            },
          })
        : new PMTiles(url),
    )
  const value = archives
    .get(url)
    .getZxy(z, x, y)
    .then(async (response) => {
      if (!response) return null
      if (src.type === 'raster') return raster(response.data, paint)
      const { layers } = new VectorTile(new Pbf(new Uint8Array(response.data)))
      return { layers, paths: new Map() }
    })
    .catch((err) => {
      cache.delete(key)
      archives.delete(url)
      throw err
    })
  cache.set(key, value)
  if (cache.size > 120) cache.delete(cache.keys().next().value)
  return value
}
async function visibleTiles(source, paint, cam) {
  const { w, h, zoom, lon, lat } = cam
  if (zoom < (source.minzoom ?? 0)) return []
  const z = clamp(
    source.type === 'raster' ? Math.round(zoom) : Math.floor(zoom),
    source.minzoom ?? 0,
    source.maxzoom,
  )
  const count = 2 ** z,
    size = 512 * 2 ** (zoom - z)
  const left = xOf(lon) * count - w / (2 * size),
    top = yOf(lat) * count - h / (2 * size)
  const bounds = source.bounds,
    jobs = []
  for (let i = Math.floor(left); i < left + w / size; i++)
    for (let j = Math.max(0, Math.floor(top)); j < Math.min(count, top + h / size); j++) {
      const col = ((i % count) + count) % count
      if (
        bounds &&
        ((col + 1) / count < xOf(bounds[0]) ||
          col / count > xOf(bounds[2]) ||
          (j + 1) / count < yOf(bounds[3]) ||
          j / count > yOf(bounds[1]))
      )
        continue
      jobs.push(
        tileAt(source, z, col, j, paint).then((tile) => ({
          x: (i - left) * size,
          y: (j - top) * size,
          size,
          tile,
        })),
      )
    }
  return (await Promise.all(jobs)).filter((r) => r.tile)
}
export async function render(ctx, style, cam, valid) {
  const layers = style.layers.filter(
    (l) =>
      l.layout?.visibility !== 'none' &&
      cam.zoom >= (l.minzoom ?? 0) &&
      cam.zoom < (l.maxzoom ?? Infinity),
  )
  const requests = new Map()
  for (const l of layers)
    if (l.source && !requests.has(l.source))
      requests.set(l.source, visibleTiles(style.sources[l.source], l.paint, cam))
  await Promise.all(requests.values())
  if (!valid()) return
  const { zoom: z, ratio: r } = cam,
    land = []
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = layers[0].paint['background-color']
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (const l of layers) {
    if (!l.source) continue
    const paint = l.paint
    const blocks = await requests.get(l.source)
    for (const { x, y, size, tile } of blocks) {
      const x0 = Math.round(x * r),
        x1 = Math.round((x + size) * r),
        y0 = Math.round(y * r),
        y1 = Math.round((y + size) * r)
      ctx.save()
      if (l.type === 'raster') {
        ctx.globalAlpha = expression(paint['raster-opacity'], z)
        ctx.drawImage(tile, x0, y0, x1 - x0, y1 - y0)
        ctx.restore()
        continue
      }
      const features = geometry(tile, l['source-layer'])
      if (!features.length) {
        ctx.restore()
        continue
      }
      ctx.beginPath()
      ctx.rect(x0, y0, x1 - x0, y1 - y0)
      ctx.clip()
      const scale = size / features[0].extent
      ctx.setTransform(scale * r, 0, 0, scale * r, x * r, y * r)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (l.id === 'land') land.push({ x, y, size, features, scale })
      for (const { path, p } of features) {
        if (l.filter && !expression(l.filter, z, p)) continue
        const color = expression(paint[l.type + '-color'], z, p)
        ctx.globalAlpha = expression(paint[l.type + '-opacity'] ?? 1, z, p)
        if (!ctx.globalAlpha) continue
        if (l.type === 'fill') {
          ctx.fillStyle = color
          ctx.fill(path, 'evenodd')
          if (paint['fill-outline-color']) {
            ctx.strokeStyle = paint['fill-outline-color']
            ctx.lineWidth = 0.65 / scale
            ctx.stroke(path)
          }
        } else {
          ctx.strokeStyle = color
          ctx.lineWidth = expression(paint['line-width'], z, p) / scale
          ctx.stroke(path)
        }
      }
      ctx.restore()
    }
  }
  return land
}
