import { z } from 'zod'
const place = z.string().regex(/^(?:[A-Z]{3}|EU27|S19)$/)
export const goodsSchema = z.object({
  market: place.default('ESP'),
  side: z.enum(['imports', 'exports']).default('imports'),
  year: z.number().int().min(2022).max(2024).default(2024),
  product: z
    .string()
    .regex(/^(?:\d{6})?$/)
    .default(''),
  chapter: z
    .string()
    .regex(/^(?:\d{2})?$/)
    .default(''),
  filter: z.string().max(80).default(''),
  leader: z.union([place, z.literal('')]).default(''),
  lens: z.enum(['all', 'majority', 'single', 'diverse', 'unknown', 'missing']).default('all'),
  sort: z
    .enum(['amount', 'exposed', 'weight', 'partners', 'share', 'hhi', 'change', 'code'])
    .default('amount'),
  ascending: z.boolean().default(false),
  page: z.number().int().min(0).max(600).default(0),
})
export type GoodsQuery = z.infer<typeof goodsSchema>
export const startGoods = goodsSchema.parse({})
export const scopeNames = {
  all: 'Todos con dato',
  majority: 'Socio ≥ 50 %',
  single: 'Un único socio',
  diverse: '10 socios o más',
  unknown: 'HHI no calculable',
  missing: 'Sin operación publicada',
} as const
export const columns = {
  amount: 'Importe',
  exposed: 'Importe del líder',
  weight: 'Peso en el mercado',
  partners: 'Número de socios',
  share: 'Cuota del líder',
  hhi: 'Concentración HHI',
  change: 'Variación anual',
  code: 'Código HS22',
} as const
export const directions = { imports: 'Importaciones', exports: 'Exportaciones' } as const
export type UpdateGoods = (patch: Partial<GoodsQuery>) => void
