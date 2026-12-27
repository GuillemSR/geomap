// Instrumented run, independent of paired.cjs. None of these additional
// observers runs in the principal timing samples or in the application.
const { browser, endpoint, urls, save, expect } = require('./core.cjs')
const { prepare, open, measure, memory, specs, errors } = require('./perf.cjs')
const results = { errors, samples: [], pairs: 6 }
const locations = { auditoria: endpoint(process.env.V3_PORT || '4172'), actual: urls.desk }

async function instrument(page) {
  await page.addInitScript(() => {
    const marker = (window.observerLog = { reads: [], parses: [], contexts: [], disposals: [] })
    const fetchResource = window.fetch
    window.fetch = async function (input, ...other) {
      const src = typeof input === 'string' ? input : input.url || String(input)
      if (!src.endsWith('.bin')) return fetchResource.call(this, input, ...other)
      const row = { name: src.split('/').pop(), start: performance.now() }
      marker.reads.push(row)
      const output = await fetchResource.call(this, input, ...other)
      row.headers = performance.now()
      const read = output.arrayBuffer.bind(output)
      output.arrayBuffer = async () => {
        const body = await read()
        row.end = performance.now()
        return body
      }
      return output
    }
    const parse = JSON.parse
    JSON.parse = function (text, ...args) {
      if (typeof text !== 'string' || text.length < 10000) return parse(text, ...args)
      const t = performance.now()
      const output = parse(text, ...args)
      marker.parses.push({ time: t, chars: text.length, duration: performance.now() - t })
      return output
    }
    const instrumented = new WeakSet()
    for (const prototype of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      const extension = prototype.getExtension
      prototype.getExtension = function (name) {
        const output = extension.call(this, name)
        if (output && name.toUpperCase() === 'WEBGL_LOSE_CONTEXT' && !instrumented.has(output)) {
          instrumented.add(output)
          const remove = output.loseContext
          output.loseContext = function () {
            const time = performance.now()
            try {
              return remove.call(this)
            } finally {
              marker.disposals.push({ time, duration: performance.now() - time })
            }
          }
        }
        return output
      }
    }
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      const t = performance.now()
      const output = get.call(this, name, ...args)
      if (name === 'webgl' || name === 'webgl2')
        marker.contexts.push({ time: t, name, duration: performance.now() - t })
      return output
    }
  })
}

async function measurePhase(env, operation) {
  const { p, cdp } = env
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
    )
  const before = await metrics()
  const capture = await p.evaluate(async ([label, sel, value]) => {
    const report = window.observerLog
    const frames = () => new Promise((resolve) => requestAnimationFrame(resolve))
    const button = [...document.querySelectorAll('button')].filter((n) => n.textContent.trim() === label)
    if (button.length !== 1) throw Error('Control de destino ambiguo')
    const visible = () => [...document.querySelectorAll(sel)].some((e) => e.textContent.includes(value))
    if (visible()) throw Error('Ya se ve el resultado')
    let first = null,
      target = null
    const now = () => performance.now()
    await frames()
    const result = new Promise((resolve, reject) => {
      const observer = new MutationObserver(() => {
        if (first === null) first = now()
        if (target === null && visible()) {
          target = now()
          observer.disconnect()
          clearTimeout(timeout)
          resolve()
        }
      })
      const timeout = setTimeout(() => {
        observer.disconnect()
        reject(new Error('Tiempo agotado para ' + label))
      }, 25000)
      observer.observe(document, { subtree: true, childList: true, characterData: true })
    })
    const t = now()
    button[0].click()
    const dispatch = now()
    await result
    await frames()
    const frame = now()
    await frames()
    const nextFrame = now()
    const tenth = (n) => Number(n.toFixed(1))
    const relative = (v) => (v == null ? null : tenth(v - t))
    return {
      dispatch: relative(dispatch),
      first: relative(first),
      target: relative(target),
      frame: relative(frame),
      nextFrame: relative(nextFrame),
      domCount: document.getElementsByTagName('*').length,
      reads: report.reads
        .filter((r) => r.start >= t)
        .map((r) => ({
          name: r.name,
          start: relative(r.start),
          headers: relative(r.headers),
          end: relative(r.end),
        })),
      parses: report.parses
        .filter((r) => r.time >= t)
        .map((r) => ({
          time: relative(r.time),
          duration: tenth(r.duration),
          chars: r.chars,
        })),
      disposals: report.disposals
        .filter((r) => r.time >= t)
        .map((r) => ({
          time: relative(r.time),
          duration: tenth(r.duration),
        })),
      contexts: report.contexts
        .filter((r) => r.time >= t)
        .map((r) => ({
          time: relative(r.time),
          duration: tenth(r.duration),
          name: r.name,
        })),
    }
  }, specs[operation])
  const after = await metrics()
  const engine = {}
  for (const key of ['LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration'])
    engine[key] = Number(((after[key] - before[key]) * 1000).toFixed(1))
  return { ...capture, engine }
}

async function journey(b, key, pair, order) {
  const env = await prepare(b, 'desk', 'trade', locations[key])
  try {
    await instrument(env.p)
    const start = await open(env)
    const warm = await open(env, true)
    const revision = key === 'auditoria' ? '3af5cc1b85d1' : 'c1f112539296'
    for (const view of [start, warm]) expect(view.revision).toContain(revision)
    await memory(env)
    await measure(env, 'mat')
    await memory(env)
    await measure(env, 'hide')
    await memory(env)
    await measure(env, 'mat')
    await measure(env, 'hide')
    await env.cdp.send('Performance.enable')
    const exposure = await measurePhase(env, 'exposure')
    await measure(env, 'grid')
    const lng = await measurePhase(env, 'lng')
    for (const op of ['world', 'entries']) await measure(env, op)
    const capital = await measurePhase(env, 'capital')
    const back = await measurePhase(env, 'back')
    results.samples.push({ pair, order, key, revision, exposure, lng, capital, back })
    for (const [name, data] of Object.entries({ exposure, lng, capital, back }))
      console.log(
        pair,
        key,
        name,
        'ficha',
        data.target,
        'fotograma',
        data.nextFrame,
        'cierres',
        JSON.stringify(data.disposals),
        'lecturas',
        JSON.stringify(data.reads),
      )
    save('desglose.json', results)
  } finally {
    await env.ctx.close()
  }
}

async function run() {
  const b = await browser()
  try {
    for (let pair = 1; pair <= results.pairs; pair++) {
      const order = pair % 2 ? ['auditoria', 'actual'] : ['actual', 'auditoria']
      for (let i = 0; i < order.length; i++) await journey(b, order[i], pair, i + 1)
    }
    expect(results.samples).toHaveLength(2 * results.pairs)
    expect(errors).toEqual([])
  } finally {
    await b.close()
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 440), e.stack?.split('\n').slice(-2))
  process.exitCode = 1
})
