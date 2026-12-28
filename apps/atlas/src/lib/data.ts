import { portable, bytes } from './embedded'
import { gunzipSync, strFromU8 } from 'fflate'
import type { Catalogue, Manifest, PlaceRow, Registry, WireCatalogue } from './model'
import { decodeCatalogue, type CatalogueText } from './catalogue'
import { useEffect, useState } from 'react'

import { labelCountries } from './areaNames'
import { network, published, root } from './opening'

// A long session can open hundreds of tables. Keep in-flight work shared
// and cap settled entries by both count and decoded JSON size. Mounted views
// still own their data, so eviction never invalidates an active chart.
export class TableCache {
  private entries = new Map<string, { task: Promise<unknown>; size?: number; value?: unknown }>()
  private total = 0
  private settled = 0

  constructor(
    private readonly maxEntries = 24,
    private readonly maxBytes = 20 * 1024 * 1024,
  ) {}

  // Do not touch the eviction order while rendering React components.
  peek<T>(key: string) {
    return this.entries.get(key)?.value as T | undefined
  }

  request<T>(key: string, load: () => Promise<{ value: T; size: number }>): Promise<T> {
    const cached = this.entries.get(key)
    if (cached) {
      this.entries.delete(key)
      this.entries.set(key, cached)
      return cached.task as Promise<T>
    }
    const task = Promise.resolve()
      .then(load)
      .then(({ value, size }) => {
        if (size > this.maxBytes || !this.maxEntries) {
          this.entries.delete(key)
          return value
        }
        const record = this.entries.get(key)!
        this.settled++
        record.size = size
        record.value = value
        this.total += size
        for (const [k, v] of this.entries) {
          if (this.settled <= this.maxEntries && this.total <= this.maxBytes) break
          if (v.size == null) continue
          this.total -= v.size
          this.settled--
          this.entries.delete(k)
        }
        return value
      })
      .catch((error: unknown) => {
        this.entries.delete(key)
        throw error
      })
    this.entries.set(key, { task })
    return task
  }
}
const cache = new TableCache()

async function response(url: string) {
  if (portable) return new Response(bytes(url))
  const res = await network(url)
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}.`)
  return res
}

export function readTable<T>(
  manifest: Manifest,
  key: string,
  onDecode?: (text: string) => void,
): Promise<T> {
  const { revision, files } = manifest
  if (
    published.test(revision) &&
    /^trade-\d{6}$/.test(key) &&
    !Object.hasOwn(files, key) &&
    files['ob-hs22']
  ) {
    return cache.request<T>(revision + '|' + key, async () => {
      const { loadTrade } = await import('../goods/packets')
      const table = await loadTrade(manifest, key.slice(6))
      return { value: table.value as T, size: table.size }
    })
  }
  if (!published.test(revision) || !Object.hasOwn(files, key))
    return Promise.reject(new Error('Tabla desconocida.'))
  const url = `${root}/${revision}/${key}.bin`
  return cache.request<T>(files[key], async () => {
    const buf = await (await response(url)).arrayBuffer()
    const data = new Uint8Array(buf)
    if (data[0] !== 31 || data[1] !== 139)
      throw new Error('El archivo recibido no es una tabla comprimida.')
    if (globalThis.crypto?.subtle) {
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buf))
      if (Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') !== files[key])
        throw new Error('La huella del archivo ha cambiado. Recarga la edición.')
    }
    const decoded =
      typeof DecompressionStream !== 'undefined' && data.length >= 100_000
        ? new Uint8Array(
            await new Response(
              new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')),
            ).arrayBuffer(),
          )
        : gunzipSync(data)
    if (/^ob-hs-[mp]-/.test(key)) return { value: decoded as T, size: decoded.byteLength }
    const text = strFromU8(decoded)
    onDecode?.(text)
    const value = JSON.parse(text) as T
    return { value, size: decoded.byteLength }
  })
}

export async function loadManifest(revision?: string): Promise<Manifest> {
  if (revision && !published.test(revision)) throw new Error('El identificador de edición es incorrecto.')
  const path = revision ? `${revision}/manifest.json` : 'current.json'
  const manifest: Manifest = await (await response(`${root}/${path}`)).json()
  if (
    manifest.schema !== 1 ||
    !published.test(manifest.revision) ||
    !manifest.files ||
    typeof manifest.files !== 'object' ||
    Array.isArray(manifest.files) ||
    (revision && manifest.revision !== revision)
  )
    throw new Error('Esta edición requiere otra versión de GeoMap.')
  return manifest
}

export async function loadCatalogue(
  revision?: string,
  include: readonly string[] = [],
  onCatalogue?: (manifest: Manifest, text: CatalogueText) => void,
  statistics = false,
): Promise<Catalogue> {
  const manifest = await loadManifest(revision)
  const opening =
    statistics && Object.hasOwn(manifest.files, 'ob-directory')
      ? loadDirectory(manifest)
      : loadAssets(manifest, onCatalogue)
  // Only for the active screen. A failed auxiliary read must not block
  // catalogue recovery. The table hook owns error reporting and retry.
  for (const key of include)
    if (Object.hasOwn(manifest.files, key)) void readTable(manifest, key).catch(() => undefined)
  return opening
}

async function loadDirectory(manifest: Manifest): Promise<Catalogue> {
  const countries = await readTable<Registry>(manifest, 'ob-directory')
  return {
    directoryOnly: true,
    manifest,
    countries: labelCountries(countries),
    byId: new Map(),
    assets: [],
    plants: [],
    places: [],
    lines: [],
    ports: [],
    shards: 0,
    links: {},
  }
}

export async function loadAssets(
  manifest: Manifest,
  onCatalogue?: (manifest: Manifest, text: CatalogueText) => void,
) {
  // Let the worker index the verified text while the main thread parses
  // the tables. On a cache hit or if places fail, the atlas sends its
  // decoded catalogue to the worker when the search box mounts instead.
  const text: Partial<CatalogueText> = {}
  function capture(key: keyof CatalogueText) {
    if (!onCatalogue) return
    return (value: string) => {
      text[key] = value
      const { catalogue, places } = text
      if (catalogue && places) onCatalogue(manifest, { catalogue, places })
    }
  }
  const [raw, localities] = await Promise.all([
    readTable<WireCatalogue>(manifest, 'catalogue', capture('catalogue')),
    readTable<PlaceRow[]>(manifest, 'places', capture('places')).catch(() => []),
  ])
  return decodeCatalogue(manifest, raw, localities)
}

export function useTable<T>(manifest: Manifest, key: string, enabled = true) {
  const [count, retry] = useState(0)
  const [state, set] = useState<
    | {
        revision: string
        key: string
        count: number
        data?: T
        error?: string
      }
    | undefined
  >(() => {
    if (!enabled || !published.test(manifest.revision) || !Object.hasOwn(manifest.files, key)) return
    const data = cache.peek<T>(manifest.files[key])
    return data === undefined ? undefined : { revision: manifest.revision, key, count, data }
  })
  useEffect(() => {
    if (!enabled) return
    let live = true
    readTable<T>(manifest, key).then(
      (data) => {
        if (live)
          set((previous) =>
            previous?.revision === manifest.revision &&
            previous.key === key &&
            previous.count === count &&
            previous.data === data &&
            !previous.error
              ? previous
              : { revision: manifest.revision, key, count, data },
          )
      },
      (error) => {
        if (live) set({ revision: manifest.revision, key, count, error: String(error.message) })
      },
    )
    return () => {
      live = false
    }
  }, [manifest, key, count, enabled])
  const ready =
    enabled && state?.revision === manifest.revision && state.key === key && state.count === count
  return {
    data: ready ? state.data : undefined,
    error: ready ? state.error : undefined,
    retry: () => retry(count + 1),
  }
}
