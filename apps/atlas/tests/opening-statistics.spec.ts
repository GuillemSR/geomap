import { test, expect, button, closeModal, ready, search } from './helpers'
import { researchEdition } from './edition'

test.beforeEach(async ({ request }) => {
  await researchEdition(request, true)
  const { files } = await (await request.get('/editions/current.json')).json()
  if (process.env.GEOMAP_REQUIRE_RESEARCH === '1') expect(files['ob-directory']).toBeTruthy()
  test.skip(!files['ob-directory'], 'Edición anterior al directorio de países.')
})

const route = (scene: object) => '/?vista=' + encodeURIComponent(JSON.stringify(scene))
test('la apertura nacional y el cambio al Laboratorio conservan el atlas bajo demanda', async ({
  page,
}) => {
  const assets: string[] = []
  page.on('request', (req) => {
    const file = new URL(req.url()).pathname.split('/').pop()!
    if (/^(?:places|catalogue)\.bin$|maplibre|\.pmtiles/.test(file)) assets.push(file)
  })
  await page.goto(route({ mode: 'observatory' }))
  await expect(page.locator('.ob-dashboard .ob-map-value')).toBeVisible()
  await button(page, 'Compartir vista').click()
  await expect(page.getByLabel('Enlace a la vista')).toHaveValue(/observatory/)
  await closeModal(page)
  await button(page, 'Laboratorio').click()
  await expect(page.locator('.lab-ranking')).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Secciones' })
    .getByRole('button', { name: 'Observatorio' })
    .click()
  await expect(page.locator('.ob-dashboard')).toBeVisible()
  expect(assets).toEqual([])
  const rows = await search(page, 'municipio 08019')
  await rows.filter({ hasText: 'Barcelona' }).first().click()
  await expect(page.locator('.ob-layout h1')).toContainText('Barcelona')
  await button(page, 'Explorar').first().click()
  await ready(page)
  for (const name of ['places.bin', 'catalogue.bin'])
    expect(assets.filter((a) => a === name)).toHaveLength(1)
})
test('un fallo del catálogo al cambiar de sección permite reintentar sin perder la consulta', async ({
  page,
}) => {
  let attempts = 0
  await page.route('**/catalogue.bin', (r) => (++attempts === 1 ? r.abort() : r.continue()))
  await page.goto(
    route({ mode: 'observatory', watch: { area: 'JPN', id: 'population', section: 'age' } }),
  )
  await expect(page.locator('.ob-age-focus')).toBeVisible()
  await button(page, 'Explorar').first().click()
  await expect(page.getByRole('alert')).toContainText('inventario del atlas')
  await button(page, 'Reintentar').click()
  await ready(page)
  await expect(page.locator('#inspector-title')).toContainText(/Sines/i)
  expect(attempts).toBe(2)
  await page.goBack()
  await expect(page.locator('.ob-layout h1')).toContainText('Japón')
  await expect(page.locator('.ob-age-focus')).toBeVisible()
})
test('el desglose HS22 directo solo solicita el perfil elegido y activa los inventarios al pasar al mapa', async ({
  page,
}) => {
  const tables: string[] = []
  page.on('request', (req) => {
    const file = new URL(req.url()).pathname.split('/').pop()!
    if (file.endsWith('.bin')) tables.push(file)
  })
  await page.goto(
    route({
      mode: 'laboratory',
      lab: {
        panel: 'goods',
        goods: { market: 'ESP', product: '150920', side: 'exports', filter: '150920' },
      },
    }),
  )
  await expect(page.locator('.gd-partners li').first()).toContainText('Italia')
  expect(tables).toContain('ob-directory.bin')
  expect(tables.filter((n) => n.startsWith('ob-hs-m-'))).toEqual(['ob-hs-m-esp.bin'])
  expect(tables.filter((n) => /^(?:catalogue|places|ob-catalog|ob-latest-|ob-towns)/.test(n))).toEqual([])
  await button(page, 'Abrir en el mapa').click()
  await ready(page)
  await expect(page.locator('.rd-accent').first()).toContainText(/USD/)
  expect(tables).toContain('catalogue.bin')
})
