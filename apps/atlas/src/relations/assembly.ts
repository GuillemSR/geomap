import type { Manifest } from '../lib/model'
import type { Relations } from './config'
import { share } from './trade'

type Split = [
  yes: number,
  no: number,
  opposed: number,
  bothAbstain: number,
  oneAbstains: number,
  unrecorded: number,
]
export type Assembly = {
  countries: string[]
  years: Record<string, { total: number; pairs: Split[] }>
}
export const assemblyUrl = 'https://digitallibrary.un.org/record/4060887'
export const assemblyCredit =
  'GeoMap, cálculos anuales por par a partir de © Naciones Unidas, Dag Hammarskjöld Library, United Nations General Assembly Voting Data, v6, 15/10/2026. Investigación no comercial.'
export const assemblyAvailable = (r: Relations, m?: Manifest) =>
  !!m?.files.assembly && r.tab === 'exposure' && r.year >= 2022 && r.year <= 2024
export const voteRule = (include: boolean) => (include ? 'Con abstenciones' : 'Solo sí o no')

// The triangular table stores unordered pairs in lexicographic country order.
// Restrict the denominator to records on which both seats expressed a position.
export function agreement(data: Assembly, year: number, market: string, peer: string, include: boolean) {
  const d = data.years[year]
  const i = data.countries.indexOf(market),
    j = data.countries.indexOf(peer)
  if (!d || i < 0 || j < 0 || i === j) return null
  const a = Math.min(i, j),
    b = Math.max(i, j)
  const index = (a * (2 * data.countries.length - a - 1)) / 2 + b - a - 1
  const counts = d.pairs[index]
  const [yes, no, opposed, bothAbstain, oneAbstains, unrecorded] = counts
  const aligned = yes + no + (include ? bothAbstain : 0)
  const compared = aligned + opposed + (include ? oneAbstains : 0)
  return {
    yes,
    no,
    opposed,
    bothAbstain,
    oneAbstains,
    unrecorded,
    counts,
    total: d.total,
    aligned,
    compared,
    ratio: share(aligned, compared),
  }
}
export type Votes = NonNullable<ReturnType<typeof agreement>>
export const diplomaticFields = [
  'ag_incluye_abstenciones',
  'ag_resoluciones',
  'ag_ambos_si',
  'ag_ambos_no',
  'ag_opuestos',
  'ag_ambos_abstencion',
  'ag_una_abstencion',
  'ag_sin_voto_de_alguno',
  'ag_coincidencias',
  'ag_comparables',
  'ag_coincidencia_pct',
  'ag_fuente',
]
export function diplomaticRow(data: Assembly, r: Relations, key: string) {
  const roll = agreement(data, r.year, r.market, key, r.abstentions)
  return roll
    ? [
        r.abstentions ? 'sí' : 'no',
        roll.total,
        ...roll.counts,
        roll.aligned,
        roll.compared,
        roll.ratio == null ? null : roll.ratio * 100,
        assemblyUrl,
      ]
    : diplomaticFields.map(() => null)
}

// Log mode separates small partners without changing their weights or hiding
// any positive observations. Render a short list of decade ticks.
export function tradeAxis(values: number[], logarithmic: boolean) {
  const shares = values.filter((x) => x > 0)
  const largest = Math.max(0, ...shares)
  const maxLinear = Math.max(0.05, Math.ceil(largest * 20) / 20)
  if (!logarithmic || !shares.length) {
    return {
      position: (n: number) => n / maxLinear,
      ticks: [0, 1, 2, 3, 4].map((i) => ({ x: i / 4, value: (i / 4) * maxLinear })),
    }
  }
  const high = Math.ceil(Math.log10(largest))
  const low = Math.min(high - 1, Math.floor(Math.log10(Math.min(...shares))))
  const length = high - low
  const exponents = Array.from(
    { length: Math.min(length, 4) + 1 },
    (_, i) => low + Math.round((i * length) / Math.min(length, 4)),
  )
  return {
    position: (n: number) => (Math.log10(n) - low) / length,
    ticks: exponents.map((i) => ({ x: (i - low) / length, value: 10 ** i })),
  }
}

// Preserve each observation's original coordinates. Use the nearest free
// lattice site for its *target* only where a disk would obscure another one.
// Placement is independent of hover/selection, so points never chase the mouse.
export function spreadTargets(anchors: { x: number; y: number }[], width: number, height: number) {
  const w = Math.max(1, width),
    h = Math.max(1, height)
  const step = Math.max(
    2,
    Math.min(24, Math.floor(Math.sqrt((w * h) / Math.max(1, anchors.length)) * 0.76)),
  )
  const columns = Math.max(1, Math.floor(w / step) + 1),
    rows = Math.max(1, Math.floor(h / step) + 1)
  const spots = Array.from({ length: rows * columns }, (_, k) => ({
    x: (k % columns) * step + (w - (columns - 1) * step) / 2,
    y: Math.floor(k / columns) * step + (h - (rows - 1) * step) / 2,
    busy: false,
  }))
  const placed: { x: number; y: number }[] = []
  const radius = step * 0.95
  return anchors.map(({ x, y }) => {
    const cx = (x * w) / 100,
      cy = (y * h) / 100
    const near = (a: number, b: number) =>
      placed.some((p) => (p.x - a) ** 2 + (p.y - b) ** 2 < radius ** 2)
    let tx = cx,
      ty = cy
    if (near(cx, cy)) {
      let best = Infinity,
        at = -1
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i]
        const dist = (s.x - cx) ** 2 + (s.y - cy) ** 2
        if (s.busy || dist >= best) continue
        if (near(s.x, s.y)) {
          s.busy = true
          continue
        }
        best = dist
        at = i
      }
      if (at >= 0) {
        spots[at].busy = true
        tx = spots[at].x
        ty = spots[at].y
      }
    }
    placed.push({ x: tx, y: ty })
    return {
      x: (tx / w) * 100,
      y: (ty / h) * 100,
      ox: x,
      oy: y,
      moved: tx !== cx || ty !== cy,
      size: Math.max(8, step),
    }
  })
}
