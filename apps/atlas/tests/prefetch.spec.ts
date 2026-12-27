import { test, expect, button, ready } from './helpers'

test('El enlace de comercio pide solo las tablas de su consulta en paralelo al catálogo', async ({
  page,
}) => {
  const paths: string[] = []
  const expected = ['catalogue.bin', 'gas.bin', 'market.bin', 'places.bin', 'trade-GAS.bin']
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.endsWith('.bin')) paths.push(url.pathname.split('/').pop()!)
  })
  let release!: () => void
  const pause = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/catalogue.bin', async (route) => {
    await pause
    await route.continue()
  })
  try {
    await page.goto('/?vista=' + encodeURIComponent(JSON.stringify({ mode: 'relations' })), {
      waitUntil: 'domcontentloaded',
    })
    await expect.poll(() => [...paths].sort()).toEqual(expected)
  } finally {
    release()
  }
  await ready(page)
  await expect(page.locator('.rd-accent')).toContainText('4.618 M USD')
  expect([...paths].sort()).toEqual(expected)
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /^data:image\/webp;base64,/)
  await button(page, 'Dependencia').click()
  await expect(page.locator('.rd-ga-score')).toContainText('40 coincidencias de 88')
  await expect(page.locator('.rd-accent')).toContainText('13,1 %')
  const currency = page.locator('.rd-accent')
  const slider = page.getByRole('slider', { name: /Corte simultáneo/ })
  await slider.press('Home')
  await expect(currency).toContainText('0 %')
  await slider.press('End')
  await expect(currency).toContainText('26,2 %')
  await page.getByRole('slider', { name: /Sustitución/ }).press('Home')
  await expect(currency).toContainText('32,8 %')
  await expect(page.locator('.rd-ga-score')).toContainText('40 coincidencias de 88')
  expect([...paths].sort()).toEqual(['assembly.bin', ...expected])
  const logos = await page.evaluate(
    () => performance.getEntriesByType('resource').filter((r) => r.name.endsWith('/marca.webp')).length,
  )
  expect(logos).toBe(0)
  await page.reload()
  await expect(currency).toContainText('32,8 %')
  await expect(page.locator('.rd-ga-score')).toContainText('40 coincidencias de 88')
  await button(page, 'Comercio').click()
  await expect(currency).toContainText('4.618 M USD')
  const map = page.locator('.rd-map canvas.geography')
  const snapshot = () => map.evaluate((el) => (el as HTMLCanvasElement).toDataURL())
  const initial = await snapshot()
  await page.getByLabel('Proveedor', { exact: true }).selectOption('USA')
  await expect(page.locator('.rd-heading')).toContainText('Estados Unidos → España')
  await expect.poll(async () => (await snapshot()) !== initial).toBe(true)
  const spain = await snapshot()
  await page.getByLabel('Importador', { exact: true }).selectOption('ITA')
  await expect(page.locator('.rd-heading')).toContainText('Estados Unidos → Italia')
  await expect.poll(async () => (await snapshot()) !== spain).toBe(true)
  const caption = page.locator('.rd-map figcaption')
  const previous = await caption.innerText()
  await page.getByLabel('Año', { exact: true }).selectOption('2024')
  await expect.poll(async () => (await caption.innerText()) !== previous).toBe(true)
})

test('Las investigaciones iniciales se abren antes del índice y se conserva la primera consulta escrita', async ({
  page,
}) => {
  test.setTimeout(80000)
  // Hold just this worker's messages. The WebGL workers remain unaffected.
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage
    const ours = new WeakSet<Worker>()
    let hold = true
    const queue: (() => void)[] = []
    window.addEventListener(
      'release-search',
      () => {
        hold = false
        queue.forEach((resume) => resume())
      },
      { once: true },
    )
    Worker.prototype.postMessage = function (this: Worker, value: unknown, ...args: unknown[]) {
      const payload = value as { text?: { catalogue?: unknown }; manifest?: { revision?: string } } | null
      if (typeof payload?.text?.catalogue === 'string' && payload?.manifest?.revision) {
        ours.add(this)
        document.documentElement.dataset.searchHeld = payload.manifest.revision
      }
      const deliver = () => Reflect.apply(send, this, [value, ...args])
      if (hold && ours.has(this)) queue.push(deliver)
      else deliver()
    }
  })
  await page.goto('/')
  const field = page.locator('#atlas-search')
  await expect(page.locator('html')).toHaveAttribute('data-search-held', /^[a-f0-9]{12}$/)
  await field.focus()
  await expect(page.locator('#search-list [role=option]')).toHaveCount(4)
  await expect(page.locator('#search-list')).toContainText('Gas en el Mediterráneo')
  await field.fill('WRI1023227')
  await field.press('Enter')
  await expect(page.locator('#search-list')).toHaveAttribute('aria-busy', 'true')
  await page.evaluate(() => window.dispatchEvent(new Event('release-search')))
  await expect(page.locator('#inspector-title')).toHaveText('Central de Sines')
  await expect(field).toHaveAttribute('aria-expanded', 'false')
})

test('Inventario de propiedad · flechas, Intro, recuento, cierre y recuperación de foco', async ({
  page,
}) => {
  test.setTimeout(90000)
  const view = JSON.stringify({ mode: 'relations', relations: { tab: 'ownership' } })
  await page.goto('/?vista=' + encodeURIComponent(view))
  const door = page.locator('.rd-search-door')
  const finder = page.getByRole('region', { name: 'Buscar en el inventario' })
  const field = page.getByLabel('Activo, empresa o código', { exact: true })
  await expect(door).toContainText('4.246')
  await door.press('Enter')
  await expect(field).toBeFocused()
  const items = finder.locator('.rd-adjacent')
  await field.press('ArrowDown')
  await expect(items.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(items.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(field).toBeFocused()
  await field.fill('ITP-sin-coincidencias-404')
  await expect(finder.getByRole('status')).toHaveText('0 resultados')
  await field.press('Escape')
  await expect(door).toBeFocused()
  await expect(finder).toHaveCount(0)
  await button(page, 'Oleoductos').click()
  await door.click()
  await field.fill('P0653')
  await expect(finder.getByRole('status')).toHaveText('1 resultado')
  await field.press('Enter')
  await expect(page.locator('.rd-heading')).toContainText('Druzhba')
  await expect(door).toBeFocused()
  await button(page, 'Centrales eléctricas').click()
  await expect(door).toContainText('34.936')
  await door.click()
  await field.fill('WRI1023227')
  await expect(finder.getByRole('status')).toHaveText('1 resultado')
  await button(page, 'Cerrar buscador').click()
  await expect(door).toBeFocused()
})

test('Sines encabeza la búsqueda de centrales y el panel cubre el separador sin perder el foco al paginar', async ({
  page,
}) => {
  test.setTimeout(80000)
  const view = JSON.stringify({
    mode: 'relations',
    relations: { tab: 'ownership', sector: 'plant', asset: 'WRI1023227' },
  })
  await page.goto('/?vista=' + encodeURIComponent(view))
  const door = page.locator('.rd-search-door')
  await expect(door).toContainText('34.936')
  await door.click()
  const finder = page.locator('.rd-finder')
  const field = finder.getByLabel('Activo, empresa o código', { exact: true })
  const choices = finder.locator('.rd-adjacent')
  await expect(choices).toHaveCount(24)
  await expect(page.locator('.desk-divider').first()).toBeVisible()
  const unobstructed = await finder.evaluate((el) => {
    const div = document.querySelector('.desk-divider')!.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    const x = div.x + div.width / 2
    const y = (Math.max(b.top, div.top) + Math.min(b.bottom, div.bottom)) / 2
    return (
      x > b.left &&
      x < b.right &&
      y > div.top &&
      y < b.bottom &&
      el.contains(document.elementFromPoint(x, y))
    )
  })
  expect(unobstructed).toBe(true)
  await choices.last().press('ArrowDown')
  await expect(finder.locator('.rd-more')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(choices).toHaveCount(48)
  await expect(choices.nth(24)).toBeFocused()
  await field.fill('Sines')
  await expect(choices).toHaveCount(1)
  await expect(choices.first()).toContainText('WRI1023227')
  await expect(finder.locator('.rd-rank-list')).toHaveJSProperty('scrollTop', 0)
  await field.fill('Portugal produçao')
  await expect(choices.first()).toContainText('Portugal')
  await field.fill('Central de Sines')
  await expect(choices).toHaveCount(1)
  await field.press('Enter')
  await expect(door).toBeFocused()
  await door.click()
  await expect(choices).toHaveCount(24)
  await page.locator('.rd-heading h2').first().click()
  await expect(finder).toHaveCount(0)
})

test('Preparar una sección con ratón o teclado no altera la consulta ni descarga sus tablas', async ({
  page,
}) => {
  const paths: string[] = []
  const scripts: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.endsWith('.bin')) paths.push(pathname.split('/').pop()!)
    if (pathname.endsWith('.js')) scripts.push(pathname)
  })
  await page.goto('/')
  await ready(page)
  const before = page.url()
  const header = page.locator('#inspector-title')
  const box = await header.boundingBox()
  const summary = await header.innerText()
  const atlas = await page.locator('canvas[data-ready=true]').elementHandle()
  const relations = button(page, 'Relaciones')
  const compare = button(page, 'Comparar')
  const has = (name: string) => scripts.some((path) => path.includes('/' + name + '-'))
  expect(has('RelationsDesk')).toBe(false)
  expect(has('Compare')).toBe(false)
  await relations.hover()
  await expect.poll(() => has('RelationsDesk')).toBe(true)
  await compare.focus()
  await expect.poll(() => has('Compare')).toBe(true)
  await expect(compare).toBeFocused()
  await expect(header).toHaveText(summary)
  expect(page.url()).toBe(before)
  expect(has('Notebook')).toBe(false)
  expect([...paths].sort()).toEqual(['catalogue.bin', 'places.bin'])
  expect(await header.boundingBox()).toEqual(box)
  expect(await atlas!.evaluate((n) => n.isConnected)).toBe(true)
  await relations.click()
  await expect(page.locator('.rd-accent')).toContainText('4.618 M USD')
  await ready(page)
  expect(scripts.filter((s) => s.includes('/RelationsDesk-'))).toHaveLength(1)
  await button(page, 'Comparar').click()
  await expect(page.getByLabel('Tema de comparación')).toBeVisible()
  expect(scripts.filter((s) => s.includes('/Compare-'))).toHaveLength(1)
})
