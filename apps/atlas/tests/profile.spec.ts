import { test, expect, search, button, ready, closeModal, download } from './helpers'
import { parse } from 'csv-parse/sync'

test('Argelia, gas declarado por España, fuentes, CSV y retorno al país', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  const countries = await search(page, 'Argelia')
  await countries.filter({ hasText: 'África' }).first().click()
  const profile = page.getByRole('complementary', { name: 'Ficha de país' })
  await expect(profile).toContainText('Argelia')
  await expect(profile).toContainText('38,69 % de lo importado por España')
  await button(page, 'Fuentes del país').click()
  await expect(page.getByRole('dialog')).toContainText('Argelia → España')
  await expect(page.getByRole('dialog')).toContainText('11.669,922 de 30.166,274')
  await closeModal(page)
  const file = await download(page, button(page, 'Ficha CSV'))
  const facts = parse(file.content, { columns: true, bom: true }) as Record<string, string>[]
  expect(facts.find((i) => i.desglose === 'España')).toMatchObject({
    codigo: 'DZA',
    periodo: '2024',
    valor: '11669.922',
    denominador: '30166.274',
  })
  await profile
    .getByRole('button', { name: /España/ })
    .first()
    .click()
  await expect(page.getByLabel('Territorio importador')).toHaveValue('ESP')
  await expect(page.getByLabel('Origen del gas')).toHaveValue('DZA')
  await expect(page.locator('.headline-stat')).toContainText('38,69 %')
  await button(page, 'Explorar').click()
  await page.reload()
  await ready(page)
  await expect(profile).toContainText('Destinos del gas')
  await button(page, 'Cerrar ficha de país').click()
  await expect(profile).toHaveCount(0)
  await button(page, 'Argelia').click()
  await expect(profile).toBeVisible()
})

test('Chile, consulta de extracción y apertura de la comparación de cobre con Perú', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  const suggestions = await search(page, 'Chile')
  await suggestions.filter({ hasText: 'Sudamérica' }).first().click()
  const copper = page.locator('.country-profile .profile-row').filter({ hasText: 'Cobre' })
  await expect(copper).toContainText('5.300 miles de t')
  await copper.click()
  await expect(page.getByLabel('Primer productor')).toHaveValue('CHL')
  await expect(page.getByLabel('Segundo productor')).toHaveValue('PER')
  await expect(page.getByLabel('Año de producción')).toHaveValue('2025')
  await expect(page.locator('.market-panel')).toContainText('2.700')
})

test('desde un puerto se puede abrir el país y ampliar el caso al inventario', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await button(page, 'Portugal').click()
  await expect(page.locator('#profile-title')).toHaveText('Portugal')
  await page.goBack()
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
  await button(page, 'Cerrar ficha').click()
  await expect(page.locator('.pilot-scope')).toContainText('Solo Sines')
  await button(page, 'Ver inventario').click()
  await expect(page.locator('.context-summary')).toContainText('36.017 resultados')
  await button(page, 'Opciones de mapa').click()
  await page.getByLabel('Atajos de una tecla').uncheck()
  await page.reload()
  await ready(page)
  await page.keyboard.press('t')
  await expect(page.locator('.result-table')).toHaveCount(0)
  await button(page, 'Opciones de mapa').click()
  await expect(page.getByLabel('Atajos de una tecla')).not.toBeChecked()
  await page.getByLabel('Atajos de una tecla').check()
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await expect(page.locator('.result-table')).toBeVisible()
})
