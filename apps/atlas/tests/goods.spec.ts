import type { Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { parse } from 'csv-parse/sync'
import { button, closeModal, download, expect, test } from './helpers'
import { researchEdition } from './edition'

test.beforeEach(({ request }) => researchEdition(request, true))

async function open(page: Page, goods: object = {}) {
  await page.goto(
    '/?vista=' +
      encodeURIComponent(JSON.stringify({ mode: 'laboratory', lab: { panel: 'goods', goods } })),
  )
  await expect(page.getByRole('heading', { name: 'Comercio por producto' })).toBeVisible()
  return page.getByRole('complementary', { name: 'Ficha del producto' })
}
const search = (page: Page) => page.getByRole('searchbox', { name: 'Buscar producto o código HS22' })

test('HS22 · búsqueda y exportación con el importe al dólar, la cobertura y la fuente', async ({
  page,
}) => {
  const calls: string[] = []
  page.on('request', (req) => calls.push(req.url()))
  await page.setViewportSize({ width: 1280, height: 720 })
  const card = await open(page)
  await expect(card).toContainText('35.590.443.080 USD')
  await expect(card).toContainText('34 con dato')
  await expect(page.getByRole('region', { name: 'Resumen del comercio' })).toContainText('5.562 / 5.606')
  const results = await new AxeBuilder({ page })
    .include('.lab-layout')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(results.violations).toEqual([])
  expect(
    await page.locator('.gd-content').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
  await search(page).fill('baterías ion litio')
  await expect(card).toContainText('850760')
  await expect(card).toContainText('1.840.415.953 USD')
  await expect(card).toContainText('S19')
  await button(page, 'Método').click()
  await expect(page.getByRole('dialog')).toContainText('5.606')
  await closeModal(page)
  await button(page, 'Citar').click()
  await expect(page.getByRole('dialog')).toContainText('HS22 850760')
  await expect(page.getByRole('dialog')).toContainText('El ejercicio 2024 es provisional')
  await closeModal(page)
  const csv = await download(page, button(page, 'CSV'))
  const rows = parse(csv.content, { columns: true, delimiter: ';', bom: true }) as Record<
    string,
    string
  >[]
  const lithium = rows.find((r) => r.Subpartida === '850760')!
  expect(lithium['Valor USD']).toBe('1840415953')
  expect(lithium['Total mercado USD']).toBe('458690716973')
  expect(lithium['HHI redondeado']).toBe('')
  expect(lithium['Motivo sin HHI']).toMatch(/S19/)
  expect(lithium['Huella de partida SHA-256']).toMatch(/^[a-f0-9]{64}$/)
  expect(calls.some((url) => url.includes('/assets/maplibre-'))).toBe(false)
  expect(calls.filter((url) => url.includes('/ob-hs-m-'))).toHaveLength(1)
})

test('HS22 · la ficha de aceite se abre en el mapa, respeta el sentido y vuelve al mismo código', async ({
  page,
}) => {
  await page.goto('/?vista=' + encodeURIComponent(JSON.stringify({ mode: 'laboratory' })))
  await page.getByRole('button', { name: /Catálogo HS22/ }).click()
  await button(page, 'Exportaciones').click()
  await search(page).fill('aove')
  const card = page.locator('.gd-details')
  await expect(card).toContainText('4.986.595.676 USD')
  await expect(card).toContainText('Italia')
  await button(page, 'Abrir en el mapa').click()
  await expect(page.locator('.rd-heading')).toContainText('España → Italia')
  await expect(page.locator('.rd-heading')).toContainText('HS22 · 150920 · 2024')
  await button(page, 'Analizar dependencia').click()
  await expect(page.locator('.rd-stress')).toBeVisible()
  await button(page, 'Volver al comercio').click()
  await page.reload()
  await expect(page.locator('.rd-heading')).toContainText('150920')
  await button(page, 'Catálogo HS22').click()
  await expect(card).toContainText('4.986.595.676 USD')
  await expect(page.getByRole('button', { name: 'Exportaciones', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await card.getByRole('button', { name: /Ver relación con Francia/ }).click()
  await expect(page.locator('.rd-heading')).toContainText('España → Francia')
  await expect(page.locator('.rd-heading')).toContainText('150920')
})

test('HS22 · productos ausentes, código con cero inicial, UE y agregado asiático', async ({ page }) => {
  const card = await open(page, { filter: '290433' })
  await expect(card).toContainText('1.216 USD')
  await card.getByRole('button', { name: /2022/ }).click()
  await expect(card).toContainText('No se publicó ninguna operación')
  await expect(card.getByText('Sin dato', { exact: true }).first()).toBeVisible()
  await card.getByRole('button', { name: /2024/ }).click()
  await expect(card).toContainText('1.216 USD')
  await search(page).fill('nunca-existe-este-nombre')
  await expect(page.getByRole('heading', { name: 'Sin coincidencias' })).toBeVisible()
  await expect(button(page, 'CSV')).toBeDisabled()
  await button(page, 'Limpiar filtros').click()
  await search(page).fill('01.01.21')
  await expect(card).toContainText('7.004.251 USD')
  await expect(card).toContainText('010121')
  const field = page.getByRole('combobox', { name: 'Mercado comercial' })
  await field.selectOption('EU27')
  await expect(card).toContainText('303.242.918 USD')
  await expect(page.locator('.gd-content')).toContainText('se excluyen las operaciones entre miembros')
  await expect(card).toContainText('Reino Unido')
  await field.selectOption('S19')
  await expect(card).toContainText('16.873 USD')
  await expect(card).toContainText('No se calcula la concentración')
  await page.reload()
  await expect(field).toHaveValue('S19')
  await expect(card).toContainText('16.873 USD')
})

test('HS22 · el cuaderno guarda el producto, sus filtros y su edición', async ({ page }) => {
  const card = await open(page, { chapter: '15', side: 'exports' })
  await page
    .locator('.gd-results tbody')
    .getByRole('button', { name: /150920/ })
    .click()
  await expect(card).toContainText('4.986.595.676 USD')
  await button(page, 'Guardar vista').click()
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue(/150920/)
  await button(page, 'Guardar en el cuaderno').click()
  await button(page, 'Mis vistas').click()
  const modal = page.getByRole('dialog')
  await modal.getByText('Fuentes de la vista', { exact: true }).click()
  await expect(modal).toContainText('BACI')
  await button(page, 'Leer cuaderno').click()
  await expect(page.locator('.reading-page')).toContainText('4.986.595.676 USD')
  await expect(page.locator('.reading-page')).toContainText('Aceite de oliva virgen extra')
})
test('HS22 · evita atribuir otra ficha a una subpartida sin registro o a un territorio sin matriz propia', async ({
  page,
}) => {
  const card = await open(page, { year: 2022, product: '290433' })
  await expect(page.getByRole('status').filter({ hasText: 'No hay importe publicado' })).toContainText(
    '290433',
  )
  await expect(card).toHaveCount(0)
  await button(page, 'Ver ficha de 290433').click()
  await expect(card).toContainText('No se publicó ninguna operación')
  await page.getByRole('combobox', { name: 'Concentración y cobertura' }).selectOption('all')
  await button(page, 'Página siguiente').click()
  await expect(page.locator('.gd-results footer')).toContainText('15–28')
  await expect(page.locator('.gd-results tbody button').first()).toBeFocused()
  await page.goto(
    '/?vista=' +
      encodeURIComponent(
        JSON.stringify({ mode: 'laboratory', lab: { panel: 'goods', goods: { market: 'TWN' } } }),
      ),
  )
  await expect(page.getByRole('heading', { name: 'Mercado sin desglose propio' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Mercado comercial' }).selectOption('ESP')
  await expect(card).toContainText('35.590.443.080 USD')
})
