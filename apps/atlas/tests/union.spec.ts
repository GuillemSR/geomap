import { test, expect, button, ready, closeModal, download, search } from './helpers'
import { parse } from 'csv-parse/sync'

test('el grupo europeo cambia al cierre, conserva el origen y permite comprobar las declaraciones', async ({
  page,
}) => {
  await page.goto('/')
  const suggestions = await search(page, 'Brexit')
  await suggestions.filter({ hasText: 'UE histórica' }).click()
  const origin = page.getByLabel('Origen del gas')
  const year = page.getByLabel('Año de importación')
  const reporter = page.getByLabel('Territorio importador')
  await expect(reporter).toHaveValue('EUH')
  await expect(page.locator('.union-note')).toContainText('Salida en 2020 · Reino Unido')
  await ready(page)
  await expect(page.locator('.headline-stat')).toContainText('9,02 %')
  await expect(page.locator('.history-readout')).toContainText('Cambio de composición')
  await expect(page.locator('.history-readout')).not.toContainText('frente a')
  await button(page, 'Ver composición').click()
  await expect(page.getByRole('dialog')).toContainText('Salidas')
  await expect(page.getByRole('link', { name: 'Historia de la UE' })).toHaveAttribute(
    'href',
    /european-union\.europa\.eu/,
  )
  await closeModal(page)
  await origin.selectOption('GBR')
  await expect(page.locator('.headline-stat')).toContainText('2,27 %')
  await year.selectOption('2019')
  await expect(page.locator('.headline-stat')).toHaveText('Socio interno')
  await expect(origin).toHaveValue('GBR')
  await expect(page.locator('.union-note')).toContainText('28 miembros')
  await page.reload()
  await expect(page.locator('.headline-stat')).toHaveText('Socio interno')
  await origin.selectOption('DZA')
  await page.locator('.members-table summary').click()
  await expect(page.locator('.members-table tbody tr')).toHaveCount(28)
  const national = await download(page, button(page, 'Importadores CSV'))
  const rows = parse<{ codigo_importador: string }>(national.content, { columns: true, bom: true })
  expect(rows).toHaveLength(28)
  expect(rows.find((r) => r.codigo_importador === 'UK')).toMatchObject({
    año: '2019',
    codigo_origen: 'DZ',
    total_nacional: '47380.347',
  })
  await year.selectOption('2022')
  await expect(page.locator('.union-note')).toContainText('0,001 millones de m³')
  await expect(page.locator('.members-table tbody tr')).toHaveCount(27)
  await year.selectOption('2024')
  await expect(page.locator('.union-note')).toContainText('0,003 millones de m³')
  await button(page, 'Investigar España').click()
  await expect(reporter).toHaveValue('ESP')
  await expect(page.locator('.headline-stat')).toHaveText('38,69 %')
  await expect(page.locator('.union-note')).toHaveCount(0)
})

test('una consulta histórica no activa otra agrupación en una edición antigua', async ({ page }) => {
  await page.goto(
    '/?v=21de7a577ada&vista=' +
      encodeURIComponent(
        JSON.stringify({ mode: 'compare', comparison: { topic: 'gas', reporter: 'EUH' } }),
      ),
  )
  await expect(page.locator('.load-error')).toContainText('no contiene el grupo')
  await button(page, 'Ver España y Argelia').click()
  await expect(page.locator('.headline-stat')).toHaveText('29,32 %')
  await expect(page.getByLabel('Territorio importador').locator('option[value="EUH"]')).toHaveCount(0)
})
