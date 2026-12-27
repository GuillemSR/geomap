const { fs, context, browser, ready, button, expect, urls, save } = require('./core.cjs')
fs.mkdirSync('test-results/mediciones/casos', { recursive: true })
const { AxeBuilder } = require('@axe-core/playwright')
const issues = []
const widths = [
  [1536, 960],
  [1280, 720],
  [1366, 768],
  [1920, 1080],
]
const stats = []
async function run() {
  const b = await browser()
  try {
    for (const [w, h] of widths) {
      const c = await context(b, w, h)
      const p = await c.newPage()
      const $ = (s) => p.locator(s)
      p.on('pageerror', (err) => issues.push(err.message))
      p.on('request', (req) => {
        if (!req.url().startsWith(urls.desk) && !/^(blob:|data:)/.test(req.url()))
          issues.push(req.url().slice(0, 127))
      })
      p.setDefaultTimeout(22000)
      async function shot(key) {
        await ready(p, false)
        const hit = await p.evaluate(() => {
          const rect = (n) => {
            if (n) {
              const { x, y, width, height } = n.getBoundingClientRect()
              return [x, y, width, height].map(Math.round)
            }
          }
          const check = Array.from(
            document.querySelectorAll(
              '.case-book button,.wb-net button,.wb-net dt,.wb-net td,h3,.wb-difference th,.case-picker label,.wb-net-more,.wb-net-table th,.case-book p',
            ),
          )
          const wide = check
            .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 3)
            .map((n) => n.outerHTML.slice(0, 120))
          return {
            wide,
            page: document.documentElement.scrollWidth,
            client: innerWidth,
            rows: rect(document.querySelector('.case-book ol')),
            rowsH: document.querySelector('.case-book ol')?.scrollHeight,
            header: rect(document.querySelector('.case-book h3')),
            cta: rect(document.querySelector('.case-book .primary')),
            panel: rect(document.querySelector('.wb-net-body')),
          }
        })
        const ax = await new AxeBuilder({ page: p })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
        const errors = ax.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])
        if (errors.length || hit.wide.length || hit.page > hit.client) issues.push([key, hit, errors])
        stats.push({ w, h, key, hit, errors })
        console.log(w, key, JSON.stringify(hit).slice(0, 181), JSON.stringify(errors).slice(0, 160))
        await p.screenshot({ path: 'test-results/mediciones/casos/' + key + '-' + w + '.png' })
      }
      await p.goto(urls.desk)
      await $('.atlas-case').click()
      const radio = (text) => p.getByRole('radio', { name: new RegExp(text) })
      await radio('Italia').waitFor()
      await shot('italia')
      await radio('España').check()
      await shot('espana')
      await radio('Litio').check()
      await shot('litio')
      await button(p, 'Añadir caso al cuaderno').click()
      await expect($('.wb-row')).toHaveCount(10)
      await $('.wb-reading li').first().waitFor()
      await shot('mina')
      await $('.wb-row button').nth(4).click()
      await $('.wb-difference tr').first().waitFor()
      await shot('directa')
      await $('.wb-row button').nth(7).click()
      await $('.wb-net summary').click()
      await $('.wb-net-table tbody tr').first().waitFor()
      await $('.wb-net').evaluate((n) => n.scrollIntoView({ block: 'start' }))
      await shot('red')
      await p.getByLabel('Buscar intermediario o socio').fill('Alemania')
      await $('.wb-net').evaluate((n) => n.scrollIntoView({ block: 'start' }))
      await shot('alemania')
      await c.close()
    }
  } finally {
    save('casos.json', { stats, issues })
    await b.close()
  }
  expect(issues).toEqual([])
}
run().catch((e) => {
  console.error(e.message.slice(0, 835))
  console.error(e.stack?.split('\n').slice(-2).join(' '))
  process.exitCode = 1
})
