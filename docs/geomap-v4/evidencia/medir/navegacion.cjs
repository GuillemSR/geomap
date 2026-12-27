// Two deliberate section changes in a new Atlas session. Compare matching
// pointer and keyboard gestures. Measure only after the actual activation.
const { browser, endpoint, expect, fs, button, save, path } = require('./core.cjs')
const { prepare, open, errors } = require('./perf.cjs')
const { createServer } = require('node:http')
const { once } = require('node:events')
const desk = process.env.GEO_DESK_PORT || '4173'
const prior = process.env.V3_PORT || '4172'
const standalone = process.env.V4_HTML || path.resolve('dist-desktop/GeoMap.html')
const audit = process.env.V3_HTML
const mode = encodeURIComponent(JSON.stringify({ mode: 'atlas' }))
const revisions = { before: '3af5cc1b85d1', after: 'c1f112539296' }
const samples = []
const servers = []
const dwell = 240

async function local(file) {
  if (!file) throw Error('Indica el HTML de la auditoría en V3_HTML.')
  const html = fs.readFileSync(file)
  const srv = createServer((req, res) => {
    if (req.url.split('?')[0] !== '/GeoMap.html') {
      res.writeHead(204)
      return res.end()
    }
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Content-Length': html.length })
    res.end(html)
  })
  servers.push(srv)
  srv.listen(0, '127.0.0.1')
  await once(srv, 'listening')
  return endpoint(String(srv.address().port)) + 'GeoMap.html'
}
async function intent(p, label, how, query, content) {
  const control = button(p, label)
  await p.evaluate(
    ([label, query, content]) => {
      const pressed = [...document.querySelectorAll('button')].find(
        (e) => (e.getAttribute('aria-label') || e.textContent).trim() === label,
      )
      const r = (window.navSample = { label, prep: null, at: null, pending: false })
      const now = () => performance.now()
      const hit = () => {
        r.prep ??= now()
      }
      pressed.addEventListener('pointerenter', hit, { once: true })
      pressed.addEventListener('focus', hit, { once: true })
      pressed.addEventListener(
        'click',
        () => {
          const t = (r.at = now())
          const changes = new MutationObserver(() => {
            if (document.querySelector('.startup')) r.pending = true
            const node = document.querySelector(query)
            if (!r.first && node && (!content || node.textContent.includes(content))) {
              r.first = now() - t
              changes.disconnect()
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  r.done = now() - t
                  r.tables = performance
                    .getEntriesByType('resource')
                    .filter((m) => m.name.endsWith('.bin') && m.startTime >= r.prep)
                    .map((m) => [m.name.split('/').pop(), Math.round(m.startTime - t)])
                }),
              )
            }
          })
          changes.observe(document, { subtree: true, childList: true, characterData: true })
        },
        { once: true, capture: true },
      )
    },
    [label, query, content],
  )
  if (how === 'hover') await control.hover()
  else await control.focus()
  await p.waitForTimeout(dwell)
  if (how === 'hover') await control.click()
  else await control.press('Enter')
  await p.waitForFunction(() => window.navSample.done)
  return p.evaluate(() => {
    const { label, prep, at, pending, first, done, tables } = window.navSample
    if (prep === null) throw Error('Falta el gesto inicial')
    const round = (n) => Number(n.toFixed(1))
    return { label, lead: round(at - prep), pending, first: round(first), done: round(done), tables }
  })
}
async function compare(kind, bases, n) {
  const b = await browser(kind === 'desk')
  try {
    for (let i = 1; i <= n; i++) {
      const order = i % 2 ? ['before', 'after'] : ['after', 'before']
      for (const name of order) {
        const env = await prepare(b, kind, 'atlas', bases[name] + '?vista=' + mode)
        try {
          const p = env.p
          const start = await open(env)
          const revision = revisions[name]
          expect(decodeURIComponent(start.revision)).toContain(revision)
          const method = Math.floor((i - 1) / 2) % 2 == 0 ? 'focus' : 'hover'
          const first = await intent(p, 'Relaciones', method, '.rd-accent', '4.618 M USD')
          await expect(p.locator('.rd-accent')).toContainText('4.618 M USD')
          await p.locator('.rd-map canvas[data-ready=true]').waitFor()
          await p.waitForTimeout(300)
          const second = await intent(
            p,
            'Comparar',
            method,
            'select[aria-label="Tema de comparación"]',
            '',
          )
          await expect(p.getByLabel('Tema de comparación')).toBeVisible()
          samples.push({ kind, i, order: 1 + order.indexOf(name), revision, method, first, second })
          console.log(
            kind,
            i,
            name,
            method,
            'Comercio',
            first.done,
            first.pending,
            'Comparar',
            second.done,
            second.pending,
          )
          if (errors.length) throw Error(JSON.stringify(errors).slice(0, 320))
        } finally {
          await env.ctx.close()
        }
      }
    }
  } finally {
    await b.close()
  }
}
async function run() {
  const smoke = process.argv.includes('--prueba')
  const pairs = smoke ? 1 : 8
  try {
    await compare('desk', { before: endpoint(prior), after: endpoint(desk) }, pairs)
    await compare('html', { before: await local(audit), after: await local(standalone) }, pairs)
    expect(errors).toEqual([])
    save(smoke ? 'navegacion-prueba.json' : 'navegacion.json', { dwell, pairs, samples })
  } finally {
    for (const srv of servers) srv.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
