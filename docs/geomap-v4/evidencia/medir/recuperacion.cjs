const { ready, browser, context, save, button, field, urls, path, fs, expect } = require('./core.cjs')
const { AxeBuilder } = require('@axe-core/playwright')
const results = { steps: [], errors: [] }
const folder = path.resolve('test-results', 'mediciones', 'recuperacion')
fs.mkdirSync(folder, { recursive: true })
async function snap(p, id) {
  await p.evaluate(() => document.fonts.ready)
  await p.mouse.move(7, 4)
  await p.screenshot({ path: path.join(folder, id + '.png'), animations: 'disabled' })
  const state = await p.evaluate(() => {
    const c = document.querySelector('[data-engine] canvas[data-ready=true]')
    const nav = document.querySelector('.engine-choice')
    const g = (v) => [v?.clientWidth, v?.scrollWidth]
    return {
      width: g(document.documentElement),
      panel: g(nav),
      focus: document.activeElement?.tagName,
      minimum: document.querySelector('.number-pair input')?.value,
      count: document.querySelector('.panel footer button')?.textContent,
      renderer: document.querySelector('[data-engine]')?.dataset.engine,
      canvas: g(c),
      title: document.querySelector('#inspector-title')?.textContent,
      alt: document.querySelector('.try-map')?.textContent,
      size: document.querySelector('.map-scale')?.textContent,
      overflow: [
        ...document.querySelectorAll(
          '.panel .map-options button,.map-recovery button,.engine-choice button,.map-engine p',
        ),
      ]
        .filter((n) => n.scrollWidth > n.clientWidth + 1)
        .map((n) => n.innerText),
    }
  })
  const ax = (
    await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary])])
  results.steps.push({ id, state, ax })
  save('recuperacion.json', results)
  console.log(id, JSON.stringify(state).slice(0, 240), 'axe', JSON.stringify(ax).slice(0, 350))
}
async function trial(gl, width, height) {
  const b = await browser(gl)
  const ctx = await context(b, width, height)
  const p = await ctx.newPage()
  const file = (gl ? 'gl' : 'disabled') + '-' + width
  p.setDefaultTimeout(28000)
  p.on('pageerror', (err) => results.errors.push([file, err.message]))
  p.on('response', (resp) => {
    if (resp.status() >= 400) results.errors.push([file, resp.url(), resp.status()])
  })
  try {
    await p.goto(urls.desk)
    if (!gl) {
      await expect(p.locator('.result-table tbody tr')).toHaveCount(2)
      await snap(p, file + '-a')
      await button(p, 'Usar mapa 2D').click()
      await p.locator('[data-engine=canvas] canvas[data-ready=true]').waitFor()
      await ready(p)
      await snap(p, file + '-b')
      await p.reload()
      await p.locator('[data-engine=canvas] canvas[data-ready=true]').waitFor()
    }
    await ready(p)
    await button(p, 'Opciones de mapa').click()
    await snap(p, file + '-panel')
    if (gl) {
      const view = p.url()
      await button(p, 'Mapa 2D').press('Enter')
      await p.locator('[data-engine=canvas] canvas[data-ready=true]').waitFor()
      await ready(p)
      await snap(p, file + '-switch')
      expect(p.url()).toEqual(view)
    }
    await button(p, 'Ver el mundo').click()
    await button(p, 'Filtros').click()
    await field(p, 'Mínimo · MW').fill('500')
    await expect(field(p, 'Mínimo · MW')).toHaveValue('500')
    await expect(p.locator('.panel footer button')).toHaveText('Ver 4.315 resultados')
    await p.waitForLoadState('networkidle')
    await ready(p)
    await snap(p, file + '-world')
  } finally {
    await ctx.close()
    await b.close()
  }
}
async function run() {
  await trial(false, 1280, 720)
  await trial(true, 1440, 900)
  await trial(false, 1920, 1080)
  expect(results.steps).toHaveLength(11)
  expect(results.errors).toEqual([])
  expect(results.steps.flatMap((x) => x.ax)).toEqual([])
  expect(results.steps.flatMap((x) => x.state.overflow)).toEqual([])
}
run().catch((e) => {
  console.error(e.message.slice(0, 350), e.stack.split('\n').slice(-2))
  process.exitCode = 1
})
