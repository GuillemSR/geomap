const { ready, browser, context, urls, button, field, save, expect } = require('./core.cjs')
const result = {}
async function audit(build) {
  const b = await browser(build === 'desk')
  try {
    const c = await context(b, 1366, 768),
      p = await c.newPage()
    const info = (result[build] = { dialogs: [], errors: [] })
    p.on('pageerror', (e) => info.errors.push(e.message.slice(0, 200)))
    await p.goto(urls[build] + '?vista=' + encodeURIComponent(JSON.stringify({ mode: 'relations' })))
    await ready(p, true)
    const focus = () =>
      p.evaluate(() => {
        const n = document.activeElement
        return (
          n.getAttribute('aria-label') ||
          n.title ||
          (n.tagName === 'BODY' ? 'body' : n.innerText.slice(0, 38))
        )
      })
    const key = (k) => p.keyboard.press(k)
    const btn = (s) => button(p, s)
    const sel = (s) => field(p, s)
    for (const label of [
      'Fuentes y método',
      'Mis vistas',
      'Guardar vista',
      'Exportar',
      'Compartir vista',
    ]) {
      for (const method of ['Escape', 'button']) {
        await btn(label).focus()
        const before = await focus()
        await key('Enter')
        await p.getByRole('dialog').waitFor()
        await p.waitForTimeout(100)
        const start = await focus()
        if (method === 'Escape') await key('Escape')
        else await btn('Cerrar diálogo').click()
        await p.getByRole('dialog').waitFor({ state: 'detached' })
        await p.waitForTimeout(100)
        const end = await focus()
        await key('Tab')
        info.dialogs.push({ method, label, before, start, end, next: await focus() })
      }
    }
    console.log(
      build,
      info.dialogs.map((d) => d.end),
    )
    await btn('Dependencia').click()
    await btn('Votos en la ONU').click()
    await btn('Solo sí o no').click()
    const dots = p.locator('.rd-ga-dot')
    await dots.nth(1).waitFor()
    await p.waitForTimeout(400)
    const report = () =>
      dots.evaluateAll((dots) => {
        const items = dots.map((d) => {
          const r = d.getBoundingClientRect(),
            x = r.left + r.width / 2,
            y = r.top + r.height / 2
          const shown = document.elementFromPoint(x, y)
          const targets = new Set()
          for (let dx = -Math.floor(r.width / 2) + 1; dx < r.width / 2; dx += 1.5)
            for (let dy = -Math.floor(r.height / 2) + 1; dy < r.height / 2; dy += 1.5)
              if (document.elementFromPoint(x + dx, y + dy) === d) targets.add(dx + ',' + dy)
          return {
            country: d.getAttribute('aria-label').split(' · ')[0],
            w: r.width,
            h: r.height,
            x,
            y,
            onTop: shown === d,
            overlap: shown?.getAttribute('aria-label'),
            hits: targets.size,
            tab: d.tabIndex,
          }
        })
        return {
          count: items.length,
          centersCovered: items.filter((i) => !i.onTop).length,
          unreachableInGrid: items.filter((i) => !i.hits).length,
          items,
        }
      })
    info.scatter = await report()
    await p.locator('.rd-ga-dot[tabindex="0"]').focus()
    const sequence = []
    for (let i = 0; i < 27; i++) {
      sequence.push(await focus())
      await key('ArrowRight')
    }
    info.keyboard = { labels: sequence, unique: new Set(sequence).size }
    await sel('Escala logarítmica en X').check()
    await p.waitForTimeout(200)
    info.log = await report()
    await btn('Lista').click()
    info.list = await p
      .locator('[aria-label="Comercio y votaciones de todos los socios"]')
      .evaluate((n) => n.querySelectorAll('button').length)
    await btn('Comercio').click()
    await btn('Comparar').click()
    await sel('Tema de comparación').selectOption({ label: 'Importaciones de gas natural' })
    await sel('Territorio importador').selectOption('ITA')
    await sel('Año de importación').selectOption('2024')
    await p.waitForTimeout(180)
    info.beforeTrade = await p
      .locator('h1')
      .first()
      .ariaSnapshot()
      .then((s) => s.split('\n')[0])
    await btn('Relaciones').click()
    await p.locator('.rd-metrics').waitFor()
    info.afterTrade = {
      market: await sel('Importador').inputValue(),
      year: await sel('Año').inputValue(),
      topic: await p.locator('h2').first().innerText(),
    }
    console.log(
      'puntos',
      info.scatter.centersCovered,
      info.log.centersCovered,
      info.keyboard.unique,
      info.list,
      info.beforeTrade,
      info.afterTrade,
    )
  } finally {
    save('metrics/access.json', result)
    await b.close()
  }
}
audit('desk')
  .then(() => audit('html'))
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
