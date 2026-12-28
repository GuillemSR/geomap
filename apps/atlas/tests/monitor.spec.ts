import type { Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { parse } from 'csv-parse/sync'
import { button, closeModal, download, expect, test } from './helpers'
import { researchEdition } from './edition'

test.beforeEach(({ request }) => researchEdition(request))
const launch = async (page: Page, watch: object = {}) => {
  await page.goto(
    '/?vista=' +
      encodeURIComponent(
        JSON.stringify({ mode: 'observatory', watch: { section: 'monitor', ...watch } }),
      ),
  )
  const main = page.getByRole('region', { name: 'Panel de seguimiento' })
  await expect(main.getByRole('heading', { name: 'Panel de indicadores' })).toBeVisible()
  return main
}
test('seguimiento · selecciona y ordena tres frecuencias y las recupera desde el cuaderno', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const main = await launch(page)
  await button(page, 'Personalizar').click()
  const editor = page.getByRole('dialog', { name: 'Elegir indicadores' })
  await editor.getByRole('button', { name: 'Vaciar', exact: true }).click()
  const search = editor.getByRole('textbox', { name: 'Buscar indicador para seguimiento' })
  for (const [id, title] of [
    ['es-cpi', 'Inflación general'],
    ['es-growth', 'Crecimiento real del PIB'],
    ['es-debt', 'Deuda pública de Maastricht'],
  ]) {
    await search.fill(id)
    await editor
      .getByRole('group', { name: 'Series para añadir' })
      .getByRole('button', { name: new RegExp(title) })
      .first()
      .click()
  }
  await editor.getByRole('button', { name: 'Subir Crecimiento real del PIB' }).click()
  await button(page, 'Aplicar selección').click()
  await expect(main.locator('tbody tr')).toHaveCount(3)
  await expect(main.locator('tbody tr').first()).toContainText('Crecimiento real del PIB')
  await main.getByLabel('Año de cierre').selectOption('2024')
  await main.getByLabel('Mes de cierre').selectOption('05')
  await expect(main.locator('tbody tr').first()).toContainText('1T 2024')
  await expect(main.locator('tbody tr').nth(1)).toContainText('may 2024')
  await expect(main.locator('tbody tr').nth(2)).toContainText('2023')
  const csv = await download(page, button(page, 'CSV'))
  const rows = parse(csv.content, { columns: true, delimiter: ';', bom: true }) as Record<
    string,
    string
  >[]
  expect(rows.map((r) => r.Periodo)).toEqual(['2024-Q1', '2024-05', '2023'])
  expect(rows[0]['Archivos SHA-256']).toMatch(/[0-9a-f]{64}/)
  await button(page, 'Guardar vista').click()
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue(/Seguimiento.*España.*2024-05/)
  await button(page, 'Guardar en el cuaderno').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(main.getByLabel('Mes de cierre')).toHaveValue('05')
  await button(page, 'Mis vistas').click()
  await button(page, 'Leer cuaderno').click()
  await expect(page.locator('.reading-page')).toContainText('Mi selección')
  await expect(page.locator('.reading-page')).toContainText('1T 2024')
  await expect(page.locator('.reading-page')).toContainText('may 2024')
})

test('seguimiento · dos países, dos políticas de fecha y comprobación de accesibilidad', async ({
  page,
}) => {
  const main = await launch(page, { board: { cut: '2023-12' } })
  await main.getByLabel('Panel de indicadores').selectOption('world')
  await button(page, 'Añadir referencia').click()
  const layer = page.getByRole('dialog', { name: 'Añadir referencia' })
  await layer.getByRole('textbox', { name: 'Buscar territorio' }).fill('Portugal')
  await layer.locator('.ob-place').filter({ hasText: 'PRT' }).first().click()
  await expect(main.getByRole('columnheader', { name: 'Portugal' })).toBeVisible()
  await expect(main).toContainText('10 diferencias comparables')
  await expect(main.locator('tbody tr').first()).toContainText('−0,74 pp')
  await button(page, 'Último propio').click()
  await expect(button(page, 'Último propio')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Citar esta vista').click()
  await expect(page.getByLabel('Texto de la cita')).toHaveValue(/Portugal/)
  await closeModal(page)
  await main
    .locator('tbody tr')
    .first()
    .getByRole('button', { name: /Fuente de/ })
    .click()
  await expect(page.getByRole('dialog')).toContainText('FMI')
  await closeModal(page)
  const audit = await new AxeBuilder({ page })
    .include('.mn-board')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations).toEqual([])
  await main
    .locator('tbody tr')
    .first()
    .getByRole('button', { name: /Abrir evolución/ })
    .click()
  await expect(page.getByLabel('Periodo de referencia')).toHaveValue('2023')
  await expect(button(page, 'Quitar Portugal')).toBeVisible()
  await button(page, 'Seguimiento').click()
  await expect(main.getByRole('columnheader', { name: 'Portugal' })).toBeVisible()
})

test('seguimiento · una serie se fija desde el gráfico y la falta de cobertura queda explícita', async ({
  page,
}) => {
  await page.goto(
    '/?vista=' +
      encodeURIComponent(
        JSON.stringify({
          mode: 'observatory',
          watch: { id: 'es-core', section: 'series', at: '2024-02' },
        }),
      ),
  )
  await button(page, 'Añadir a mi selección de seguimiento').click()
  await expect(page.locator('.mn-table tbody tr')).toHaveCount(1)
  await expect(page.locator('.mn-table')).toContainText('feb 2024')
  await expect(page.locator('.mn-table')).toContainText('Inflación subyacente')
  const main = await launch(page, {
    area: 'M08019',
    board: { preset: 'custom', series: ['es-cpi', 'town-pop'], peer: 'M28079' },
  })
  await expect(main.locator('tbody tr').first()).toContainText('Sin dato al cierre')
  await expect(
    main
      .locator('tbody tr')
      .first()
      .getByRole('button', { name: /Abrir evolución/ }),
  ).toBeDisabled()
  await expect(main.locator('tbody tr').nth(1)).toContainText('Población')
  await expect(main.getByRole('columnheader', { name: 'Madrid' })).toBeVisible()
  await expect(main).toContainText('1 de 2')
})

test('panorama · informe autónomo con doce áreas, CSV y consulta limpia', async ({ page, context }) => {
  const main = await launch(page, { board: { preset: 'profile' }, filter: 'término reservado' })
  const rows = main.locator('tbody tr')
  await expect(rows).toHaveCount(12)
  await expect(rows.nth(3)).toContainText('Ingresos tributarios totales')
  await expect(rows.nth(10)).toContainText('Reserva hídrica embalsada')
  const result = await download(page, button(page, 'Descargar informe del panel'))
  expect(result.name).toMatch(/^GeoMap-Panel-ESP-2026-12-[a-f0-9]{12}\.html$/)
  const html = result.content.toString()
  expect(html).not.toContain('reservado')
  expect(html).not.toMatch(/\bNaN\b|\bundefined\b|127\.0\.0\.1/)
  const doc = await context.newPage()
  const external: string[] = []
  doc.on('request', (req) => external.push(req.url()))
  await doc.setContent(html)
  await expect(doc.locator('h1')).toHaveText('España')
  await expect(doc.locator('article')).toHaveCount(12)
  await expect(doc.locator('article svg')).toHaveCount(12)
  await expect(doc.locator('script')).toHaveCount(0)
  await expect(doc.locator('article').nth(3)).toContainText('325.356 M€')
  const audit = await new AxeBuilder({ page: doc })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)])).toEqual([])
  await doc.locator('.main th a').nth(3).click()
  await expect(doc.locator('article').nth(3)).toBeInViewport()
  await doc.locator('article').nth(3).locator('summary').first().click()
  await expect(doc.locator('article').nth(3).locator('tbody tr')).toHaveCount(5)
  const csv = (await download(doc, doc.locator('nav a[download$=".csv"]'))).content
  expect(csv).toEqual((await download(page, button(page, 'CSV'))).content)
  const json = JSON.parse(
    (await download(doc, doc.locator('nav a[download$=".json"]'))).content.toString(),
  )
  expect(json.entries).toHaveLength(1)
  expect(json.entries[0].scene.watch.board.preset).toBe('profile')
  expect(json.entries[0].scene.watch.filter).toBe('')
  expect(external).toEqual([])
  await doc.close()
})
test('panorama · conserva la referencia, las lagunas y el cierre en un informe municipal', async ({
  page,
  context,
}) => {
  const main = await launch(page, {
    area: 'M08019',
    id: 'town-pop',
    board: {
      peer: 'M28079',
      preset: 'custom',
      series: ['town-pop', 'town-rent', 'town-income', 'es-cpi'],
      cut: '2024-12',
    },
  })
  await expect(main.locator('tbody tr')).toHaveCount(4)
  const result = await download(page, button(page, 'Descargar informe del panel'))
  const doc = await context.newPage()
  await doc.setContent(result.content.toString())
  await expect(doc.locator('h1')).toContainText('Barcelona y Madrid')
  await expect(doc.locator('article').last()).toContainText('Sin dato al cierre')
  await expect(doc.locator('article').last().locator('svg')).toHaveCount(0)
  await expect(doc.locator('article').first().locator('figure svg [stroke-dasharray]')).toHaveCount(1)
  const query = await doc.locator('a[download$=".json"]').getAttribute('href')
  const saved = JSON.parse(decodeURIComponent(query!.split(',')[1]))
  expect(saved.entries[0].scene.watch.board).toMatchObject({ cut: '2024-12', peer: 'M28079' })
  await doc.close()
})
