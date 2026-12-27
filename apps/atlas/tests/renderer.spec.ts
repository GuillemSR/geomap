import type { Page } from '@playwright/test'
import { test, expect, button, closeModal, download, search } from './helpers'

const map = (page: Page, id: 'webgl' | 'canvas') =>
  page.locator(`.map-view[data-engine="${id}"] canvas[data-ready=true]`)

test('El motor de mapa es una preferencia del navegador y conserva la selección, el encuadre y el enlace', async ({
  page,
}) => {
  test.setTimeout(100000)
  const requests: string[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.endsWith('.js')) requests.push(url.pathname)
  })
  await page.goto('/')
  const gl = map(page, 'webgl')
  const flat = map(page, 'canvas')
  await expect(gl).toBeVisible()
  expect(requests.some((p) => p.includes('CanvasView-'))).toBe(false)
  await gl.press('ArrowRight')
  await expect.poll(() => new URL(page.url()).searchParams.get('vista')).toContain('camera')
  const current = page.url()
  await button(page, 'Opciones de mapa').click()
  const prefer = button(page, 'Mapa 2D')
  await prefer.press('Enter')
  await expect(flat).toBeVisible()
  await expect(gl).toHaveCount(0)
  await expect(prefer).toHaveAttribute('aria-pressed', 'true')
  await expect(prefer).toBeFocused()
  await expect(page.locator('#inspector-title')).toContainText('Puerto de Sines')
  expect(page.url()).toBe(current)
  expect(requests.some((p) => p.includes('/maplibre-'))).toBe(true)
  requests.length = 0
  await page.reload()
  await expect(flat).toBeVisible()
  expect(requests.some((p) => p.includes('/maplibre-') || p.includes('/WebGLView-'))).toBe(false)
  expect(page.url()).toBe(current)
  await button(page, 'Opciones de mapa').click()
  await expect(prefer).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'WebGL').click()
  await expect(gl).toBeVisible()
  await expect(flat).toHaveCount(0)
  expect(page.url()).toBe(current)
  await page.reload()
  await expect(gl).toBeVisible()
})

test('Sin WebGL se conservan la tabla, los dos mapas sincronizados y el PNG', async ({ page }) => {
  test.setTimeout(100000)
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (name: string, ...args: unknown[]) {
        return name.includes('webgl') ? null : Reflect.apply(get, this, [name, ...args])
      },
    })
  })
  const archive: string[] = []
  page.on('response', (response) => {
    if (response.url().endsWith('.pmtiles') && response.status() === 206) archive.push(response.url())
  })
  await page.goto('/')
  await expect(page.getByText('Mapa no disponible')).toBeVisible()
  await expect(page.locator('.result-table tbody tr')).toHaveCount(2)
  await button(page, 'Usar mapa 2D').press('Enter')
  const flat = map(page, 'canvas')
  await expect(flat).toBeVisible()
  await expect(page.getByText('Mapa no disponible')).toHaveCount(0)
  await expect(flat).toBeFocused()
  expect(archive.some((url) => url.endsWith('earth.pmtiles'))).toBe(true)
  expect(archive.some((url) => url.endsWith('relief.pmtiles'))).toBe(true)
  await button(page, 'Acercar').click()
  await button(page, 'Acercar').click()
  await expect.poll(() => archive.some((url) => url.endsWith('sines-osm.pmtiles'))).toBe(true)
  await expect(page.locator('.result-table tbody tr')).toHaveCount(2)
  await (await search(page, 'gas ruso en la UE')).first().click()
  await expect(flat).toHaveCount(2)
  await expect(page.locator('.supplier-figure')).toHaveText(['44,05 %', '13,62 %'])
  await button(page, 'Exportar').click()
  const pair = await download(page, page.getByRole('button', { name: /Mapa · PNG/ }))
  expect(pair.content.readUInt32BE(16)).toBeGreaterThan(1240)
  expect(pair.content.readUInt32BE(20)).toBeGreaterThan(480)
  await closeModal(page)
  const scales = page.locator('.supplier-maps .map-scale')
  const first = await scales.first().textContent()
  await button(page, 'Acercar').last().click()
  await expect(scales.first()).not.toHaveText(first!)
  await expect(scales.last()).toHaveText((await scales.first().textContent())!)
  await page.reload()
  await expect(flat).toHaveCount(2)
  await expect(scales.last()).toHaveText((await scales.first().textContent())!)
})

test('El lienzo 2D funciona aunque falle el módulo WebGL y permite repetir una lectura de cartografía', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.route('**/assets/maplibre-*.js', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByText('No se pudo abrir la cartografía')).toBeVisible()
  await page.route('**/earth.pmtiles', (route) => route.fulfill({ status: 404 }))
  await button(page, 'Usar mapa 2D').click()
  const warning = page.locator('.map-notice')
  await expect(warning).toContainText('Cartografía incompleta')
  await page.unroute('**/earth.pmtiles')
  await warning.click()
  await expect(map(page, 'canvas')).toBeVisible()
  await expect(warning).toHaveCount(0)
  await expect(map(page, 'canvas')).toBeFocused()
  await expect(page.locator('#inspector-title')).toContainText('Puerto de Sines')
  await page.reload()
  await expect(map(page, 'canvas')).toBeVisible()
})
