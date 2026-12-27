const { fs, path, browser, context, ready, save, expect } = require('./core.cjs')
fs.mkdirSync('test-results/mediciones/casos', { recursive: true })
const { AxeBuilder } = require('@axe-core/playwright')
const { createServer } = require('node:http')
const { once } = require('node:events')
if (process.env.CASE_NAME && !['mediterraneo', 'almeria', 'baterias'].includes(process.env.CASE_NAME))
  throw Error('Se esperaba mediterraneo, almeria o baterias.')
const spain = process.env.CASE_NAME === 'almeria'
const battery = process.env.CASE_NAME === 'baterias'
const caseID = battery ? 'baterias' : spain ? 'almeria' : 'mediterraneo'
const screens = 'test-results/mediciones/casos'
fs.mkdirSync(screens, { recursive: true })
const content = fs.readFileSync(path.resolve(__dirname, '../../informe-' + caseID + '.html'))

const srv = createServer((req, res) => {
  if (req.url !== '/') {
    res.writeHead(204)
    res.end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Content-Length': content.length })
  res.end(content)
})
async function run() {
  srv.listen(0, '127.0.0.1')
  await once(srv, 'listening')
  const b = await browser(false)
  try {
    const c = await context(b, 1536, 960)
    const p = await c.newPage()
    const $ = (s) => p.locator(s)
    const issues = []
    p.on('pageerror', (err) => issues.push(['exception', String(err).slice(0, 200)]))
    p.on('request', (req) => {
      if (!req.url().startsWith('http://127.0.0.1:') && !/^(data:|blob:)/.test(req.url()))
        issues.push(req.url().slice(0, 120))
    })
    await p.goto('http://127.0.0.1:' + srv.address().port + '/')
    await ready(p, false)
    await p.evaluate(() => Promise.all(Array.from(document.images, (e) => e.decode())))
    await expect($('nav h1')).toHaveText(
      battery
        ? 'Del litio a las baterías'
        : spain
          ? 'Almería y el gas de España'
          : 'Gas en el Mediterráneo',
    )
    await expect($('article')).toHaveCount(battery ? 10 : spain ? 9 : 8)
    await expect($('nav a.tab')).toHaveCount(battery ? 10 : spain ? 9 : 8)
    await expect($('script')).toHaveCount(0)
    const ax = (
      await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary])])
    await p.screenshot({
      path: screens + (battery ? '/28-baterias.png' : spain ? '/25-almeria.png' : '/24-informe.png'),
    })
    await c.setOffline(true)
    await $('a.tab').last().click()
    await expect($('article').last()).toBeInViewport()
    await expect($('article').last()).toContainText(
      battery ? '86,47 %' : spain ? '5.552,283 GWh' : 'valor de Shapley',
    )
    await p.screenshot({ path: 'test-results/mediciones/casos/' + caseID + '-fin.png' })
    if (battery) {
      await $('a.tab').nth(7).click()
      await $('article').nth(7).locator('figure').scrollIntoViewIfNeeded()
      await $('article')
        .nth(7)
        .locator('figure')
        .evaluate((n) => n.scrollIntoView({ block: 'start' }))
      await p.screenshot({ path: 'test-results/mediciones/casos/' + caseID + '-red.png' })
    }
    const results = { ax, issues, viewports: {} }
    for (const [width, height] of [
      [1536, 960],
      [1280, 720],
      [1024, 768],
      [800, 600],
    ]) {
      await p.setViewportSize({ width, height })
      results.viewports[width] = await p.evaluate(() => ({
        pageWidth: document.documentElement.scrollWidth,
        clipped: Array.from(document.querySelectorAll('nav,article,main,table,h1,h2,h3,figure,p'))
          .filter((n) => n.scrollWidth > n.clientWidth + 3)
          .map((n) => n.tagName),
      }))
    }
    await p.setViewportSize({ width: 1536, height: 960 })
    await p.emulateMedia({ media: 'print' })
    await p.pdf({
      path: 'test-results/mediciones/casos/' + caseID + '-print.pdf',
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      tagged: true,
      outline: true,
    })
    console.log(JSON.stringify(results).slice(0, 900))
    save('report-' + caseID + '.json', results)
    for (const [w, r] of Object.entries(results.viewports)) {
      expect(r.clipped).toEqual([])
      expect(r.pageWidth).toBe(Number(w))
    }
    expect(issues).toEqual([])
    expect(ax).toEqual([])
  } finally {
    await b.close()
    srv.close()
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 280))
  process.exitCode = 1
})
