import type { CatalogueText } from './catalogue'
import type { Catalogue, Manifest } from './model'

// Keep one index for the active edition when navigating between workspaces.
// A failed or unsupported module worker is optional. The same ranking code
// runs in the foreground on the first query in that case.
let worker: Worker | null | undefined
let current: Manifest | undefined
function unavailable() {
  worker?.terminate()
  worker = null
  current = undefined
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
  } catch {
    unavailable()
  }
}
