import { test, expect, search, ready } from './helpers'
import { researchEdition } from './edition'

test.beforeEach(({ request }) => researchEdition(request, true))

test('el atlas busca municipios, series y estudios solo al consultar el índice', async ({ page }) => {
  const events: string[] = []
  page.on('request', (req) => events.push(req.url()))
  await page.goto('/?vista={}')
  await ready(page)
  expect(events.some((p) => p.includes('ob-hs22.bin') || p.includes('ob-towns.bin'))).toBe(false)
  const rows = await search(page, 'municipio 08019')
  await rows.filter({ hasText: 'Barcelona' }).first().click()
  await expect(page.locator('.ob-layout h1')).toContainText('Barcelona')
  await page.goto('/?vista={}')
  const inflation = await search(page, 'IPC España')
  await inflation.filter({ hasText: 'Inflación general' }).first().click()
  await expect(page.locator('.ob-layout')).toContainText('Inflación general')
  await expect(page.locator('.ob-layout h1')).toContainText('España')
  await page.goto('/?vista={}')
  const studies = await search(page, 'relevo generacional')
  await studies.filter({ hasText: 'Laboratorio' }).click()
  await expect(page.locator('.lab-layout h1')).toContainText('Relevo generacional')
})

test('Intro durante la carga del diccionario respeta los seis dígitos y abre la subpartida correcta', async ({
  page,
}) => {
  await page.goto('/?vista={}')
  await ready(page)
  await search(page, '15.09.20')
  await page.keyboard.press('Enter')
  await expect(page.locator('.gd-details')).toContainText('Aceite de oliva virgen extra')
  await expect(page.locator('.gd-details')).toContainText('1.012.919.528 USD')
  await page.goto('/?vista={}')
  await (await search(page, 'caballos raza pura')).filter({ hasText: '010121' }).click()
  await expect(page.locator('.gd-details')).toContainText('7.004.251 USD')
})

test('el catálogo ampliado también funciona cuando el navegador no ejecuta el worker', async ({
  page,
}) => {
  await page.route('**/assets/search.worker-*.js', (route) => route.abort())
  await page.goto('/?vista={}')
  const rows = await search(page, 'aove')
  await rows.filter({ hasText: '150920' }).click()
  await expect(page.locator('.gd-details')).toContainText('Aceite de oliva virgen extra')
})

test('un topónimo repetido se desambigua en el índice y se conserva al abrir la ficha', async ({
  page,
}) => {
  await page.goto('/?vista={}')
  await ready(page)
  const rows = await search(page, 'municipio Mieres')
  await expect(rows.filter({ hasText: 'Mieres' }).filter({ hasText: 'Asturias' })).toContainText('33037')
  await rows.filter({ hasText: 'Mieres' }).filter({ hasText: 'Girona' }).click()
  await expect(page.locator('.ob-layout h1')).toContainText('Mieres (Girona)')
  await page.getByRole('button', { name: 'Cambiar territorio', exact: true }).click()
  const layer = page.getByRole('dialog', { name: 'Elegir territorio' })
  await layer.getByRole('textbox', { name: 'Buscar territorio' }).fill('Sint Maarten')
  await layer.getByRole('button', { name: /SXM San Martín/ }).click()
  await expect(page.locator('.ob-layout h1')).toContainText('San Martín (Países Bajos)')
  const french = await search(page, 'Saint Martin')
  await expect(french.filter({ hasText: 'San Martín (Francia)' })).toBeVisible()
})
