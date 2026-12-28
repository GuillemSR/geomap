import { z } from 'zod'
import { subjects } from './model'

const area = z.string().regex(/^(?:[A-Z]{3}|[APC]\d{2}|M\d{5}|EU27)$/)
const indicator = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/)
const period = z.string().regex(/^(?:19\d{2}|20\d{2})(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/)
export const boardSchema = z.object({
  preset: z
    .enum([
      'general',
      'profile',
      'world',
      'households',
      'state',
      'industry',
      'energy',
      'climate',
      'custom',
    ])
    .default('general'),
  series: z
    .array(indicator)
    .max(12)
    .refine((ids) => new Set(ids).size === ids.length)
    .default([]),
  peer: z.union([area, z.literal('')]).default(''),
  cut: z
    .union([z.literal('last'), z.string().regex(/^(?:199\d|20\d\d)-(?:0[1-9]|1[0-2])$/)])
    .default('last'),
  policy: z.enum(['latest', 'common']).default('common'),
})
export type BoardQuery = z.infer<typeof boardSchema>
export const startBoard = boardSchema.parse({})
const pricePeriod = z.union([z.literal('auto'), period])
export const incomeSchema = z.object({
  basis: z
    .enum([
      'auto',
      'money',
      'es-earnings',
      'es-ordinary',
      'es-earnings-hour',
      'es-pension-year',
      'es-retirement-year',
      'es-disability-year',
      'es-widow-year',
      'world',
    ])
    .default('auto'),
  deflator: z
    .enum([
      'es-price-index',
      'es-price-core',
      'es-price-energy',
      'es-price-fresh',
      'es-price-processed',
      'es-price-rent',
      'es-price-goods',
      'es-price-services',
      'es-price-harmonised',
    ])
    .default('es-price-index'),
  start: pricePeriod.default('auto'),
  end: pricePeriod.default('auto'),
  peer: z.union([z.literal(''), z.string().regex(/^[A-Z]{3}$/)]).default(''),
})
export type IncomeQuery = z.infer<typeof incomeSchema>
export const startIncome = incomeSchema.parse({})
export const observatorySchema = z.object({
  board: boardSchema.default(startBoard),
  income: incomeSchema.default(startIncome),
  area: area.default('ESP'),
  section: z
    .enum(['overview', 'series', 'territory', 'age', 'catalog', 'cross', 'monitor', 'purchasing'])
    .default('overview'),
  id: indicator.default('es-growth'),
  against: z.union([z.literal(''), indicator]).default(''),
  sample: z.enum(['time', 'places']).default('time'),
  crossAt: z.union([period, z.enum(['last', 'widest'])]).default('last'),
  peers: z.array(area).max(4).default([]),
  at: z.union([period, z.enum(['last', 'common'])]).default('last'),
  span: z.enum(['5', '10', '20', 'all']).default('10'),
  transform: z.enum(['level', 'change', 'index']).default('level'),
  eu: z.boolean().default(false),
  district: z.enum(['country', 'region', 'province', 'county']).default('country'),
  surface: z.enum(['value', 'change']).default('value'),
  order: z.enum(['high', 'low', 'name']).default('high'),
  ageSource: z.enum(['world', 'spain']).default('spain'),
  ageYear: z
    .string()
    .regex(/^(?:last|19\d\d|20\d\d)$/)
    .default('last'),
  ageUnit: z.enum(['count', 'share']).default('share'),
  topic: z.enum(['all', ...subjects]).default('all'),
  filter: z.string().max(80).default(''),
  frequency: z.enum(['all', 'A', 'Q', 'M']).default('all'),
  review: z.enum(['all', 'current', 'lag', 'flag']).default('all'),
  global: z.boolean().default(false),
})
export type Watch = z.infer<typeof observatorySchema>
export const startWatch: Watch = observatorySchema.parse({})
export type Update = (patch: Partial<Watch>) => void
export const identity = {
  at: 'last',
  transform: 'level',
  surface: 'value',
  peers: [],
} satisfies Partial<Watch>
export function seriesView(id: string): Partial<Watch> {
  return {
    section: 'series',
    id,
    at: 'last',
    transform: 'level',
    surface: 'value',
    against: '',
    crossAt: 'last',
    sample: 'time',
  }
}
