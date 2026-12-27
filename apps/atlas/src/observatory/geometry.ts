import type { Cell } from './model'

export function niceAxis(list: Cell[], signed = false, steps = 4) {
  const values = list.filter((v): v is number => v !== null && Number.isFinite(v))
  if (!values.length) return null
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (signed || (max > 0 && min / max < 0.14) || (min < 0 && max / min < 0.14)) {
    min = Math.min(min, 0)
    max = Math.max(max, 0)
  }
  if (min === max) {
    const gap = Math.abs(max) * 0.08 || 1
    max += gap
    min -= gap
  }
  const span = max - min
  const factor = 10 ** Math.floor(Math.log10(span / steps))
  const tick =
    factor * ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((f) => factor * f >= span / steps) ?? 10)
  const low = Math.floor(min / tick)
  const high = Math.ceil(max / tick)
  const ticks = Array.from({ length: high - low + 1 }, (_, i) =>
    Number(((low + i) * tick).toPrecision(12)),
  )
  return { low: low * tick, high: high * tick, ticks, step: tick }
}

export function timeTicks(n: number, desired = 6) {
  if (n < 2) return n === 1 ? [0] : []
  const k = Math.min(n, Math.max(desired, 2))
  return Array.from({ length: k }, (_, i) => Math.round((i * (n - 1)) / (k - 1)))
}

export function coordinates(
  values: Cell[],
  x: (i: number) => number,
  y: (v: number) => number,
  discontinuity: (i: number) => boolean = () => false,
) {
  const paths: string[][] = []
  const isolated: number[] = []
  let start = true
  let previous = -1
  values.forEach((v, i) => {
    if (v === null) {
      start = true
      return
    }
    if (start || discontinuity(i)) {
      if (paths.at(-1)?.length === 1) isolated.push(previous)
      paths.push([])
    }
    start = false
    previous = i
    paths.at(-1)!.push(x(i).toFixed(2) + ',' + y(v).toFixed(2))
  })
  if (paths.at(-1)?.length === 1) isolated.push(previous)
  return { path: paths.map((segment) => 'M' + segment.join('L')).join(''), isolated }
}
export const palette = ['#00695f', '#ab4d24', '#385da1', '#955181', '#6c6711']

export function scaleColors(values: number[], change = false) {
  const sorted = values.toSorted((a, b) => a - b)
  const distinct = [...new Set(sorted)]
  if (!distinct.length) return { stops: [], swatches: [], color: () => undefined }
  const low = distinct[0],
    high = distinct.at(-1)!
  const diverge = change || (low < 0 && high > 0)
  if (distinct.length === 1) return { stops: [], swatches: ['#229a87'], color: () => '#229a87' }
  const stops = diverge
    ? [-0.5 * Math.max(Math.abs(low), Math.abs(high)), 0, 0.5 * Math.max(Math.abs(low), Math.abs(high))]
    : [...new Set([0.2, 0.4, 0.6, 0.8].map((q) => sorted[Math.floor(q * sorted.length)]))].filter(
        (v) => v > low,
      )
  if (!stops.length) stops.push(high)
  const swatches = diverge
    ? ['#a2442a', '#e8a47a', '#84c9b8', '#006257']
    : ['#d3ebe6', '#96d1c2', '#50af9f', '#1d827a', '#005951'].filter((_, i) =>
        Array.from({ length: stops.length + 1 }, (_, n) => Math.round((4 * n) / stops.length)).includes(
          i,
        ),
      )
  function color(n: number) {
    const i = stops.findIndex((v) => n < v)
    return swatches[i < 0 ? stops.length : i]
  }
  return { stops, swatches, color }
}
