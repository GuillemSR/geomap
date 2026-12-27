import type { Coord } from '../lib/model'
import { number } from '../lib/model'
import type { Relations } from './config'
import { energyPeriods } from './config'

export type Grid = {
  start: string
  hours: number[]
  links: Record<string, ([number, number, number, number] | null)[]>
}
export const zoneCodes: Record<string, string> = Object.fromEntries(
  'AL:ALB AT:AUT BA:BIH BE:BEL BG:BGR DE:DEU DK:DNK EE:EST ES:ESP FI:FIN FR:FRA GR:GRC HR:HRV HU:HUN IT:ITA LT:LTU LV:LVA ME:MNE MK:MKD NL:NLD NO:NOR PL:POL PT:PRT RO:ROU RS:SRB SE:SWE SI:SVN XK:KOS'
    .split(' ')
    .map((item) => item.split(':')),
)
export const reverse = (line: string) => line.slice(2) + line.slice(0, 2)
export function zones(border: string) {
  const [a, b] = [border.slice(0, 2), border.slice(2)]
  const specific: Record<string, string> = {
    DE: 'Alemania–Luxemburgo',
    DK: 'DK1',
    NO: 'NO2',
    SE: 'SE3',
    IT: 'Italia Norte',
  }
  const pair = [a, b].sort().join('')
  if (pair === 'ITME') specific.IT = 'Italia Centro-Sur'
  if (pair === 'LTSE') specific.SE = 'SE4'
  if (pair === 'NOSE') return 'NO1–SE3, NO3–SE2, NO4–SE1 y NO4–SE2'
  return `${specific[a] ?? a} ↔ ${specific[b] ?? b}`
}
export const zonePair = (border: string) => [zoneCodes[border.slice(0, 2)], zoneCodes[border.slice(2)]]
export const gwh = (v: number | null) => (v == null ? 's/d' : number(v / 1000, 3) + ' GWh')
export const gwhShort = (v: number | null) =>
  v == null ? 's/d' : number(v / 1000, v > 999999 || v < -999999 ? 0 : 2) + ' GWh'
export type Day = {
  date: string
  year: number
  month: number
  day: number
  hours: number
  values: [number, number, number, number] | null
  forward: number | null
  backward: number | null
  net: number | null
}
export function daily(grid: Grid, border: string): Day[] {
  const key = grid.links[border] ? border : reverse(border)
  const records = grid.links[key]
  if (!records) throw Error('Interconexión fuera de cobertura.')
  const base = Date.parse(grid.start)
  return records.map((sample, i) => {
    const date = new Date(base + i * 86400000)
    const values: Day['values'] =
      key === border || !sample ? sample : [sample[2], sample[3], sample[0], sample[1]]
    const hours = grid.hours[i]
    const forward = values ? values[0] * hours : null,
      backward = values ? values[2] * hours : null
    return {
      date: date.toISOString().slice(0, 10),
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hours,
      values,
      forward,
      backward,
      net: forward == null || backward == null ? null : forward - backward,
    }
  })
}
export function balance(days: Day[]) {
  const available = days.filter((v) => v.values)
  const forward = available.length ? available.reduce((s, v) => s + v.forward!, 0) : null
  const backward = available.length ? available.reduce((s, v) => s + v.backward!, 0) : null
  const net = forward == null || backward == null ? null : forward - backward
  return {
    forward,
    backward,
    net,
    covered: available.length,
    expected: days.length,
    hours: available.reduce((v, d) => v + d.hours, 0),
    partial: days.length !== available.length,
  }
}
export function gridAccount(grid: Grid, r: Relations) {
  const full = daily(grid, r.border)
  const year = full.filter((d) => d.year === r.gridYear)
  const month = year.filter((d) => !r.gridMonth || r.gridMonth === d.month)
  const days = month.filter((d) => !r.gridDay || r.gridDay === d.day)
  const periods = r.gridMonth
    ? month.map((v) => ({ label: String(v.day), ...balance([v]), day: v.day, month: v.month }))
    : energyPeriods.slice(1).map((label, i) => ({
        label,
        ...balance(year.filter((d) => d.month === i + 1)),
        day: 0,
        month: i + 1,
      }))
  return { days, periods, ...balance(days) }
}

export type Station = { country: string; name: string; coord: Coord | null; units: string[] }
export type Cargo = [
  id: string,
  start: string,
  end: string,
  from: number,
  to: number,
  volume: number,
  score: number,
]
export type Voyages = { stations: Station[]; legs: Cargo[] }
export function liquid(v: number | null | undefined) {
  return v == null ? 's/d' : number(v, 0) + ' m³'
}
export function cargoAccount(data: Voyages, r: Relations) {
  const { stations } = data
  const selected = data.legs.filter(
    ([, , end, from, to, , score]) =>
      +end.slice(0, 4) === r.voyageYear &&
      score >= r.confidence &&
      (!r.origin || stations[from].country === r.origin) &&
      (!r.destination || stations[to].country === r.destination) &&
      (r.sailing < 0 || r.sailing === from) &&
      (r.landing < 0 || r.landing === to),
  )
  const legs = selected.filter((v) => !r.voyageMonth || +v[2].slice(5, 7) === r.voyageMonth)
  const summarize = (rows: Cargo[]) => (rows.length ? rows.reduce((s, v) => s + v[5], 0) : null)
  const periods = energyPeriods.slice(1).map((label, i) => {
    const calls = selected.filter((v) => +v[2].slice(5, 7) === i + 1)
    return { label, month: i + 1, count: calls.length, amount: summarize(calls) }
  })
  const pairs = new Map<string, { from: number; to: number; count: number; amount: number }>()
  for (const [, , , from, to, amount] of legs) {
    const key = `${from}-${to}`
    const prev = pairs.get(key) ?? { from, to, count: 0, amount: 0 }
    pairs.set(key, { ...prev, count: prev.count + 1, amount: prev.amount + amount })
  }
  const routes = [...pairs.values()].sort((a, b) => b.amount - a.amount || a.from - b.from || a.to - b.to)
  const active = legs.find((v) => v[0] === r.voyage)
  const drawn = active
    ? routes.filter((v) => v.from === active[3] && v.to === active[4])
    : routes.slice(0, 12)
  const amount = summarize(legs)
  const drawnVolume = drawn.reduce((sum, v) => sum + v.amount, 0)
  return {
    drawn,
    drawnVolume,
    drawnPercent: amount != null && amount > 0 ? (100 * drawnVolume) / amount : null,
    periods,
    legs,
    amount,
    ports: new Set(legs.flatMap((v) => [v[3], v[4]])).size,
    routes,
    active,
  }
}

export const toLng = (origin: string, destination: string, year: number): Partial<Relations> => ({
  tab: 'energy',
  energy: 'lng',
  origin,
  destination,
  voyageYear: Math.min(2024, Math.max(2020, year)),
  voyageMonth: 0,
  sailing: -1,
  landing: -1,
  confidence: 1,
  voyage: '',
})
