import { AxeBuilder } from '@axe-core/playwright'
import { test, expect, button, download, search } from './helpers'
import { researchEdition } from './edition'

test('Casos · lee la comparación sin guardar y recupera las dos consultas en HTML y JSON', async ({
  page,
  request,
  context,
}) => {
  await researchEdition(request)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?vista=' + encodeURIComponent(JSON.stringify({ mode: 'observatory' })))
  await button(page, 'Investigaciones guiadas').click()
  const selected = page.getByRole('radio', { name: /Vivienda y salarios/ })
  await expect(selected).toBeChecked()
  const index = page.locator('.case-book li button')
  await expect(index).toHaveCount(8)
  const json = JSON.parse(
    (await download(page, button(page, 'Descargar caso · JSON'))).content.toString(),
  )
  expect(json.entries[2].pair.right.scene.watch.board.cut).toBe('2025-12')
  await index.nth(2).click()
  const reading = page.locator('.reading-page')
  await expect(reading).toContainText('455,79 €')
  const audit = await new AxeBuilder({ page })
    .include('dialog')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  const html = await download(page, button(page, 'Descargar informe · HTML'))
  expect(html.name).toMatch(/households-case\.html$/)
  const doc = await context.newPage()
  const external: string[] = []
  doc.on('request', (req) => external.push(req.url()))
  await doc.setContent(html.content.toString())
  await expect(doc.locator('article')).toHaveCount(8)
  await expect(doc.locator('article').nth(2).locator('table')).toContainText('455,79')
  await expect(doc.locator('article').last()).toContainText('Eurostat')
  await expect(doc.locator('script')).toHaveCount(0)
  expect(external).toEqual([])
  const link = await doc.locator('nav a[download]').getAttribute('href')
  expect(JSON.parse(decodeURIComponent(link!.split(',')[1]))).toEqual(json)
  await doc.close()
  await button(page, 'Volver a los casos').click()
  await expect(selected).toBeChecked()
  await index.nth(2).click()
  await button(page, 'Abrir B').click()
  await expect(page.getByLabel('Año de cierre')).toHaveValue('2025')
  await button(page, 'Mis vistas').click()
  await expect(button(page, 'Leer cuaderno')).toHaveCount(0)
})

test('Casos · búsqueda, notas locales, lectura sin contenido privado y reposición sin duplicar', async ({
  request,
  page,
}) => {
  await researchEdition(request, true)
  await page.goto('/')
  const find = async () => {
    const options = await search(page, 'caso aceite de oliva')
    await options.filter({ hasText: 'Los destinos del aceite de oliva español' }).click()
    await expect(page.getByRole('radio', { name: /Aceite de oliva/ })).toBeChecked()
  }
  await find()
  const { files } = await (await request.get('/editions/current.json')).json()
  await expect(page.getByRole('radio')).toHaveCount(files['ob-s-es-price-index'] ? 10 : 9)
  await button(page, 'Añadir caso al cuaderno').click()
  const rows = page.locator('.wb-row button')
  await expect(rows).toHaveCount(9)
  await button(page, 'Anotar resultado 1').click()
  const note = 'Pregunta confidencial sobre Italia'
  await page.getByLabel('Texto de la anotación').fill(note)
  await button(page, 'Guardar anotación').click()
  await expect(page.locator('.wb-editor')).toHaveCount(0)
  await expect(page.locator('.wb-notes section')).toHaveCount(2)
  await expect(page.locator('.wb-notes')).toContainText(note)
  await rows.nth(2).click()
  await expect(page.locator('.wb-difference')).toContainText('4.986.595.676 USD')
  await button(page, 'Explorar').click()
  await find()
  await button(page, 'Leer caso').click()
  const html = await download(page, button(page, 'Descargar informe · HTML'))
  expect(html.content.toString()).not.toContain(note)
  await button(page, 'Volver a los casos').click()
  await button(page, 'Abrir caso en el cuaderno').click()
  await expect(rows).toHaveCount(9)
  await expect(page.locator('.wb-notes')).toContainText(note)
})
