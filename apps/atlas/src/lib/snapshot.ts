import type { Scene } from './scene'
import { number } from './model'
import { mapCanvas } from '../map/control'

// Use the same frozen map and overlay for PNG and print. A pair is atomic.
// Each side gets a scale derived from its own viewport and centre latitude.
export function mapSnapshot(scene: Scene, revision: string) {
  const pair = scene.mode === 'compare' && scene.comparison.topic === 'suppliers'
  const first = mapCanvas()
  const second = pair ? mapCanvas('secondary') : undefined
  if (!first?.map.loaded() || (pair && !second?.map.loaded())) return
  const maps = second ? [first, second] : [first]
  const source = first.map.getCanvas()
  if (!source.clientWidth || !source.height) return
  const scale = source.width / source.clientWidth
  const gap = Math.round(14 * scale)
  const image = document.createElement('canvas')
  const h = Math.max(...maps.map((c) => c.map.getCanvas().height))
  image.width = maps.reduce((sum, c) => sum + c.map.getCanvas().width, 0) + (pair ? gap : 0)
  image.height = h + Math.round(45 * scale)
  const ctx = image.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#fffcf6'
  ctx.fillRect(0, 0, image.width, image.height)
  let x = 0
  for (const [i, current] of maps.entries()) {
    const base = current.map.getCanvas()
    const { width, height } = base
    ctx.drawImage(base, x, 0)
    ctx.drawImage(current.canvas, x, 0, width, height)
    const kmPerPixel =
      (40075.01669 * Math.cos((current.map.getCenter().lat * Math.PI) / 180)) /
      (512 * 2 ** current.map.getZoom())
    const km = 10 ** Math.floor(Math.log10(Math.min(160, base.clientWidth / 3) * kmPerPixel))
    const length = (km / kmPerPixel) * scale
    const left = x + 17 * scale
    const lineY = h + 33 * scale
    ctx.fillStyle = '#132330'
    ctx.fillRect(left, lineY, length, 2 * scale)
    ctx.textAlign = 'left'
    ctx.font = `${13 * scale}px Inter,Arial,sans-serif`
    ctx.fillText(
      '0 — ' + (km >= 1 ? number(km) + ' km' : number(km * 1000) + ' m'),
      left,
      lineY - 7 * scale,
    )
    if (pair) {
      ctx.textAlign = 'center'
      ctx.font = `700 ${18 * scale}px Inter,Arial,sans-serif`
      ctx.fillText(
        String(i === 0 ? scene.comparison.gasStart : scene.comparison.gasEnd),
        x + width / 2,
        lineY - 4 * scale,
      )
    }
    ctx.textAlign = 'right'
    ctx.font = `${13 * scale}px Inter,Arial,sans-serif`
    ctx.fillText(
      'Edición ' + revision,
      x + width - 17 * scale,
      lineY - 7 * scale,
      width * (pair ? 0.38 : 0.51),
    )
    x += width + gap
  }
  return { image, scale }
}
