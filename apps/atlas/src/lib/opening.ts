import type { Manifest } from './model'

// A tiny ES module starts the relevant reads before the application
// finishes downloading. The HTML renderer uses its own embedded directory.
// Keep old or resumed editions on the normal validated selection path.
export const sessionKey = 'geomap.session.v1'
export const root = '/editions'
export const published = /^[0-9a-f]{12}$/
const first = new Map<string, Promise<Response>>()
export const rendererKey = 'geomap.map.engine'
export function prefersCanvas() {
  try {
    return localStorage.getItem(rendererKey) === 'canvas'
  } catch {
    return false
  }
}

// The production build supplies a local renderer hint. Skip the megabyte
// WebGL preload when this browser already asked for the 2D map.
function preloadRenderer() {
  const hint = document.querySelector<HTMLScriptElement>('script[data-webgl]')?.dataset.webgl
  if (!hint || !/^\/assets\/maplibre-[\w-]+\.js$/.test(hint) || prefersCanvas()) return
  const link = document.createElement('link')
  link.rel = 'modulepreload'
  link.href = hint
  link.crossOrigin = ''
  document.head.append(link)
}

function request(url: string) {
  return fetch(url, { signal: AbortSignal.timeout(18000) })
}
export function network(url: string) {
  const pending = first.get(url)
  if (!pending) return request(url)
  first.delete(url)
  return pending
}
function start(url: string) {
  const task = request(url)
  // Rejections will be handled when the UI takes this response. Let the usual
  // retry path own failed requests even if they fail before React starts.
  void task.catch(() => undefined)
  first.set(url, task)
  return task
}
async function prime() {
  if (typeof document === 'undefined' || document.getElementById('geomap-data')) return
  const params = new URLSearchParams(location.search)
  const resume = !params.has('v') && !params.has('vista') && localStorage.getItem(sessionKey)
  const view = (resume ? new URL(resume, location.href).searchParams : params).get('vista')
  const mode = view && view.length <= 10000 ? JSON.parse(view)?.mode : null
  const statistics = mode === 'observatory' || mode === 'laboratory'
  if (!statistics) preloadRenderer()
  if (params.has('v') || (!params.has('vista') && localStorage.getItem(sessionKey))) return
  const url = root + '/current.json'
  const response = await start(url)
  if (!response.ok || !first.has(url)) return
  const header: Manifest = await response.clone().json()
  if (!first.has(url) || header.schema !== 1 || !published.test(header.revision)) return
  const keys = statistics && header.files['ob-directory'] ? ['ob-directory'] : ['catalogue', 'places']
  for (const key of keys) {
    if (Object.hasOwn(header.files, key)) start(`${root}/${header.revision}/${key}.bin`)
  }
}
void prime().catch(() => undefined)
