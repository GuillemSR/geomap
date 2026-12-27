import type { Plant, Registry } from '../lib/model'
import { assetLabel, countryName, matchesTerm, normalize, technologies } from '../lib/model'
import type { Sector } from './config'
import type { Capital } from './capital'
import { labelOf, nameOf } from './capital'

export type AssetOption = {
  id: string
  name: string
  area: string[]
  status: string | null
  holder: string | null | undefined
  // A lower-case, accent-insensitive projection. Keep the published spelling
  // in the result and in all of the citations.
  tokens: string
}

export function assetOptions(
  data: Capital,
  sector: Sector,
  plants: Plant[],
  countries: Registry,
): AssetOption[] {
  const labels: Record<string, string> = {}
  for (const id of Object.keys(countries)) labels[id] = normalize(id + ' ' + countryName(countries, id))
  const area = (k: string) => labels[k] ?? normalize(k)
  if (sector === 'plant') {
    const fuels = Object.fromEntries(Object.entries(technologies).map(([k, v]) => [k, normalize(v)]))
    return plants.map((plant) => {
      const { id, name, country, fuel } = plant
      const translated = assetLabel(plant)
      const alias = translated === name ? '' : translated + ' '
      const holder = data.labels[id]
      return {
        id,
        name,
        holder,
        status: fuel,
        area: [country],
        tokens:
          normalize(alias + name + ' ' + id + ' ' + (holder ?? '')) +
          ' ' +
          area(country) +
          ' ' +
          (fuels[fuel] ?? fuel),
      }
    })
  }
  const out: AssetOption[] = []
  for (const [id, v] of Object.entries(data.assets)) {
    if (v.kind !== sector) continue
    const edges = data.graph[id] ?? []
    const parties = edges.map((e) => nameOf(data, e))
    const name = labelOf(v)
    const tokens = normalize(
      [name, id, v.project, v.operator, v.owner, ...parties, ...edges.map((e) => e[1])].join(' '),
    )
    out.push({
      id,
      name,
      area: v.countries,
      status: v.status,
      holder: parties.length ? parties.join(', ') : v.owner,
      tokens: tokens + ' ' + v.countries.map(area).join(' '),
    })
  }
  return out
}

export function findAssets(
  list: AssetOption[],
  query: string,
  country = '',
  status = '',
  withOwners = false,
) {
  const key = normalize(query)
  const words = key.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (!key && !country && !status && !withOwners) return list
  if (key && !words.length) return []
  const exact: AssetOption[] = []
  const main: AssetOption[] = []
  const related: AssetOption[] = []
  for (const row of list) {
    if (country && !row.area.includes(country)) continue
    if (status && status !== row.status) continue
    if (withOwners && !row.holder) continue
    if (!words.length) {
      related.push(row)
      continue
    }
    if (!words.every((w) => matchesTerm(row.tokens, w))) continue
    const title = normalize(row.name)
    if (row.id.toLowerCase() === key || title === key) exact.push(row)
    else if (words.every((w) => matchesTerm(title, w))) main.push(row)
    else related.push(row)
  }
  return [...exact, ...main, ...related]
}
