import type { Catalogue, Manifest, Network, Place, PlaceRow, Plant, Port, WireCatalogue } from './model'
import { labelCountries } from './areaNames'
import { SINES_PLACE, normalizeLon } from './model'

export type CatalogueText = { catalogue: string; places: string }

export function parseCatalogue(manifest: Manifest, text: CatalogueText) {
  return decodeCatalogue(manifest, JSON.parse(text.catalogue), JSON.parse(text.places))
}

export function decodeCatalogue(
  manifest: Manifest,
  raw: WireCatalogue,
  localities: PlaceRow[],
): Catalogue {
  const plants: Plant[] = raw.plants.map(([id, name, country, x, y, fuel, mw, year], index) => ({
    id,
    name,
    kind: 'plant',
    country,
    coord: [x, y],
    fuel,
    mw,
    year,
    index,
  }))
  const ports: Port[] = raw.ports.map(([id, name, country, x, y, origin, evidence, original]) => ({
    id,
    name,
    country,
    kind: 'port',
    coord: [x, y],
    origin,
    evidence,
    original,
  }))
  const places: Place[] = localities.map(([id, name, country, x, y, rank, original]) => ({
    id,
    name,
    country,
    kind: 'place',
    coord: [x, y],
    rank,
    original,
  }))
  // OpenStreetMap contributors, ODbL. Setúbal extract, PT-TM06 [-64671,-189765], 18 Dec 2026.
  places.unshift({
    id: SINES_PLACE,
    kind: 'place',
    name: 'Sines',
    original: 'Sines',
    country: 'PRT',
    coord: [-8.868969, 37.956546],
    rank: 10,
  })
  const lines: Network[] = raw.networks.map(([id, name, type, path]) => ({
    id,
    name,
    type,
    kind: 'line',
    country: '',
    coord: [normalizeLon(path[Math.floor(path.length / 2)][0]), path[Math.floor(path.length / 2)][1]],
    path,
  }))
  const assets = [...ports, ...plants, ...lines]
  const byId: Catalogue['byId'] = new Map()
  for (const entity of assets) byId.set(entity.id, entity)
  for (const place of places) byId.set(place.id, place)
  return {
    countries: labelCountries(raw.countries),
    manifest,
    links: raw.links,
    shards: raw.shards,
    byId,
    plants,
    ports,
    places,
    lines,
    assets,
  }
}
