import { parse } from 'csv-parse/sync'
import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect, button, download, closeModal, ready, search, save } from './helpers'
const open = (params: Record<string, unknown> = {}) =>
  '/?vista=' +
  encodeURIComponent(JSON.stringify({ mode: 'relations', relations: { tab: 'corridor', ...params } }))
const rows = (buffer: Buffer) => parse(buffer, { columns: true, bom: true }) as Record<string, string>[]
async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
test('Mazara · calendario, orientación, cambio de año y descarga del balance diario', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const results = await search(page, 'Mazara del Vallo')
  await results.filter({ hasText: 'Mazara del Vallo · flujo de gas' }).click()
  await expect(page.locator('.cp-metrics')).toContainText('243.591,76 GWh')
  await ready(page)
  await audit(page)
  const divider = page.getByRole('separator', { name: 'Ancho del panel izquierdo' })
  await divider.press('ArrowLeft')
  await expect(divider).toHaveAttribute('aria-valuenow', '57')
  await divider.press('Enter')
  await page.locator('.cp-profile-bars button').nth(1).click()
  await expect(page.locator('.cp-metrics')).toContainText('16.849,16 GWh')
  await button(page, 'Volver al año').click()
  await button(page, 'Simular corte').click()
  await expect(page.locator('.cp-metrics')).toContainText('46.642,4 GWh')
  await expect(page.locator('.cp-metrics')).toContainText('día 13')
  await expect(page.locator('.cp-balance')).toBeInViewport({ ratio: 0.97 })
  await audit(page)
  await button(page, 'Acumulado').click()
  await page.getByLabel('Día del balance').press('Home')
  await expect(page.locator('.cp-key span').first()).toContainText('Hasta el día 1')
  await page.getByLabel('Día del balance').press('End')
  await expect(page.locator('.cp-key span').first()).toContainText('Hasta el día 90')
  await button(page, 'Exportar').click()
  const file = await download(page, page.getByRole('button', { name: /Datos · CSV/ }))
  const data = rows(file.content)
  expect(data).toHaveLength(90)
  expect(data[0]).toMatchObject({ punto: 'ITP-00093', corte_pct: '100', mes_maximo: 'Febrero de 2023' })
  expect(+data[11].sin_cubrir_gwh).toBe(0)
  expect(+data[12].sin_cubrir_gwh).toBeGreaterThan(0)
  expect(data.reduce((s, v) => s + Number(v.sin_cubrir_gwh), 0)).toBeCloseTo(46642.3974, 3)
  const image = await download(page, page.getByRole('button', { name: /Balance diario · PNG/ }))
  expect(image.content.toString('ascii', 1, 4)).toBe('PNG')
  expect(image.content.readUInt32BE(16)).toBe(2320)
  await closeModal(page)
  await page.getByRole('spinbutton', { name: 'Duración · días' }).fill('30')
  await page.getByRole('checkbox', { name: 'Passo Gries' }).uncheck()
  await page.getByRole('checkbox', { name: 'Aplicar un tope propio' }).check()
  await page.getByRole('spinbutton', { name: /Tope de las otras entradas/ }).fill('5')
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Passo Gries' })).not.toBeChecked()
  await expect(page.getByRole('spinbutton', { name: /Tope de las otras entradas/ })).toHaveValue('5')
  await expect(page.locator('.cp-metrics')).toContainText('30 días')
  await page.getByLabel('Año de referencia').selectOption('2026')
  await expect(page.locator('.cp-empty')).toContainText('Falta un período completo')
  await page.getByLabel('Período', { exact: true }).selectOption('1')
  await expect(page.locator('.cp-metrics')).toBeVisible()
  await page.getByLabel('País del punto').selectOption('PRT')
  await expect(page.locator('.cp-metrics')).toContainText('Sin datos')
  await expect(page.getByRole('slider', { name: 'Reserva nacional asignada' })).toBeDisabled()
})
test('Geografía, contraste, valor y medición se recorren sin cambiar 2024', async ({ page }) => {
  test.setTimeout(95000)
  await page.goto('/')
  await button(page, 'Ver mundo').click()
  await expect(button(page, 'Ir a Sines')).toBeVisible()
  await button(page, 'Ir a Sines').click()
  await page.locator('.atlas-case').click()
  await page.locator('.case-book li button').first().click()
  await page.getByLabel('Año de importación').selectOption('2024')
  await expect(page.locator('.basis-strip')).toBeVisible()
  await button(page, 'Relaciones').click()
  await expect(page.getByLabel('Año', { exact: true })).toHaveValue('2024')
  await expect(page.getByLabel('Importador')).toHaveValue('ITA')
  await button(page, 'Mediciones en Mazara del Vallo').click()
  await expect(page.getByLabel('Año de referencia')).toHaveValue('2024')
  await button(page, 'Investigar propiedad').click()
  await expect(page.locator('.rd-heading')).toContainText('P6649')
  await button(page, 'Flujos 2021–2026').click()
  await expect(page.getByLabel('Año de referencia')).toHaveValue('2024')
})
test('Retorno de foco por Escape y por botón al salir de cinco diálogos', async ({ page }) => {
  await page.goto(open())
  await expect(page.locator('.cp-metrics')).toBeVisible()
  for (const name of ['Fuentes y método', 'Mis vistas', 'Guardar vista', 'Compartir vista', 'Exportar']) {
    const trigger = button(page, name)
    for (const escape of [true, false]) {
      await trigger.focus()
      await trigger.press('Enter')
      await expect(page.getByRole('dialog')).toBeVisible()
      if (name === 'Fuentes y método') {
        const side = page.locator('.source-side')
        const before = await page.getByRole('dialog').getAttribute('data-placement')
        await side.click()
        await expect(page.getByRole('dialog')).not.toHaveAttribute('data-placement', before!)
      }
      if (escape) await closeModal(page)
      else await button(page, 'Cerrar diálogo').click()
      await expect(trigger).toBeFocused()
    }
  }
})
test('Red de relaciones, selección de tramo, CSV y cobertura de la matriz', async ({ page }) => {
  test.setTimeout(100000)
  await page.goto(open({ tab: 'exposure', market: 'ITA', peer: 'DZA' }))
  await button(page, 'Red indirecta').click()
  const study = page.locator('.network-study')
  await expect(study).toContainText('2,996 %')
  await expect(page.locator('.nw-detail')).toContainText('2,5327 pp')
  await page.locator('.nw-lanes button').nth(1).click()
  await expect(page.locator('.nw-detail h3')).toHaveText('España')
  await page.reload()
  await expect(page.locator('.nw-detail h3')).toHaveText('España')
  await audit(page)
  const csv = rows((await download(page, button(page, 'Conexiones · CSV'))).content)
  expect(csv).toHaveLength(10)
  expect(csv[0]).toMatchObject({ mercado: 'ITA', intermedio: 'FRA', socio_del_grupo: 'DZA' })
  await button(page, 'Comparar productos').click()
  await expect(page.locator('.matrix-basis')).toContainText('del valor bilateral')
  const matrix = rows((await download(page, button(page, 'Matriz CSV'))).content)
  expect(matrix).toHaveLength(100)
  expect(+matrix[0].cobertura_partidas_pct).toBeGreaterThan(0)
  await button(page, 'Propiedad').click()
  const branch = page.locator('.st-row').filter({ hasText: 'Criteria Caixa' }).first()
  await branch.click()
  await expect(page.locator('.rd-interest')).toContainText('12,74 %')
  await expect(button(page, 'Copiar ruta')).toBeVisible()
  await page.locator('.st-issues summary').click()
  await page.getByLabel('Nivel a revisar').selectOption('P4572')
  await button(page, 'Abrir ficha').click()
  await expect(page.locator('.st-warning')).toContainText('100,5 %')
  await audit(page)
})
test('Caso guiado, anotación vinculada, privacidad e informe navegable sin servicios externos', async ({
  page,
  context,
}) => {
  test.setTimeout(130000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await page.locator('.atlas-case').click()
  await audit(page)
  await button(page, 'Añadir caso al cuaderno').click()
  await expect(page.locator('.wb-row')).toHaveCount(8)
  const currentRow = page.locator('.wb-row[aria-current="true"]')
  const original = await currentRow.innerText()
  const hit = page.locator('.wb-row:not([aria-current]) > label').first()
  const check = hit.locator('input')
  const initially = await check.isChecked()
  const region = await hit.boundingBox()
  expect(Math.min(region!.width, region!.height)).toBeGreaterThanOrEqual(24)
  await hit.click({ position: { x: 2, y: 2 } })
  expect(await check.isChecked()).toBe(!initially)
  await expect(currentRow).toHaveText(original, { useInnerText: true })
  await hit.click({ position: { x: 2, y: 2 } })
  await expect(page.locator('.wb-reading')).toContainText('37,59 pp')
  await button(page, 'Anotar resultado 2').click()
  await page.getByLabel('Clase de anotación').selectOption('hypothesis')
  await page.getByLabel('Texto de la anotación').fill('Nota personal <img src=x onerror=alert(1)>')
  await page.getByLabel('Fuente de la anotación').fill('https://example.org/referencia')
  await button(page, 'Guardar anotación').click()
  // The draft already contains both strings while the cross-tab write is pending.
  await expect(page.locator('.wb-editor')).toHaveCount(0)
  const saved = page.locator('.wb-notes section').filter({ hasText: 'Nota personal' })
  await expect(saved).toHaveCount(1)
  await expect(saved.locator('blockquote')).toContainText('41,56 %')
  await page.reload()
  await expect(saved).toContainText('Nota personal')
  await audit(page)
  await page.getByLabel('Buscar en el cuaderno').fill('Nota personal')
  await expect(page.locator('.wb-row')).toHaveCount(1)
  await button(page, 'Borrar búsqueda del cuaderno').click()
  await page.locator('.wb-row button').last().click()
  await expect(page.locator('.wb-difference')).toContainText('8.556,18 GWh')
  await audit(page)
  await page.getByLabel('Seleccionar todas las vistas filtradas').check()
  await button(page, 'Preparar informe (8)').click()
  await page.getByText('Personalizar informe · HTML y PDF').click()
  await page.getByLabel('Título del informe').fill('Balance de Italia')
  await page.getByLabel('Introducción pública').fill('Pérdida < 60.064 GWh & supuestos.')
  await audit(page)
  const html = page.getByRole('button', { name: /Informe navegable/ })
  const report = await download(page, html)
  const file = report.content.toString()
  expect(file).not.toContain('Nota personal')
  expect(file).toContain('8.556,18 GWh')
  expect(file).toContain('3.928,59 GWh')
  expect(file).toContain('valor de Shapley')
  expect(file).not.toContain('127.0.0.1')
  await page.getByLabel('Incluir enlaces a esta instalación').check()
  await page.getByLabel('Incluir contenido privado').check()
  const personal = (await download(page, html)).content.toString()
  expect(personal).toContain('Nota personal &lt;img')
  expect(personal).toContain('127.0.0.1')
  const privateCopy = (await download(page, page.getByRole('button', { name: /Trasladar consultas/ })))
    .content
  expect(privateCopy.toString()).toContain('Nota personal')
  const doc = await context.newPage()
  await doc.setContent(file)
  await expect(doc.locator('h1')).toHaveText('Balance de Italia')
  await expect(doc.locator('.intro')).toHaveText('Pérdida < 60.064 GWh & supuestos.')
  await expect(doc.locator('article')).toHaveCount(8)
  await expect(
    doc
      .locator('article')
      .first()
      .getByRole('link', { name: /Eurostat anual/ }),
  ).toHaveAttribute('href', /\/nrg_ti_gas\/default\/table/)
  await expect(doc.locator('article').last().locator('.balance-start')).toHaveCount(2)
  expect(
    await doc
      .locator('.reference')
      .evaluateAll((ns) =>
        ns.every(
          (n) =>
            (n as HTMLAnchorElement).protocol === 'https:' &&
            n.getAttribute('rel') === 'noopener noreferrer',
        ),
      ),
  ).toBe(true)
  await expect(doc.locator('script')).toHaveCount(0)
  await expect(doc.locator('img')).toHaveCount(4)
  expect(
    await doc
      .locator('img')
      .evaluateAll((ns) => ns.every((v) => (v as HTMLImageElement).naturalWidth > 0)),
  ).toBe(true)
  const recovery = await download(doc, doc.locator('a[download]'))
  expect(JSON.parse(recovery.content.toString()).entries).toHaveLength(8)
  await doc.close()
  await page.keyboard.press('Escape')
  await button(page, 'Explorar').click()
  await page.locator('.atlas-case').click()
  await page.locator('.case-book li button').last().click()
  await expect(page.locator('.wb-difference')).toContainText('8.556,18 GWh')
  await page.locator('.wb-drivers summary').click()
  await expect(page.locator('.wb-drivers')).toContainText('3.928,59 GWh')
  await button(page, 'Partir de A').click()
  await page.getByRole('checkbox', { name: 'Ahorro diario' }).check()
  await expect(page.locator('.wb-try output')).toContainText('42.142,4 GWh')
  await audit(page)
  await button(page, 'Abrir prueba').click()
  await expect(page.locator('.cp-metrics')).toContainText('42.142,4 GWh')
  await button(page, 'Cuaderno').click()
  await expect(page.locator('.wb-row')).toHaveCount(8)
  await page.locator('.wb-row button').last().click()
  await expect(page.locator('.wb-difference')).toContainText('8.556,18 GWh')
})
test('Una comparación guardada no depende de la permanencia de sus dos originales', async ({ page }) => {
  test.setTimeout(100000)
  await page.goto(open({ simulation: true }))
  await expect(page.locator('.cp-metrics')).toBeVisible()
  await save(page, 'Escenario A', 'Nota que debe quedar fuera')
  await page.getByRole('spinbutton', { name: 'Duración · días' }).fill('30')
  await save(page, 'Escenario B')
  await button(page, 'Cuaderno').click()
  await button(page, 'Comparar vistas').click()
  await expect(page.locator('.wb-difference')).toContainText('Horizontes distintos')
  await page.getByLabel('Título de la comparación').fill('Duraciones')
  await button(page, 'Guardar comparación').click()
  await expect(page.locator('.wb-row')).toHaveCount(3)
  await button(page, 'Preparar informe').click()
  const portable = await download(page, page.getByRole('button', { name: /Trasladar consultas/ }))
  const archive = JSON.parse(portable.content.toString())
  expect(archive.entries).toHaveLength(1)
  expect(archive.entries[0].pair.right.scene.relations.duration).toBe(90)
  expect(archive.entries[0].scene.relations.duration).toBe(30)
  expect(portable.content.toString()).not.toContain('Nota que debe quedar fuera')
  await page.evaluate((a) => localStorage.setItem('geomap.notebook.v1', JSON.stringify(a)), archive)
  await page.reload()
  await expect(page.locator('.wb-row')).toHaveCount(1)
  await expect(page.locator('.wb-difference')).toContainText('Horizontes distintos')
  await expect(page.locator('.wb-panes .wb-reading')).toHaveCount(2)
})

test('Almería · distinguir el saldo, la entrada y el tope agregado de regasificación', async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.goto(open({ simulation: true, point: 'ITP-00048', flowYear: 2025, reroute: 100 }))
  await expect(page.locator('.cp-bulletin')).toContainText('107.179 GWh')
  await expect(page.locator('.cp-bulletin')).toContainText('108.662,597 GWh')
  await expect(page.locator('.cp-nation')).toContainText('331.424,1 GWh')
  const cap = page.getByRole('checkbox', { name: /Limitar el GNL/ })
  await cap.check()
  await expect(page.locator('.cp-access')).toContainText('67,15 GWh/día')
  await expect(page.locator('.cp-access')).toContainText('Reduce la sustitución')
  await button(page, 'Ahorrar 5 % de la demanda media').click()
  await expect(page.getByRole('spinbutton', { name: /Reducción de demanda/ })).toHaveValue('45')
  await page.reload()
  await expect(cap).toBeChecked()
  const weeks = page.locator('.cp-week-bars button')
  await expect(weeks).toHaveCount(13)
  await weeks.first().press('ArrowRight')
  await expect(weeks.nth(1)).toBeFocused()
  await expect(page.locator('.cp-weeks > div').last()).toContainText('Semana 2 · días 8–14')
  await page.locator('.cp-weekly summary').click()
  await expect(page.locator('.cp-weekly tbody tr').last()).toContainText('Días 85–90')
  await audit(page)
  await button(page, 'Fuentes y método').click()
  await expect(page.getByRole('dialog')).toContainText('Consumo interior de España')
  await expect(page.getByRole('dialog')).toContainText('Enagás · Boletín Estadístico del Gas')
  await closeModal(page)
  await button(page, 'Exportar').click()
  const csv = rows((await download(page, page.getByRole('button', { name: /Datos · CSV/ }))).content)
  expect(csv).toHaveLength(90)
  expect(csv.at(-1)).toMatchObject({
    semana: '13',
    tvb_acceso_pct: '5',
    saldo_enagas_almeria_gwh: '107179',
    ahorro_objetivo_gwh_dia: '45',
    tvb_disponible_gwh_periodo: '490175',
  })
  expect(Number(csv[0].limite_final_gwh_dia)).toBeCloseTo(67.14726, 4)
  await closeModal(page)
  await page.getByLabel('Año de referencia').selectOption('2026')
  await page.getByLabel('Período', { exact: true }).selectOption('8')
  await expect(page.locator('.cp-nation')).toContainText('cero en agosto de 2026')
  await expect(page.locator('.cp-bulletin')).toHaveCount(0)
})
test('Zoom de escritorio · controles, lectura e índice alternable con teclado', async ({ page }) => {
  await page.goto('/')
  await page.locator('.atlas-case').click()
  await button(page, 'Añadir caso al cuaderno').click()
  await expect(page.locator('.wb-index')).toBeVisible()
  await page.setViewportSize({ width: 640, height: 520 })
  await expect(page.locator('.wb-index')).toBeHidden()
  await button(page, 'Mostrar índice').press('Enter')
  await expect(page.locator('.wb-index')).toBeVisible()
  await page.locator('.wb-row button').last().press('Enter')
  await expect(page.locator('.wb-title h1')).toBeFocused()
  await expect(page.locator('.wb-difference')).toContainText('Saldo / consumo de referencia')
  await expect(page.locator('.wb-index')).toBeHidden()
  const clipped = await page
    .locator('.wb-header button:visible,.wb-tools button')
    .evaluateAll((nodes) =>
      nodes.filter((n) => n.getBoundingClientRect().right > innerWidth + 1).map((n) => n.textContent),
    )
  expect(clipped).toEqual([])
  await audit(page)
})

test('Cobertura diaria · identifica huecos internos, fin del archivo y fecha del máximo', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(open({ point: 'ITP-00048', flowYear: 2026 }))
  const toggle = page.locator('.cp-calendar-fold')
  await expect(toggle).toContainText('61 días fuera del archivo')
  await toggle.press('Enter')
  const october = page.locator('button.cp-date-row').nth(9)
  await expect(october.locator('.missing')).toHaveCount(5)
  await expect(page.locator('button.cp-date-row').last()).toBeDisabled()
  await page.locator('.cp-calendar').evaluate((node) => node.scrollIntoView({ block: 'start' }))
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720)
  await expect(page.locator('.rd-tabs')).toBeInViewport({ ratio: 1 })
  await october.press('Enter')
  await expect(toggle).toContainText('5 días sin medida')
  await expect(page.locator('.cp-day-readout')).toContainText('24–25, 29–31')
  await audit(page)
  await button(page, 'Exportar').click()
  const file = await download(page, page.getByRole('button', { name: /Datos · CSV/ }))
  const data = rows(file.content)
  expect(data).toHaveLength(1)
  expect(data[0]).toMatchObject({
    fechas_sin_medida: '2026-10-24|2026-10-25|2026-10-29|2026-10-30|2026-10-31',
    fechas_flujo_cero: '',
    inicio_max_7d: '2026-10-01',
    fin_max_7d: '2026-10-07',
  })
  await closeModal(page)
  await button(page, 'Simular corte').click()
  await expect(page.locator('.cp-empty')).toContainText('Falta un período completo')
})

test('Cruce de gas · las 361 líneas del CSV reproducen las cuotas y el filtro recupera 82 casos', async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.goto(
    '/?vista=' +
      encodeURIComponent(
        JSON.stringify({
          mode: 'compare',
          comparison: { topic: 'gas', reporter: 'ITA', partner: 'DZA', gasYear: 2023, external: false },
        }),
      ),
  )
  await button(page, 'Contrastar series').click()
  const csv = async () =>
    rows(
      (
        await download(
          page,
          page.getByRole('dialog').getByRole('button', { name: 'Descargar CSV', exact: true }),
        )
      ).content,
    )
  await expect(page.locator('.diag-list button')).toHaveCount(361)
  const all = await csv()
  expect(all).toHaveLength(361)
  expect(new Set(all.map((v) => [v.declarante, v.socio, v.año].join('/'))).size).toBe(361)
  for (const entry of all) {
    expect(entry).toMatchObject({
      producto: 'G3000',
      unidad: 'MIO_M3',
      meses_socio: '12',
      meses_total: '12',
    })
    const annual = (100 * Number(entry.anual)) / Number(entry.base_anual)
    const monthly = (100 * Number(entry.mensual)) / Number(entry.base_mensual)
    expect(annual).toBeCloseTo(+entry.cuota_anual_pct, 7)
    expect(monthly).toBeCloseTo(+entry.cuota_mensual_pct, 7)
    expect(monthly - annual).toBeCloseTo(+entry.mensual_menos_anual_pp, 7)
  }
  await page.getByLabel('Diferencia absoluta mínima').selectOption('5')
  await expect(page.locator('.diag-list button')).toHaveCount(82)
  expect(await csv()).toEqual(all.filter((v) => Math.abs(+v.mensual_menos_anual_pp) >= 5))
  await page.getByLabel('Año del contraste').selectOption('2023')
  for (const search of ['ITA DZA', 'DZA → ITA', 'Italia / Argelia', 'Argelia Italia 2023']) {
    await page.getByLabel('Filtrar por país o socio').fill(search)
    await expect(page.locator('.diag-list button')).toHaveCount(1)
    await expect(page.locator('.diag-list button')).toContainText('Argelia → Italia')
  }
  await button(page, 'Abrir mensual').click()
  await expect(page.locator('.basis-strip')).toContainText('37,59 pp')
})

test('Matriz comercial · reintentar un índice dañado y cotejar el CSV con la edición previa', async ({
  page,
}) => {
  test.setTimeout(110000)
  let attempts = 0
  await page.route('**/matrix-ESP.bin', async (route) => {
    attempts++
    if (attempts === 1)
      await route.fulfill({ body: 'tabla incompleta', contentType: 'application/octet-stream' })
    else await route.continue()
  })
  const link = open({ tab: 'trade', matrix: true })
  const matrix = page.locator('.rd-matrix .rd-rank')
  const exportRows = async () => {
    await expect(matrix).toHaveCount(100, { timeout: 35000 })
    const data = rows((await download(page, button(page, 'Matriz CSV'))).content)
    expect(data).toHaveLength(100)
    expect(data[0].total_bilateral_mercancias_usd).not.toBe('')
    return data
  }
  await page.goto(link)
  await expect(page.locator('.rd-products .rd-error')).toContainText('verificar el conjunto de productos')
  await expect(matrix).toHaveCount(0)
  await button(page, 'Volver a intentar').click()
  const indexed = await exportRows()
  expect(attempts).toBe(2)
  await page.goto(link + '&v=3af5cc1b85d1')
  const original = await exportRows()
  expect(original[0].edicion).toBe('3af5cc1b85d1')
  expect(indexed[0].edicion).not.toBe(original[0].edicion)
  expect(attempts).toBe(2)
  const comparable = (row: Record<string, string>) => ({ ...row, edicion: '' })
  expect(indexed.map(comparable)).toEqual(original.map(comparable))
})

test('Comercio y dependencia conservan el mapa y la cámara, con anchuras independientes', async ({
  page,
}) => {
  const camera = { lon: -2.5, lat: 36.4, zoom: 4.7 }
  await page.goto(open({ tab: 'trade', market: 'ESP', peer: 'DZA', camera }))
  await ready(page)
  const map = await page.locator('.rd-map canvas[data-ready=true]').elementHandle()
  const divider = page.getByRole('separator', { name: 'Ancho del panel izquierdo' })
  const savedCamera = () => JSON.parse(new URL(page.url()).searchParams.get('vista')!).relations.camera
  await divider.press('Shift+ArrowRight')
  await expect(divider).toHaveAttribute('aria-valuenow', '57')
  await button(page, 'Dependencia').click()
  await expect(page.locator('.rd-ga-score')).toContainText('40 coincidencias de 88')
  await expect(divider).toHaveAttribute('aria-valuenow', '49')
  expect(await map.evaluate((el) => el.isConnected)).toBe(true)
  expect(savedCamera()).toEqual(camera)
  await divider.press('Shift+ArrowLeft')
  await expect(divider).toHaveAttribute('aria-valuenow', '44')
  await button(page, 'Comercio').click()
  await expect(page.locator('.rd-accent')).toContainText('4.618 M USD')
  expect(await map.evaluate((el) => el.isConnected)).toBe(true)
  expect(savedCamera()).toEqual(camera)
  await expect(divider).toHaveAttribute('aria-valuenow', '57')
  await button(page, 'Analizar dependencia').click()
  await expect(divider).toHaveAttribute('aria-valuenow', '44')
  expect(await map.evaluate((el) => el.isConnected)).toBe(true)
  await button(page, 'Flujos físicos').click()
  await expect(page.locator('.rd-metrics')).toContainText('365 / 365')
  expect(savedCamera()).toBeUndefined()
})

test('Cobertura de red · abre un mes con las flechas y exporta la serie filtrada sin completar huecos', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(open())
  await ready(page)
  const trigger = button(page, 'Todos los puntos')
  await trigger.click()
  const box = page.getByRole('dialog', { name: 'Cobertura de la red de gas' })
  const total = box.locator('.cv-stats')
  await expect(total).toContainText('24 de 30')
  await expect(total).toContainText('311 de 360')
  await expect(box.locator('tbody tr')).toHaveCount(30)
  const active = box.locator('button[tabindex="0"]')
  await expect(active).toHaveAccessibleName(/Mazara del Vallo. 2023/)
  await active.press('Home')
  await expect(active).toBeFocused()
  await expect(active).toHaveAccessibleName(/Mazara del Vallo. Enero de 2023/)
  await active.press('ArrowDown')
  await expect(active).toHaveAccessibleName(/Panigaglia. Enero de 2023/)
  await active.press('Control+End')
  await expect(active).toHaveAccessibleName(/Sines. 2023/)
  await active.press('Control+Home')
  await expect(box.locator('tbody tr').first().getByRole('button').first()).toBeFocused()
  await page.getByLabel('Año de cobertura', { exact: true }).selectOption('2026')
  await page.getByLabel('Zona de red', { exact: true }).selectOption('ESP')
  await expect(total).toContainText('72 de 90')
  await expect(box.locator('tbody tr')).toHaveCount(9)
  await button(page, 'GWh/día').click()
  await audit(page)
  const search = page.getByRole('searchbox', { name: 'Buscar punto u operador' })
  await search.fill('888888')
  await expect(button(page, 'CSV de la selección')).toBeDisabled()
  await expect(box).toContainText('No hay puntos con estos filtros')
  await search.fill('ES-TSO almeria')
  await expect(box.locator('tbody tr')).toHaveCount(1)
  await expect(box.locator('tbody button')).toHaveCount(11)
  const sample = rows((await download(page, button(page, 'CSV de la selección'))).content)
  expect(sample).toHaveLength(12)
  expect(sample[8]).toMatchObject({
    dias_a_cero: '4',
    lista_a_cero: '18|19|20|21',
    estado: 'Completo',
    simulacion_mensual: 'Sí',
  })
  expect(sample[9]).toMatchObject({
    lista_sin_medida: '24|25|29|30|31',
    dias_medidos: '26',
    estado: 'Parcial',
    simulacion_mensual: 'No',
  })
  expect(sample[10]).toMatchObject({
    estado: 'Fuera del archivo',
    dias_fuera_del_archivo: '30',
    dias_sin_medida: '0',
    gwh_medidos: '',
  })
  await active.press('End')
  await active.press('ArrowLeft')
  await expect(active).toHaveAccessibleName(/Almería. Octubre de 2026/)
  await expect(box.locator('.cv-readout')).toContainText('Solo consulta')
  await active.press('ArrowLeft')
  await expect(box.locator('.cv-readout')).toContainText('Admite simulación')
  await expect(box.locator('.cv-readout')).toContainText('A cero · 18–21')
  await active.press('Enter')
  await expect(box).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(page.getByLabel('Año de referencia', { exact: true })).toHaveValue('2026')
  await expect(page.getByLabel('Período', { exact: true })).toHaveValue('9')
  await expect(page.locator('.cp-heading h2')).toContainText('Almería')
  await trigger.click()
  await page.getByLabel('Zona de red', { exact: true }).selectOption('PRT')
  await page.getByLabel('Sentido del flujo', { exact: true }).selectOption('exit')
  await expect(box.locator('tbody tr')).toHaveCount(5)
  await expect(box.getByLabel('Zona de red', { exact: true })).toHaveValue('')
  await box.getByRole('button', { name: /Tarifa. Enero de 2026/ }).click()
  await expect(page.locator('.cp-heading')).toContainText('Conexión hacia Marruecos')
  await expect(page.getByLabel('Sentido', { exact: true })).toHaveValue('exit')
  await page.reload()
  await expect(page.getByLabel('Período', { exact: true })).toHaveValue('1')
  await expect(page.getByLabel('Punto de medición', { exact: true })).toHaveValue('ITP-00082')
})
