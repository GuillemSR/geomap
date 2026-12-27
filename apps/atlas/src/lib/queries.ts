import { countryName, crossesBounds, inBounds, materials, pilotIds, technologies } from './model'
import type { Asset, Bounds, Catalogue, GasData, MineralData, Plant } from './model'
import type { Comparison, Filters } from './scene'

export const fuelOptions = Object.keys(technologies)
export function queryAssets(data: Catalogue, filters: Filters, bounds?: Bounds) {
  return selectAssets(data, filters, bounds).results
}

// Count missing start years in the same scope as the filtered list, before
// applying the date cut. A separate worldwide count is misleading for small areas.
export function selectAssets(data: Catalogue, filters: Filters, bounds?: Bounds) {
  const { layers, fuels, territory, region, minimum, maximum, from, to, dates, scope } = filters
  const limit = filters.area ?? bounds
  const allowed = new Set(layers)
  const fuelsAllowed = fuels ? new Set(fuels) : null
  const ports = allowed.has('port')
  const plants = allowed.has('plant')
  const results: Asset[] = []
  let missingYears = 0
  for (const a of data.assets) {
    if (scope === 'sines' && !pilotIds.includes(a.id)) continue
    if (a.kind === 'plant') {
      if (!plants || a.mw < minimum || a.mw > maximum || (fuelsAllowed && !fuelsAllowed.has(a.fuel)))
        continue
    } else if (a.kind === 'port' ? !ports : !allowed.has(a.type)) continue
    if (
      territory &&
      (territory === 'unknown' ? !!a.country || a.kind === 'line' : a.country !== territory)
    )
      continue
    if (region && data.countries[a.country]?.region !== region) continue
    if (limit && !(a.kind === 'line' ? crossesBounds(a.path, limit) : inBounds(a.coord, limit))) continue
    if (a.kind === 'plant') {
      if (a.year === null) missingYears++
      if (dates === 'unknown' && a.year !== null) continue
      if (dates === 'range' && (a.year === null || a.year < from || a.year > to)) continue
    }
    results.push(a)
  }
  return { results, missingYears }
}

export function labelCountry(data: Catalogue, asset: Asset) {
  return asset.kind === 'line' ? 'Esquema' : countryName(data.countries, asset.country)
}

export function powerSummary(plants: Plant[], a: string, b: string) {
  const groups = new Map<
    string,
    { key: string; label: string; values: [number, number]; counts: [number, number] }
  >()
  for (const p of plants) {
    const i = p.country === a ? 0 : p.country === b ? 1 : -1
    if (i === -1) continue
    if (!groups.has(p.fuel))
      groups.set(p.fuel, { key: p.fuel, label: technologies[p.fuel], values: [0, 0], counts: [0, 0] })
    const row = groups.get(p.fuel)!
    const side = p.country === a ? 0 : 1
    row.values[side] += p.mw
    row.counts[side]++
  }
  return [...groups.values()].sort((x, y) => y.values[0] + y.values[1] - x.values[0] - x.values[1])
}

export function share(part: number | undefined, total: number | undefined) {
  return total !== undefined && total > 0 && part !== undefined ? (100 * part) / total : null
}

// Herfindahl–Hirschman on the unit scale. Do not treat categories
// such as "unspecified" or a regional remainder as individual suppliers.
export function concentration(partners: { key: string; value: number }[], total?: number) {
  if (!total || total < 0 || !partners.length) return null
  let sum = 0,
    squared = 0
  const keys = new Set<string>()
  for (const p of partners) {
    if (!/^[A-Z]{3}$/.test(p.key) || p.key === 'NSP' || p.value < 0 || keys.has(p.key)) return null
    keys.add(p.key)
    sum += p.value
    squared += (p.value / total) ** 2
  }
  return sum === total ? squared : null
}

export const isUnion = (reporter: string) => reporter === 'EU27' || reporter === 'EUH'

export function gasAccount(gas: GasData, reporter: string, year: number, external: boolean) {
  const row = gas.series[reporter]?.[year]
  const historic = reporter === 'EUH'
  const members = historic ? (gas.membership?.[year] ?? []) : gas.members
  const previous = historic ? gas.membership?.[year - 1] : undefined
  const joined = previous ? members.filter((m) => !previous.includes(m)) : []
  const left = previous?.filter((m) => !members.includes(m)) ?? []
  const membershipChange = joined.length > 0 || left.length > 0
  const useExternal = isUnion(reporter) && external
  const internal = useExternal && row ? members.reduce((v, k) => v + (row[k] ?? 0), 0) : 0
  const total = row?.TOTAL === undefined ? undefined : row.TOTAL - internal
  const partners = Object.entries(row ?? {})
    .filter(([key, value]) => value > 0 && key !== 'TOTAL' && (!useExternal || !members.includes(key)))
    .map(([key, value]) => ({ key, value, ratio: share(value, total) }))
    .sort((a, b) => b.value - a.value)
  const observations = (key: string) => {
    if (!row || !Object.hasOwn(row, key) || key === 'TOTAL' || (useExternal && members.includes(key)))
      return
    const value = row[key]
    return { key, value, ratio: share(value, total) }
  }
  // The first edition publishes positive rows only. Its archived Eurostat
  // report documented the Belgian break, before the flag table was added.
  const sourceBreak = gas.breaks
    ? (historic ? members : [reporter]).some((k) => !!gas.breaks?.[k]?.[year]?.length)
    : reporter === 'BEL' && year === 2017
  const breakInSeries = sourceBreak || membershipChange
  const gap = total === undefined ? undefined : partners.reduce((s, p) => s + p.value, 0) - total
  const published = gas.series.EU27?.[year]?.TOTAL
  const fixedDifference =
    historic && year >= 2020 && published !== undefined && row?.TOTAL !== undefined
      ? row.TOTAL - published
      : undefined
  return {
    total,
    partners,
    internal,
    original: row?.TOTAL,
    useExternal,
    breakInSeries,
    sourceBreak,
    gap,
    fixedDifference,
    members,
    historic,
    membershipChange,
    joined,
    left,
    observations,
    hhi: concentration(partners, total),
  }
}

export function gasHistory(gas: GasData, reporter: string, partner: string, external: boolean) {
  return Object.keys(gas.series[reporter] ?? {})
    .map(Number)
    .sort((a, b) => a - b)
    .map((year) => {
      const report = gasAccount(gas, reporter, year, external)
      const observation = report.observations(partner)
      return {
        year,
        hhi: report.hhi,
        supplierCount: report.partners.length,
        breakInSeries: report.breakInSeries,
        total: report.total,
        original: report.original,
        internal: report.internal,
        membershipChange: report.membershipChange,
        members: isUnion(reporter) ? report.members : [],
        excluded: report.useExternal && report.members.includes(partner),
        gap: report.gap,
        value: observation?.value,
        ratio: observation?.ratio ?? null,
      }
    })
}

export function mineralAccount(data: MineralData, c: Comparison) {
  const product = data[c.mineral]
  const refining = c.mineral === 'copper' && c.process === 'refinery'
  const start = refining ? 2 : 0
  const index = start + (c.mineralYear - 2024)
  const world = product.WORLD[index]!
  const rows = Object.entries(product)
    .filter(([code]) => code !== 'WORLD')
    .map(([key, v]) => ({
      key,
      prev: v[start]!,
      next: v[start + 1]!,
      value: v[index]!,
      ratio: share(v[index]!, world),
    }))
    .sort((x, y) => y.value - x.value)
  const unit = c.mineral === 'copper' ? 'miles de t' : c.mineral === 'rare-earths' ? 't REO' : 't'
  return { rows, world, unit, refining, title: materials[c.mineral] }
}

// Compare each member's own denominator. The UK is included as a contributor
// to the historical grouping only, as its national series stops in 2019.
export function nationalReports(gas: GasData, reporter: string, partner: string, year: number) {
  const historic = reporter === 'EUH'
  const members = historic ? (gas.membership?.[year] ?? []) : gas.members
  return members
    .map((key) => {
      const report = (key === 'GBR' ? gas.uk : gas.series[key])?.[year]
      const value = report?.[partner]
      const total = report?.TOTAL
      const ratio = share(value, total)
      return {
        key,
        value,
        total,
        ratio,
        canOpen: !!gas.series[key],
        breakInSeries: !!gas.breaks?.[key]?.[year]?.length,
      }
    })
    .sort(
      (a, b) =>
        (b.ratio ?? -1) - (a.ratio ?? -1) ||
        (b.value ?? -1) - (a.value ?? -1) ||
        a.key.localeCompare(b.key),
    )
}
