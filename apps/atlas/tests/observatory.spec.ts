import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { researchEdition } from './edition'

test.beforeEach(({ request }) => researchEdition(request))

async function open(page: Page) {
  await page.goto('/?vista={}')
  await page.getByRole('button', { name: 'Observatorio', exact: true }).first().click()
  const main = page.getByRole('main', { name: 'Observatorio nacional' })
  await expect(main.getByRole('heading', { name: /España/, level: 1 })).toBeVisible()
  return main
}
async function place(page: Page, query: string, code: string) {
  await page.getByRole('button', { name: 'Cambiar territorio', exact: true }).click()
  const layer = page.getByRole('dialog', { name: 'Elegir territorio' })
  await layer.getByRole('textbox', { name: 'Buscar territorio' }).fill(query)
  await layer
    .getByRole('button')
    .filter({ has: page.getByText(code, { exact: true }) })
    .first()
    .click()
  await expect(layer).toBeHidden()
}

test('la apertura nacional conserva los temas y las fuentes de cada serie', async ({ page }) => {
  const main = await open(page)
  const rail = main.getByRole('navigation', { name: 'Temas del Observatorio' })
  for (const name of [
    'Cuentas nacionales',
    'Precios',
    'Fiscalidad',
    'Sector público',
    'Población',
    'Vivienda',
    'Energía',
    'Medio ambiente',
  ]) {
    await expect(rail.getByRole('button', { name: new RegExp(name) })).toBeVisible()
  }
  await expect(
    main.getByRole('region', { name: 'Indicadores destacados' }).getByRole('button'),
  ).toHaveCount(5)
  await main.getByRole('button', { name: 'Fuente y método' }).click()
  const layer = page.getByRole('dialog')
  await expect(layer).toContainText('Cómo se interpreta')
  await layer.getByText(/Archivos de origen/).click()
  await expect(layer.locator('code').first()).toHaveText(/^[0-9a-f]{64}$/)
  await page.keyboard.press('Escape')
  await expect(layer).toBeHidden()
  const result = await new AxeBuilder({ page })
    .include('.ob-layout')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(result.violations).toEqual([])
})

test('búsqueda de municipios, comarcas y provincias con ceros iniciales', async ({ page }) => {
  const main = await open(page)
  await place(page, '08019', '08019')
  await expect(main.locator('h1')).toContainText('Barcelona')
  await expect(main.locator('.ob-iso')).toHaveText('08019')
  await main.getByRole('button', { name: 'Mapa y ranking' }).click()
  await expect(main.getByRole('table')).toBeVisible()
  await main.getByRole('searchbox', { name: 'Filtrar clasificación' }).fill('08019')
  await expect(main.locator('tbody tr')).toHaveCount(1)
  await expect(main.locator('tbody')).toContainText('Barcelona')
  await expect(main.locator('canvas')).toBeVisible()
  await place(page, 'Barcelonès', '13')
  await expect(main.locator('h1')).toContainText('Barcelonès')
  await place(page, '01001', '01001')
  await expect(main.locator('.ob-iso')).toHaveText('01001')
  await page.reload()
  await expect(page.locator('.ob-iso')).toHaveText('01001')
})

test('dos países, fechas comunes, datos descargables y comparación por índice', async ({ page }) => {
  const main = await open(page)
  await main.getByRole('button', { name: 'Catálogo de series' }).click()
  await main.getByRole('textbox', { name: 'Buscar series' }).fill('NY.GDP.PCAP.PP.KD')
  await expect(main.locator('tbody tr')).toHaveCount(1)
  await main.locator('tbody th button').click()
  await main.getByRole('button', { name: 'Añadir referencia' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Portugal')
  await dialog.getByRole('button', { name: /PRT Portugal/ }).click()
  await expect(main.getByRole('button', { name: 'Quitar Portugal' })).toBeVisible()
  await expect(main.getByRole('combobox', { name: 'Periodo de referencia' })).toHaveValue('common')
  await main.getByRole('button', { name: 'Base 100' }).click()
  await expect(main.locator('.ob-figure-caption')).toContainText('= 100')
  await main.getByRole('button', { name: 'Tabla histórica' }).click()
  await expect(dialog.getByRole('table')).toContainText('Portugal')
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Exportar CSV' }).click()
  const stream = await (await download).createReadStream()
  const content = []
  for await (const chunk of stream) content.push(chunk)
  const text = Buffer.concat(content).toString('utf-8')
  for (const s of ['NY.GDP.PCAP.PP.KD', 'ESP', 'PRT', 'Banco Mundial', 'SHA-256'])
    expect(text).toContain(s)
  await page.keyboard.press('Escape')
  await main.getByRole('button', { name: 'Mapa y ranking' }).click()
  await main.getByRole('button', { name: 'UE-27' }).click()
  await expect(main.locator('.ob-rank tbody tr')).toHaveCount(27)
})

test('pirámides nacionales e internacionales sin mezclar fuentes', async ({ page }) => {
  const main = await open(page)
  await main.getByRole('button', { name: 'Pirámide', exact: true }).click()
  await expect(main.getByRole('group', { name: /Población por grupos/ }).getByRole('button')).toHaveCount(
    21,
  )
  const rows = main.getByRole('group', { name: /Población por grupos/ }).getByRole('button')
  await rows.nth(5).focus()
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(6)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(rows.first()).toBeFocused()
  await page.keyboard.press('End')
  await expect(rows.last()).toBeFocused()
  await main.getByRole('button', { name: 'Banco Mundial', exact: true }).click()
  await expect(main.getByRole('group', { name: /Población por grupos/ }).getByRole('button')).toHaveCount(
    17,
  )
  await main.getByRole('button', { name: 'Personas', exact: true }).click()
  await main.getByRole('button', { name: 'Tabla por edades' }).click()
  await expect(page.getByRole('dialog').getByRole('table')).toContainText('80+')
})

test('la aplicación cabe a resoluciones de escritorio', async ({ page }) => {
  const main = await open(page)
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(main.locator('h1')).toBeVisible()
    const issues = await main.evaluate((root) =>
      Array.from(root.querySelectorAll('.ob-content,.ob-rail,.ob-kpis,.ob-chart,.ob-side'))
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.className),
    )
    expect(issues).toEqual([])
  }
})

test('un cruce conserva las dos fuentes y permite descargar la cita', async ({ page }) => {
  const main = await open(page)
  await main.getByRole('button', { name: 'Cruzar indicadores' }).click()
  const scope = main.getByRole('region', { name: 'Cruce de indicadores' })
  await expect(scope.getByRole('heading', { name: /pares completos/ })).toBeVisible()
  const x = scope.getByRole('button', { name: /Cambiar serie X/ })
  const y = scope.getByRole('button', { name: /Cambiar serie Y/ })
  const before = await x.getAttribute('aria-label')
  await scope.getByRole('button', { name: 'Intercambiar ejes' }).click()
  await expect(y).toHaveAttribute('aria-label', before!.replace('serie X', 'serie Y'))
  await main.getByRole('button', { name: 'Citar esta vista' }).click()
  const layer = page.getByRole('dialog', { name: 'Citar esta vista' })
  const note = await layer.getByRole('textbox', { name: 'Texto de la cita' }).inputValue()
  expect(note).toContain('Correlación')
  expect(note).toContain('X · ')
  expect(note).toContain('Y · ')
  expect(note).toContain('GeoMap 6.0')
  expect(note.match(/https:/g)?.length).toBeGreaterThanOrEqual(2)
  const download = page.waitForEvent('download')
  await layer.getByRole('button', { name: 'TXT' }).click()
  const out = await download
  expect(out.suggestedFilename()).toMatch(/^GeoMap-cita-ESP-[0-9a-f]{12}\.txt$/)
  const stream = await out.createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  expect(Buffer.concat(chunks).toString('utf-8').trim()).toEqual(note.trim())
  await page.keyboard.press('Escape')
  await expect(layer).toBeHidden()
})

test('desde la serie nacional se elige expresamente una fuente común para España y sus vecinos', async ({
  page,
}) => {
  const main = await open(page)
  const chart = main.getByRole('region', { name: 'Evolución y comparaciones' })
  await expect(chart).toContainText('INE')
  await chart.getByRole('button', { name: 'Comparar con otros países' }).click()
  const modal = page.getByRole('dialog', { name: 'Comparar con otros países' })
  const route = modal.getByRole('button', { name: /Crecimiento real del PIB.*FMI/ })
  await expect(route).toContainText('España / Portugal / Francia')
  await expect(route).toContainText('Anual')
  await route.click()
  await expect(modal).toBeHidden()
  await expect(chart).toContainText('FMI')
  for (const name of ['Portugal', 'Francia'])
    await expect(chart.getByRole('button', { name: 'Quitar ' + name })).toBeVisible()
  await expect(main.getByRole('combobox', { name: 'Periodo de referencia' })).toHaveValue('common')
  await page.reload()
  await expect(main.getByRole('button', { name: 'Quitar Francia' })).toBeVisible()
  await expect(chart).toContainText('FMI')
})
test('el cuaderno reabre la consulta autonómica con sus propias fuentes', async ({ page }) => {
  const vista = {
    mode: 'observatory',
    watch: { area: 'A09', id: 'es-cpi', section: 'series', at: '2025-11' },
  }
  const resources: string[] = []
  page.on('request', (r) => resources.push(r.url()))
  await page.goto('/?vista=' + encodeURIComponent(JSON.stringify(vista)))
  await expect(page.locator('.ob-layout h1')).toContainText('Cataluña')
  expect(resources.some((url) => url.includes('/assets/maplibre-'))).toBe(false)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Guardar vista')
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue(/Cataluña · Inflación general/)
  await click('Guardar en el cuaderno')
  await click('Mis vistas')
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Fuentes de la vista', { exact: true }).click()
  await expect(dialog).toContainText('IPC294107')
  await click('Leer cuaderno')
  await expect(page.locator('.reading-page')).toContainText('nov 2025')
  await expect(page.locator('.reading-page')).not.toContainText('Potencia histórica')
})
