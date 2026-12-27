// Run against the same static build as the acceptance tests. No production telemetry.
import { chromium } from '@playwright/test'
import type { Page } from '@playwright/test'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import type { Manifest, WireCatalogue } from './src/lib/model'
import { resolve } from 'node:path'
import { cpus, availableParallelism, platform } from 'node:os'

const root = import.meta.dirname
const stress = process.argv.includes('--stress')
const n = stress ? 1 : Number(process.env.ATLAS_OPENINGS ?? 30)
const interactions = Number(process.env.ATLAS_QUERIES ?? 100)
const software = process.env.ATLAS_SOFTWARE_GL === '1'
// Offscreen WebGL runs with the same Chromium configuration as the functional suite.
// For comparison, --force-angle also forces SwiftShader for Chromium compositing.
const forceAngle = process.argv.includes('--force-angle')
const replica = stress && process.argv.includes('--replica')
const output = resolve(
  root,
  '../../test-results',
  replica ? 'mediciones/replica.json' : stress ? 'stress.json' : 'desktop.json',
)
if (!Number.isInteger(n) || !Number.isInteger(interactions) || Math.min(n, interactions) < 1)
  throw Error('Indica un número entero de repeticiones.')
if (!existsSync(resolve(root, 'dist/index.html'))) throw Error('Ejecuta npm run build antes de medir.')
const viewport = { width: 1440, height: 900 }
const network = { offline: false, latency: 60, downloadThroughput: 2_500_000, uploadThroughput: 625_000 }
const config = {
  viewport,
  network,
  software,
  forceAngle,
  openings: n,
  interactions,
  syntheticPlantCount: stress ? 100000 : 0,
}
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

function distribution(input: number[]) {
  const values = [...input].sort((a, b) => a - b)
  const p = (quantile: number) => Number(values[Math.ceil(values.length * quantile) - 1].toFixed(1))
  return { count: input.length, median: p(0.5), p75: p(0.75), p95: p(0.95), max: p(1) }
}

// The stress catalogue only exists in a test browser context. Repeated locations
// exercise dense groups. Never write these synthetic points into an edition.
async function installStressSample(page: Page) {
  const base = resolve(root, 'dist/editions')
  const manifest: Manifest = JSON.parse(await readFile(resolve(base, 'current.json'), 'utf8'))
  const raw: WireCatalogue = JSON.parse(
    gunzipSync(await readFile(resolve(base, manifest.revision, 'catalogue.bin'))).toString(),
  )
  const n = raw.plants.length
  if (!n || n > 100000) throw Error('Se necesita un catálogo base de hasta 100.000 centrales.')
  for (let i = n; i < 100000; i++) {
    const [, name, country, lon, lat, tech, mw, year] = raw.plants[i % n]
    raw.plants.push(['TEST_' + i, 'Ensayo ' + i + ' ' + name, country, lon, lat, tech, mw, year])
  }
  const bytes = gzipSync(JSON.stringify(raw))
  manifest.files.catalogue = createHash('sha256').update(bytes).digest('hex')
  await page.route('**/editions/current.json', (route) => route.fulfill({ json: manifest }))
  await page.route('**/catalogue.bin', (route) =>
    route.fulfill({ body: bytes, contentType: 'application/octet-stream' }),
  )
}

async function observeStart(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', network)
  await page.addInitScript(() => {
    const mark = (name: string) => {
      if (!performance.getEntriesByName(name).length) performance.mark(name)
    }
    const watcher = new MutationObserver(() => {
      const search = document.querySelector<HTMLInputElement>('#atlas-search')
      if (
        search &&
        document.querySelector('#inspector-title') &&
        !performance.getEntriesByName('summary').length
      ) {
        mark('summary')
        requestAnimationFrame(() => search.focus())
      }
      if (document.querySelector('#search-list [role=option]')) mark('suggestions')
      if (document.querySelector('canvas[data-ready=true]')) mark('cartography')
      if (
        performance.getEntriesByName('suggestions').length &&
        performance.getEntriesByName('cartography').length
      )
        watcher.disconnect()
    })
    watcher.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-ready'],
      childList: true,
    })
  })
}

async function measureQueries(page: Page) {
  const run = async (selector: string, results: string, queries: string[]) =>
    page.evaluate(
      async ({ selector, results, queries, interactions }) => {
        const field = document.querySelector<HTMLInputElement>(selector)!
        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        const measurements: number[] = []
        let current = document.querySelector(results)?.textContent ?? ''
        const repaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        for (let i = 0; i < interactions; i++) {
          const query = queries[i % queries.length]
          const initial = performance.now()
          setValue.call(field, query)
          field.dispatchEvent(new Event('input', { bubbles: true }))
          while (true) {
            await repaint()
            const value = document.querySelector(results)?.textContent
            if (value !== undefined && (selector === '#atlas-search' || value !== current)) {
              current = value
              break
            }
            if (performance.now() - initial > 5000)
              throw Error('Falta el resultado de ' + query + ' en ' + results)
          }
          // Give the browser a frame to present the changed list or count.
          await repaint()
          measurements.push(performance.now() - initial)
        }
        return measurements
      },
      { selector, results, queries, interactions },
    )
  const search = await run('#atlas-search', '#search-list[aria-busy="false"]', [
    'Bilbao',
    'Chile',
    'Argelia',
    'cobre',
    'Sines',
    'gas argelia',
    'Portugal',
    'Pego',
    'Noruega',
    'Medgaz',
    'Francia',
    'China',
    'Barcelona',
    'Londres',
    'Argel',
    'Canadá',
    'Portugal solar',
    'Brasil',
    'Almería',
    'GNL',
    'Nigeria',
    'Roma',
    'Estados Unidos',
    'Viena',
    'Nueva York',
    'Lisboa',
    'hidráulica',
    'Río',
    'Kuwait',
    'Tokio',
    'Alemania',
    'Bélgica',
    'mineral',
    'Australia',
    'Suecia',
    'Madrid',
    'carbón',
    'Polonia',
    'España',
    'Berlín',
    'Corea',
    'Perú',
    'refino',
    'México',
    'París',
    'Argelia España',
    'Reino Unido',
    'litio',
    'red',
    'Central de Sines',
    'Indonesia',
    'Vietnam',
    'Marruecos',
    'India',
    'Múnich',
    'Dakar',
    'Japón',
    'Estados Unidos gas',
    'Bruselas',
    'Arabia',
    'Colombia',
    'Chile Perú',
    'Santiago',
    'Bangladesh',
    'Argentina',
    'Hamburgo',
    'Austria',
    'minas',
    'níquel',
    'Pakistán',
    'Egipto',
    'Malasia',
    'Catar',
    'Europa',
    'Monterrey',
    'solar',
    'As Pontes',
    'Venezuela',
    'Kenia',
    'eólica',
    'Toronto',
    'WRI1023227',
    'Malta',
    'Croacia',
    'Lima',
    'Sudáfrica',
    'África',
    'Grecia',
    'Praga',
    'Dinamarca',
    'Valencia',
    'Países Bajos',
    'Hungría',
    'Singapur',
    'Finlandia',
    'Italia',
    'Alg',
    'España Portugal',
    'tierras raras',
    'Barcelona puerto',
  ])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Filtros', exact: true }).click()
  await page.getByRole('button', { name: 'Restablecer filtros' }).click()
  await page.getByLabel('Mínimo · MW').focus()
  const filters = await run('.number-pair input', '.panel footer button', [
    '10',
    '25',
    '100',
    '500',
    '2000',
    '5000',
    '10000',
    '0',
  ])
  return { search, filters }
}

const server = await preview({ root, preview: { host: '127.0.0.1', port: 4281, strictPort: true } })
try {
  const browser = await chromium.launch({
    executablePath,
    args: [
      ...(software ? ['--enable-unsafe-swiftshader'] : []),
      ...(forceAngle ? ['--use-angle=swiftshader'] : []),
      '--disable-dev-shm-usage',
    ],
  })
  try {
    const host = {
      os: platform(),
      cpu: cpus()[0]?.model,
      parallelism: availableParallelism(),
      browser: browser.version(),
    }
    const cold = [],
      errors: string[] = []
    for (let i = 0; i < n; i++) {
      const page = await browser.newPage({ viewport, locale: 'es-ES', reducedMotion: 'reduce' })
      page.on('pageerror', (err) => errors.push(err.message))
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(response.url())
      })
      if (stress) await installStressSample(page)
      await observeStart(page)
      await page.goto('http://127.0.0.1:4281/')
      await page.waitForFunction(() =>
        ['summary', 'cartography', 'suggestions'].every(
          (name) => performance.getEntriesByName(name).length,
        ),
      )
      const sample = await page.evaluate(() => {
        const time = (name: string) => Math.round(performance.getEntriesByName(name)[0].startTime)
        const resources = [
          ...performance.getEntriesByType('resource'),
          ...performance.getEntriesByType('navigation'),
        ] as PerformanceResourceTiming[]
        const size = (items: PerformanceResourceTiming[]) =>
          items.reduce((sum, r) => sum + r.encodedBodySize, 0)
        const map = resources.filter((r) => /\.pmtiles|\/MapView-|\/maplibre-/.test(r.name))
        const inactive = resources.filter((r) =>
          /\/(gas|monthly|minerals|power-\d+)\.bin/.test(r.name),
        ).length
        return {
          summary: time('summary'),
          search: time('suggestions'),
          map: time('cartography'),
          bodyBytes: size(resources),
          mapBytes: size(map),
          requests: resources.length,
          inactive,
        }
      })
      cold.push(sample)
      console.log(i + 1, sample)
      if (i + 1 === n) {
        const { search, filters } = await measureQueries(page)
        if (errors.length || cold.some((s) => s.inactive))
          throw Error('Revisar las peticiones del ensayo. ' + errors.join(', '))
        const metrics = {
          summary: distribution(cold.map((s) => s.summary)),
          searchReady: distribution(cold.map((s) => s.search)),
          map: distribution(cold.map((s) => s.map)),
          bytes: distribution(cold.map((s) => s.bodyBytes)),
          mapBytes: distribution(cold.map((s) => s.mapBytes)),
          search: distribution(search),
          filter: distribution(filters),
        }
        const renderer = await page.evaluate(() => {
          const gl = document
            .querySelector<HTMLCanvasElement>('canvas[data-ready=true]')
            ?.getContext('webgl2')
          const info = gl?.getExtension('WEBGL_debug_renderer_info')
          return info && gl ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unavailable'
        })
        const report = {
          renderer,
          date: new Date().toISOString(),
          host,
          config,
          metrics,
          revision: stress ? 'synthetic' : new URL(page.url()).searchParams.get('v'),
          cold,
          search: search.map((ms) => Number(ms.toFixed(1))),
          filters: filters.map((ms) => Number(ms.toFixed(1))),
        }
        console.table(metrics)
        await mkdir(resolve(output, '..'), { recursive: true })
        await writeFile(output, JSON.stringify(report, null, 2) + '\n')
        console.log(output)
      }
      await page.close()
    }
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
