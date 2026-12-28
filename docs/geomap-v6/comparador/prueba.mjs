// Check the finished single-file deliverable against the original binary tables.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { chromium, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { parse } from 'csv-parse/sync'

const project = resolve(import.meta.dirname, '../../..')
const output = resolve(project, 'dist-desktop')
const folder = resolve(project, 'apps/atlas/public/editions')
const html = await readFile(resolve(output, 'Comparador.html'))
const { revision } = JSON.parse(await readFile(resolve(folder, 'current.json')))
const table = async (id) =>
  JSON.parse(gunzipSync(await readFile(resolve(folder, revision, id + '.bin'))))
const cat = await table('ob-catalog')
const national = new Map()
for (const meta of cat.indicators) {
  const data = await table('ob-s-' + meta.id)
  if (Object.keys(data.values).some((k) => k in cat.areas))
    national.set(meta.id, { ...meta, ...data })
}
assert.equal(national.size, 370)
const packed = JSON.parse(
  html.toString().match(/<script type="application\/json" id="edition">([\s\S]*?)<\/script>/)[1],
)
assert.equal(packed.revision, revision)
assert.equal(packed.rows.length, national.size)
assert.deepEqual(Object.keys(packed.countries), Object.keys(cat.areas))
assert.equal(Object.keys(packed.countries).length, 230)
let values = 0
for (const row of packed.rows) {
  const raw = national.get(row.id)
  assert.deepEqual(row.periods, raw.periods)
  const eligible = (entries) =>
    Object.fromEntries(Object.entries(entries ?? {}).filter(([id]) => id in cat.areas))
  assert.deepEqual(row.values, eligible(raw.values))
  assert.deepEqual(row.marks, eligible(raw.flags))
  for (const year of Object.values(row.values)) values += year.filter(Number.isFinite).length
}
assert.equal(values, packed.count)
assert.equal(values, 1077919)
console.log(
  '✓',
  national.size,
  'series y',
  values,
  'observaciones idénticas a las tablas de investigación',
)

function reference(a, b, year) {
  const ref = new Map()
  for (const [id, r] of national) {
    const known = (iso) =>
      r.periods.filter(
        (p, i) => Number.isFinite(r.values[iso]?.[i]) && Number(p.slice(0, 4)) <= year,
      )
    const one = known(a),
      two = known(b)
    const common = one.filter((period) => two.includes(period))
    const kind = common.length
      ? 'common'
      : one.length
        ? two.length
          ? 'disjoint'
          : 'a'
        : two.length
          ? 'b'
          : 'neither'
    const period = (kind === 'a' ? one : kind === 'b' ? two : common).at(-1) ?? ''
    const pos = r.periods.indexOf(period)
    const val = (iso) => String(r.values[iso]?.[pos] ?? '').replace('.', ',')
    const marks = (iso) =>
      [...(r.flags?.[iso]?.[period] ?? '')].map((k) => cat.flags[k]).join(' · ')
    ref.set(id, {
      kind,
      period,
      left: val(a),
      right: val(b),
      flagA: marks(a),
      flagB: marks(b),
    })
  }
  return ref
}
function mismatchPair() {
  for (const [id, r] of national) {
    const series = Object.keys(r.values).filter((iso) => iso in cat.areas)
    for (const a of series)
      for (const b of series) {
        if (a === b || r.values[a].some((v, i) => v !== null && Number.isFinite(r.values[b][i])))
          continue
        return { id, a, b }
      }
  }
  throw new Error('No hay pares sin cruce')
}

const requests = [],
  errors = []
const connection = createServer((req, res) => {
  if (req.url !== '/') {
    requests.push(req.url)
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': 'text/html;charset=utf-8',
    'Content-Length': html.length,
    'Cache-Control': 'no-store',
  })
  res.end(html)
})
connection.listen(0, '127.0.0.1')
await once(connection, 'listening')
const url = `http://127.0.0.1:${connection.address().port}/`
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || process.env.ATLAS_CHROMIUM || undefined,
  })
  const ctx = await browser.newContext({
    locale: 'es-ES',
    viewport: { width: 1440, height: 900 },
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(4500)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  page.on('request', (req) => {
    if (req.url() !== url && !/^(?:blob|data):/.test(req.url()))
      requests.push(req.url().slice(0, 200))
  })
  await page.goto(url)
  await ctx.setOffline(true)
  await page.evaluate(() => document.fonts.ready)
  const loc = (selector) => page.locator(selector)
  const click = (selector) => loc(selector).click()
  const choose = (id, value) => loc('#' + id).selectOption(String(value))
  const search = (s) => loc('#search').fill(s)
  const snap = async (name) => {
    if (process.env.GEOMAP_SHOTS) {
      await mkdir(process.env.GEOMAP_SHOTS, { recursive: true })
      await page.screenshot({
        path: resolve(process.env.GEOMAP_SHOTS, 'comparar' + name + '.png'),
      })
    }
  }
  const csv = async (selector) => {
    const [file] = await Promise.all([page.waitForEvent('download'), click(selector)])
    const bytes = await readFile(await file.path())
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf')
    const parsed = parse(bytes, {
      bom: true,
      columns: true,
      delimiter: ';',
      skip_empty_lines: true,
    })
    for (const row of parsed) {
      assert.equal(Object.keys(row).length, 25)
      assert.equal(row.edición_geomap, revision)
      assert.match(row.tabla_sha256, /^[a-f0-9]{64}$/)
      assert.match(row.url, /^https:\/\//)
      for (const [key, val] of Object.entries(row))
        if (!['valor_a', 'valor_b'].includes(key)) assert.doesNotMatch(val, /^\s*[=+\-@]/)
    }
    return parsed
  }
  async function counts(a, b, y) {
    const ref = reference(a, b, y)
    const groups = ['common', 'a', 'b', 'disjoint', 'neither']
    const expected = groups.map((k) => [...ref.values()].filter((r) => r.kind === k).length)
    const ui = (await loc('#counts strong').allTextContents()).map(Number)
    assert.deepEqual(ui, expected)
    return ui
  }
  async function compareAll(a, b, y) {
    await click('#clear')
    const data = await csv('#csv')
    const ref = reference(a, b, y)
    assert.equal(data.length, ref.size)
    for (const row of data) {
      const truth = ref.get(row.id)
      assert.ok(truth, row.id)
      assert.equal(row.iso_a, a)
      assert.equal(row.iso_b, b)
      assert.equal(row.cierre, String(y))
      assert.equal(row.periodo, truth.period, row.id)
      assert.equal(row.valor_a, truth.left, row.id)
      assert.equal(row.valor_b, truth.right, row.id)
      assert.equal(row.marcas_a, truth.flagA, row.id)
      assert.equal(row.marcas_b, truth.flagB, row.id)
      ref.delete(row.id)
    }
    assert.equal(ref.size, 0)
  }
  async function layout(width, height) {
    await page.setViewportSize({ width, height })
    const faults = await page.evaluate(() => {
      const bad = []
      if (
        document.documentElement.scrollWidth > innerWidth ||
        document.documentElement.scrollHeight > innerHeight + 1
      )
        bad.push('documento')
      for (const node of document.querySelectorAll(
        '.filters,.tools,.pager,.leg,.columns,.detail,.series-line,td:not(:first-child)',
      )) {
        if (node.scrollWidth > node.clientWidth + 1)
          bad.push([
            node.tagName,
            node.className,
            node.textContent.slice(0, 30),
            node.scrollWidth - node.clientWidth,
          ])
      }
      return bad.slice(0, 15)
    })
    await snap('-' + width + ((await loc('#results tr').count()) === 370 ? '-all' : ''))
    assert.deepEqual(faults, [], String(width) + ' px · ' + JSON.stringify(faults))
  }
  async function accessibility() {
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    assert.deepEqual(
      report.violations.map((v) => [
        v.id,
        v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
      ]),
      [],
    )
  }
  await expect(loc('#detail h2')).toHaveText('Crecimiento real del PIB')
  assert.deepEqual(await counts('ESP', 'PRT', 2026), [208, 158, 0, 0, 4])
  await expect(loc('#results tr')).toHaveCount(208)
  await snap('')
  await page.pdf({
    path: resolve(output, 'Comparador.pdf'),
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  })
  for (const size of [
    [1920, 1080],
    [1440, 900],
    [1280, 720],
    [1024, 690],
  ])
    await layout(...size)
  await page.setViewportSize({ width: 1440, height: 900 })
  console.log('✓ Apertura y cuatro tamaños de escritorio, de 1.024 a 1.920 px')
  await accessibility()
  await click('#open')
  await expect(loc('#method')).toBeVisible()
  await expect(loc('#methodScope')).toContainText('1.077.919')
  await accessibility()
  await page.keyboard.press('Escape')
  await expect(loc('#open')).toBeFocused()
  console.log('✓ Revisión automática de accesibilidad y foco del diálogo')
  await expect(loc('#pair .a .amount')).toHaveText('3,46')
  await expect(loc('#pair .b .amount')).toHaveText('2,14')
  await expect(loc('#pair .a .desc')).toHaveText('2024')
  await expect(loc('#pair .delta strong')).toHaveText('+1,32 puntos porcentuales')
  await click('#swap')
  await expect(loc('#pair .delta strong')).toHaveText('-1,32 puntos porcentuales')
  await click('#swap')
  await click('#prev')
  await expect(loc('#pair .a .desc')).toHaveText('2023')
  await loc('#position').press('Home')
  await expect(loc('#position')).toHaveAttribute('aria-valuetext', '1990')
  await click('#last')
  await expect(loc('#last')).toBeDisabled()
  await click('#chart')
  await expect(loc('#last')).toBeEnabled()
  await click('#last')
  await click('#detail summary')
  await expect(loc('#detail code').first()).toHaveText('NY.GDP.MKTP.KD.ZG')
  await expect(loc('#detail a').first()).toHaveAttribute('rel', 'noopener noreferrer')
  const history = await csv('#history')
  assert.equal(history.length, 35)
  assert.equal(history.at(-1).valor_a, '3,455254056')
  assert.equal(history.at(-1).valor_b, '2,139671772')
  await compareAll('ESP', 'PRT', 2026)
  await layout(1280, 720)
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('#time')
  await expect(loc('#time').locator('..')).toHaveAttribute('aria-sort', 'descending')
  await click('#order')
  await expect(loc('#order').locator('..')).toHaveAttribute('aria-sort', 'ascending')
  await click('#order')
  await expect(loc('#order').locator('..')).toHaveAttribute('aria-sort', 'descending')
  await click('#group-common')
  await choose('freq', 'Q')
  await expect(loc('#results tr')).toHaveCount(4)
  await choose('freq', 'M')
  await expect(loc('#results tr')).toHaveCount(2)
  await choose('freq', 'A')
  await expect(loc('#results tr')).toHaveCount(202)
  await click('#clear')
  await click('#group-common')
  await search('ipc290750')
  await expect(loc('#empty')).toBeVisible()
  await expect(loc('#group-a strong')).toHaveText('1')
  await click('#clearEmpty')
  await expect(loc('#detail h2')).toHaveText('Inflación general')
  await expect(loc('#pair .a .desc')).toHaveText('nov 2026')
  await expect(loc('#pair .b .amount')).toHaveText('—')
  await expect(loc('#pair .delta')).toHaveCount(0)
  await expect(loc('.unit')).toContainText('443 observaciones')
  await snap('-ipc')
  const prices = await csv('#history')
  assert.equal(prices.at(-1).periodo, '2026-11')
  assert.equal(prices.at(-1).valor_a, '4')
  assert.ok(prices.some((item) => item.valor_a === '0'))
  assert.ok(prices.every((item) => item.valor_b === ''))
  await choose('year', 2019)
  await expect(loc('#pair .a .desc')).toHaveText('dic 2019')
  await click('#clear')
  await choose('year', 2026)
  await search('es-unemployment')
  await click('[data-row="es-unemployment"] button')
  await expect(loc('#detail .context')).toContainText('Ruptura de serie en 1T 2021')
  assert.ok(await loc('#chart .line.a').evaluate((x) => x.getAttribute('d').split('M').length >= 3))
  await search('es-growth')
  await click('[data-row="es-growth"] button')
  await expect(loc('#pair .marks')).toContainText('Cálculo de GeoMap')
  await choose('topic', 'prices')
  await search('inflacion GENERAL')
  await expect(loc('[data-row="es-cpi"]')).toHaveCount(1)
  await search('un-indicador-inexistente')
  await expect(loc('#results tr')).toHaveCount(0)
  await expect(loc('#csv')).toBeDisabled()
  await expect(loc('#print')).toBeDisabled()
  await click('#clearEmpty')
  await expect(loc('#results tr')).toHaveCount(370)
  await click('#group-neither')
  await expect(loc('#results tr')).toHaveCount(4)
  await expect(loc('#history')).toBeDisabled()
  console.log(
    '✓ Fechas, ceros, faltantes, rupturas, indicadores calculados, buscador y CSV histórico',
  )
  await click('#swap')
  assert.deepEqual(await counts('PRT', 'ESP', 2026), [208, 0, 158, 0, 4])
  await choose('a', 'JPN')
  await choose('b', 'CHL')
  for (const year of [2026, 2024, 2000, 1990]) {
    await choose('year', year)
    await counts('JPN', 'CHL', year)
    await compareAll('JPN', 'CHL', year)
  }
  await choose('year', 2026)
  await search('exchange')
  await click('[data-row="exchange"] button')
  await expect(loc('#chart')).toHaveCount(0)
  await expect(loc('#pair .delta')).toHaveCount(0)
  await expect(loc('#detail .context')).toContainText('moneda nacional')
  await search('consumer-prices')
  await click('[data-row="consumer-prices"] button')
  await expect(loc('#detail .context')).toContainText('base')
  const { id, a, b } = mismatchPair()
  if (a === 'CHL') await click('#swap')
  await choose('a', a)
  await choose('b', b)
  await click('#clear')
  await counts(a, b, 2026)
  await click('#group-disjoint')
  const different = await csv('#csv')
  assert.ok(different.some((row) => row.id === id))
  assert.ok(different.every((r) => r.periodo === '' && r.valor_a === '' && r.valor_b === ''))
  await click(`[data-row="${id}"] button`)
  await expect(loc('.context')).toContainText('No hay un periodo con dos observaciones')
  const separate = await csv('#history')
  assert.ok(separate.some((r) => r.valor_a !== '') && separate.some((r) => r.valor_b !== ''))
  assert.ok(separate.every((r) => r.valor_a === '' || r.valor_b === ''))
  await snap('-disjuntos')
  console.log('✓ Portugal y España, Japón y Chile en cuatro cortes y series disjuntas de', a, b, id)
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  const digest = (x) => createHash('sha256').update(x).digest('hex')
  const pdf = await readFile(resolve(output, 'Comparador.pdf'))
  await writeFile(
    resolve(output, 'Comparador.json'),
    JSON.stringify({ revision, html: digest(html), pdf: digest(pdf) }),
  )
  console.log('✓ Comparador sin red, sin solicitudes externas ni errores de página')
} finally {
  await browser?.close()
  connection.close()
  if (requests.length || errors.length) console.error({ requests, errors })
}
