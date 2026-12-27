import type { Catalogue, Bounds, Registry } from '../lib/model'
import { countryName, inBounds, technologies, SINES_PLANT, SINES_PORT } from '../lib/model'
import { powerSummary } from '../lib/queries'
import type { Comparison, Filters } from '../lib/scene'

export const topicOptions = [
  { key: 'power', label: 'Potencia registrada por tecnología' },
  { key: 'gas', label: 'Importaciones de gas natural' },
  { key: 'suppliers', label: 'Proveedores de gas en dos años' },
  { key: 'monthly', label: 'Gas natural y GNL por mes' },
  { key: 'minerals', label: 'Producción de minerales' },
]
export const publications = {
  power: 'WRI · Edición 2021',
  gas: 'Eurostat · 1990–2024',
  suppliers: 'Eurostat · 1990–2024',
  monthly: 'Eurostat · 2019–2025',
  minerals: 'USGS · Edición 2026',
}
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
export function countriesOptions(data: Registry, codes: string[], except?: string) {
  return codes
    .map((key) => ({ key, label: countryName(data, key), disabled: key === except }))
    .sort((a, b) => collator.compare(a.label, b.label))
}
export function powerDataset(
  data: Catalogue,
  c: Comparison,
  f: Filters,
  bounds?: Bounds,
  focus?: string | null,
) {
  const pin = focus === SINES_PORT ? SINES_PLANT : focus
  const territory = data.plants.filter((p) => p.country === c.a || p.country === c.b)
  const base = territory.filter((p) => {
    const limit = c.area ?? (c.inView ? bounds : undefined)
    if (limit && !inBounds(p.coord, limit)) return false
    if (!c.linked) return true
    if ((f.fuels && !f.fuels.includes(p.fuel)) || p.mw < f.minimum || p.mw > f.maximum) return false
    if (f.dates === 'range' && (p.year === null || p.year < f.from || p.year > f.to)) return false
    return f.dates !== 'unknown' || p.year === null
  })
  const selected = new Set(c.marked)
  const cohort = c.list === 'selection' ? base.filter((p) => selected.has(p.id)) : base
  const summary = powerSummary(cohort, c.a, c.b)
  const visible = c.fuel ? cohort.filter((p) => p.fuel === c.fuel) : cohort
  const sorted = [...visible].sort((a, b) => {
    const byName = () => collator.compare(a.name, b.name)
    let diff: number
    switch (c.sort) {
      case 'country':
        diff = collator.compare(
          countryName(data.countries, a.country),
          countryName(data.countries, b.country),
        )
        break
      case 'fuel':
        diff = collator.compare(technologies[a.fuel], technologies[b.fuel])
        break
      case 'mw':
        diff = a.mw - b.mw
        break
      case 'year':
        diff = (a.year ?? 0) - (b.year ?? 0)
        break
      case 'default':
        diff = Number(b.id === pin) - Number(a.id === pin) || byName()
        break
      default:
        diff = byName()
    }
    return (c.desc ? -1 : 1) * diff || byName()
  })
  return { summary, sorted, base, visible, territory }
}

export function displayRange(max: number) {
  const exp = Math.pow(10, Math.floor(Math.log10(Math.max(0.01, max) / 5)))
  const step = ([1, 2, 2.5, 5, 10].find((v) => 6 * v * exp >= max) ?? 10) * exp
  return { step, max: step * 6 }
}
