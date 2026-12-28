import corrections from '../../../../data-pipeline/observatory/area-names.json'
import type { Registry } from './model'

// Preserve the published keys and the original tables, including historical editions.
// The inherited catalogue uses the same Spanish short name for both sides of the island.
const corrected = Object.entries(corrections)
export function labelCountries(source: Registry): Registry {
  const result = { ...source }
  for (const [id, label] of corrected) if (source[id]) result[id] = { ...source[id], name: label.name }
  return result
}
export function labelAreas(areas: Record<string, string>) {
  const result = { ...areas }
  for (const [id, label] of corrected) if (areas[id]) result[id] = label.name
  return result
}
export const aliasFor = (id: string) =>
  Object.hasOwn(corrections, id) ? corrections[id as keyof typeof corrections].alias : ''
