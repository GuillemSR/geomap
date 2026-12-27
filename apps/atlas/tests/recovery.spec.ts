import { test, expect, button, ready, toTopic, closeModal, download } from './helpers'

test('edición retirada, edición anterior y enlaces no válidos', async ({ page }) => {
  await page.goto('/?v=ffffffffffff')
  await expect(page.getByRole('heading')).toHaveText('La edición no está disponible')
  await expect(page.locator('.startup')).toContainText('ffffffffffff')
  await button(page, 'Abrir la edición disponible').click()
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
  await page.goto('/?v=df88b09058db')
  await button(page, 'Ver fuentes').click()
  await expect(page.getByRole('dialog')).toContainText('df88b09058db')
  await closeModal(page)
  await page.goto('/?vista=' + encodeURIComponent('{"focus":"../dato"}'))
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
  await expect(page.getByRole('status').filter({ hasText: 'interpretar' })).toBeVisible()
})

test('acepta un reintento tras archivos incompletos sin cambiar la edición', async ({ page }) => {
  await page.route('**/catalogue.bin', (route) => route.fulfill({ body: 'tabla truncada' }), { times: 1 })
  await page.goto('/')
  await expect(page.getByRole('heading')).toHaveText('La edición no está disponible')
  await button(page, 'Reintentar').click()
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
  await page.route('**/gas.bin', (route) => route.fulfill({ status: 403 }), { times: 1 })
  await button(page, 'Comparar').click()
  await toTopic(page, 'gas')
  await expect(page.locator('.load-error')).toContainText('Eurostat')
  await button(page, 'Reintentar').click()
  await expect(page.locator('.headline-stat')).toContainText('29,32 %')
})

test('un fallo del mapa base o del índice de ciudades conserva la tabla y los datos', async ({
  page,
}) => {
  await page.route('**/places.bin', (route) => route.abort('timedout'))
  await page.route('**/earth.pmtiles', (route) => route.fulfill({ status: 404 }))
  await page.goto('/')
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
  await expect(page.getByRole('status').filter({ hasText: /índice de ciudades/ })).toBeVisible()
  await expect(page.locator('.map-notice')).toBeVisible()
  await button(page, 'Tabla de resultados').click()
  await expect(page.locator('.result-table tbody tr')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await page.unroute('**/earth.pmtiles')
  await page.locator('.map-notice').click()
  await ready(page)
  await expect(page.locator('.map-notice')).toHaveCount(0)
})

test('si el cuaderno local es incompatible se conserva y se ofrece una descarga', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('geomap.notebook.v1', 'dato anterior sin migrar'))
  await page.goto('/')
  await button(page, 'Guardar vista').click()
  await expect(page.getByRole('dialog')).toContainText('almacenamiento')
  await page.getByLabel('Nota privada', { exact: true }).fill('copia en mi equipo')
  const file = await download(page, button(page, 'Descargar copia'))
  expect(JSON.parse(file.content.toString()).entries[0].note).toBe('copia en mi equipo')
  expect(await page.evaluate(() => localStorage.getItem('geomap.notebook.v1'))).toBe(
    'dato anterior sin migrar',
  )
})

test('búsqueda de puertos sin el hilo dedicado', async ({ page }) => {
  await page.route('**/assets/search.worker-*.js', (route) => route.abort())
  await page.goto('/')
  const field = page.getByRole('combobox', { name: 'Buscar en todo el atlas' })
  await field.focus()
  await field.fill('Bilbao')
  await expect(page.getByRole('option').filter({ hasText: /Puerto de Bilbao/ })).toBeVisible()
  await page
    .getByRole('option')
    .filter({ hasText: /Puerto de Bilbao/ })
    .click()
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Bilbao')
  await expect(page.locator('.inspector')).toContainText('España')
})

test('un fallo de descarga de MapLibre no se lleva por delante el escritorio', async ({ page }) => {
  await page.route('**/assets/maplibre-*.js', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByText('No se pudo abrir la cartografía')).toBeVisible()
  await expect(page.locator('.result-table tbody tr')).toHaveCount(2)
  await button(page, 'Ver fuentes').click()
  await expect(page.getByRole('dialog')).toContainText('WRI1023227')
  await closeModal(page)
  await page.unroute('**/assets/maplibre-*.js')
  await button(page, 'Volver a cargar').click()
  await ready(page)
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
})

test('no sustituye la estadística solicitada cuando el enlace indica un par sin cobertura', async ({
  page,
}) => {
  const link = (comparison: Record<string, string>) =>
    '/?vista=' + encodeURIComponent(JSON.stringify({ mode: 'compare', comparison }))
  await page.goto(link({ topic: 'minerals', mineral: 'lithium', process: 'refinery' }))
  await expect(page.locator('.load-error')).toContainText('no desglosa')
  await button(page, 'Ver extracción de litio').click()
  await expect(page.locator('.mineral-bars')).toBeVisible()
  await page.goto(link({ topic: 'power', a: 'XYZ' }))
  await expect(page.locator('.load-error')).toContainText('carece de datos')
  await button(page, 'Ver España y Portugal').click()
  await expect(page.locator('.power-chart')).toContainText('26.159 MW')
})
