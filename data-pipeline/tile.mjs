// Vector tile clipping/encoding, isolated from the application bundle.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fromGeojsonVt } from '@maplibre/vt-pbf'
import geojsonvt from 'geojson-vt'

const [input, output, max, min, extentArg, area] = process.argv.slice(2)
const extent = Number(extentArg)
const layers = JSON.parse(readFileSync(input))
const maxZoom = Number(max)
const indexes = []
for (const [name, features] of Object.entries(layers)) {
  // Use scale-appropriate detail at overview zooms. At the top zoom
  // geojson-vt retains the source vertices for close-up overzooming.
  const tolerance = extent === 16384 ? (name.startsWith('depth') ? 18 : 10) : 2
  indexes.push([
    name,
    geojsonvt(
      { type: 'FeatureCollection', features },
      {
        extent,
        tolerance,
        maxZoom,
        indexMaxZoom: 4,
        indexMaxPoints: 15000,
        buffer: 72,
      },
    ),
  ])
  delete layers[name]
}
mkdirSync(output, { recursive: true })
function limits(x, y, z) {
  const scale = 2 ** z
  const rad = (y * Math.PI) / 180
  return [
    Math.floor(((x + 180) / 360) * scale),
    Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * scale),
  ]
}
for (let z = +min; z <= maxZoom; z++) {
  const [west, south, east, north] = area.split(',').map(Number)
  const [x0, y0] = limits(west, north, z)
  const [x1, y1] = limits(east, south, z)
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) {
      const content = {}
      for (const [key, index] of indexes) {
        if (z < 3 && key === 'depth-lines') continue
        if ((z < 4 && ['roads', 'urban'].includes(key)) || (z < 2 && ['rivers', 'lakes'].includes(key)))
          continue
        const tile = index.getTile(z, x, y)
        if (!tile) continue
        if (key === 'depth' && z < 2)
          tile.features = tile.features.filter((f) => [200, 2000, 4000, 6000].includes(f.tags.m))
        if (key === 'roads' && z < 5) tile.features = tile.features.filter((f) => f.tags.major)
        if (tile.features.length) content[key] = tile
      }
      if (Object.keys(content).length) {
        const buf = fromGeojsonVt(content, { extent, version: 2 })
        writeFileSync(join(output, [z, x, y].join('-')), gzipSync(buf, { level: 8 }))
      }
    }
}
