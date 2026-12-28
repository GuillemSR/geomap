import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { researchEdition } from './edition'

test.beforeEach(({ request }) => researchEdition(request))

async function open(page: Page) {
  await page.goto('/?vista={}')
  await page.getByRole('button', { name: 'Laboratorio', exact: true }).first().click()
  const main = page.getByRole('main', { name: 'Laboratorio de investigación' })
  await expect(main.getByRole('heading', { name: 'Dependencia energética', level: 1 })).toBeVisible()
  return main
}
test('el Laboratorio comparte el año, revisa las fuentes e intercambia los países', async ({ page }) => {
  const main = await open(page)
  const table = main.getByRole('region', { name: 'Indicadores comparables' })
  await expect(table.getByRole('row')).toHaveCount(6)
  await expect(table.getByRole('columnheader', { name: 'España' })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'Portugal' })).toBeVisible()
  await main.getByRole('button', { name: 'Intercambiar países' }).click()
  await expect(main.getByRole('button', { name: 'País de estudio · Portugal' })).toBeVisible()
  await main.getByRole('combobox', { name: 'Grupo de referencia' }).selectOption('eu')
  await expect(table).toContainText('de 27')
  await table.getByRole('button', { name: /Fuente de Importaciones netas de energía/ }).click()
  const source = page.getByRole('dialog', {
    name: 'Importaciones netas de energía',
  })
  await expect(source).toContainText('Banco Mundial')
  await page.keyboard.press('Escape')
  await expect(source).toBeHidden()
  const results = await new AxeBuilder({ page })
    .include('.lab-layout')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(results.violations).toEqual([])
})
test('un escenario deja constancia de los supuestos aunque se recargue la página', async ({ page }) => {
  const main = await open(page)
  await main.getByRole('button', { name: /Deuda y presupuesto/ }).click()
  await main.getByRole('button', { name: 'Simular', exact: true }).click()
  const variation = main.getByRole('slider', {
    name: 'Subida del tipo de interés',
  })
  await variation.focus()
  await variation.press('Home')
  await variation.press('ArrowRight')
  await expect(variation).toHaveValue('25')
  await main.getByRole('button', { name: 'Citar', exact: true }).click()
  const citation = page.getByRole('dialog', { name: 'Citar el estudio' })
  await expect(citation).toContainText('Hipótesis')
  await expect(citation).toContainText('25 pb')
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(variation).toHaveValue('25')
  const download = page.waitForEvent('download')
  await main.getByRole('button', { name: 'CSV', exact: true }).click()
  const csv = await download
  expect(csv.suggestedFilename()).toContain('laboratorio-ESP-debt-')
  const stream = await csv.createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  const content = Buffer.concat(chunks).toString('utf-8')
  expect(content).toContain('resultado teórico')
  expect(content).toContain('25 pb')
  await main.getByRole('button', { name: 'Restablecer' }).click()
  await expect(variation).toHaveValue('200')
})
test('las dieciséis investigaciones se pueden recorrer y abrir en el Observatorio', async ({ page }) => {
  const main = await open(page)
  const menu = main.getByRole('navigation', { name: 'Estudios del Laboratorio' }).getByRole('button')
  await expect(menu).toHaveCount(16)
  for (const button of await menu.all()) {
    const name = await button.locator('span').innerText()
    await button.click()
    await expect(main.getByRole('heading', { name, level: 1, exact: true })).toBeVisible()
    await expect(main.getByRole('region', { name: 'Indicadores comparables' })).toBeVisible()
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await main.getByRole('button', { name: 'Observatorio', exact: true }).click()
  await expect(page.getByRole('main', { name: 'Observatorio nacional' })).toContainText('España')
})
