const { fs, context, browser, save, expect, path } = require('./core.cjs')
fs.mkdirSync('test-results/mediciones/casos', { recursive: true })
const { AxeBuilder } = require('@axe-core/playwright')
const { once } = require('node:events')
const { createServer } = require('node:http')
const dir = path.resolve(process.env.GUIDE_ROOT || 'dist-desktop/GeoMap')
if (!fs.existsSync(path.join(dir, 'Guia.html')))
  throw Error('Indica en GUIDE_ROOT la carpeta GeoMap del ZIP extraído.')
const ext = {
  '.csv': 'text/csv;charset=utf-8',
  '.css': 'text/css;charset=utf-8',
  '.html': 'text/html;charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain;charset=utf-8',
  '.json': 'application/json',
}
const errors = []
async function run() {
  const srv = createServer((q, r) => {
    if (q.url === '/favicon.ico') {
      r.writeHead(204)
      return r.end()
    }
    const file = path.resolve(dir, '.' + q.url)
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || !ext[path.extname(file)]) {
      r.writeHead(404)
      return r.end()
    }
    r.writeHead(200, { 'Content-Type': ext[path.extname(file)] })
    r.end(fs.readFileSync(file))
  })
  srv.listen(0, '127.0.0.1')
  await once(srv, 'listening')
  const b = await browser(false)
  try {
    const c = await context(b, 1366, 768)
    const p = await c.newPage()
    const base = 'http://127.0.0.1:' + srv.address().port + '/'
    c.on('request', (req) => {
      if (!req.url().startsWith(base) && !/^(blob:|data:)/.test(req.url()))
        errors.push(req.url().slice(0, 104))
    })
    p.on('pageerror', (e) => errors.push(String(e)))
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push([r.status(), r.url().slice(0, 114)])
    })
    await p.goto(base + 'Guia.html')
    await p.evaluate(() => document.fonts.ready)
    await p.evaluate(() =>
      Promise.all(
        Array.from(document.images)
          .filter((n) => n.src)
          .map((n) => n.decode()),
      ),
    )
    const stats = {}
    await expect(p.locator('.page')).toHaveCount(24)
    await expect(p.locator('a.enlarge')).toHaveCount(20)
    const seen = await p.evaluate(() =>
      Array.from(document.links)
        .filter(
          (a) =>
            a.hash && a.href.startsWith(location.origin) && !document.getElementById(a.hash.slice(1)),
        )
        .map((a) => a.href),
    )
    expect(seen).toEqual([])
    for (const width of [1024, 1100, 1152, 1280, 1366, 1440, 1536, 1920]) {
      await p.setViewportSize({ width, height: width >= 1536 ? 960 : 768 })
      const info = await p.evaluate(() => {
        const r = (e) => e.getBoundingClientRect()
        const pages = [...document.querySelectorAll('.page:not(.cover)')].map((n) => {
          const f = r(n.querySelector('footer'))
          const everything = [
            ...n.querySelectorAll(
              '.content :is(p,h3,h4,b,figure,figcaption,table,a,strong,.attach,.tocnote)',
            ),
          ].filter((k) => k.getClientRects().length)
          const last = Math.max(...everything.map((e) => r(e).bottom))
          const clipped = everything.filter(
            (e) =>
              e.clientWidth > 0 && (e.scrollWidth - e.clientWidth > 3 || r(e).right > r(n).right + 1),
          )
          return {
            p: n.id,
            margin: Math.round(f.top - last),
            clipped: clipped.map((e) => e.tagName + ':' + e.innerText.slice(0, 18)),
          }
        })
        const floor = Math.min(...pages.map((q) => q.margin))
        return {
          pageWidth: document.documentElement.scrollWidth,
          floor,
          bad: pages.filter((q) => q.margin < 3 || q.clipped.length),
        }
      })
      console.log(width, JSON.stringify(info).slice(0, 380))
      stats[width] = info
    }
    await p.setViewportSize({ width: 1366, height: 850 })
    const ax = (
      await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])])
    console.log('axe', JSON.stringify(ax).slice(0, 580))
    await p.locator('.launch').click()
    await expect(p.locator('#p2')).toBeInViewport()
    await p.locator('#p2 a[href="#p16"]').click()
    await expect(p.locator('#p16')).toBeInViewport()
    await p.screenshot({ path: 'test-results/mediciones/casos/manual-es.png' })
    const [file] = await Promise.all([p.waitForEvent('download'), p.locator('#p16 a[download]').click()])
    expect(JSON.parse(fs.readFileSync(await file.path())).entries).toHaveLength(9)
    const [doc] = await Promise.all([c.waitForEvent('page'), p.locator('#p16 .attach a[target]').click()])
    await expect(doc.locator('article')).toHaveCount(9)
    await doc.close()
    await p.locator('#p16 footer a').first().click()
    await p.locator('#p2 a[href="#p4"]').click()
    await expect(p.locator('#p4')).toBeInViewport()
    const [shot] = await Promise.all([c.waitForEvent('page'), p.locator('#p4 a.enlarge').click()])
    await expect(shot.locator('img')).toHaveCount(1)
    expect(
      await shot.locator('img').evaluate(async (n) => {
        await n.decode()
        return [n.naturalWidth, n.naturalHeight]
      }),
    ).toEqual([1536, 960])
    await shot.close()
    await p.screenshot({ path: 'test-results/mediciones/casos/manual-it.png' })
    await p.locator('#p4 footer a').first().click()
    await p.locator('#p2 a[href="#p23"]').click()
    await expect(p.locator('#p23')).toBeInViewport()
    const [li] = await Promise.all([p.waitForEvent('download'), p.locator('#p23 a[download]').click()])
    expect(JSON.parse(fs.readFileSync(await li.path())).entries).toHaveLength(10)
    const [report] = await Promise.all([
      c.waitForEvent('page'),
      p.locator('#p23 .attach a[target]').click(),
    ])
    await expect(report.locator('article')).toHaveCount(10)
    await expect(report.locator('article').nth(7)).toContainText('60 pares comunes')
    await report.close()
    await p.locator('#p23 footer a').last().click()
    await expect(p.locator('#p24')).toBeInViewport()
    for (const name of ['redes', 'aportes']) {
      const [f] = await Promise.all([
        p.waitForEvent('download'),
        p.locator('#p24 a[href$="' + name + '.csv"]').click(),
      ])
      expect(
        fs
          .readFileSync(await f.path())
          .equals(fs.readFileSync(path.resolve(__dirname, '..', name + '.csv'))),
      ).toEqual(true)
    }
    await p.screenshot({ path: 'test-results/mediciones/casos/manual-litio.png' })
    save('guidecheck.json', { stats, ax, errors })
    expect(errors).toEqual([])
    expect(ax).toEqual([])
    for (const [w, st] of Object.entries(stats)) {
      expect(st.pageWidth).toBe(Number(w))
      expect(st.bad).toHaveLength(0)
    }
  } finally {
    await b.close()
    srv.close()
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 650))
  process.exitCode = 1
})
