import { parse } from 'csv-parse/sync'
import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test, button, ready, save, download, closeModal, search } from './helpers'

async function open(page: Page) {
  await page.goto('/')
  await button(page, 'Relaciones').click()
  await expect(page.locator('.rd-metrics')).toBeVisible()
  await ready(page)
}

async function currentCSV(page: Page) {
  await button(page, 'Exportar').click()
  const file = await download(page, page.getByRole('button', { name: /Datos · CSV/ }))
  await closeModal(page)
  return parse(file.content, { columns: true, bom: true }) as Record<string, string>[]
}

test('Relaciones · un mismo flujo con dos puntos de vista, CSV y revisión HS92 separada', async ({
  page,
}) => {
  await open(page)
  await expect(page.locator('.rd-metrics')).toContainText('32,8 %')
  await expect(page.locator('.rd-contrast')).toContainText('29,32 %')
  await expect(page.locator('.rd-metrics')).toContainText('20,1 %')
  await button(page, 'Fuentes y método').click()
  await expect(page.getByRole('dialog')).toContainText('4.617.981.947 USD')
  await expect(page.getByRole('dialog')).toContainText('22.967.018.476 USD')
  await closeModal(page)
  const values = await currentCSV(page)
  expect(values).toHaveLength(27)
  expect(values[0].socio_miles_m3).toBe('10340177')
  expect(values[1].socio_miles_m3).toBe('')
  expect(values[0]).toMatchObject({
    socio: 'DZA',
    mercado: 'ESP',
    total_mercado_usd: '14090360664',
    valor_usd: '4617981947',
  })
  await button(page, 'Cambiar al punto de vista del socio').click()
  await expect(page.getByLabel('Exportador', { exact: true })).toHaveValue('DZA')
  await expect(page.locator('.rd-heading')).toContainText('Argelia → España')
  await expect(page.locator('.rd-metrics')).toContainText('32,8 %')
  await page.getByLabel('Producto', { exact: true }).selectOption('H271111')
  await expect(page.locator('.rd-bins button')).toHaveCount(30)
  await page.getByLabel('Año', { exact: true }).selectOption('2009')
  await page.reload()
  await expect(page.getByLabel('Año', { exact: true })).toHaveValue('2009')
  await page.getByLabel('Producto', { exact: true }).selectOption('271111')
  await expect(page.getByLabel('Año', { exact: true })).toHaveValue('2022')
  await page.getByLabel('Destino', { exact: true }).selectOption('TKL')
  await expect(page.locator('.rd-warning')).toContainText('Una ausencia no equivale a cero')
  await button(page, 'Ver primer socio').click()
  await expect(page.locator('.rd-warning')).toHaveCount(0)
  await page.getByLabel('Exportador', { exact: true }).selectOption('TKL')
  await button(page, 'Ver mayor operación').click()
  await expect(page.locator('.rd-warning')).toHaveCount(0)
  await expect(page.getByLabel('Año', { exact: true })).toHaveValue('2022')
  await expect(page.getByLabel('Producto', { exact: true })).toHaveValue('271111')
})

test('Relaciones · hipótesis de varios proveedores, persistencia, matriz y cuaderno', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Analizar dependencia').click()
  await expect(page.locator('.rd-accent')).toContainText('13,1 %')
  await expect(page.locator('.rd-volume-stress')).toContainText('11,73 %')
  await page.getByLabel('Añadir socio al escenario').selectOption('USA')
  await expect(page.locator('.rd-volume-stress')).toContainText('20,09 %')
  await page.getByRole('slider').first().press('End')
  await page.getByRole('slider').last().press('Home')
  await expect(page.locator('.rd-basket')).toContainText('Estados Unidos')
  await expect(page.locator('.rd-accent')).toContainText('54,7 %')
  await save(page, 'Interrupción en dos países')
  const rows = await currentCSV(page)
  expect(rows[0]).toMatchObject({ socios_escenario: 'DZA|USA', corte_pct: '100', sustitucion_pct: '0' })
  expect(rows[0].sin_cubrir_miles_m3).toBe('17710110')
  expect(rows[0].volumen_socio_escenario_miles_m3).toBe('10340177')
  expect(rows[1].volumen_socio_escenario_miles_m3).toBe('7369933')
  expect(rows[2].volumen_socio_escenario_miles_m3).toBe('')
  expect(+rows[0].sin_cubrir_usd).toBe(+rows[0].valor_usd + +rows[1].valor_usd)
  await button(page, 'Comparar productos').click()
  await expect(page.locator('.rd-matrix .rd-rank')).toHaveCount(100)
  const file = await download(page, button(page, 'Matriz CSV'))
  const records = parse(file.content, { columns: true, bom: true })
  expect(records).toHaveLength(100)
  await page.getByLabel('Grupo de productos').selectOption('Energía')
  await expect(page.locator('.rd-matrix .rd-rank')).toHaveCount(16)
  await page.locator('.rd-matrix .rd-rank').filter({ hasText: '271121' }).click()
  await expect(page.getByLabel('Producto', { exact: true })).toHaveValue('271121')
  await button(page, 'Mis vistas').click()
  await button(page, 'Leer cuaderno').click()
  await expect(page.locator('.reader-facts')).toContainText('Corte del 100 %')
  await button(page, 'Abrir vista').click()
  await expect(page.locator('.rd-basket')).toContainText('Estados Unidos')
  await expect(page.getByLabel('Producto', { exact: true })).toHaveValue('GAS')
})

test('Relaciones · electricidad diaria, cobertura y descarga con huecos', async ({ page }) => {
  await open(page)
  await button(page, 'Flujos físicos').click()
  const summary = page.locator('.rd-metrics')
  await expect(summary).toContainText('365 / 365 d')
  await button(page, 'Invertir sentido').click()
  await expect(summary).toContainText('Importador neto')
  await page.getByLabel('Período', { exact: true }).selectOption('3')
  await page.locator('.rd-bins button').nth(25).click()
  await expect(summary).toContainText('23 h')
  const day = await currentCSV(page)
  expect(day).toHaveLength(1)
  expect(day[0]).toMatchObject({ fecha_local: '2023-03-26', horas_dia: '23' })
  expect(+day[0].saldo_mwh).toBe(23 * (+day[0].salida_mw_medios - +day[0].entrada_mw_medios))
  await page.getByLabel('Período', { exact: true }).selectOption('0')
  await page.getByLabel('Interconexión', { exact: true }).selectOption('ESFR')
  await page.getByLabel('Año', { exact: true }).selectOption('2025')
  await expect(summary).toContainText('363 / 365 d')
  const rows = await currentCSV(page)
  expect(rows).toHaveLength(365)
  expect(rows.filter((v) => v.saldo_mwh === '')).toHaveLength(2)
  expect(rows.filter((v) => v.entrada_mwh === '0' || v.salida_mwh === '0').length).toBeGreaterThan(0)
})

test('Relaciones · GNL líquido, confianza, viajes y terminal de Sines', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await open(page)
  await button(page, 'Viajes de GNL').click()
  await expect(page.locator('.rd-accent')).toContainText('2.970.475 m³')
  const months = page.locator('.rd-power-grid .rd-bins small')
  await expect(months).toHaveCount(12)
  await expect(months.last()).toBeInViewport({ ratio: 1 })
  const sizes = await page
    .locator('.rd-power-grid .rd-bins small, .rd-readout, .rd-metric > span')
    .evaluateAll((nodes) => nodes.map((node) => parseFloat(getComputedStyle(node).fontSize)))
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12)
  await expect(page.locator('.rd-drawn')).toContainText('8 de 8 pares')
  await page.getByLabel('Confianza mín.').selectOption('4')
  await expect(page.locator('.rd-leg-row.rd-rank')).toHaveCount(19)
  await page.locator('.rd-leg-row.rd-rank').first().click()
  await expect(page.locator('.rd-grid-method')).toContainText('export')
  const rows = await currentCSV(page)
  expect(rows).toHaveLength(19)
  expect(rows.filter((v) => v.seleccionado === 'sí')).toHaveLength(1)
  await button(page, 'Ver el mundo').click()
  await page.getByLabel('País de descarga').selectOption('PRT')
  await page.getByLabel('Terminal de descarga').selectOption({ label: 'Sines LNG Terminal' })
  await expect(page.locator('.rd-metrics')).toContainText('8.837.208 m³')
  await button(page, 'Ver propiedad').click()
  await expect(page.locator('.rd-owner-list')).toContainText('REN Atlantico')
  await expect(page.locator('.rd-facts')).toContainText('Operador declarado')
  await button(page, 'Central de Sines').click()
  await expect(page.locator('.rd-accent')).toContainText('EDP')
  await button(page, 'Abrir en el atlas').click()
  await expect(page.locator('#inspector-title')).toContainText('Central de Sines')
})

test('Relaciones · cuotas directas, recursión, titulares e infraestructura', async ({ page }) => {
  await open(page)
  await button(page, 'Propiedad').click()
  const title = page.locator('.rd-heading')
  await expect(title).toContainText('Medgaz Gas Pipeline')
  await page.locator('.rd-owner').filter({ hasText: 'Sonatrach' }).click()
  await expect(page.locator('.rd-stakes')).toContainText('Government of Algeria')
  await button(page, 'Ver activo').click()
  await page.locator('.rd-owner').filter({ hasText: 'Naturgy' }).click()
  await page.locator('.rd-owner').filter({ hasText: 'Criteria Caixa' }).click()
  await expect(page.locator('.rd-interest')).toContainText('12,74 %')
  await page.reload()
  await expect(page.locator('.rd-interest')).toContainText('12,74 %')
  const rows = await currentCSV(page)
  expect(rows.filter((v) => v.en_ruta === 'sí').map((v) => v.cuota_pct)).toEqual(['49', '26'])
  expect(rows[0].ruta).toEqual('D42143|E890')
  await button(page, 'Fuentes y método').click()
  await expect(page.getByRole('dialog')).toContainText('12,74 %')
  await closeModal(page)
  await button(page, 'Oleoductos').click()
  await page.locator('.rd-search-door').click()
  await page.getByLabel('Activo, empresa o código', { exact: true }).fill('P0653')
  await page.locator('.rd-finder .rd-adjacent').first().click()
  await expect(title).toContainText('Druzhba')
  await button(page, 'Exportar').click()
  await ready(page)
  const png = await download(page, page.getByRole('button', { name: /Mapa · PNG/ }))
  expect(png.content.subarray(1, 4).toString()).toBe('PNG')
  await closeModal(page)
  const results = await search(page, 'carbonatos de litio')
  await results.first().click()
  await expect(page.getByLabel('Producto', { exact: true })).toHaveValue('283691')
})

test('Relaciones · accesibilidad, filtros y ediciones previas', async ({ page }) => {
  test.setTimeout(160000)
  await page.goto('/?v=6ebcfb533035')
  await button(page, 'Relaciones').click()
  await page.getByRole('link', { name: /Abrir la edición/ }).click()
  await expect(page.locator('.rd-trade-grid')).toBeVisible()
  for (const [name, selector] of [
    ['Comercio', '.rd-trade-grid'],
    ['Dependencia', '.rd-stress'],
    ['Flujos físicos', '.rd-grid-bar'],
    ['GNL marítimo', '.rd-shipping-bar'],
    ['Entradas de gas', 'select[aria-label="Punto de entrada"]'],
    ['Propiedad', '.rd-stakes'],
  ]) {
    await button(page, name).click()
    await expect(page.locator(selector)).toBeVisible()
    await ready(page)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]),
        name,
      )
      .toEqual([])
    for (const width of [1440, 1024, 800, 640]) {
      await page.setViewportSize({ width, height: width >= 1024 ? 768 : 520 })
      const outside = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.topbar button,.rd-bar select,.rd-tabs button,.rd-segment button,.rd-bar button',
          ),
        ]
          .filter((el) => {
            const box = el.getBoundingClientRect()
            return box.left < -1 || box.right > innerWidth + 1
          })
          .map((e) => e.getAttribute('aria-label') || e.textContent),
      )
      expect.soft(outside, name + ' ' + width).toEqual([])
      const scroll = await page.locator('.rd-main').evaluate((node) => {
        node.scrollLeft = node.scrollWidth
        const max = node.scrollLeft
        node.scrollLeft = 0
        return max
      })
      expect.soft(scroll, name + ' · desplazamiento horizontal a ' + width).toBe(0)
    }
    await page.setViewportSize({ width: 1366, height: 768 })
  }
})

test('Relaciones · coincidencia diplomática, inspección de socios y compatibilidad histórica', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Dependencia').click()
  await button(page, 'Votos en la ONU').click()
  const section = page.locator('#assembly')
  const score = section.locator('.rd-ga-score')
  await expect(score).toContainText('45,45 %')
  await expect(score).toContainText('40 coincidencias de 88')
  await button(page, 'Solo sí o no').click()
  await expect(score).toContainText('62,5 %')
  await expect(score).toContainText('40 coincidencias de 64')
  const base = section.locator('.rd-vote-base')
  await expect(base).toContainText('Composición de 88 resoluciones')
  await expect(base).toContainText('24 excluidas del cálculo')
  const box = await base.boundingBox()
  const bar = await section.locator('.rd-ga-stack').boundingBox()
  expect(box?.x).toBe(bar?.x)
  expect(box?.width).toBe(bar?.width)
  await page.getByLabel('Escala logarítmica en X').check()
  const points = section.locator('.rd-ga-dot')
  await expect(points).toHaveCount(27)
  await points.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(section.locator('.rd-ga-inspect')).toContainText('Estados Unidos')
  await expect(page.locator('.rd-basket')).toContainText('Argelia')
  await button(page, 'Lista').click()
  await page.getByLabel('Buscar socio de la ONU').fill('Portugal')
  await expect(section.locator('button.rd-ga-row')).toHaveCount(1)
  await section.locator('button.rd-ga-row').first().click()
  await expect(section.locator('.rd-ga-inspect')).toContainText('Portugal')
  await page.reload()
  await expect(score).toContainText('62,5 %')
  await expect(section.locator('button.rd-ga-row')).toHaveCount(27)
  const rows = await currentCSV(page)
  expect(rows[0]).toMatchObject({
    ag_incluye_abstenciones: 'no',
    ag_ambos_si: '40',
    ag_comparables: '64',
    ag_coincidencia_pct: '62.5',
  })
  await button(page, 'Fuentes y método').click()
  await expect(page.getByRole('dialog')).toContainText('40 coincidencias en 64')
  await closeModal(page)
  await page.getByLabel('Importador', { exact: true }).selectOption('EU27')
  await expect(section).toContainText('dos Estados miembros')
  await page.goto(
    '/?v=29df327ac94b&vista=' +
      encodeURIComponent(JSON.stringify({ mode: 'relations', relations: { tab: 'exposure' } })),
  )
  await expect(page.locator('.rd-stress')).toBeVisible()
  await expect(section).toHaveCount(0)
  await page.getByRole('link', { name: 'Abrir edición con votos ONU' }).click()
  await expect(page.locator('.rd-ga-score')).toContainText('40 coincidencias de 88')
})

test('Relaciones · entradas de gas, huecos, CSV, propiedad y continuidad entre ediciones', async ({
  page,
}) => {
  test.setTimeout(110000)
  await open(page)
  await button(page, 'Entrada en Almería · enero–marzo de 2023').click()
  const metrics = page.locator('.rd-metrics')
  const year = page.getByLabel('Año', { exact: true })
  const period = page.getByLabel('Período', { exact: true })
  const point = page.getByLabel('Punto de entrada', { exact: true })
  await expect(metrics).toContainText('21.811.914.362 kWh')
  const last = page.locator('.rd-bins button').last()
  await expect(last).toHaveAccessibleName('21.812 2023')
  await expect(last).toHaveAccessibleDescription('2023 · 21.811,914 GWh · 86/365 días')
  await expect(metrics).toContainText('86 / 365')
  await expect(metrics).toContainText('Parcial · hasta 27/03/2023')
  await expect(period.locator('option[value="4"]')).toBeDisabled()
  await ready(page)
  await button(page, 'Fuentes y método').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Source: ENTSOG TP')
  await expect(dialog).toContainText('P2055')
  await expect(dialog.getByRole('link', { name: 'Archivo de Bruegel' })).toHaveAttribute(
    'href',
    /greenbruegel\/gas-imports/,
  )
  await closeModal(page)
  const rows = await currentCSV(page)
  expect(rows).toHaveLength(3)
  expect(rows[2]).toMatchObject({
    punto: 'ITP-00048',
    ultima_medida: '2023-03-27',
    dias_validos: '27',
    mes_parcial: 'sí',
    variacion_periodo_interanual_pct: '',
  })
  expect(rows.reduce((a, v) => a + Number(v.entrada_kwh), 0)).toEqual(21811914362)
  await page.locator('.rd-bins button').filter({ hasText: '2022' }).first().click()
  await expect(metrics).toContainText('103.020.759.346 kWh')
  await expect(metrics).toContainText('+14,57 %')
  await button(page, 'Propiedad de Medgaz').click()
  await expect(page.locator('.rd-heading')).toContainText('Medgaz Gas Pipeline')
  await button(page, 'Entradas de gas · Almería').click()
  await expect(year).toHaveValue('2022')
  await page.locator('button.rd-entry-line').filter({ hasText: 'Tarifa' }).click()
  await expect(metrics).toContainText('354 / 365')
  await expect(metrics).toContainText('264')
  await expect(metrics).toContainText('11 días sin medida válida')
  await point.selectOption('LNG-00026')
  await year.selectOption('2023')
  await period.selectOption('3')
  await page.reload()
  await expect(point).toHaveValue('LNG-00026')
  await expect(period).toHaveValue('3')
  await expect(metrics).toContainText('29 / 31')
  await button(page, 'Propiedad de la terminal').click()
  await expect(page.locator('.rd-heading')).toContainText('Sines LNG Terminal')
  const records = await search(page, 'ENTSOG')
  await expect(records.first()).toContainText('Corredores de gas')
  await records.filter({ hasText: 'Entradas de gas en la península ibérica' }).click()
  await expect(point).toHaveValue('ITP-00048')
  await expect(year).toHaveValue('2022')
  await page.goto('/?v=b4e9aa53c0fe')
  await button(page, 'Relaciones').click()
  await button(page, 'Flujos físicos').click()
  await expect(page.locator('.rd-grid-bar')).toBeVisible()
  await expect(button(page, 'Entradas de gas')).toHaveCount(0)
})
