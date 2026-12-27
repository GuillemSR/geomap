// Desktop endurance test, run locally against the production files.
// Keep the browser in the foreground for a headed measurement. The overlay
// count below measures redraws, not the physical refresh rate of a display.
import { chromium } from '@playwright/test'
import type { Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { availableParallelism, cpus, platform } from 'node:os'
import { resolve } from 'node:path'
import { preview } from 'vite'

const root = import.meta.dirname
const canvas = process.argv.includes('--canvas')
const output = resolve(root, '../../test-results', canvas ? 'motion-canvas.json' : 'motion.json')
const seconds = Number(process.env.ATLAS_PAN_SECONDS ?? 30)
const cycles = Number(process.env.ATLAS_CYCLES ?? 10)
const software = process.env.ATLAS_SOFTWARE_GL === '1'
const headless = !process.argv.includes('--headed')
const viewport = { width: 1440, height: 900 }
const port = 4282
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

if (![cycles, seconds].every((v) => Number.isInteger(v) && v >= 1))
  throw Error('Indica un número entero positivo de ciclos y segundos.')
if (!existsSync(resolve(root, 'dist/index.html'))) throw Error('Ejecuta npm run build antes de medir.')

// Count at most one marker-layer redraw between two consecutive animation
// frames. Input follows the same path with either a slow or a fast renderer.
async function pan(page: Page) {
  // Canvas starts a drag by capturing an active pointer. Use a genuine
  // mouse press for that engine and dispatch only the path inside the page.
  if (canvas) {
    const start = await page.locator('canvas[data-ready=true]').evaluate((node) => {
      const rect = node.getBoundingClientRect()
      node.addEventListener(
        'pointerdown',
        (event) => {
          node.dataset.testPointer = String((event as PointerEvent).pointerId)
        },
        { once: true },
      )
      return [rect.left + rect.width * 0.53, rect.top + rect.height * 0.47]
    })
    await page.mouse.move(start[0], start[1])
    await page.mouse.down()
  }
  const motion = () =>
    page.evaluate(
      async ({ seconds, canvas }) => {
        const target = document.querySelector<HTMLCanvasElement>('canvas[data-ready=true]')!
        const ctx = document.querySelector<HTMLCanvasElement>('canvas.geography')!.getContext('2d')!
        const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
        const rect = target.getBoundingClientRect()
        const counts = Array<number>(seconds).fill(0)
        const callbacks = Array<number>(seconds).fill(0)
        const draw = ctx.clearRect
        let dirty = false
        ctx.clearRect = (...args) => {
          dirty = true
          draw.apply(ctx, args)
        }
        const send = (type: string, t: number) => {
          const phase = (t * Math.PI) / 3000
          const init = {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: rect.left + rect.width * (0.53 + 0.19 * Math.sin(phase)),
            clientY: rect.top + rect.height * (0.47 + 0.14 * Math.sin(phase * 2)),
            buttons: type === 'mouseup' ? 0 : 1,
            button: 0,
          }
          if (canvas) {
            if (type === 'mousemove')
              target.dispatchEvent(
                new PointerEvent('pointermove', {
                  ...init,
                  pointerType: 'mouse',
                  pointerId: Number(target.dataset.testPointer),
                  isPrimary: true,
                }),
              )
          } else target.dispatchEvent(new MouseEvent(type, init))
        }
        if (document.visibilityState !== 'visible') throw Error('La ventana debe permanecer activa.')
        if (
          canvas &&
          (!target.dataset.testPointer || !target.hasPointerCapture(Number(target.dataset.testPointer)))
        )
          throw Error('El lienzo no capturó el puntero.')
        let elapsed = 0
        const start = await frame()
        let last = 0
        let longestGap = 0
        let travelled = 0
        let x = 0
        let y = 0
        send('mousedown', 0)
        try {
          while (elapsed < seconds * 1000) {
            const bin = Math.floor(elapsed / 1000)
            callbacks[bin]++
            const phase = (elapsed * Math.PI) / 3000
            const dx = rect.width * 0.19 * Math.sin(phase)
            const dy = rect.height * 0.14 * Math.sin(2 * phase)
            travelled += Math.hypot(dx - x, dy - y)
            x = dx
            y = dy
            send('mousemove', elapsed)
            elapsed = (await frame()) - start
            if (document.visibilityState !== 'visible') throw Error('La ventana perdió el foco.')
            if (dirty) {
              counts[bin]++
              longestGap = Math.max(longestGap, elapsed - last)
              last = elapsed
              dirty = false
            }
          }
        } finally {
          send('mouseup', elapsed)
          ctx.clearRect = draw
        }
        return {
          elapsed: Math.round(elapsed),
          distanceCssPixels: Math.round(travelled),
          longestGapMs: Math.round(Math.max(longestGap, elapsed - last)),
          redrawsPerSecond: counts,
          callbacksPerSecond: callbacks,
        }
      },
      { seconds, canvas },
    )
  const result = await motion().finally(async () => {
    if (canvas) await page.mouse.up()
  })
  if (result.redrawsPerSecond.every((count) => count === 0)) throw Error('No se detectó desplazamiento.')
  await page.waitForURL(/camera/, { timeout: 10000 })
  return result
}

async function reset(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.locator('.near-item').first().click()
  await page.locator('#inspector-title').filter({ hasText: 'Central de Sines' }).waitFor()
  await button('Capas').click()
  await button('Todos').click()
  await button('Ninguno').click()
  await button('Caso Sines').click()
  await page.locator('#inspector-title').filter({ hasText: 'Puerto de Sines' }).waitFor()
  await page.waitForURL((url) => !url.searchParams.has('vista'))
  await page.waitForLoadState('networkidle')
  await page.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
}

function median(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b)
  const lo = Math.floor((sorted.length - 1) / 2)
  return (sorted[lo] + sorted[sorted.length - 1 - lo]) / 2
}

const server = await preview({ root, preview: { host: '127.0.0.1', port, strictPort: true } })
try {
  const browser = await chromium.launch({
    executablePath,
    headless,
    args: [...(software ? ['--enable-unsafe-swiftshader'] : []), '--disable-dev-shm-usage'],
  })
  try {
    const page = await browser.newPage({ viewport, locale: 'es-ES', reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    if (canvas) await page.addInitScript(() => localStorage.setItem('geomap.map.engine', 'canvas'))
    await page.goto(`http://127.0.0.1:${port}/`)
    await page.locator('canvas[data-ready=true]').waitFor()
    const actual = await page.locator('.map-view[data-engine]').getAttribute('data-engine')
    if (actual !== (canvas ? 'canvas' : 'webgl')) throw Error('Motor distinto al solicitado.')
    const renderer = canvas
      ? 'Canvas 2D'
      : await page.evaluate(() => {
          const context = document
            .querySelector<HTMLCanvasElement>('canvas[data-ready=true]')!
            .getContext('webgl2')!
          const info = context.getExtension('WEBGL_debug_renderer_info')
          return info ? context.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unavailable'
        })
    const cdp = await page.context().newCDPSession(page)
    async function memory() {
      await cdp.send('HeapProfiler.collectGarbage')
      const heap = await cdp.send('Runtime.getHeapUsage')
      const dom = await cdp.send('Memory.getDOMCounters')
      return { jsHeapBytes: heap.usedSize, ...dom }
    }
    // Warm up the selection and layer indexes before counting retained memory.
    await reset(page)
    const baseline = await memory()
    const runs = []
    for (let i = 0; i < cycles; i++) {
      const motion = await pan(page)
      await reset(page)
      if (errors.length || (await page.locator('.map-notice, .map-error').count())) {
        throw Error('El mapa tuvo incidencias durante el ensayo. ' + errors.join(', '))
      }
      const after = await memory()
      runs.push({ cycle: i + 1, ...motion, ...after })
      console.log(i + 1, { redraws: median(motion.redrawsPerSecond), ...after })
    }
    const host = {
      os: platform(),
      cpu: cpus()[0]?.model,
      parallelism: availableParallelism(),
      browser: browser.version(),
    }
    const report = {
      date: new Date().toISOString(),
      revision: new URL(page.url()).searchParams.get('v'),
      host,
      renderer,
      config: { headless, software, seconds, cycles, viewport },
      baseline,
      medianRedrawsPerSecond: median(runs.flatMap((r) => r.redrawsPerSecond)),
      medianCallbacksPerSecond: median(runs.flatMap((r) => r.callbacksPerSecond)),
      runs,
    }
    await mkdir(resolve(output, '..'), { recursive: true })
    await writeFile(output, JSON.stringify(report, null, 2) + '\n')
    console.log(output)
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
