// Read the actual ZIP using a local origin. Serve only named entries and reject external traffic.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { unzipSync } from 'fflate'
import { AxeBuilder } from '@axe-core/playwright'
import { chromium, expect } from '@playwright/test'
const root = 'GeoMap-consulta/'
const zip = unzipSync(
  await readFile(resolve(import.meta.dirname, '../../../dist-desktop/GeoMap-consulta.zip')),
)
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const hashes = Buffer.from(zip[root + 'SHA256SUMS.txt'])
  .toString('utf8')
  .trim()
  .split('\n')
assert.equal(hashes.length + 1, Object.keys(zip).length)
const files = new Set()
for (const line of hashes) {
  const [hex, key] = line.split('  ')
  assert.match(key, /^[\w.-]+(?:\/[\w.-]+)?$/)
  assert.ok(!key.includes('..') && !files.has(key))
  assert.equal(hex, digest(zip[root + key]), key)
  files.add(key)
}
assert.equal(files.size, 26)
const failures = []
const server = createServer((req, res) => {
  const key = decodeURI(req.url.slice(1))
  const blob = zip[root + key]
  if (!files.has(key) || extname(key) !== '.html') {
    failures.push(key)
    res.writeHead(404).end()
  } else
    res
      .writeHead(200, {
        'Content-Type': 'text/html;charset=utf-8',
        'Content-Length': blob.length,
      })
      .end(blob)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || process.env.ATLAS_CHROMIUM || undefined,
  })
  const ctx = await browser.newContext({ locale: 'es-ES' })
  const page = await ctx.newPage()
  const base = `http://127.0.0.1:${server.address().port}/`
  ctx.on('request', (req) => {
    if (!req.url().startsWith(base) && !/^(?:blob|data):/.test(req.url()))
      failures.push(req.url().slice(0, 120))
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text().slice(0, 180))
  })
  page.on('pageerror', (err) => failures.push(err.message))
  await page.goto(base + 'INICIO.html')
  const links = await page
    .locator('a')
    .evaluateAll((nodes) => [...new Set(nodes.map((a) => a.getAttribute('href')))])
  assert.deepEqual(
    new Set(links),
    new Set([...files].filter((x) => x !== 'INICIO.html').concat('SHA256SUMS.txt')),
  )
  for (const [width, height] of [
    [1024, 690],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    if (process.env.GEOMAP_SHOTS) {
      await mkdir(process.env.GEOMAP_SHOTS, { recursive: true })
      await page.screenshot({
        fullPage: true,
        path: resolve(process.env.GEOMAP_SHOTS, 'consulta-' + width + '.png'),
      })
    }
    assert.deepEqual(
      await page.evaluate(() =>
        [...document.querySelectorAll('body,header,section,.buttons,article,figure,li,footer')]
          .filter((n) => n.scrollWidth > n.clientWidth + 1)
          .map((n) => n.tagName),
      ),
      [],
    )
  }
  assert.deepEqual(
    await page
      .locator('.legend span')
      .evaluateAll((nodes) => nodes.map((el) => getComputedStyle(el).color)),
    ['rgb(0, 104, 89)', 'rgb(57, 84, 184)'],
  )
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
  await page.locator('a[href="Comparador.html"]').click()
  await expect(page.locator('#results tr')).toHaveCount(208)
  await page.setViewportSize({ width: 1280, height: 800 })
  for (const file of links.filter(
    (name) => extname(name) === '.html' && name !== 'Comparador.html',
  )) {
    await page.goto(base + file)
    await expect(page.locator('body')).toContainText('GeoMap')
    assert.doesNotMatch(await page.locator('body').innerText(), /undefined|\[object Object\]|NaN/)
    assert.ok(await page.locator('body').evaluate((n) => n.innerText.length > 900))
  }
  assert.deepEqual(failures, [])
  console.log(
    '✓ Portada, enlaces a todas las piezas, navegación al comparador y diez documentos HTML sin descargas externas',
  )
} finally {
  await browser?.close()
  server.close()
}
