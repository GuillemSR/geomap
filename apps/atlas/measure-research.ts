// Independent Chromium contexts. The first matrix interaction follows a
// reload of Trade, as in the December audit. No application telemetry.
import { chromium } from '@playwright/test'
import type { Page } from '@playwright/test'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { resolve } from 'node:path'

const runs = Number(process.env.ATLAS_SAMPLES ?? 12)
if (!Number.isInteger(runs) || runs < 1 || runs > 100)
  throw Error('ATLAS_SAMPLES debe estar entre 1 y 100')
const budgetMs = 450
const steps = {
  matrix: ['Comparar productos', '.rd-matrix .rd-rank', 100],
  close: ['Cerrar matriz', '.rd-matrix', 0],
  exposure: ['Dependencia', '.rd-ga-score', '40 coincidencias de 88'],
  flow: ['Corredores de gas', '.cp-metrics', '243.591,76 GWh'],
  simulation: ['Simular corte', '.cp-metrics', '46.642,4 GWh'],
} as const
const viewport = { width: 1440, height: 900 }
const host = '127.0.0.1'
const root = import.meta.dirname
const output = resolve(root, '../../test-results')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

async function action(page: Page, key: keyof typeof steps) {
  return page.evaluate(async ([label, selector, target]) => {
    const buttons = [...document.querySelectorAll('button')].filter(
      (n) => n.textContent?.trim() === label,
    )
    if (buttons.length !== 1) throw Error('Control ambiguo o ausente · ' + label)
    const frame = () => new Promise(requestAnimationFrame)
    const ready = () =>
      typeof target === 'number'
        ? document.querySelectorAll(selector).length === target
        : [...document.querySelectorAll<HTMLElement>(selector)].some((el) =>
            el.innerText.includes(target),
          )
    await frame()
    if (ready()) throw Error('El resultado ya estaba visible · ' + label)
    const t0 = performance.now()
    buttons[0].click()
    while (!ready()) {
      await frame()
      if (performance.now() - t0 > 20000) throw Error('No aparece el resultado · ' + label)
    }
    await frame()
    const t1 = performance.now()
    const requests = performance
      .getEntriesByType('resource')
      .filter(
        (e): e is PerformanceResourceTiming =>
          e instanceof PerformanceResourceTiming &&
          e.name.endsWith('.bin') &&
          e.startTime >= t0 &&
          e.startTime <= t1,
      )
    return {
      ms: +(t1 - t0).toFixed(1),
      files: requests.map((e) => new URL(e.name).pathname.split('/').pop()),
      bytes: requests.reduce((n, e) => n + e.encodedBodySize, 0),
    }
  }, steps[key])
}
async function trade(page: Page) {
  await page.locator('.rd-accent').filter({ hasText: '4.618 M USD' }).waitFor()
  await page.locator('canvas[data-ready=true]').first().waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForTimeout(300)
}
async function sample(page: Page, url: string) {
  const cdp = await page.context().newCDPSession(page)
  const memory = async () => {
    await page.waitForTimeout(180)
    await page.requestGC()
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    return +(usedSize / 1048576).toFixed(2)
  }
  await page.goto(url)
  await trade(page)
  await page.reload({ waitUntil: 'commit' })
  await trade(page)
  const before = await memory()
  const matrix = await action(page, 'matrix')
  const opened = await memory()
  await action(page, 'close')
  const closed = await memory()
  const repeat = await action(page, 'matrix')
  await action(page, 'close')
  const exposure = await action(page, 'exposure')
  const flow = await action(page, 'flow')
  const simulation = await action(page, 'simulation')
  return { matrix, repeat, exposure, flow, simulation, heapMiB: { before, opened, closed } }
}
function quantiles(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b)
  const q = (p: number) => sorted[Math.ceil(p * sorted.length) - 1]
  return { p50: q(0.5), p75: q(0.75), p95: q(0.95), max: q(1) }
}
const server = await preview({ root, preview: { host, port: 4283, strictPort: true } })
try {
  const url =
    server.resolvedUrls!.local[0] + '?vista=' + encodeURIComponent(JSON.stringify({ mode: 'relations' }))
  const browser = await chromium.launch({
    executablePath,
    args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  })
  try {
    const samples: Awaited<ReturnType<typeof sample>>[] = []
    const errors: string[] = []
    for (let i = 0; i < runs; i++) {
      const ctx = await browser.newContext({
        viewport,
        locale: 'es-ES',
        timezoneId: 'Europe/Madrid',
        reducedMotion: 'reduce',
      })
      try {
        const page = await ctx.newPage()
        page.on('pageerror', (err) => errors.push(err.message))
        page.on('response', (resp) => {
          if (resp.status() >= 400) errors.push(resp.status() + ' ' + resp.url())
        })
        const out = await sample(page, url)
        samples.push(out)
        console.log('Serie', i + 1, '· Matriz', out.matrix.ms, 'ms · Reapertura', out.repeat.ms, 'ms')
      } finally {
        await ctx.close()
      }
    }
    const percentile = (key: 'matrix' | 'repeat' | 'exposure' | 'flow' | 'simulation') =>
      quantiles(samples.map((v) => v[key].ms))
    const timings = {
      matrix: percentile('matrix'),
      repeat: percentile('repeat'),
      exposure: percentile('exposure'),
      flow: percentile('flow'),
      simulation: percentile('simulation'),
    }
    const result = {
      chromium: browser.version(),
      cpu: cpus()[0]?.model,
      viewport,
      runs,
      budgetMs,
      timings,
      samples,
      errors,
    }
    await mkdir(output, { recursive: true })
    await writeFile(resolve(output, 'research.json'), JSON.stringify(result, null, 2))
    console.table(timings)
    if (errors.length) throw Error(errors.join('\n'))
    if (
      !samples.every(
        (s) =>
          s.matrix.files.length === 2 &&
          s.matrix.bytes <= 150_000 &&
          ['matrix-ESP.bin', 'matrix-DZA.bin'].every((name) => s.matrix.files.includes(name)) &&
          !s.repeat.files.length,
      )
    )
      throw Error(
        'Se esperan los índices de España y Argelia, hasta 150 kB en total y cero descargas al reabrir.',
      )
    if (timings.matrix.p75 > budgetMs)
      throw Error(
        'Matriz fuera del presupuesto de ' +
          budgetMs +
          ' ms en p75. Repetir en el equipo de referencia sin otras cargas.',
      )
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
