import { test, expect, button, ready, closeModal, download, toTopic } from './helpers'
import { parse } from 'csv-parse/sync'

test('entradas mensuales, cuotas separadas, descarga y contraste con la cifra anual', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Comparar').click()
  await toTopic(page, 'gas')
  await button(page, 'Contrastar con la serie mensual').click()
  await ready(page)
  const result = page.locator('.monthly-stat')
  await expect(button(page, 'Total')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'GNL').click()
  await expect(result).toContainText('8,05 %')
  await button(page, 'Cálculo mensual').click()
  await expect(page.getByRole('dialog')).toContainText('G3200')
  await expect(page.getByRole('dialog')).toContainText('1.983,733')
  await closeModal(page)
  await button(page, 'No licuado').click()
  await expect(result).toContainText('79,46 %')
  await page.locator('.monthly-columns button').nth(3).click()
  await expect(result).toContainText('Abril de 2023')
  await expect(result).toContainText('82,48 %')
  await page.reload()
  await expect(result).toContainText('82,48 %')
  await button(page, 'Exportar').click()
  const file = await download(page, page.getByRole('button', { name: /Datos · CSV/ }))
  const values = parse(file.content, { columns: true, bom: true }) as Record<string, string>[]
  expect(values).toHaveLength(12)
  expect(values.filter((row) => row.seleccion === 'sí')).toHaveLength(1)
  expect(values[3]).toMatchObject({
    mes: '2023-04',
    codigo_socio: 'DZ',
    codigo_declarante: 'ES',
    gas_G3000: '911.446',
    GNL_G3200: '292.533',
    gas_menos_GNL: '618.913',
    total_menos_GNL: '750.339',
  })
  await closeModal(page)
  await button(page, 'Ver los doce meses').click()
  await expect(page.locator('.monthly-jump')).toContainText('10.340,177')
  await expect(page.locator('.monthly-jump')).toContainText('10.418,157')
  await button(page, 'Consultar serie anual').click()
  await expect(page.locator('.headline-stat')).toContainText('29,32 %')
})

test('meses incompletos, controles de incoherencias y edición anterior sin detalle mensual', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Comparar').click()
  await toTopic(page, 'monthly')
  const result = page.locator('.monthly-stat')
  await page.getByLabel('Año de entradas').selectOption('2020')
  await expect(result).toContainText('No calculable')
  await expect(result).toContainText('7/12 del socio')
  await page.getByLabel('Declarante mensual').selectOption('EU27')
  await page.getByLabel('Socio mensual').selectOption('USA')
  await page.getByLabel('Año de entradas').selectOption('2025')
  await button(page, 'No licuado').click()
  await expect(result).toContainText('GNL supera al gas total')
  await expect(result).toContainText('No calculable')
  await page.goto('/?v=57accfeb4b97')
  await button(page, 'Comparar').click()
  await toTopic(page, 'gas')
  await expect(page.getByLabel('Tema de comparación').locator('option[value="monthly"]')).toHaveCount(0)
  await expect(page.locator('.headline-stat')).toContainText('29,32 %')
})
