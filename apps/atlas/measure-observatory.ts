// Cold desktop openings. Measure the first complete result, not a skeleton or a network timeout.
// Nothing is collected when someone uses the application.
import { chromium, type Browser } from '@playwright/test'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { resolve } from 'node:path'

const viewport = { width: 1440, height: 900 }
const runs = Number(process.env.ATLAS_SAMPLES ?? 5)
if (!Number.isInteger(runs) || runs < 1 || runs > 100)
  throw Error('ATLAS_SAMPLES debe estar entre 1 y 100')
const root = import.meta.dirname
const output = resolve(root, '../../test-results')
const manifest = JSON.parse(await readFile(resolve(root, 'dist/editions/current.json'), 'utf8'))
if (!manifest.files['ob-s-es-price-index'] || !manifest.files['ob-hs22'])
  throw Error('Activa la edición de investigación con npm run setup:research y ejecuta npm run build.')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const network = process.argv.includes('--network')
  ? { offline: false, latency: 60, downloadThroughput: 2_500_000, uploadThroughput: 625_000 }
  : undefined
const route = (name: string, scene: object, selector: string) => ({ name, scene, selector })
const observe = (name: string, watch: object, selector: string) =>
  route(name, { mode: 'observatory', watch }, selector)
const lab = (name: string, panel: string, selector: string, options: object = {}) =>
  route(name, { mode: 'laboratory', lab: { panel, ...options } }, selector)
const pages = [
  observe('España', {}, '.ob-dashboard .ob-map-value'),
  observe(
    'Seguimiento',
    { section: 'monitor', board: { peer: 'PRT', preset: 'world', cut: '2023-12' } },
    '.mn-board tbody tr:nth-child(10)',
  ),
  observe('Poder de compra', { section: 'purchasing' }, '.pc-analysis .pc-real'),
  observe(
    'Barcelona',
    { section: 'territory', area: 'M08019', id: 'town-pop', district: 'province' },
    '.ob-thematic .ob-map-value',
  ),
  observe(
    'Japón',
    { section: 'age', area: 'JPN', id: 'population', ageSource: 'world' },
    '.ob-age-focus',
  ),
  observe(
    'Cruce',
    { section: 'cross', id: 'energy-dependence', sample: 'places', against: 'fuel-imports' },
    '.ob-cross-grid .ob-pair-scroll tr',
  ),
  lab('Laboratorio', 'research', '.lab-ranking .lab-list'),
  lab('Electricidad', 'power', '.lab-balances .lab-balance'),
  lab('HS22', 'goods', '.gd-partners li', {
    goods: { market: 'ESP', product: '150920', side: 'exports', filter: '150920', year: 2024 },
  }),
]
async function measure(browser: Browser, base: string, item: (typeof pages)[number]) {
  const page = await browser.newPage({
    viewport,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400 || !r.url().startsWith(base)) errors.push(r.status() + ' ' + r.url())
  })
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    if (network) await cdp.send('Network.emulateNetworkConditions', network)
    await page.goto(base + '?vista=' + encodeURIComponent(JSON.stringify(item.scene)), {
      waitUntil: 'commit',
    })
    const ready = await page.evaluate(async (selector) => {
      performance.setResourceTimingBufferSize(500)
      const frame = () => new Promise(requestAnimationFrame)
      while (!document.querySelector(selector)?.getClientRects().length) {
        if (performance.now() > 15000) throw Error('Falta el resultado de ' + selector)
        await frame()
      }
      await document.fonts.ready
      await frame()
      await frame()
      return Math.round(performance.now())
    }, item.selector)
    await page.waitForLoadState('networkidle')
    const resources = await page.evaluate(() => {
      const requests = [
        ...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource'),
      ] as PerformanceResourceTiming[]
      return requests.map((r) => ({
        name: new URL(r.name).pathname.split('/').pop() || 'index.html',
        bytes: r.encodedBodySize,
      }))
    })
    await page.requestGC()
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    const names = resources.map((r) => r.name)
    const tables = resources.filter((r) => r.name.endsWith('.bin'))
    const bytes = resources.reduce((a, b) => a + b.bytes, 0)
    const dataBytes = tables.reduce((a, b) => a + b.bytes, 0)
    if (names.some((n) => /maplibre|\.pmtiles/.test(n)))
      errors.push('Motor o cartografía del atlas en la vista estadística')
    if (manifest.files['ob-directory']) {
      if (
        names.some((n) => n === 'catalogue.bin' || n === 'places.bin') ||
        !names.includes('ob-directory.bin')
      )
        errors.push('La consulta estadística debe usar el directorio de países')
      if (item.name === 'HS22' && names.some((n) => /^ob-(catalog|towns|latest-)/.test(n)))
        errors.push('La ficha de producto no necesita las tablas del Observatorio')
    }
    if (item.name !== 'HS22' && names.some((n) => n.startsWith('ob-hs')))
      errors.push('Lectura comercial innecesaria')
    if (
      item.name === 'HS22' &&
      (!names.includes('ob-hs-m-esp.bin') || names.filter((n) => /^ob-hs-m-/.test(n)).length !== 1)
    )
      errors.push('Se esperaba solo el perfil de España')
    if (!dataBytes || errors.length) throw Error(item.name + ' · ' + errors.join(' · '))
    return {
      name: item.name,
      ready,
      bytes,
      dataBytes,
      heapMiB: +(usedSize / 1048576).toFixed(2),
      resources,
    }
  } finally {
    await page.context().close()
  }
}
const quantile = (values: number[], p: number) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
const server = await preview({ root, preview: { host: '127.0.0.1', port: 4285, strictPort: true } })
try {
  const browser = await chromium.launch({ executablePath, args: ['--disable-dev-shm-usage'] })
  try {
    const samples: Awaited<ReturnType<typeof measure>>[] = []
    for (let i = 0; i < runs; i++) {
      for (const entry of pages) {
        const sample = await measure(browser, server.resolvedUrls!.local[0], entry)
        samples.push(sample)
        console.log(i + 1, entry.name, '·', sample.ready, 'ms ·', sample.dataBytes, 'B de tablas')
      }
    }
    const metrics = pages.map(({ name }) => {
      const group = samples.filter((s) => s.name === name)
      const p = (key: 'ready' | 'bytes' | 'dataBytes' | 'heapMiB', value = 0.5) =>
        quantile(
          group.map((s) => s[key]),
          value,
        )
      return {
        name,
        p50: p('ready'),
        p75: p('ready', 0.75),
        p95: p('ready', 0.95),
        bytes: p('bytes'),
        dataBytes: p('dataBytes'),
        heapMiB: p('heapMiB'),
      }
    })
    const results = {
      revision: manifest.revision,
      chromium: browser.version(),
      cpu: cpus()[0]?.model,
      network,
      viewport,
      runs,
      metrics,
      samples,
    }
    await mkdir(output, { recursive: true })
    await writeFile(
      resolve(output, network ? 'observatory-network.json' : 'observatory.json'),
      JSON.stringify(results, null, 2),
    )
    console.table(metrics)
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
