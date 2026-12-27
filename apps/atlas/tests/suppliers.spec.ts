import { parse } from 'csv-parse/sync'
import { test, expect, button, closeModal, download, search, save, toTopic } from './helpers'

test('dos mapas de gas, operaciones sincronizadas e independientes y conservación de las cámaras', async ({
  page,
}) => {
  test.setTimeout(110_000)
  await page.goto('/')
  const matches = await search(page, 'gas ruso en la UE')
  await matches.first().click()
  const maps = page.locator('.supplier-maps canvas[data-ready=true]')
  await expect(maps).toHaveCount(2)
  await expect(page.locator('.supplier-figure')).toHaveText(['44,05 %', '13,62 %'])
  await expect(page.locator('.supplier-conclusion')).toContainText('-30,44 pp')
  await button(page, 'Ver cálculo').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('153.225,519')
  await expect(dialog).toContainText('37.843,285')
  await closeModal(page)
  await button(page, 'Exportar').click()
  const file = await download(page, page.getByRole('button', { name: /Datos · CSV/ }))
  const values = parse<{
    destacado: string
    codigo_origen: string
    volumen_inicial: string
    cuota_final_pct: string
    cambio_pp: string
  }>(file.content, { bom: true, columns: true })
  const russia = values.find((v) => v.destacado === 'sí')!
  expect(russia.codigo_origen).toBe('RU')
  expect(russia.volumen_inicial).toBe('153225.519')
  expect(+russia.cuota_final_pct).toBeCloseTo(13.6155, 4)
  expect(+russia.cambio_pp).toBeCloseTo(-30.4361, 3)
  expect(values).toHaveLength(await page.locator('.supplier-table tbody tr').count())
  const image = await download(page, page.getByRole('button', { name: /Mapa · PNG/ }))
  expect(image.content.readUInt32BE(16)).toBeGreaterThan(1240)
  expect(image.content.readUInt32BE(20)).toBeGreaterThan(480)
  await closeModal(page)
  const controls = button(page, 'Acercar')
  const sync = button(page, 'Sincronizar mapas')
  const scale = page.locator('.supplier-maps .map-scale')
  const camera = () => JSON.parse(new URL(page.url()).searchParams.get('vista')!).comparison
  const unit = await scale.first().textContent()
  await controls.last().click()
  await expect.poll(() => camera().camera?.zoom).toBeGreaterThan(1)
  await expect(scale.first()).not.toHaveText(unit!)
  await expect(scale.last()).toHaveText((await scale.first().textContent())!)
  const firstZoom = camera().camera.zoom
  await sync.click()
  await expect(sync).toHaveAttribute('aria-pressed', 'false')
  await controls.last().click()
  await expect.poll(() => camera().secondCamera.zoom).toBeGreaterThan(firstZoom + 0.9)
  expect(camera().camera.zoom).toBe(firstZoom)
  const independent = camera()
  await save(page, 'Dos fechas y dos cámaras', 'Hipótesis sin publicar')
  await page.reload()
  await expect(maps).toHaveCount(2)
  expect(camera()).toEqual(independent)
  await expect(scale.first()).not.toHaveText((await scale.last().textContent())!)
  await sync.click()
  await expect(scale.last()).toHaveText((await scale.first().textContent())!)
  await page.getByRole('button', { name: 'Noruega', exact: true }).click()
  await expect(page.getByLabel('Origen destacado')).toHaveValue('NOR')
  await button(page, 'Abrir 2024').click()
  await expect(page.getByLabel('Año de importación')).toHaveValue('2024')
  await expect(page.getByLabel('Origen del gas')).toHaveValue('NOR')
  await expect(page.locator('.headline-stat')).toContainText('30,47 %')
})

test('dos periodos en la UE histórica suprimen diferencias durante el Brexit', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Comparar').click()
  await toTopic(page, 'gas')
  await button(page, 'Comparar dos años').click()
  await expect(page.getByLabel('Año inicial')).toHaveValue('2023')
  await expect(page.getByLabel('Año final')).toHaveValue('2024')
  await page.getByLabel('Territorio importador').selectOption('EUH')
  await page.getByLabel('Año inicial').selectOption('2019')
  await page.getByLabel('Año final').selectOption('2020')
  await page.getByLabel('Origen destacado').selectOption('GBR')
  await expect(page.locator('.supplier-figure')).toHaveText(['Socio interno', '2,27 %'])
  await expect(page.locator('.supplier-conclusion')).toContainText('Cambió la composición')
  await expect(
    page.locator('.supplier-table tbody tr td:last-child').filter({ hasNotText: '—' }),
  ).toHaveCount(0)
  await button(page, 'Exportar').click()
  const file = await download(page, page.getByRole('button', { name: /Datos · CSV/ }))
  const values = parse<{ cambio_pp: string; limite: string }>(file.content, { bom: true, columns: true })
  expect(values.length).toBeGreaterThan(10)
  expect(values.every((v) => v.cambio_pp === '' && v.limite.includes('2020'))).toBe(true)
  await closeModal(page)
  await page.setViewportSize({ width: 640, height: 390 })
  await expect(page.getByLabel('Año final')).toBeVisible()
  expect(
    await page.locator('.comparison-body').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThan(3)
})
