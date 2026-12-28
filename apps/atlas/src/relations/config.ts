import { corridorOptions, exitPoints } from '../corridors/config'
import { z } from 'zod'
import productNames from '../../../../fixtures/products.json'

export const firstRelationsEdition = '29df327ac94b'
export const assemblyEdition = 'b4e9aa53c0fe'
export const entryEdition = '3af5cc1b85d1'
export const meterNames: Record<string, string> = {
  'ITP-00048': 'Almería',
  'ITP-00082': 'Tarifa',
  'LNG-00026': 'Sines',
  'LNG-00018': 'Huelva',
  'LNG-00022': 'Cartagena',
  'LNG-00023': 'Sagunto',
  'LNG-00012': 'Barcelona',
  'LNG-00013': 'Bilbao',
}
export const eu27 =
  'AUT BEL BGR CYP CZE DEU DNK ESP EST FIN FRA GRC HRV HUN IRL ITA LTU LUX LVA MLT NLD POL PRT ROU SVK SVN SWE'.split(
    ' ',
  )
export const member = (code: string) => eu27.includes(code)
export const titles = {
  trade: 'Comercio',
  energy: 'Flujos físicos',
  ownership: 'Propiedad',
  exposure: 'Dependencia',
  corridor: 'Corredores de gas',
} as const
export const names: Record<string, string> = {
  ALL: 'Todas las mercancías',
  GAS: 'Gas natural',
  ...Object.fromEntries(Object.entries(productNames).map(([k, v]) => [k, v[0]])),
  H2709: 'Petróleo crudo · HS92',
  H271111: 'GNL · HS92',
}
export const sectors = {
  gas: 'Gasoductos',
  oil: 'Oleoductos',
  lng: 'Terminales de GNL',
  plant: 'Centrales eléctricas',
}
export const kindName = {
  gas: 'Gasoducto',
  oil: 'Oleoducto',
  lng: 'Unidad de GNL',
  plant: 'Central eléctrica',
}
export const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate()
const place = z.string().regex(/^(?:[A-Z]{3}|EU27|S19)$/)
const optionalPlace = z.union([place, z.literal('')])
const percent = z.number().int().min(0).max(100)
const month = z.number().int().min(0).max(12)
const position = z.number().int().min(-1).max(9999)
export const relationsSchema = z
  .object({
    ...corridorOptions,
    tab: z.enum(['trade', 'energy', 'ownership', 'exposure', 'corridor']).default('trade'),
    product: z
      .string()
      .refine((k) => Object.hasOwn(names, k) || /^(?!000000|999999|710820|711890)\d{6}$/.test(k))
      .default('GAS'),
    side: z.enum(['imports', 'exports']).default('imports'),
    market: place.default('ESP'),
    peer: place.default('DZA'),
    year: z.number().int().min(1995).max(2024).default(2023),
    network: z.boolean().default(true),
    matrix: z.boolean().default(false),
    indirect: z.boolean().default(false),
    via: optionalPlace.default(''),
    sectorGroup: z
      .string()
      .refine((v) => !v || Object.values(productNames).some(([, name]) => name === v))
      .default(''),
    sortMatrix: z.enum(['value', 'share', 'other', 'change']).default('share'),
    additional: z.array(place).max(19).default([]),
    abstentions: z.boolean().default(true),
    logTrade: z.boolean().default(false),
    diplomaticView: z.enum(['chart', 'rows']).default('chart'),
    cut: percent.default(50),
    recovery: percent.default(20),
    energy: z.enum(['grid', 'lng', 'entries']).default('grid'),
    meter: z
      .string()
      .refine((id) => Object.hasOwn(meterNames, id))
      .default('ITP-00048'),
    meterYear: z.number().int().min(2016).max(2023).default(2022),
    meterMonth: month.default(0),
    border: z
      .string()
      .regex(/^[A-Z]{4}$/)
      .default('ESPT'),
    gridYear: z.number().int().min(2022).max(2025).default(2023),
    gridMonth: month.default(0),
    gridDay: z.number().int().min(0).max(31).default(0),
    origin: optionalPlace.default('DZA'),
    destination: optionalPlace.default('ESP'),
    sailing: position.default(-1),
    landing: position.default(-1),
    voyageYear: z.number().int().min(2020).max(2024).default(2023),
    voyageMonth: month.default(0),
    confidence: z.number().int().min(1).max(5).default(1),
    voyage: z
      .string()
      .regex(/^(?:[0-9_]+export(?:_[0-9]+)?)?$/)
      .max(60)
      .default(''),
    sector: z.enum(['gas', 'oil', 'lng', 'plant']).default('gas'),
    asset: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,60}$/)
      .default('P2055'),
    trail: z
      .array(z.string().regex(/^(?:[ED]\d+|L\d+-\d+)$/))
      .max(12)
      .default([]),
    camera: z
      .object({
        lon: z.number().min(-540).max(540),
        lat: z.number().min(-85.1).max(85.1),
        zoom: z.number().min(0).max(17),
      })
      .nullable()
      .default(null),
  })
  .refine((r) => r.flowYear !== 2026 || r.flowMonth <= 10, 'Fecha posterior al cierre de los flujos.')
  .refine(
    (r) => r.direction === 'entry' || (exitPoints.includes(r.point) && !r.simulation),
    'Dirección no disponible.',
  )
  .refine((r) => !r.restricted.includes(r.point), 'El punto afectado no es una alternativa.')
  .refine(
    (r) => r.meterYear !== 2023 || r.meterMonth <= 3,
    'Mes posterior al cierre del archivo de ENTSOG.',
  )
  .refine((r) => r.product.startsWith('H') || r.year >= 2022, 'Año fuera de la serie.')
  .refine(
    (r) => r.gridDay === 0 || (r.gridMonth !== 0 && r.gridDay <= daysInMonth(r.gridYear, r.gridMonth)),
    'Fecha de flujo inválida.',
  )
  .refine((r) => {
    const codes = [r.market, r.peer, ...r.additional]
    return new Set(codes).size === codes.length && !(codes.includes('EU27') && codes.some(member))
  }, 'No se pueden repetir socios ni sumar la UE y sus miembros.')
export const startRelations = relationsSchema.parse({})
export type Relations = z.infer<typeof relationsSchema>
export type Tab = Relations['tab']
export type Sector = Relations['sector']
export const energyPeriods = [
  'Año completo',
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]
export const periodLabel = (year: number, month: number, day = 0) =>
  month
    ? day
      ? `${day} de ${energyPeriods[month].toLowerCase()} de ${year}`
      : `${energyPeriods[month]} de ${year}`
    : String(year)
