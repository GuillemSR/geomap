import { expect } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { portableBrowser } from './offline.mjs'
import { guides, guideKeys } from '../src/lib/guides.ts'

// The Python launcher verifies and serves a disposable extraction of the ZIP.
// The HTML opens in a different, empty browser context with no storage shared.
const port = Number(process.env.GEOMAP_PORT)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Usa npm run test:exchange')
const local = 'http://127.0.0.1:' + port + '/'
const { url, browser, server } = await portableBrowser()
const unexpected = []
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' })
const watch = async (target) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  page.on('pageerror', (err) => unexpected.push(err.message))
  page.on('request', (req) => {
    if (!req.url().startsWith(target) && !/^(data:|blob:)/.test(req.url()))
      unexpected.push(req.url().slice(0, 100))
  })
  page.setDefaultTimeout(16000)
  await page.goto(target)
  if (target === url) await page.context().setOffline(true)
  await page.locator('.atlas-case').waitFor()
  return page
}
async function download(page, control) {
  const [file] = await Promise.all([page.waitForEvent('download'), control.click()])
  return readFile(await file.path())
}
async function prepare(page) {
  await page.getByLabel('Seleccionar todas las vistas filtradas').check()
  await button(page, 'Preparar informe (8)').click()
  await expect(page.getByLabel('Incluir contenido privado')).not.toBeChecked()
}
async function additionalCase(name, section, count, title, introduction, output) {
  const first = await watch(local)
  await first.locator('.atlas-case').click()
  await first.getByRole('radio', { name: section }).check()
  const original = await download(first, button(first, 'Descargar caso · JSON'))
  const template = JSON.parse(original)
  expect(template.entries).toHaveLength(count)
  expect(
    template.entries.every((entry) => entry.study.project === title && entry.study.comments.length === 1),
  ).toBe(true)
  await first.context().close()
  const other = await watch(url)
  await button(other, 'Cuaderno').click()
  await button(other, 'Mis vistas').click()
  await other
    .getByLabel('Importar cuaderno')
    .setInputFiles({ name: name + '.json', mimeType: 'application/json', buffer: original })
  await expect(other.locator('.saved-list')).toContainText(template.entries.at(-1).title)
  await button(other.getByRole('dialog'), 'Mis investigaciones').click()
  const rows = other.locator('.wb-row button')
  await expect(rows).toHaveCount(count)
  for (const [i, entry] of template.entries.entries()) {
    await rows.nth(i).click()
    const active = other.locator('.wb-row[aria-current="true"]')
    await expect(active).toContainText(entry.title)
    await expect(other.locator('.wb-reading ol')).toHaveCount(entry.pair ? 2 : 1)
    if (entry.pair) await expect(other.locator('.wb-difference')).toContainText('B − A')
  }
  let table
  if (name === 'baterias') {
    await rows.nth(7).click()
    await other.locator('.wb-net summary').click()
    await expect(other.locator('.wb-net-title')).toContainText('+11,91 pp')
    table = await download(other, button(other, 'Red completa · CSV'))
    expect(table.toString().trim().split(/\r?\n/)).toHaveLength(79)
  }
  await other.getByLabel('Seleccionar todas las vistas filtradas').check()
  await button(other, `Preparar informe (${count})`).click()
  const privateContent = other.getByLabel('Incluir contenido privado')
  await expect(privateContent).not.toBeChecked()
  await other.getByText('Personalizar informe · HTML y PDF').click()
  await other.getByLabel('Título del informe').fill(title)
  await other.getByLabel('Introducción pública').fill(introduction)
  const report = await download(other, button(other, /Informe navegable/))
  expect(report.toString()).not.toContain('127.0.0.1')
  for (const entry of template.entries)
    expect(report.toString()).not.toContain(entry.study.comments[0].text)
  await privateContent.check()
  const back = await download(other, button(other, /Trasladar consultas/))
  expect(JSON.parse(back)).toEqual(template)
  const doc = await other.context().newPage()
  await doc.setContent(report.toString())
  const articles = doc.locator('article')
  await expect(articles).toHaveCount(count)
  await expect(doc.locator('script')).toHaveCount(0)
  if (name === 'baterias') {
    await expect(articles.nth(4)).toContainText('71,77 %')
    await expect(articles.nth(7)).toContainText('60 pares comunes')
    await expect(articles.nth(7)).toContainText('10,695 pp')
    await expect(articles.nth(7)).toContainText('Alemania')
    await expect(articles.last()).toContainText('86,47 %')
  } else {
    await expect(articles.nth(6)).toContainText('2.367')
    await expect(doc.locator('img')).toHaveCount(4)
  }
  if (table) {
    const embedded = await download(doc, doc.locator('a[download$=".csv"]'))
    expect(embedded.equals(table)).toBe(true)
  }
  const recovered = JSON.parse(await download(doc, doc.locator('a[download$=".json"]')))
  expect(recovered.entries.every((e) => !e.study && !e.note && !e.caveat)).toBe(true)
  expect(recovered.entries.map((e) => [e.scene, e.pair])).toEqual(
    template.entries.map((e) => [e.scene, e.pair]),
  )
  await other.context().close()
  if (output) {
    await writeFile(resolve(output, `GeoMap-${name}.json`), original)
    await writeFile(resolve(output, `GeoMap-informe-${name}.html`), report)
    if (table) await writeFile(resolve(output, 'GeoMap-aportes.csv'), table)
  }
  console.log(
    `✓ ${title} · ${count} consultas del ZIP, apuntes, comparaciones e informe autónomo comprobados sin red`,
  )
}

// Move all research guides in a single notebook. Check both the private round trip
// and the sanitized report while the portable context is disconnected.
async function researchCases() {
  const source = await watch(local)
  const { revision, files } = await (await source.request.get(local + 'editions/current.json')).json()
  if (!files['ob-s-es-price-index']) {
    await source.context().close()
    if (process.env.GEOMAP_REQUIRE_RESEARCH === '1') throw Error('Faltan las series del Observatorio')
    return
  }
  await source.locator('.atlas-case').click()
  const records = []
  for (const key of guideKeys) {
    const radio = source.getByRole('radio', { name: new RegExp(guides[key].label) })
    await radio.locator('..').click()
    await expect(source.locator('#case-title')).toHaveText(guides[key].title)
    const json = JSON.parse(await download(source, button(source, 'Descargar caso · JSON')))
    expect(json.entries.every((e) => e.revision === revision && e.study?.comments.length === 1)).toBe(
      true,
    )
    records.push(json)
  }
  await source.context().close()
  const combined = { ...records[0], entries: records.flatMap((r) => r.entries) }
  const entries = combined.entries
  expect(new Set(entries.map((e) => e.id)).size).toBe(57)
  const other = await watch(url)
  await button(other, 'Cuaderno').click()
  await button(other, 'Mis vistas').click()
  await other.getByLabel('Importar cuaderno').setInputFiles({
    name: 'investigaciones.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(combined)),
  })
  await expect(other.locator('.saved-list')).toContainText(entries.at(-1).title)
  await button(other.getByRole('dialog'), 'Mis investigaciones').click()
  const rows = other.locator('.wb-row button')
  await expect(rows).toHaveCount(entries.length)
  for (const rec of records) {
    const pair = rec.entries.find((e) => e.pair)
    expect(pair).toBeDefined()
    await rows.filter({ hasText: pair.title }).click()
    await expect(other.locator('.wb-difference')).toContainText('B − A')
    await expect(other.locator('.wb-reading ol')).toHaveCount(2)
  }
  await other.getByLabel('Seleccionar todas las vistas filtradas').check()
  await button(other, 'Preparar informe (57)').click()
  const privacy = other.getByLabel('Incluir contenido privado')
  await expect(privacy).not.toBeChecked()
  const html = (await download(other, button(other, /Informe navegable/))).toString()
  expect(html).not.toContain('127.0.0.1')
  for (const rec of records) expect(html).not.toContain(rec.entries[0].study.comments[0].text)
  await privacy.check()
  const recovered = JSON.parse(await download(other, button(other, /Trasladar consultas/)))
  const byId = (list) => list.toSorted((a, b) => a.id.localeCompare(b.id))
  expect(byId(recovered.entries)).toEqual(byId(entries))
  const report = await other.context().newPage()
  await report.setContent(html)
  await expect(report.locator('article')).toHaveCount(entries.length)
  await expect(report.locator('script')).toHaveCount(0)
  const body = await report.locator('body').innerText()
  expect(body).toContain('4.986.595.676 USD')
  expect(body).toContain('0,03 %')
  expect(body).not.toMatch(/\bNaN\b|\bundefined\b|No se pudo|No se ha podido/)
  const clean = JSON.parse(await download(report, report.locator('nav a[download$=".json"]')))
  expect(clean.entries.every((e) => !e.note && !e.study && !e.caveat)).toBe(true)
  expect(clean.entries).toHaveLength(entries.length)
  await other.context().close()
  console.log(
    '✓ ZIP → HTML sin conexión · 57 vistas del Observatorio y el Laboratorio, siete comparaciones y copias pública y privada',
  )
}

try {
  const desk = await watch(local)
  await desk.locator('.atlas-case').click()
  const original = await download(desk, button(desk, 'Descargar caso · JSON'))
  const example = JSON.parse(original)
  expect(example.entries).toHaveLength(8)
  expect(example.entries.every((e) => e.study.comments.length === 1)).toBe(true)
  await button(desk, 'Añadir caso al cuaderno').click()
  await expect(desk.locator('.wb-reading')).toContainText('37,59 pp')
  await prepare(desk)
  const shared = await download(desk, button(desk, /Trasladar consultas/))
  const clean = JSON.parse(shared)
  expect(clean.entries).toHaveLength(8)
  expect(clean.entries.every((e) => !e.study && !e.note && !e.caveat)).toBe(true)
  expect(clean.entries.map((e) => e.scene)).toEqual(example.entries.map((e) => e.scene))
  expect(clean.entries[7].pair).toEqual(example.entries[7].pair)
  expect(clean.exportedWith.application).toEqual('GeoMap')
  expect(clean.exportedWith.cartography['cartography/sources.json']).toHaveLength(64)
  await desk.context().close()
  console.log('✓ ZIP · ocho consultas, dos escenarios y comparación sin campos privados')

  const offline = await watch(url)
  await button(offline, 'Cuaderno').click()
  await button(offline, 'Mis vistas').click()
  const input = offline.getByLabel('Importar cuaderno')
  await input.setInputFiles({ name: 'investigacion.json', mimeType: 'application/json', buffer: shared })
  await expect(offline.locator('.saved-list')).toContainText('Efecto de la respuesta al corte')
  await button(offline.getByRole('dialog'), 'Mis investigaciones').click()
  await expect(offline.locator('.wb-row')).toHaveCount(8)
  await expect(offline.locator('.wb-reading')).toContainText('37,59 pp')
  await expect(offline.locator('.wb-reading')).toContainText('41,56 %')
  await expect(offline.locator('.wb-citation')).toContainText('Eurostat')
  await offline.locator('.wb-row button').last().click()
  await expect(offline.locator('.wb-difference')).toContainText('8.556,18 GWh')
  await prepare(offline)
  await offline.getByText('Personalizar informe · HTML y PDF').click()
  await offline.getByLabel('Título del informe').fill('Gas en el Mediterráneo')
  await offline
    .getByLabel('Introducción pública')
    .fill(
      'Italia · 2023. ¿Cuánto gas declaró importar de Argelia y qué ocurriría si se interrumpiera la entrada de Mazara durante 90 días? Las declaraciones de origen y las mediciones de red son independientes. Los dos escenarios usan la media diaria del año.',
    )
  const report = await download(offline, button(offline, /Informe navegable/))
  expect(report.toString()).not.toContain('127.0.0.1')
  expect(report.toString()).not.toContain(example.entries[0].study.comments[0].text)
  const doc = await offline.context().newPage()
  await doc.setContent(report.toString())
  await expect(doc.locator('article')).toHaveCount(8)
  await expect(doc.locator('script')).toHaveCount(0)
  await expect(doc.locator('img')).toHaveCount(4)
  await doc.locator('nav .tab').last().click()
  await expect(doc.locator('article').last()).toBeInViewport()
  await expect(doc.locator('article').last()).toContainText('8.556,18 GWh')
  const recovered = JSON.parse(await download(doc, doc.locator('a[download]')))
  expect(recovered).toEqual(clean)
  console.log('✓ HTML sin red · informe autónomo, imágenes y consultas recuperadas sin pérdida')
  await doc.close()

  await offline.keyboard.press('Escape')
  await button(offline, 'Mis vistas (8)').click()
  const archived = resolve(import.meta.dirname, '../../../docs/geomap-v3/cuaderno-mundial.json')
  await input.setInputFiles(archived)
  await expect(offline.locator('.saved-list')).toContainText('carbonatos de litio')
  await button(offline, 'Volver a la investigación').click()
  await expect(offline.locator('.wb-row')).toHaveCount(18)
  await offline.locator('.wb-row button').first().click()
  await expect(offline.locator('.wb-reading')).toContainText('3af5cc1b85d1')
  await expect(offline.locator('.wb-reading')).toContainText('82,82 %')
  await expect(offline.locator('.wb-reading')).toContainText('60,19 %')
  await expect(offline.locator('.wb-reading')).not.toContainText('37,59 pp')
  expect(unexpected).toEqual([])
  console.log('✓ Restauradas las diez consultas de 3af5cc1b85d1 junto con las ocho nuevas')
  const output = process.env.ATLAS_CASE_OUTPUT
  if (output) {
    await mkdir(output, { recursive: true })
    await writeFile(resolve(output, 'GeoMap-mediterraneo.json'), original)
    await writeFile(resolve(output, 'GeoMap-informe-mediterraneo.html'), report)
  }
  await offline.context().close()
  await additionalCase(
    'almeria',
    /España · gas/,
    9,
    'Almería y el gas de España',
    '¿Qué pasaría si se interrumpiera la entrada de Almería durante 90 días? La simulación toma como referencia 2025 y cambia una sola restricción sobre el GNL. El comercio y los votos de 2023 dan contexto. El calendario de 2026 permite comprobar el tratamiento de los días sin medida.',
    output,
  )
  await additionalCase(
    'baterias',
    /Litio y baterías/,
    10,
    'Del litio a las baterías',
    'Entre 2023 y 2024, la cuota de China en las compras españolas de baterías de ion de litio cayó 17,87 puntos porcentuales por valor. El peso indirecto de la red subió 11,91 puntos. ¿Qué cambió en las compras de España a otros proveedores y en las de estos a China? Los datos de extracción y de comercio pertenecen a registros independientes.',
    output,
  )
  await researchCases()
  expect(unexpected).toEqual([])
} finally {
  await browser.close()
  server.close()
}
