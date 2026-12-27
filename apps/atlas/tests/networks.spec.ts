import { parse } from 'csv-parse/sync'
import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect, button, download, closeModal, search } from './helpers'

async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}

test('Casos de investigación · acceso por teclado, selección, reposición y copias independientes', async ({
  page,
}) => {
  test.setTimeout(130000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await page.locator('.atlas-case').click()
  const radio = (text: string) => page.getByRole('radio', { name: new RegExp(text) })
  const rows = page.locator('.case-book li')
  await expect(rows).toHaveCount(8)
  await radio('Italia').press('ArrowRight')
  await expect(radio('España')).toBeChecked()
  await expect(rows).toHaveCount(9)
  await expect(rows.last()).toContainText('cinco días')
  const json = JSON.parse(
    (await download(page, button(page, 'Descargar caso · JSON'))).content.toString(),
  )
  expect(json.entries).toHaveLength(9)
  expect(json.entries[6].pair.right.scene.relations.lngAccess).toBe(0)
  await audit(page)
  await button(page, 'Añadir caso al cuaderno').click()
  await expect(page.locator('.wb-row')).toHaveCount(9)
  await expect(page.locator('.wb-reading')).toContainText('108.662,597 GWh')
  await button(page, 'Explorar').click()
  const entries = await search(page, 'caso almería')
  await entries.filter({ hasText: 'Almería y el gas de España' }).click()
  await expect(radio('España')).toBeChecked()
  await expect(button(page, 'Abrir caso en el cuaderno')).toBeVisible()
  await radio('España').press('ArrowLeft')
  await expect(button(page, 'Añadir caso al cuaderno')).toBeVisible()
  await button(page, 'Añadir caso al cuaderno').click()
  await expect(page.locator('.wb-row')).toHaveCount(17)
  await expect(page.locator('.wb-row').filter({ hasText: 'cinco días' })).toHaveCount(1)
})
test('Baterías · cuota directa, cambios de red sin huecos imputados y enlace al intermediario', async ({
  page,
}) => {
  test.setTimeout(140000)
  await page.goto('/')
  const entries = await search(page, 'litio baterías')
  await entries.filter({ hasText: 'Del litio a las baterías' }).click()
  await expect(page.getByRole('radio', { name: /Litio y baterías/ })).toBeChecked()
  await expect(page.locator('.case-book li')).toHaveCount(10)
  await audit(page)
  await closeModal(page)
  await page.locator('.atlas-case').click()
  await page.getByRole('radio', { name: /Litio y baterías/ }).check()
  await button(page, 'Añadir caso al cuaderno').click()
  const row = page.locator('.wb-row button')
  await expect(row).toHaveCount(10)
  await row.nth(4).click()
  const d = page.locator('.wb-difference')
  await expect(d).toContainText('71,77 %')
  await expect(d).toContainText('53,9 %')
  await expect(d).toContainText('S19')
  await expect(page.locator('.wb-net')).toHaveCount(0)
  await row.nth(7).click()
  await expect(d).toContainText('13,383 %')
  await expect(d).toContainText('25,293 %')
  await expect(d).not.toContainText('Saldo directo')
  await page.locator('.wb-net summary').click()
  const panel = page.locator('.wb-net-body')
  await expect(panel.locator('tbody tr')).toHaveCount(6)
  await page.getByLabel('Buscar intermediario o socio').fill('Alemania')
  await expect(panel.locator('tbody tr')).toHaveCount(1)
  await expect(panel.locator('tbody tr')).toContainText('7,142 pp')
  const changes = await download(page, button(page, 'Red completa · CSV'))
  const table = parse(changes.content, { columns: true, bom: true }) as Record<string, string>[]
  expect(table.filter((t) => t.peso_pp_a)).toHaveLength(67)
  expect(table.filter((t) => t.peso_pp_b)).toHaveLength(71)
  expect(table.some((t) => t.estado === 'solo B' && !t.cuota_1_pct_a && !t.cambio_cuota_1_pp)).toBe(true)
  expect(table.reduce((sum, t) => sum + Number(t.aporte_al_cambio_publicado_pp), 0)).toBeCloseTo(11.91, 2)
  await audit(page)
  await panel.getByRole('button', { name: /Abrir B vía Alemania/ }).click()
  await expect(page.locator('.nw-detail')).toContainText('Alemania')
  await expect(page.locator('.nw-detail')).toContainText('7,1418')
})
