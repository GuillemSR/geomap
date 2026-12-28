import { goodsSchema, startGoods } from '../goods/config'
import { z } from 'zod'
import { studies, studyById } from './studies'
import { experiments } from './simulation'
const country = z.string().regex(/^[A-Z]{3}$/)
const interval = z.union([z.literal('best'), z.literal('last'), z.string().regex(/^(?:19|20)\d{2}$/)])
const defaults = experiments.supply
export const labSchema = z.object({
  area: country.default('ESP'),
  peer: z.union([country, z.literal('')]).default('PRT'),
  study: z
    .string()
    .refine((id) => studies.some((s) => s.id === id))
    .default('supply'),
  focus: z
    .string()
    .regex(/^(?:[a-z][a-z0-9-]{1,39})?$/)
    .default(''),
  period: interval.default('best'),
  group: z.enum(['world', 'eu']).default('world'),
  panel: z.enum(['research', 'test', 'power', 'goods']).default('research'),
  goods: goodsSchema.default(startGoods),
  change: z.number().int().min(0).max(1000).default(defaults.change.default),
  offset: z.number().int().min(0).max(100).default(defaults.offset.default),
})
export type LabQuery = z.infer<typeof labSchema>
export const startLab: LabQuery = labSchema.parse({})
export type WriteLab = (patch: Partial<LabQuery>) => void
export function openStudy(id: string): Partial<LabQuery> {
  const study = studyById(id)
  const experiment = study.shock ? experiments[study.shock] : defaults
  return {
    study: study.id,
    focus: '',
    period: 'best',
    panel: 'research',
    change: experiment.change.default,
    offset: experiment.offset.default,
  }
}
