import type { Relations } from '../relations/config'
import { pointLabels } from './config'
import { balance, energyText, rateText } from './model'
import type { Alternatives } from './model'

const controls = [
  'loss',
  'demand',
  'restricted',
  'reroute',
  'ramp',
  'firmLimit',
  'lngAccess',
  'stock',
] as const
type Control = (typeof controls)[number]

const names: Record<Control, string> = {
  loss: 'Corte',
  demand: 'Ahorro diario',
  restricted: 'Entradas excluidas',
  reroute: 'Uso del margen',
  ramp: 'Rampa',
  firmLimit: 'Tope adicional',
  lngAccess: 'Acceso al TVB',
  stock: 'Reserva asignada',
}
function label(r: Relations, k: Control) {
  switch (k) {
    case 'restricted':
      return r.restricted.map((v) => pointLabels[v]).join(', ') || 'Ninguna'
    case 'ramp':
      return r.ramp + (r.ramp === 1 ? ' día' : ' días')
    case 'demand':
      return rateText(r.demand)
    case 'firmLimit':
      return r.firmLimit === null ? 'Sin tope' : rateText(r.firmLimit)
    default:
      return r[k] == null ? 'Sin tope' : r[k] + ' %'
  }
}

function apply(a: Relations, b: Relations, keys: Control[], mask: number) {
  const scenario = { ...a }
  keys.forEach((key, i) => {
    if (mask & (1 << i)) Object.assign(scenario, { [key]: b[key] })
  })
  return scenario
}

// Exact Shapley values. No ordering is privileged. At most eight different
// controls imply 256 scalar balances. A change of point, duration or period
// is never treated as a response measure. Each mask reuses one of the two
// histories of simultaneous route observations, toggled as a single unit.
export function attribution(
  mean: number,
  a: Relations,
  b: Relations,
  from: Alternatives,
  to: Alternatives,
) {
  if (
    a.duration !== b.duration ||
    a.point !== b.point ||
    a.flowYear !== b.flowYear ||
    a.flowMonth !== b.flowMonth ||
    a.direction !== 'entry' ||
    b.direction !== 'entry' ||
    !a.simulation ||
    !b.simulation
  )
    return
  const keys = controls.filter((k) => {
    if (k === 'restricted')
      return a.restricted.slice().sort().join() !== b.restricted.slice().sort().join()
    return a[k] !== b[k]
  })
  const n = keys.length
  if (!n) return
  const subsets = 1 << n
  const factorial = [1]
  for (let i = 1; i <= n; i++) factorial.push(factorial[i - 1] * i)
  const sizes = [0]
  const route = keys.indexOf('restricted')
  const values = Array.from({ length: subsets }, (_, mask) => {
    if (mask > 0) sizes[mask] = sizes[mask >> 1] + (mask & 1)
    const alt = route !== -1 && mask & (1 << route) ? to : from
    return balance(mean, alt, apply(a, b, keys, mask)).uncovered
  })
  const drivers = keys
    .map((key, i) => {
      const bit = 1 << i
      let amount = 0
      for (let mask = 0; mask < subsets; mask++) {
        if (mask & bit) continue
        const k = sizes[mask]
        const weight = (factorial[k] * factorial[n - k - 1]) / factorial[n]
        amount += weight * (values[mask | bit] - values[mask])
      }
      return {
        key,
        name: names[key],
        bit,
        before: label(a, key),
        after: label(b, key),
        isolated: values[bit] - values[0],
        amount: Math.abs(amount) < 1e-8 ? 0 : amount,
      }
    })
    .sort((u, v) => Math.abs(v.amount) - Math.abs(u.amount))
  return {
    drivers,
    values,
    delta: values[subsets - 1] - values[0],
    all: subsets - 1,
    scenario: (mask: number) => apply(a, b, keys, mask),
  }
}
export type Attribution = NonNullable<ReturnType<typeof attribution>>
export const attributionMethod =
  'El aporte de cada supuesto es la media de su efecto marginal en todos los órdenes de cambio de A a B (valor de Shapley). Un signo negativo reduce el saldo sin cubrir. Los aportes suman B − A antes del redondeo. La columna «Solo» aplica un cambio a la vez sobre A sin los demás cambios. Estos valores aislados no se suman. Es un reparto matemático dentro del modelo.'
export const signedEnergy = (value: number) =>
  (value > 1e-8 ? '+' : '') + energyText(Math.abs(value) < 1e-8 ? 0 : value)
export function driverLines(group: Attribution) {
  return [
    'Desglose del saldo sin cubrir · ' + group.values.length + ' combinaciones. ' + attributionMethod,
    ...group.drivers.map(
      (d) =>
        d.name +
        ' · ' +
        d.before +
        ' → ' +
        d.after +
        ' · Solo ' +
        signedEnergy(d.isolated) +
        ' · Aporte ' +
        signedEnergy(d.amount) +
        '.',
    ),
  ]
}
