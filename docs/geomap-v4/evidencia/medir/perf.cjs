const { context, urls, fs, path } = require('./core.cjs')
const { createServer } = require('node:http')
let bytes
const portable = () =>
  (bytes ??= fs.readFileSync(process.env.V4_HTML || path.join('dist-desktop', 'GeoMap.html')))
const address = '127.0.0.1'
const server = createServer((req, res) => {
  if (!['/', '/GeoMap.html'].includes(req.url.split('?')[0])) {
    res.writeHead(404)
    res.end()
    return
  }
  const file = portable()
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Content-Length': file.length })
  res.end(file)
})
const errors = []
async function prepare(b, build, initial = 'trade', locationOverride) {
  const ctx = await context(b, 1440, 900)
  const p = await ctx.newPage()
  const cdp = await ctx.newCDPSession(p)
  p.setDefaultTimeout(30000)
  p.on('response', (resp) => {
    if (resp.status() >= 400) errors.push([build, resp.status(), resp.url().slice(0, 120)])
  })
  p.on('pageerror', (err) => errors.push([build, String(err).slice(0, 220)]))
  await p.addInitScript((pageType) => {
    const m = (window.perfLog = { long: [], lcp: 0, cls: 0, observed: {} })
    performance.setResourceTimingBufferSize(2500)
    for (const name of ['longtask', 'largest-contentful-paint', 'layout-shift']) {
      const cb = new PerformanceObserver((list) => {
        for (const r of list.getEntries()) {
          if (name === 'longtask') m.long.push([Math.round(r.startTime), Math.round(r.duration)])
          if (name === 'largest-contentful-paint') m.lcp = r.startTime
          if (name === 'layout-shift' && !r.hadRecentInput) m.cls += r.value
        }
      })
      cb.observe({ type: name, buffered: true })
    }
    // Primer resultado textual y primer mapa marcado como listo por la aplicación
    const check = () => {
      const q = (s) => document.querySelector(s)
      const important =
        pageType === 'trade'
          ? q('.rd-accent')?.innerText.includes('4.618 M USD')
          : q('#atlas-search') && q('#inspector-title')
      if (!m.observed.figures && important) m.observed.figures = performance.now()
      if (!m.observed.map && q('canvas[data-ready=true]')) m.observed.map = performance.now()
      if (m.observed.map && m.observed.figures) {
        watcher.disconnect()
        document.fonts.ready.then(() =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => (m.observed.ready = performance.now())),
          ),
        )
      }
    }
    const watcher = new MutationObserver(check)
    watcher.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-ready'],
    })
  }, initial)
  const endpoint =
    locationOverride ||
    (build === 'html' ? 'http://' + address + ':' + server.address().port + '/GeoMap.html' : urls.desk)
  const url =
    initial === 'trade'
      ? endpoint + '?vista=' + encodeURIComponent(JSON.stringify({ mode: 'relations' }))
      : endpoint
  return { p, ctx, cdp, url }
}
async function open(env, reload = false) {
  const { p, ctx, cdp, url } = env
  if (reload) await p.reload({ waitUntil: 'commit' })
  else await p.goto(url, { waitUntil: 'commit' })
  await p.waitForFunction(() => window.perfLog.observed.ready)
  await p.waitForTimeout(300)
  const values = await p.evaluate(() => {
    const m = window.perfLog
    const nav = performance.getEntriesByType('navigation')[0]
    const r = [nav, ...performance.getEntriesByType('resource')].filter((o) => o.name.startsWith('http'))
    const tasks = m.long.filter(([start]) => start <= m.observed.ready).map((q) => q[1])
    const weight = (p) => r.reduce((s, x) => s + x[p], 0)
    return {
      ...m.observed,
      dcl: nav.domContentLoadedEventEnd,
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
      lcpAtCut: m.lcp,
      clsAtCut: m.cls,
      requests: r.length,
      bytes: weight('encodedBodySize'),
      transfer: weight('transferSize'),
      decoded: weight('decodedBodySize'),
      body: nav.encodedBodySize,
      longCount: tasks.length,
      longMax: Math.max(...tasks, 0),
      blocking: tasks.reduce((a, t) => a + Math.max(0, t - 50), 0),
      resources: r.map((o) => [
        o.name.split('/').pop().split('?')[0].slice(0, 90),
        o.encodedBodySize,
        o.transferSize,
      ]),
      tasks,
      revision: location.href.slice(0, 130),
    }
  })
  return values
}
async function memory({ p, cdp }) {
  await p.waitForTimeout(180)
  await p.requestGC()
  const heap = await cdp.send('Runtime.getHeapUsage')
  const dom = await cdp.send('Memory.getDOMCounters')
  return {
    heapMiB: +(heap.usedSize / 1048576).toFixed(2),
    externalMiB: +(heap.backingStorageSize / 1048576).toFixed(2),
    nodes: dom.nodes,
    listeners: dom.jsEventListeners,
  }
}
const specs = {
  mat: ['Comparar productos', '.rd-matrix .rd-rank', 100],
  hide: ['Cerrar matriz', '.rd-matrix', 0],
  exposure: ['Dependencia', '.rd-ga-score', '40 coincidencias de 88'],
  grid: ['Flujos físicos', '.rd-metrics', '365 / 365'],
  lng: ['GNL marítimo', '.rd-metrics', '2.970.475'],
  world: ['Ver el mundo', '.rd-metrics', '384.911.684'],
  entries: ['Entradas de gas', '.rd-metrics', '103.020'],
  capital: ['Propiedad', '.rd-owner', 'Naturgy'],
  back: ['Comercio', '.rd-metrics', '4.618 M USD'],
}
async function measure({ p }, op) {
  const out = await p.evaluate(async ([label, sel, value]) => {
    const hit = [...document.querySelectorAll('button')].filter((n) => n.textContent.trim() === label)
    if (hit.length !== 1) throw Error('control ' + label + ' • ' + hit.length)
    const frame = () => new Promise((res) => requestAnimationFrame(res))
    const ready = () =>
      typeof value === 'number'
        ? document.querySelectorAll(sel).length === value
        : [...document.querySelectorAll(sel)].some((e) => e.innerText.includes(value))
    await frame()
    const t = performance.now()
    if (ready()) throw Error('estado ya activo ' + label)
    hit[0].click()
    while (!ready()) {
      await frame()
      if (performance.now() - t > 25000)
        throw Error(
          'tiempo de espera en ' + label + ' • ' + document.querySelector(sel)?.innerText.slice(0, 95),
        )
    }
    await frame()
    const end = performance.now()
    await frame()
    const tasks = window.perfLog.long.filter(([s]) => s >= t - 1 && s <= end).map((q) => q[1])
    const resources = performance
      .getEntriesByType('resource')
      .filter((r) => r.startTime >= t && r.startTime <= end && r.name.endsWith('.bin'))
    return {
      ms: Math.round((end - t) * 10) / 10,
      longest: Math.max(0, ...tasks),
      blocking: tasks.reduce((a, n) => a + Math.max(0, n - 50), 0),
      tables: resources.length,
      encoded: resources.reduce((a, r) => a + r.encodedBodySize, 0),
    }
  }, specs[op])
  return out
}

async function actions(env) {
  const res = { memory: { start: await memory(env) }, actions: {} }
  const act = async (k) => (res.actions[k] = await measure(env, k))
  await act('mat')
  res.memory.mat = await memory(env)
  await act('hide')
  res.memory.hide = await memory(env)
  res.actions.again = await measure(env, 'mat')
  res.actions.hideAgain = await measure(env, 'hide')
  for (const k of ['exposure', 'grid', 'lng', 'world', 'entries', 'capital', 'back']) await act(k)
  res.memory.end = await memory(env)
  return res
}
module.exports = { open, prepare, server, memory, measure, actions, specs, errors }
