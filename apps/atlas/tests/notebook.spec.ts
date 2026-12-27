import { test, expect, button, ready, search, save, closeModal, download } from './helpers'

test('tres historias, sus fuentes y el paso a comparar', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Cuaderno').click()
  const reading = page.locator('.story-detail')
  await expect(reading).toContainText('1.296 MW')
  await page.locator('.timeline button').first().click()
  await expect(reading).toContainText('1985')
  await expect(reading).toContainText('1986')
  await button(page, 'Consultar las fuentes').click()
  await expect(page.getByRole('dialog')).toContainText('DateOut')
  await closeModal(page)
  await button(page, 'Siguiente historia').click()
  await expect(reading).toContainText('29,32 %')
  await page.locator('.timeline button').last().click()
  await expect(reading).toContainText('38,69 %')
  await button(page, 'Comparar').click()
  await expect(page.getByLabel('Año de importación')).toHaveValue('2024')
  await expect(page.getByLabel('Medgaz · Esquema')).toBeChecked()
  await button(page, 'Cuaderno').click()
  await button(page, 'Siguiente historia').click()
  await expect(reading).toContainText('5.300.000')
  await page.locator('.timeline button').last().click()
  await expect(reading).toContainText('1.700.000')
  await button(page, 'Comparar').click()
  await expect(button(page, 'Producción refinada')).toHaveAttribute('aria-pressed', 'true')
})

test('guardar, reordenar, editar, imprimir, borrar y restaurar tres vistas privadas', async ({
  page,
}) => {
  test.setTimeout(110_000)
  await page.goto('/')
  const note = 'mi apunte privado <img src=x onerror=alert(1)>'
  await save(page, 'Mi puerto', note)
  await button(page, 'Cuaderno').click()
  await button(page, 'Siguiente historia').click()
  await save(page, 'Cuotas de gas')
  await button(page, 'Siguiente historia').click()
  await save(page, 'Cobre chileno')
  await page.reload()
  await button(page, 'Compartir').click()
  const url = await page.getByLabel('Enlace a la vista').inputValue()
  expect(decodeURIComponent(url)).not.toMatch(/apunte privado|Mi puerto|Cobre chileno/)
  await closeModal(page)
  await button(page, 'Mis vistas (3)').click()
  const titles = page.locator('.entry-title')
  await expect(titles).toHaveText(['Cobre chileno', 'Cuotas de gas', 'Mi puerto'])
  await button(page, 'Subir Mi puerto').focus()
  await page.keyboard.press('Enter')
  await expect(titles).toHaveText(['Cobre chileno', 'Mi puerto', 'Cuotas de gas'])
  await button(page, 'Editar Cuotas de gas').click()
  await page.getByLabel('Salvedad o pregunta pendiente').fill('Revisión de la metodología')
  await button(page, 'Guardar cambios').click()
  const clean = await download(page, button(page, 'Descargar JSON'))
  expect(clean.content.toString()).not.toMatch(/apunte privado|Revisión de la metodología/)
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = 'yes'
    }
  })
  await button(page, 'Imprimir informe').click()
  const print = page.locator('#print-out')
  await expect(print.locator('article')).toHaveCount(3)
  await expect(print).toContainText('1.296 MW')
  await expect(print).toContainText('29,32 %')
  await expect(print).toContainText('5.300')
  await expect(print).not.toContainText('apunte privado')
  await page.emulateMedia({ media: 'print' })
  await expect(print).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(print).toHaveCSS('color', 'rgb(20, 36, 30)')
  await expect(print.locator('article header b').last()).toHaveText('Folio 03 / 03')
  expect((await page.pdf({ format: 'A4', printBackground: true })).byteLength).toBeGreaterThan(20000)
  await page.emulateMedia({ media: 'screen' })
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.getByLabel('Incluir notas privadas y salvedades').check()
  const backup = await download(page, button(page, 'Descargar JSON'))
  expect(backup.content.toString()).toContain('mi apunte privado')
  await button(page, 'Imprimir informe').click()
  await expect(print).toContainText(note)
  await expect(print.locator('img')).toHaveCount(0)
  await expect(print).toContainText('Revisión de la metodología')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await button(page, 'Eliminar Mi puerto').click()
  await button(page, 'Eliminar esta vista').click()
  await button(page, 'Deshacer').click()
  await button(page, 'Mis vistas (3)').click()
  await button(page, 'Eliminar Mi puerto').click()
  await button(page, 'Eliminar esta vista').click()
  await button(page, 'Mis vistas (2)').click()
  const upload = page.getByLabel('Importar cuaderno')
  await upload.setInputFiles({
    name: 'roto.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"incógnito"}'),
  })
  await expect(page.getByRole('dialog')).toContainText('Archivo no compatible')
  await upload.setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: backup.content,
  })
  await expect(titles).toHaveCount(3)
  await expect(page.locator('.saved-list')).toContainText(note)
  await button(page, 'Mi puerto').click()
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
  await ready(page)
  expect(decodeURIComponent(page.url())).not.toContain('apunte privado')
})

test('leer por páginas, controlar notas y recuperar por título desde el atlas', async ({ page }) => {
  await page.goto('/')
  const title = 'Observación siete'
  const note = 'Hipótesis confidencial'
  await save(page, title, note)
  await button(page, 'Cuaderno').click()
  await button(page, 'Siguiente historia').click()
  await save(page, 'Relación con Argelia')
  await button(page, 'Mis vistas (2)').click()
  await button(page, 'Leer cuaderno').click()
  const pageText = page.locator('.reading-page')
  await expect(pageText).toContainText('29,32 %')
  await button(page, 'Página siguiente').click()
  await expect(pageText).toContainText('1.296 MW')
  await expect(pageText).not.toContainText(note)
  await page.getByLabel('Mostrar e imprimir notas privadas').check()
  await expect(pageText).toContainText(note)
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = 'yes'
    }
  })
  await button(page, 'Imprimir página').click()
  await expect(page.locator('#print-out article')).toHaveCount(1)
  await expect(page.locator('#print-out')).toContainText(note)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await button(page, 'Organizar vistas').click()
  await button(page, 'Leer cuaderno').click()
  await expect(page.getByLabel('Mostrar e imprimir notas privadas')).not.toBeChecked()
  await button(page, 'Abrir vista').click()
  await expect(page.locator('.story-detail')).toContainText('29,32 %')
  const options = await search(page, 'hipotesis confidencial')
  await expect(page.locator('.search-results')).toContainText('Sin coincidencias')
  await page.locator('#atlas-search').fill('observacion siete')
  await expect(options.first()).toContainText('Mis vistas')
  await page.keyboard.press('Enter')
  await expect(page.locator('#inspector-title')).toContainText('Puerto de Sines')
  expect(decodeURIComponent(page.url())).not.toContain(title)
  expect(decodeURIComponent(page.url())).not.toContain(note)
})

test('cuaderno de ejemplo, cifras de la edición y descarga aislada del trabajo personal', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  await save(page, 'Mi investigación local', 'Mis comentarios de campo')
  await (await search(page, 'Ejemplos')).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('Cuaderno de ejemplo')
  const pages = dialog.getByRole('navigation').getByRole('button')
  await expect(pages).toHaveCount(14)
  const facts = dialog.locator('.reader-facts')
  for (const [index, content] of [
    '1.296 MW',
    'España',
    '29,32 %',
    '8,05 %',
    '-30,44 pp',
    'Cambió la composición',
    'Extracción',
    'Refino',
    '4.617.981.947 USD',
    '10.249,874 GWh',
    '2.970.475 m³',
    '12,74 %',
    'Corte del 50 %',
    '103.020,759 GWh',
  ].entries()) {
    await pages.nth(index).click()
    await expect(facts).toContainText(content)
  }
  const example = await download(page, button(page, 'Descargar ejemplo · JSON'))
  const serialized = example.content.toString()
  expect(serialized).not.toMatch(/investigación local|comentarios de campo/)
  expect(JSON.parse(serialized).entries).toHaveLength(14)
  await button(page, 'Mis vistas').click()
  await expect(dialog.locator('.saved-list>li')).toHaveCount(1)
  await button(page, 'Ver ejemplos').click()
  await pages.nth(4).click()
  await button(page, 'Abrir vista').click()
  await expect(page.locator('.supplier-conclusion')).toContainText('-30,44 pp')
  await page.goto('/?v=df88b09058db')
  await (await search(page, 'cuaderno de ejemplo')).first().click()
  await expect(pages).toHaveCount(6)
  await expect(dialog).not.toContainText('gas licuado')
  await expect(dialog).not.toContainText('salida del Reino Unido')
})
