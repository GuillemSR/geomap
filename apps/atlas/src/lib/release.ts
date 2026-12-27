import { version } from '../../../../package.json'
import assets from '../../../../data-pipeline/assets.lock.json'

// Identify the reader and methods that produced an export. Each query
// keeps its original data revision independently, including older editions.
export const release = {
  application: 'GeoMap',
  version,
  method: '2026.12.2',
  cartography: Object.fromEntries(
    Object.entries(assets).filter(([key]) => key.startsWith('cartography/')),
  ),
}
export const releaseText =
  'GeoMap ' +
  version +
  ' · Método ' +
  release.method +
  ' · Catálogo cartográfico ' +
  assets['cartography/sources.json'].slice(0, 12)
