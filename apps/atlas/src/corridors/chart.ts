import type { Daily, Result } from './model'
import { number } from '../lib/model'
export const components = [
  { id: 'saved', name: 'Ahorro', color: '#b8a4ff' },
  { id: 'rerouted', name: 'Otras entradas', color: '#497bfa' },
  { id: 'withdrawn', name: 'Reservas', color: '#3bd5c3' },
  { id: 'uncovered', name: 'Sin cubrir', color: '#ff9c6c' },
] as const
export const left = 64
export const right = 18
export function cumulative(days: Daily[]): Daily[] {
  const sum = { saved: 0, rerouted: 0, withdrawn: 0, uncovered: 0, lost: 0 }
  return days.map((d) => {
    for (const { id } of components) sum[id] += d[id]
    sum.lost += d.lost
    return { ...d, ...sum }
  })
}

// One rectangle per day. No interpolation or clipping between days.
export function paintBalance(
  canvas: HTMLCanvasElement,
  v: Result,
  accumulate: boolean,
  width: number,
  height: number,
  scale: number,
  caption?: string,
) {
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const c = canvas.getContext('2d')!
  c.scale(scale, scale)
  c.fillStyle = '#122441'
  c.fillRect(0, 0, width, height)
  const top = caption ? 84 : 15
  const bottom = height - 31
  const h = bottom - top,
    w = width - left - right
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  if (caption) {
    c.font = '600 17px Inter, Arial'
    c.fillStyle = '#f9fbff'
    c.fillText(caption, 23, 23, width - 46)
    c.font = '14px Inter, Arial'
    components.forEach(({ color, name, id }, i) => {
      const x = 24 + (i * (width - 48)) / 4
      c.fillStyle = color
      c.fillRect(x, 47, 10, 10)
      c.fillStyle = '#e2ebff'
      c.fillText(name + ' · ' + number(v[id], 1) + ' GWh', x + 16, 53, (width - 48) / 4 - 21)
    })
  }
  c.fillStyle = '#ccdaef'
  c.font = '12px Inter,Arial'
  const entries = accumulate ? cumulative(v.days) : v.days
  const max = Math.max(1, accumulate ? v.lost : v.loss)
  const ceiling =
    max < 10
      ? Math.ceil(max)
      : Math.ceil(max / 10 ** (Math.floor(Math.log10(max)) - 1)) * 10 ** (Math.floor(Math.log10(max)) - 1)
  const ticks = height < 190 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]
  c.textAlign = 'right'
  for (const t of ticks) {
    const y = bottom - h * t
    c.fillStyle = '#c3d2ee'
    c.fillText(number(ceiling * t, ceiling < 10 ? 2 : 1), left - 10, y, left - 16)
    c.fillStyle = '#334a6a'
    c.fillRect(left, y, w, 1)
  }
  const step = w / entries.length
  entries.forEach((v, i) => {
    let amount = 0
    for (const { id, color } of components) {
      const b = amount
      amount += v[id]
      if (amount === b) continue
      c.fillStyle = color
      const x = Math.round(i * step * scale) / scale
      const next = Math.round((i + 1) * step * scale) / scale
      c.fillRect(left + x, bottom - (amount * h) / ceiling, next - x, ((amount - b) * h) / ceiling)
    }
  })
  c.fillStyle = '#c8d8f6'
  c.textAlign = 'center'
  const length = entries.length
  const n = Math.min(length, Math.max(2, Math.floor(w / 80)))
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 1 : i === 0 ? 1 : Math.round((length * i) / (n - 1))
    const x = left + (k - 0.5) * step
    c.fillText(i === 0 ? 'Día 1' : String(k), x, bottom + 18)
  }
  if (v.exhausted && v.exhausted < length) {
    c.fillStyle = '#122441'
    c.fillRect(left + step * v.exhausted - 0.8, top, 1.6, h)
  }
  if (!v.loss) {
    c.fillStyle = '#eff6ff'
    c.font = '600 16px Inter,Arial'
    c.fillText('Sin flujo interrumpido', left + w / 2, bottom - h * 0.5 - 15)
  }
}
