import type { Chart } from './analysis'
import { hasBreak, nameOf, quantity, stamp } from './analysis'
import type { IncomeQuery, Watch } from './config'
import type { Cell, DeskData, Indicator, Timeline, Frequency } from './model'
import type { EditionView } from './reader'
import type { Evidence } from './evidence'
import type { ExportValue } from './download'
import { originalCode, freqLabels } from './model'

export const incomeLabels = {
  'es-earnings': 'Coste salarial por trabajador',
  'es-ordinary': 'Salario ordinario por trabajador',
  'es-earnings-hour': 'Coste salarial por hora',
  'es-pension-year': 'Pensión contributiva media',
  'es-retirement-year': 'Pensión de jubilación',
  'es-disability-year': 'Pensión de incapacidad',
  'es-widow-year': 'Pensión de viudedad',
  money: 'Importe constante · España',
  world: 'Importe constante · internacional',
} satisfies Record<Exclude<IncomeQuery['basis'], 'auto'>, string>

export const basketLabels = {
  'es-price-index': 'IPC general',
  'es-price-core': 'IPC subyacente',
  'es-price-energy': 'Energía',
  'es-price-fresh': 'Alimentos sin elaborar',
  'es-price-processed': 'Alimentos elaborados, bebidas y tabaco',
  'es-price-rent': 'Alquiler de vivienda',
  'es-price-goods': 'Bienes industriales sin energía',
  'es-price-services': 'Servicios',
  'es-price-harmonised': 'IPCA general',
} satisfies Record<IncomeQuery['deflator'], string>
export const indexKey = 'consumer-prices'
export const coverage = (d: DeskData, area: string) => !!d.now[area]?.[indexKey]
export function defaultBasis(d: DeskData, area: string) {
  return area === 'ESP' && d.now.ESP?.['es-price-index'] ? 'es-earnings' : 'world'
}
export type Basis = keyof typeof incomeLabels
type Raw = { period: string; price: Cell; money: Cell; other: Cell; broken: boolean }
export type BuyingPoint = Raw & {
  prices: Cell
  nominal: Cell
  real: Cell
  capacity: Cell
  reference: Cell
  parallel: Cell
}
export type Reading = {
  basis: Basis
  basket: string
  price: Indicator
  income?: Indicator
  peer: string
  freq: Frequency
  unit: string
  dates: string[]
  rows: BuyingPoint[]
  start: string
  end: string
  issue: string
}
export type Result = {
  first: BuyingPoint
  last: BuyingPoint
  priceChange: number
  realChange: number
  nominalChange: number
  realDifference: number
  baseDifference: number
  target: number
  chart: Chart
}
export const asPercent = (n: number) =>
  n > -100 && n < -99.995 ? '> −100 %' : quantity(n, 2, '%', true, true)
export function periodMonths(period: string): string[] {
  if (period.length === 7 && period[5] !== 'Q') return [period]
  const quarterly = period[5] === 'Q'
  const first = quarterly ? (Number(period[6]) - 1) * 3 : 0
  return Array.from(
    { length: quarterly ? 3 : 12 },
    (_, i) => period.slice(0, 4) + '-' + String(first + i + 1).padStart(2, '0'),
  )
}
const positive = (v: Cell | undefined): v is number => v != null && Number.isFinite(v) && v > 0
export function aggregate(prices: Map<string, Cell>, period: string, annual: boolean) {
  const keys = annual ? [period] : periodMonths(period)
  let sum = 0
  for (const p of keys) {
    const v = prices.get(p)
    if (!positive(v)) return null
    sum += v
  }
  return sum / keys.length
}
const spans = (keys: string[], q: IncomeQuery, freq: Frequency) => {
  const finish =
    q.end === 'auto'
      ? ((freq === 'Q' ? keys.findLast((p) => p.endsWith('Q4')) : undefined) ?? keys.at(-1) ?? '')
      : q.end
  const typical = '2019' + finish.slice(4)
  const recent = String(Number(finish.slice(0, 4)) - 5) + finish.slice(4)
  const start =
    q.start === 'auto'
      ? typical < finish && keys.includes(typical)
        ? typical
        : keys.includes(recent)
          ? recent
          : (keys[0] ?? '')
      : q.start
  return { start, end: finish }
}

/** Link each nominal period to its exact price window. Index changes are ratios,
 * not differences between rates or sums of twelve year-on-year percentages. */
export function combine(
  data: Raw[],
  start: string,
  end: string,
  needsPeer: boolean,
  domestic: boolean,
): { rows: BuyingPoint[]; issue: string } {
  const unavailable = (issue: string) => ({ rows: [], issue })
  const valid = (r: Raw) => positive(r.price) && positive(r.money) && (!needsPeer || positive(r.other))
  if (!start || !end) return unavailable('No hay dos periodos completos para esta selección.')
  if (start >= end) return unavailable('El inicio debe ser anterior al cierre.')
  const interval = data.filter((r) => r.period >= start && r.period <= end)
  const base = interval[0],
    tail = interval.at(-1)
  if (!base || !tail || base.period !== start || tail.period !== end || !valid(base) || !valid(tail))
    return unavailable('Falta el valor inicial o final. Elige dos periodos con datos completos.')
  if (interval.slice(1).some((r) => r.broken))
    return unavailable('Hay una ruptura de serie entre las fechas elegidas. Acorta el intervalo.')
  const rows = interval.map((row) => {
    const nominal = positive(row.money) ? (100 * row.money) / base.money! : null
    const prices = positive(row.price) ? (100 * row.price) / base.price! : null
    const real = positive(prices) && positive(nominal) ? (100 * nominal) / prices : null
    const capacity =
      positive(row.price) && positive(row.money)
        ? (row.money * (domestic ? 100 : base.price!)) / row.price
        : null
    const reference = positive(row.other) && positive(base.other) ? (100 * row.other) / base.other : null
    const parallel = positive(reference) ? 10000 / reference : null
    return { ...row, nominal, prices, real, capacity, reference, parallel }
  })
  return { rows, issue: '' }
}

export async function purchasing(
  d: DeskData,
  q: Watch,
  read: (key: string) => Promise<Timeline>,
): Promise<Reading> {
  const { income: options, area } = q
  const basis = options.basis === 'auto' ? defaultBasis(d, area) : options.basis
  const world = basis === 'world'
  const peer = world && options.peer !== area ? options.peer : ''
  const lookup = (id: string) => d.catalog.indicators.find((m) => m.id === id)
  const deflator = world ? indexKey : options.deflator
  const price = lookup(deflator)
  const income = basis === 'money' || world ? undefined : lookup(basis)
  const freq = income?.freq ?? price?.freq ?? 'A'
  if (
    !price ||
    !d.now[area]?.[deflator] ||
    (!world && area !== 'ESP') ||
    (!world && basis !== 'money' && !income)
  ) {
    return {
      basis,
      basket: '',
      income,
      price: price ?? lookup(indexKey)!,
      peer,
      freq,
      unit: '',
      dates: [],
      start: '',
      end: '',
      rows: [],
      issue: 'La serie elegida no cubre este territorio en esta edición.',
    }
  }
  const [values, pay] = await Promise.all([read(price.id), income ? read(income.id) : undefined])
  const index = new Map(values.periods.map((p, i) => [p, values.values[area]?.[i] ?? null]))
  const raw = (pay?.periods ?? values.periods).map((period, i) => {
    const priceValue = aggregate(index, period, world)
    const keys = world ? [period] : periodMonths(period)
    const broken =
      keys.some(
        (k) => hasBreak(values, price, area, k) || (!!peer && hasBreak(values, price, peer, k)),
      ) || !!(pay && income && hasBreak(pay, income, area, period))
    return {
      period,
      price: priceValue,
      money: pay ? (pay.values[area]?.[i] ?? null) : 100,
      other: peer ? (values.values[peer]?.[i] ?? null) : null,
      broken,
    }
  })
  const dates = raw
    .filter((t) => positive(t.price) && positive(t.money) && (!peer || positive(t.other)))
    .map((r) => r.period)
  const { start, end } = spans(dates, options, freq)
  const { rows, issue } = combine(raw, start, end, !!peer, !!income)
  return {
    basis,
    basket: world ? 'IPC medio anual' : basketLabels[options.deflator],
    price,
    income,
    peer,
    freq,
    dates,
    start,
    end,
    unit: income?.unit ?? (world ? 'u. m.' : '€'),
    rows,
    issue,
  }
}
export function measures(r: Reading, d: DeskData, area: string): Result | undefined {
  const { rows, peer, income } = r
  if (rows.length < 2) return
  const first = rows[0],
    last = rows[rows.length - 1]
  const lines = income
    ? [
        { area: 'Poder de compra', values: rows.map((p) => p.real) },
        { area: 'Nominal', values: rows.map((p) => p.nominal) },
        { area: 'Precios', values: rows.map((p) => p.prices) },
      ]
    : peer
      ? [
          { area: nameOf(d, area), values: rows.map((p) => p.real) },
          { area: nameOf(d, peer), values: rows.map((p) => p.parallel) },
        ]
      : [
          { area: 'Poder de compra', values: rows.map((p) => p.real) },
          { area: 'Precios', values: rows.map((p) => p.prices) },
        ]
  const chart: Chart = {
    base: r.start,
    unit: 'Índice',
    digits: 2,
    transform: 'index',
    periods: rows.map((p) => p.period),
    lines,
    gaps: rows.filter((p) => p.real === null || (peer && p.parallel === null)).length,
  }
  return {
    first,
    last,
    chart,
    priceChange: last.prices! - 100,
    realChange: last.real! - 100,
    nominalChange: last.nominal! - 100,
    realDifference: last.capacity! - first.capacity!,
    baseDifference: last.money! - first.money!,
    target: (first.money! * last.prices!) / 100,
  }
}
export const unitAtBase = (r: Reading) =>
  r.income ? r.unit.replace('€', '€ de 2025') : r.unit + ' iniciales'
export function incomeLimit(r: Reading) {
  if (r.basis === 'world')
    return 'Cada país parte de 100 unidades de su propia moneda (u. m.). La comparación mide cambios del poder de compra interno. Las reformas monetarias pueden cambiar la unidad. Para comparar niveles de vida utiliza paridades de compra.'
  if (!r.income)
    return 'El importe se mantiene fijo. La cesta de referencia es nacional y puede diferir del gasto de cada hogar.'
  const season = r.freq === 'Q' ? ' Las pagas extraordinarias pueden introducir estacionalidad.' : ''
  const basket = ['es-price-index', 'es-price-harmonised'].includes(r.price.id)
    ? ''
    : ' El ajuste utiliza una cesta parcial de precios.'
  return (
    'El importe representa una media bruta. Puede cambiar la composición del colectivo. El ingreso neto de cada hogar depende también de impuestos y prestaciones.' +
    season +
    basket
  )
}
export function incomeMethod(r: Reading) {
  const freq = r.freq === 'Q' ? 'los tres meses del trimestre' : 'los doce meses del año'
  return r.income
    ? 'Importe real = importe nominal × 100 / índice medio de ' +
        freq +
        '. La media de precios de 2025 equivale a 100.'
    : 'Poder de compra de 100 = 100 × índice inicial / índice de cada periodo. El importe necesario para comprar la misma cesta utiliza el cociente inverso.'
}
export function buyingNote(view: EditionView, source: (m: Indicator) => string): Evidence {
  const { d, q, buying: r } = view
  const title = 'Poder de compra · ' + nameOf(d, q.area)
  if (!r || r.issue)
    return { title, subtitle: '', facts: [r?.issue || 'Sin serie'], caveats: [], references: [] }
  const a = measures(r, d, q.area)!
  const facts = [
    r.basket + ' · Precios acumulados ' + asPercent(a.priceChange),
    'Poder de compra · ' + asPercent(a.realChange),
    'Importe equivalente al cierre · ' + quantity(a.target, 2, r.unit),
  ]
  if (r.income)
    facts.push(
      'Nominal · ' +
        quantity(a.first.money, 2, r.unit) +
        ' → ' +
        quantity(a.last.money, 2, r.unit) +
        ' · ' +
        asPercent(a.nominalChange),
      'En euros constantes · ' +
        quantity(a.first.capacity, 2, unitAtBase(r)) +
        ' → ' +
        quantity(a.last.capacity, 2, unitAtBase(r)) +
        ' · ' +
        quantity(a.realDifference, 2, unitAtBase(r), false, true),
    )
  else
    facts.push(
      'Con 100 ' +
        r.unit +
        ' se adquiere el equivalente de ' +
        quantity(a.last.real, 2, unitAtBase(r)) +
        '.',
    )
  if (r.peer)
    facts.push(
      nameOf(d, r.peer) +
        ' · Precios ' +
        asPercent(a.last.reference! - 100) +
        ' · Poder de compra ' +
        asPercent(a.last.parallel! - 100),
    )
  if (a.chart.gaps) facts.push('Periodos sin datos completos · ' + a.chart.gaps)
  return {
    title,
    subtitle: incomeLabels[r.basis] + ' · ' + stamp(r.start) + ' – ' + stamp(r.end),
    facts,
    caveats: [incomeMethod(r), incomeLimit(r)],
    references: [source(r.price), ...(r.income ? [source(r.income)] : [])],
  }
}
export function buyingCSV(view: EditionView, revision: string): ExportValue[][] {
  const { q, d, buying: r } = view
  if (!r?.rows.length) return []
  const data = d.catalog
  const reference = (m: Indicator) => {
    const s = data.sources[m.source]
    return [
      s.provider,
      originalCode(m, q.area),
      m.url ?? s.url,
      s.edition,
      s.credit,
      ...(m.inputs ?? s.inputs).map((n) => n + ' ' + data.pins[n].sha256),
    ].join(' · ')
  }
  return [
    [
      'Territorio',
      'Nombre',
      'Periodo',
      'Frecuencia',
      'Base',
      'Importe',
      'Unidad',
      'Índice de precios',
      'Base del índice',
      'Nominal base 100',
      'Precios base 100',
      'Poder de compra base 100',
      'Importe ajustado',
      'Unidad ajustada',
      'Importe equivalente',
      'Referencia',
      'Índice de referencia',
      'Precios de referencia base 100',
      'Poder de compra de referencia base 100',
      'Serie de precios',
      'Serie nominal',
      'Precios · código y SHA-256',
      'Importe · código y SHA-256',
      'Método',
      'Alcance',
      'GeoMap',
    ],
    ...r.rows.map((p) => [
      q.area,
      nameOf(d, q.area),
      p.period,
      freqLabels[r.freq],
      r.start,
      p.money,
      r.unit,
      p.price,
      r.price.unit,
      p.nominal,
      p.prices,
      p.real,
      p.capacity,
      unitAtBase(r),
      p.prices === null ? null : (p.prices * r.rows[0].money!) / 100,
      r.peer,
      p.other,
      p.reference,
      p.parallel,
      r.price.id,
      r.income?.id ?? 'Importe constante',
      reference(r.price),
      r.income ? reference(r.income) : '',
      incomeMethod(r),
      incomeLimit(r),
      revision,
    ]),
  ]
}
