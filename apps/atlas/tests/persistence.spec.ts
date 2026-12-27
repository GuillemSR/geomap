import { test, expect, button, save, download } from './helpers'

test('dos pestañas guardan a la vez y deshacer conserva las vistas nuevas', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([page.goto('/'), other.goto('/')])
  await Promise.all([save(page, 'Centrales'), save(other, 'Puertos')])
  await button(page, 'Cuaderno').click()
  await button(page, 'Mis vistas (2)').click()
  await button(page, 'Eliminar Centrales').click()
  await button(page, 'Eliminar esta vista').click()
  await save(other, 'Entradas de gas', 'Declaraciones de importadores')
  await expect(button(page, 'Mis vistas (2)')).toBeVisible()
  await button(page, 'Deshacer').click()
  await button(page, 'Mis vistas (3)').click({ timeout: 5000 })
  const list = page.locator('.saved-list')
  await expect(list).toContainText('Declaraciones de importadores')
  await expect(list).toContainText('Centrales')
  await expect(list).toContainText('Puertos')
  await other.close()
})

test('dos borradores de una ficha conservan sus notas y su consulta original', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await save(page, 'Observación', 'Primera anotación')
  const other = await context.newPage()
  await other.goto('/')
  for (const tab of [page, other]) {
    await button(tab, 'Cuaderno').click()
    await button(tab, 'Mis vistas (1)').click()
    await button(tab, 'Editar Observación').click()
  }
  await page.getByRole('textbox', { name: 'Nota privada', exact: true }).fill('Versión A')
  await other.getByRole('textbox', { name: 'Nota privada', exact: true }).fill('Versión B')
  await button(other, 'Guardar cambios').click()
  await expect(page.getByRole('alert')).toContainText('otra pestaña')
  await expect(page.getByRole('textbox', { name: 'Nota privada', exact: true })).toHaveValue('Versión A')
  await button(page, 'Guardar como copia').click()
  await expect(page.locator('.entry-title')).toHaveCount(2)
  await expect(other.locator('.entry-title')).toHaveCount(2)
  const { content } = await download(page, button(page, 'Descargar JSON'))
  const entries = JSON.parse(content.toString()).entries
  expect(entries[0].id).not.toBe(entries[1].id)
  expect(entries[0].scene).toEqual(entries[1].scene)
  expect(entries[0].scene.mode).toBe('atlas')
  expect(content.toString()).not.toContain('Versión')
  await expect(page.locator('.saved-list')).toContainText('Versión A')
  await expect(page.locator('.saved-list')).toContainText('Versión B')
  await other.close()
})

test('un fallo de escritura mantiene el borrador y permite descargarlo o reintentar', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const store = Storage.prototype.setItem
    let first = true
    Storage.prototype.setItem = function (key, value) {
      if (first && key === 'geomap.notebook.v1') {
        first = false
        throw new DOMException('Cuota agotada', 'QuotaExceededError')
      }
      store.call(this, key, value)
    }
  })
  await page.goto('/')
  await button(page, 'Guardar vista').click()
  await page.getByRole('textbox', { name: 'Nota privada', exact: true }).fill('Origen por verificar')
  await button(page, 'Guardar en el cuaderno').click()
  await expect(page.getByRole('alert')).toContainText('espacio')
  const { content } = await download(page, button(page, 'Descargar copia'))
  expect(JSON.parse(content.toString()).entries[0].note).toBe('Origen por verificar')
  await button(page, 'Guardar en el cuaderno').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Cuaderno').click()
  await button(page, 'Mis vistas (1)').click()
  await expect(page.locator('.saved-list')).toContainText('Origen por verificar')
})

test('una ficha eliminada en otra pestaña se puede recuperar desde el editor con su propio mapa', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await save(page, 'La central', 'Datos históricos')
  await button(page, 'Cuaderno').click()
  await button(page, 'Mis vistas (1)').click()
  await button(page, 'Editar La central').click()
  const other = await context.newPage()
  await other.goto('/?vista=' + encodeURIComponent(JSON.stringify({ mode: 'book' })))
  await button(other, 'Mis vistas (1)').click()
  await button(other, 'Eliminar La central').click()
  await button(other, 'Eliminar esta vista').click()
  await expect(page.getByRole('alert')).toContainText('eliminó en otra pestaña')
  await button(page, 'Guardar como copia').click()
  await expect(page.locator('.saved-list')).toContainText('Datos históricos')
  await button(page, 'La central').click()
  await expect(page.locator('#inspector-title')).toHaveText('Puerto de Sines')
  await other.close()
})
