import { AxeBuilder } from '@axe-core/playwright'
import { test, button, expect, ready } from './helpers'
import { researchEdition } from './edition'

const base = 'c1f112539296'
const unavailable = 'ffffffffffff'
const route = (version: string, scene: object) =>
  '/?v=' + version + '&vista=' + encodeURIComponent(JSON.stringify(scene))

test('atlas base · permite encontrar los datos nacionales y evita recargar la misma edición', async ({
  page,
  request,
}) => {
  const historical = await request.get('/editions/' + base + '/manifest.json')
  expect(historical.ok()).toBe(true)
  await page.route('**/editions/current.json', (r) => r.fulfill({ response: historical }))
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?v=' + base)
  await ready(page)
  await button(page, 'Observatorio').click()
  const main = page.getByRole('main')
  await expect(main).toContainText('Cómo activar los datos')
  const help = main.locator('details')
  if (!(await help.evaluate((el) => el.hasAttribute('open')))) await help.locator('summary').click()
  await expect(help).toContainText('npm run setup:research')
  await expect(help).toContainText('npm run restore:research')
  await expect(main.getByRole('link')).toHaveCount(0)
  const check = button(page, 'Comprobar edición')
  await expect(check).toBeInViewport({ ratio: 1 })
  await check.click()
  await expect(check).toBeEnabled()
  await expect(main).toContainText('Cómo activar los datos')
  await expect(page).toHaveURL(new RegExp(base))
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await button(page, 'Volver al atlas').click()
  await ready(page)
  await expect(page).toHaveURL(new RegExp(base))
})

test('Laboratorio · comprobar la edición otra vez mantiene el estudio y el país', async ({
  page,
  request,
}) => {
  await researchEdition(request)
  const { revision } = await (await request.get('/editions/current.json')).json()
  await page.route('**/editions/current.json', (r) => r.abort(), { times: 1 })
  await page.goto(route(base, { mode: 'laboratory', lab: { area: 'JPN', study: 'water' } }))
  await expect(page.getByRole('alert')).toContainText('No se pudo leer')
  await button(page, 'Comprobar edición').click()
  const link = page.getByRole('link', { name: 'Abrir el Laboratorio' })
  await expect(link).toHaveAttribute('href', new RegExp('v=' + revision))
  await expect(page).toHaveURL(new RegExp(base))
  await link.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agua y territorio')
  await expect(page.getByRole('main')).toContainText('Japón')
  await expect(page).toHaveURL(new RegExp(revision))
})

test('Observatorio · una edición retirada da acceso a otra revisión sin borrar el historial', async ({
  page,
  request,
}) => {
  await researchEdition(request)
  const { revision } = await (await request.get('/editions/current.json')).json()
  await page.goto(route(unavailable, { mode: 'observatory', watch: { area: 'FRA', id: 'population' } }))
  await expect(page.getByRole('main')).toContainText('No se pudo abrir la edición')
  await expect(page.getByRole('main')).toContainText(unavailable)
  await page.getByRole('link', { name: 'Abrir el Observatorio' }).click()
  await expect(page.locator('.ob-layout h1')).toContainText('Francia')
  await expect(page).toHaveURL(new RegExp(revision))
  await page.goBack()
  await expect(page.getByRole('main')).toContainText(unavailable)
  await button(page, 'Volver al atlas').click()
  await ready(page)
})

test('Observatorio · recupera una descarga fallida sin proponer el mismo destino', async ({
  page,
  request,
}) => {
  await researchEdition(request)
  const { revision, files } = await (await request.get('/editions/current.json')).json()
  const file = files['ob-directory'] ? 'ob-directory' : 'catalogue'
  await page.route('**/' + file + '.bin', (r) => r.abort(), { times: 1 })
  await page.goto(route(revision, { mode: 'observatory' }))
  await expect(page.getByRole('main')).toContainText('Es la edición instalada')
  await expect(page.getByRole('link', { name: 'Abrir el Observatorio' })).toHaveCount(0)
  await button(page, 'Reintentar').click()
  await expect(page.locator('.ob-layout h1')).toContainText('España')
})
