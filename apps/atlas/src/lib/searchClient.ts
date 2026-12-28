import type { CatalogueText } from './catalogue'
import type { Directory } from './discovery'
import { readTable } from './data'
import { studies } from '../laboratory/studies'
import type { Catalogue, Manifest } from './model'

// Keep one index for the active edition when navigating between workspaces.
// A failed or unsupported module worker is optional. The same ranking code
// runs in the foreground on the first query in that case.
let worker: Worker | null | undefined
let current: Manifest | undefined
let extended: Directory | undefined
function unavailable() {
  worker?.terminate()
  worker = null
  current = undefined
  extended = undefined
}
export function prepareSearch(data?: Catalogue) {
  try {
    if (worker === undefined) {
      worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' })
      worker.addEventListener('error', unavailable)
    }
    if (worker && data && current !== data.manifest) {
      const { countries, byId, manifest } = data
      worker.postMessage({ data: { countries, byId, manifest } })
      current = manifest
      extended = undefined
    }
  } catch {
    unavailable()
  }
  return worker ?? null
}

export function startIndex(manifest: Manifest, text: CatalogueText) {
  try {
    const active = prepareSearch()
    if (!active) return
    active.postMessage({ text, manifest })
    current = manifest
    extended = undefined
  } catch {
    unavailable()
  }
}

const directories = new WeakMap<Manifest, Promise<Directory>>()
export function researchIndex(manifest: Manifest) {
  const prior = directories.get(manifest)
  if (prior) return prior
  const lookup = async <T>(key: string) => {
    if (!manifest.files[key]) return undefined
    return readTable<T>(manifest, key).catch(() => undefined)
  }
  const request = Promise.all([
    lookup<Directory['catalog']>('ob-catalog'),
    lookup<Directory['towns']>('ob-towns'),
    lookup<Directory['goods']>('ob-hs22'),
  ]).then(([catalog, towns, goods]) => {
    const directory = {
      catalog,
      towns,
      goods,
      studies: studies.map(({ id, title, section, question }) => ({ id, title, section, question })),
    }
    if (!catalog || !towns || (!goods && manifest.files['ob-hs22'])) directories.delete(manifest)
    return directory
  })
  directories.set(manifest, request)
  return request
}
export function attachResearch(active: Worker, manifest: Manifest, directory: Directory) {
  if (current !== manifest || worker !== active || extended === directory) return
  active.postMessage({ directory, revision: manifest.revision })
  extended = directory
}
