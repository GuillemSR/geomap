const { ready, browser, context, save, button, field, urls } = require('./core.cjs')
const interrupt = process.argv.includes('--aislar-cartografia')
const engines = process.argv.includes('--comparar-motores')
if (engines && interrupt) throw Error('Ejecuta cada ensayo por separado.')
const out = { events: [], samples: [] }
const net = { offline: false, latency: 60, downloadThroughput: 2_500_000, uploadThroughput: 625_000 }
async function trial(b, wait, index) {
  const ctx = await context(b, 1440, 900)
  const p = await ctx.newPage()
  const cdp = await ctx.newCDPSession(p)
  p.on('pageerror', (e) => out.events.push(e.message))
  try {
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', net)
    await p.addInitScript(() => {
      const trace = (window.filterTrace = { tasks: [], frames: [] })
      performance.setResourceTimingBufferSize(1500)
      const tasks = new PerformanceObserver((l) =>
        l.getEntries().forEach((x) => trace.tasks.push([x.startTime, x.duration])),
      )
      tasks.observe({ type: 'longtask', buffered: true })
      if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
        const loaf = new PerformanceObserver((l) =>
          l.getEntries().forEach((x) =>
            trace.frames.push({
              start: x.startTime,
              duration: x.duration,
              blocking: x.blockingDuration,
              render: x.renderStart,
              layout: x.styleAndLayoutStart,
              scripts: x.scripts.map((s) => ({
                function: s.sourceFunctionName,
                invoker: s.invoker,
                file: s.sourceURL.split('/').pop()?.slice(0, 40),
                length: s.duration,
                forced: s.forcedStyleAndLayoutDuration,
              })),
            }),
          ),
        )
        loaf.observe({ type: 'long-animation-frame', buffered: true })
      }
    })
    const engine = wait ? 'canvas' : 'webgl'
    if (engines) {
      await p.addInitScript((engine) => {
        localStorage.setItem('geomap.map.engine', engine)
        const drawn = (window.drawObservations = [])
        const track = (proto, name) => {
          const command = proto[name]
          proto[name] = function (...args) {
            const result = command.apply(this, args)
            if (this.canvas.isConnected && this.canvas.classList.contains('maplibregl-canvas'))
              drawn.push(performance.now())
            return result
          }
        }
        if (engine === 'canvas') track(CanvasRenderingContext2D.prototype, 'drawImage')
        else {
          track(WebGL2RenderingContext.prototype, 'drawElements')
          track(WebGL2RenderingContext.prototype, 'drawArrays')
        }
      }, engine)
    }
    await p.goto(urls.desk)
    await ready(p, true)
    await p.locator('#atlas-search').waitFor()
    await p.waitForLoadState('networkidle')
    await button(p, 'Filtros').click()
    // Independent diagnostic only. Both variants use the same observer.
    // In the second one MapLibre cannot consume new archive responses
    // until the filter sequence has finished. Nothing is changed on disk.
    if (interrupt) {
      await p.evaluate((hold) => {
        const get = window.fetch
        const seen = (window.pendingMaps = [])
        const allow = new Promise((resolve) => (window.releaseMaps = resolve))
        window.fetch = async function (resource, ...params) {
          const start = performance.now()
          const name = new URL(resource.url || resource, location.href).pathname.split('/').pop()
          const response = await get.call(this, resource, ...params)
          if (name?.endsWith('.pmtiles')) {
            const row = { name, start, headers: performance.now() }
            seen.push(row)
            if (hold) await allow
            row.released = performance.now()
          }
          return response
        }
      }, !!wait)
    }
    const t0 = await p.evaluate(() => performance.now())
    await button(p, 'Restablecer filtros').click()
    await field(p, 'Mínimo · MW').focus()
    if (!engines && !interrupt && wait) await p.waitForTimeout(wait)
    const actions = await p.evaluate(async () => {
      const items = []
      const field = document.querySelector('.number-pair input')
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      const vals = ['10', '25', '100', '500', '2000', '5000', '10000', '0']
      const frame = () => new Promise((r) => requestAnimationFrame(r))
      const result = () => document.querySelector('.panel footer button').textContent
      let current = result()
      for (let i = 0; i < 32; i++) {
        const start = performance.now(),
          q = vals[i % vals.length]
        set.call(field, q)
        field.dispatchEvent(new Event('input', { bubbles: true }))
        const event = performance.now()
        do {
          await frame()
          if (performance.now() - start > 5000) throw Error('Bloqueo de filtros')
        } while (result() === current)
        const update = performance.now()
        current = result()
        await frame()
        const end = performance.now()
        items.push({ i: i + 1, q, start, event, update, end, duration: end - start, count: current })
      }
      await frame()
      return items
    })
    await p.waitForTimeout(140)
    const more = await p.evaluate((t) => {
      const tiles = performance
        .getEntriesByType('resource')
        .filter((r) => r.responseEnd >= t)
        .map((r) => [
          r.name.split('/').pop().split('?')[0],
          r.startTime,
          r.responseEnd,
          r.encodedBodySize,
        ])
      return {
        tiles,
        tasks: filterTrace.tasks.filter((r) => r[0] >= t),
        frames: filterTrace.frames.filter((r) => r.start >= t),
      }
    }, t0)
    const sample = { index, t0, actions, ...more }
    if (interrupt) {
      sample.held = !!wait
      await p.evaluate(() => window.releaseMaps())
      await p.waitForFunction(() => window.pendingMaps.length > 0)
      await p.waitForLoadState('networkidle')
      sample.responses = await p.evaluate(() => window.pendingMaps)
      if (sample.held && sample.responses.some((r) => r.released < actions.at(-1).end))
        throw Error('Se entregó cartografía antes de terminar el control.')
    } else if (engines) {
      sample.engine = engine
      await p.waitForFunction((t) => {
        const last = window.drawObservations.at(-1)
        return last > t && performance.now() - last > 500
      }, t0)
      await p.waitForLoadState('networkidle')
      const map = p.locator('.atlas-map .map-view')
      if (
        (await map.getAttribute('data-engine')) !== engine ||
        (await map.locator('.map-error,.map-notice').count())
      )
        throw Error('Mapa incompleto')
      sample.drawn = await p.evaluate((t) => window.drawObservations.filter((v) => v >= t), t0)
      if (!sample.drawn.length) throw Error('Sin dibujo del mapa')
    } else sample.wait = wait
    out.samples.push(sample)
    console.log(
      index,
      wait,
      actions
        .slice(0, 12)
        .map((x) => Math.round(x.duration))
        .join(' '),
      'max',
      Math.round(Math.max(...actions.map((x) => x.duration))),
      'n',
      sample.tiles.length,
      'tasks',
      sample.tasks.length,
    )
    save(interrupt ? 'cartografia.json' : engines ? 'motores.json' : 'filter.json', out)
  } finally {
    await ctx.close()
  }
}
async function main() {
  const b = await browser()
  try {
    const control = interrupt || engines ? 1 : 2400
    for (let i = 1; i <= 6; i++) for (const d of i % 2 ? [0, control] : [control, 0]) await trial(b, d, i)
    if (interrupt || engines) {
      const scores = out.samples.map((s) => JSON.stringify(s.actions.map((a) => a.count)))
      if (new Set(scores).size !== 1 || out.events.length) throw Error('Conteos divergentes o excepción')
    }
  } finally {
    await b.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
