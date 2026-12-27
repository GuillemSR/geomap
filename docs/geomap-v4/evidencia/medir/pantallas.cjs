// Local capture of the desktop workflows in GeoMap 4. No existing profile is opened.
const { fs, path, browser, context, ready, button, field, expect, urls } = require('./core.cjs')
const { AxeBuilder } = require('@axe-core/playwright')
const [width, height] = [Number(process.env.W || 1536), Number(process.env.H || 960)]
const names = process.argv.slice(2)
const operations = []
const issues = []
const bname = process.env.GEO_DELIVERY === 'html' ? 'html' : 'zip'
if (![width, height].every((x) => Number.isInteger(x) && x >= 600 && x <= 4096))
  throw Error('Se necesitan medidas de escritorio de 600 a 4096 píxeles.')
const folder = path.join('test-results', 'mediciones', bname + '-' + width + 'x' + height)
fs.mkdirSync(folder, { recursive: true })
async function run() {
  const app = bname === 'html' ? urls.html : urls.desk
  const b = await browser(bname === 'zip')
  const ctx = await context(b, width, height)
  const p = await ctx.newPage()
  const $ = (s) => p.locator(s)
  const click = async (n) => button(p, n).click()
  const visible = (s) => $(s).first().waitFor({ state: 'visible' })
  p.setDefaultTimeout(40000)
  p.on('pageerror', (err) => issues.push(['exception', String(err).slice(0, 200)]))
  p.on('response', (resp) => {
    if (resp.status() >= 400) issues.push([resp.status(), resp.url().slice(0, 116)])
  })
  p.on('request', (req) => {
    if (!req.url().startsWith(app) && !/^(blob:|data:)/.test(req.url()))
      issues.push(['exterior', req.url().slice(0, 173)])
  })
  const align = async (s, offset = 0) => {
    await visible(s)
    await $(s)
      .first()
      .evaluate((el, n) => {
        const parent = el.closest('.rd-main,.wb-paper,.wb-pages,.wb-editor,main')
        el.scrollIntoView({ block: 'start', behavior: 'instant' })
        if (n && parent) parent.scrollBy(0, -n)
      }, offset)
  }
  let collection
  async function go(scene = {}) {
    if (typeof scene === 'number') scene = collection[scene - 1].scene
    if (typeof scene === 'string') scene = { mode: 'relations', relations: { tab: scene } }
    const suffix = 'vista=' + encodeURIComponent(JSON.stringify(scene))
    await p.goto(app + (bname === 'html' ? '#' : '?') + suffix, { waitUntil: 'domcontentloaded' })
    if (bname === 'html') await p.reload({ waitUntil: 'domcontentloaded' })
    await visible('.app')
  }
  const shot = async (name, s = '', needsMap = true) => {
    if (names.length && !names.includes(name)) return
    if (s) await visible(s)
    await p.mouse.move(width - 4, height - 5)
    await ready(p, needsMap)
    await p.waitForTimeout(370)
    const audit = await p.evaluate(() => {
      const pageScroll = {
        scroll: scrollY,
        height: document.documentElement.scrollHeight,
        viewport: innerHeight,
      }
      let visible = (e) => e.getClientRects().length && e.offsetWidth && e.clientHeight
      const clipped = Array.from(
        document.querySelectorAll(
          'main,header,.rd-bar,h2,nav,.dialog,section,button,.market-panel, .rd-grid, .rd-block, .rd-metrics, p, a, .desk-divider, input, article, .wb-paper',
        ),
      )
        .filter(
          (n) =>
            visible(n) &&
            n.clientWidth > 12 &&
            getComputedStyle(n).display !== 'inline' &&
            n.scrollWidth - n.clientWidth > 3,
        )
        .map((n) => [
          (n.className || n.tagName).toString().slice(0, 32),
          n.clientWidth,
          n.scrollWidth,
          n.innerText?.trim().slice(0, 25),
        ])
        .slice(0, 20)
      const headline = Array.from(
        document.querySelectorAll('h1,h2,.rd-metrics,.cp-day-readout,#inspector-title,.wb-difference'),
      )
        .filter(visible)
        .map((x) => x.innerText)
        .join(' ')
        .slice(0, 600)
      return { headline, clipped, top: document.documentElement.scrollWidth, ...pageScroll }
    })
    await p.screenshot({ path: folder + '/' + name + '.png', caret: 'hide' })
    {
      const { violations } = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      audit.ax = violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])
    }
    operations.push({ name, ...audit })
    console.log(
      name,
      'recortes',
      audit.clipped.length,
      'incidencias',
      audit.ax?.length ?? '-',
      audit.headline.replace(/\s+/g, ' ').slice(0, 62),
    )
    fs.writeFileSync(
      path.join(folder, 'pruebas.json'),
      JSON.stringify({ issues, build: bname, width, height, operations }, null, 2) + '\n',
    )
  }
  try {
    await p.goto(app)
    await shot('01-atlas', '.atlas-case')
    await $('.atlas-case').click()
    await shot('02-caso', '.case-book')
    const [file] = await Promise.all([p.waitForEvent('download'), click('Descargar caso · JSON')])
    const book = JSON.parse(fs.readFileSync(await file.path()))
    collection = book.entries
    expect(collection[0].revision).toBe('c1f112539296')
    await click('Añadir caso al cuaderno')
    await expect($('.wb-reading')).toContainText('37,59 pp')
    await shot('03-cuaderno', '.wb-reading', false)
    await $('.wb-row button').last().click()
    await expect($('.wb-difference')).toContainText('8.556,18 GWh')
    await shot('04-comparacion', '.wb-difference', false)
    await $('.wb-drivers summary').click()
    await click('Partir de A')
    await p.getByRole('checkbox', { name: 'Ahorro diario' }).check()
    await align('.wb-drivers')
    await shot('05-aportes', '.wb-drivers output', false)
    await field(p, 'Seleccionar todas las vistas filtradas').check()
    await click('Preparar informe (8)')
    await shot('06-publicar', '.dialog-publish .export-options', false)
    await p.keyboard.press('Escape')
    const want = (n) => !names.length || names.includes(n)
    if (want('07-gas') || want('08-contraste')) {
      await go(1)
      await shot('07-gas', '.basis-strip')
      await click('Contrastar series')
      await shot('08-contraste', '.diag-list')
      await p.keyboard.press('Escape')
    }
    if (want('09-comercio') || want('10-matriz')) {
      await go(2)
      await shot('09-comercio', '.rd-accent')
      await click('Comparar productos')
      await visible('.rd-matrix .rd-rank')
      await align('.rd-matrix', 5)
      await shot('10-matriz', '.matrix-basis')
    }
    if (want('11-red')) {
      await go(3)
      await visible('.nw-view')
      await align('.network-study', 50)
      await shot('11-red', '.nw-lanes button')
    }
    if (want('12-mazara') || want('13-fuentes') || want('26-cobertura') || want('27-intensidad')) {
      await go(4)
      await shot('12-mazara', '.cp-metrics')
      if (want('26-cobertura') || want('27-intensidad')) {
        await click('Todos los puntos')
        await shot('26-cobertura', '.cv-table')
        await click('GWh/día')
        await field(p, 'Zona de red').selectOption('ESP')
        await field(p, 'Año de cobertura').selectOption('2026')
        await p.locator('.cv-table tr').filter({ hasText: 'Almería' }).getByRole('button').nth(9).focus()
        await shot('27-intensidad', '.cv-table')
        await p.keyboard.press('Escape')
      }
      await click('Fuentes y método')
      await shot('13-fuentes', '.source-item', true)
    }
    if (want('14-empresa')) {
      await go(5)
      await shot('14-empresa', '.rd-heading')
    }
    if (want('15-medgaz')) {
      await go('ownership')
      await $('.rd-owner').filter({ hasText: 'Naturgy' }).click()
      await $('.rd-owner').filter({ hasText: 'Criteria Caixa' }).click()
      await shot('15-medgaz', '.rd-interest')
    }
    if (want('16-corte') || want('17-semanas') || want('18-rutas')) {
      await go(6)
      await shot('16-corte', '.cp-metrics', false)
      await align('.cp-weekly', 50)
      await shot('17-semanas', '.cp-week-bars', false)
      await align('.cp-bottom', 50)
      await shot('18-rutas', '.cp-sensitivity', false)
    }
    if (want('19-calendario')) {
      await go({
        mode: 'relations',
        relations: { tab: 'corridor', point: 'ITP-00048', flowYear: 2026, flowMonth: 10 },
      })
      await $('.cp-calendar-fold').click()
      await align('.cp-calendar', 6)
      await shot('19-calendario', '.cp-ledger')
    }
    if (want('20-espana')) {
      await go({
        mode: 'relations',
        relations: {
          tab: 'corridor',
          point: 'ITP-00048',
          flowYear: 2025,
          simulation: true,
          lngAccess: 0,
        },
      })
      await align('.cp-nation', 49)
      await shot('20-espana', '.cp-weekly', false)
    }
    if (want('21-votos')) {
      await go({ mode: 'relations', relations: { tab: 'exposure', abstentions: false } })
      await click('Votos en la ONU')
      await shot('21-votos', '.rd-ga-score', false)
    }
    if (want('22-gnl')) {
      await go({
        mode: 'relations',
        relations: { tab: 'energy', energy: 'lng', origin: '', destination: '' },
      })
      await shot('22-gnl', '.rd-metrics', true)
    }
    if (want('23-sines')) {
      await go({ mode: 'compare' })
      await shot('23-sines', 'h2', true)
    }
    expect(issues).toEqual([])
    expect(operations.length).toBe(names.length || 25)
    for (const screen of operations) {
      expect(screen.ax, screen.name).toEqual([])
      expect(screen.top, screen.name).toBeLessThanOrEqual(width)
      expect(screen.height, screen.name).toBeLessThanOrEqual(height)
    }
  } catch (e) {
    console.error(e.message.slice(0, 760))
    await p.screenshot({ path: folder + '/incidencia.png' })
    process.exitCode = 1
  } finally {
    await b.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
