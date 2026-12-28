import { AxeBuilder } from '@axe-core/playwright'
import { parse } from 'csv-parse/sync'
import { test, expect, button, closeModal, download, search } from './helpers'
import { researchEdition } from './edition'

test.beforeEach(async ({ request }) => {
  await researchEdition(request)
  const { files } = await (await request.get('/editions/current.json')).json()
  if (process.env.GEOMAP_REQUIRE_RESEARCH === '1') expect(files['ob-s-es-price-index']).toBeTruthy()
  test.skip(!files['ob-s-es-price-index'], 'Edición anterior a las cestas de precios.')
})
test('Poder de compra · salarios, cestas, accesibilidad y corte exacto del cuaderno', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?vista=' + encodeURIComponent(JSON.stringify({ mode: 'observatory' })))
  await button(page, 'Poder de compra').click()
  const main = page.getByRole('region', { name: 'Poder de compra' })
  await expect(main.locator('.pc-real')).toContainText('+0,03 %')
  await expect(main.locator('.pc-ledger')).toContainText('0,77 € de 2025')
  const downloadCsv = await download(page, button(page, 'CSV'))
  const rows = parse(downloadCsv.content, { bom: true, columns: true, delimiter: ';' }) as Record<
    string,
    string
  >[]
  expect(rows).toHaveLength(25)
  expect(rows.at(-1)?.['Importe']).toBe('2531,22')
  expect(rows[0]['Precios · código y SHA-256']).toMatch(/IPC290751.*[0-9a-f]{64}/)
  const svg = (await download(page, button(page, 'SVG'))).content.toString()
  expect(svg).toContain('Poder de compra · España')
  expect(svg).toContain('ETCL67')
  await button(page, 'Tabla').click()
  await expect(page.getByRole('dialog').locator('tbody tr')).toHaveCount(25)
  await closeModal(page)
  const audit = await new AxeBuilder({ page })
    .include('.pc-analysis')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await main.getByLabel('Periodo final').selectOption('2026-Q3')
  await expect(main).toContainText('trimestres distintos')
  await main.getByLabel('Magnitud de poder de compra').selectOption('es-retirement-year')
  await main.getByLabel('Cesta de precios').selectOption('es-price-processed')
  await expect(main.locator('.pc-real')).toContainText('−1,07 %')
  await button(page, 'Fuente y método').click()
  await expect(page.getByRole('dialog')).toContainText('IPC292543')
  await expect(page.getByRole('dialog')).toContainText('pen1')
  await closeModal(page)
  await button(page, 'Guardar vista').click()
  await button(page, 'Guardar en el cuaderno').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(main.getByLabel('Cesta de precios')).toHaveValue('es-price-processed')
  await button(page, 'Mis vistas').click()
  await button(page, 'Leer cuaderno').click()
  await expect(page.locator('.reading-page')).toContainText('−1,07 %')
})
test('Poder de compra · los importes del calculador personal quedan fuera de URL, archivos y citas', async ({
  page,
}) => {
  await page.goto('/')
  const matches = await search(page, 'poder adquisitivo')
  await matches.filter({ hasText: 'Poder de compra' }).first().click()
  const main = page.getByRole('region', { name: 'Poder de compra' })
  await main.getByLabel('Magnitud de poder de compra').selectOption('money')
  await main.getByLabel('Cesta de precios').selectOption('es-price-rent')
  const input = main.getByLabel('Importe inicial para actualizar')
  await input.fill('347.829,17')
  await expect(main.locator('output')).toContainText(/394\.\d{3},/)
  expect(page.url()).not.toContain('347')
  await button(page, 'Citar esta vista').click()
  await expect(page.getByLabel('Texto de la cita')).not.toHaveValue(/347.?829/)
  await closeModal(page)
  const csv = (await download(page, button(page, 'CSV'))).content.toString()
  expect(csv).not.toMatch(/347\.?829[,.]17/)
  await input.fill('-7')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await main.getByLabel('Magnitud de poder de compra').selectOption('world')
  await main.getByLabel('País de referencia para precios').selectOption('PRT')
  await expect(input).toHaveValue('100')
  await expect(main.locator('.ob-chart-key')).toContainText('Portugal')
  await expect(main.getByLabel('Periodo final')).toHaveValue('2024')
  await button(page, 'Guardar vista').click()
  await button(page, 'Guardar en el cuaderno').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const stored = await page.evaluate(() => localStorage.getItem('geomap.notebook.v1'))
  expect(stored).toContain('purchasing')
  expect(stored).not.toMatch(/347\.?829/)
})

test('El caso de poder de compra se abre en el paso de comparación y conserva ambas cestas', async ({
  page,
}) => {
  await page.goto(
    '/?vista=' +
      encodeURIComponent(JSON.stringify({ mode: 'observatory', watch: { section: 'purchasing' } })),
  )
  await button(page, 'Investigaciones guiadas').click()
  await expect(page.getByRole('radio', { name: /Poder de compra/ })).toBeChecked()
  const outline = page.locator('.case-book li button')
  await expect(outline).toHaveCount(8)
  const json = JSON.parse(
    (await download(page, button(page, 'Descargar caso · JSON'))).content.toString(),
  )
  const pair = json.entries[2]
  expect(pair.scene.watch.income.deflator).toBe('es-price-index')
  expect(pair.pair.right.scene.watch.income.deflator).toBe('es-price-core')
  await outline.nth(2).click()
  const reading = page.locator('.reading-page')
  await expect(reading).toContainText('2,69')
  await expect(reading).toContainText('2,26')
  await button(page, 'Abrir B').click()
  await expect(page.locator('.pc-real')).toContainText('+2,29 %')
})
