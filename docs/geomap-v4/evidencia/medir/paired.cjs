// Local comparison. Alternate the order of the editions to reduce warm-up bias.
const { browser, endpoint, save, fs, path } = require('./core.cjs')
const { open, prepare, actions, errors } = require('./perf.cjs')
const { createServer } = require('node:http')
const { once } = require('node:events')
const pairs = Number(process.env.PAIRS || 16)
const versions = ['before', 'after']
const result = { pairs, order: [], series: {}, errors }
const old = process.env.V3_HTML
const next = process.env.V4_HTML || path.join('dist-desktop', 'GeoMap.html')
const pages = {}
const host = '127.0.0.1'
if (!Number.isInteger(pairs) || pairs < 1 || pairs > 16) throw Error('PAIRS debe estar entre 1 y 16.')
const launches = {
  before: endpoint(process.env.V3_PORT || '4172'),
  after: endpoint(process.env.GEO_DESK_PORT || '4173'),
}
const srv = createServer((req, res) => {
  const page = pages[req.url.split('?')[0]]
  if (!page) {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Content-Length': page.length })
  res.end(page)
})
async function run() {
  const app = process.env.APP || 'desk'
  const opening = process.env.INITIAL || 'trade'
  if (!['desk', 'html'].includes(app) || !['atlas', 'trade'].includes(opening))
    throw Error('Elige APP=desk o APP=html e INITIAL=trade o INITIAL=atlas.')
  const outfile = 'metrics/paired-' + app + '-' + opening + '.json'
  if (app === 'html') {
    if (!old) throw Error('Indica la ruta de la versión anterior en V3_HTML.')
    pages['/before.html'] = fs.readFileSync(old)
    pages['/after.html'] = fs.readFileSync(next)
    srv.listen(0, host)
    await once(srv, 'listening')
  }
  const b = await browser(app === 'desk')
  try {
    for (const k of versions) result.series[k] = []
    const start = Date.now()
    result.start = new Date(start)
    for (let i = 0; i < pairs; i++) {
      const order = i % 2 ? [...versions].reverse() : versions
      result.order.push(order)
      for (const k of order) {
        const endpoint =
          app === 'desk' ? launches[k] : 'http://' + host + ':' + srv.address().port + '/' + k + '.html'
        if (!endpoint) throw Error('Falta una dirección local de prueba')
        const env = await prepare(b, app, opening, endpoint)
        try {
          const cold = await open(env)
          const reload = await open(env, true)
          const revision = k === 'before' ? '3af5cc1b85d1' : 'c1f112539296'
          if (!decodeURIComponent(cold.revision).includes(revision))
            throw Error('Versión inesperada ' + cold.revision)
          const sample = { i, cold, reload }
          if (opening === 'trade' && i < 16) sample.flow = await actions(env)
          result.series[k].push(sample)
          result.seconds = Math.round((Date.now() - start) / 1000)
          save(outfile, result)
          console.log(
            app,
            i + 1,
            k,
            Math.round(cold.ready),
            Math.round(reload.ready),
            sample.flow?.actions.mat.ms,
            sample.flow?.actions.exposure.ms,
            'errors',
            errors.length,
          )
        } catch (error) {
          console.error(k, i, (await env.p.locator('body').innerText()).slice(0, 169))
          throw error
        } finally {
          await env.ctx.close()
        }
      }
    }
    if (errors.length) throw Error(JSON.stringify(errors.slice(0, 2)))
  } finally {
    await b.close()
    if (srv.listening) srv.close()
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 350), e.stack?.split('\n').slice(-2))
  process.exitCode = 1
})
