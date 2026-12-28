/** Compile the research guide from the actual desktop build and the exported case books.
 * No material is downloaded. Only the local, revision-checked application is opened. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { guides, guideKeys } from '../../apps/atlas/src/lib/guides.ts'
import { pages } from './recorridos.mjs'

const root = resolve(import.meta.dirname, '../../apps/atlas')
const bundle = resolve(root, 'dist')
const out = resolve(root, '../../dist-desktop/guia6')
const shots = resolve(out, 'capturas')
const cases = resolve(out, 'Ejemplos')
const manifest = JSON.parse(await readFile(resolve(bundle, 'editions/current.json'), 'utf8'))
assert(
  manifest.files['ob-s-es-price-index'] && manifest.files['ob-hs22'],
  'Activa el Observatorio completo y compila el atlas.',
)
const { revision } = manifest
const build = createHash('sha256')
  .update(await readFile(resolve(bundle, 'index.html')))
  .digest('hex')
const fingerprint = JSON.stringify({
  revision,
  build,
  views: pages.map(({ key, scene, action }) => ({ key, scene, action })),
})
const stateFile = resolve(out, 'build.json')
const fragment = (key) => resolve(shots, key + '.jpg')
const button = (page, name) => page.getByRole('button', { name, exact: true })
const viewport = { width: 1440, height: 900 }
const disabled = { reducedMotion: 'reduce', locale: 'es-ES', timezoneId: 'Europe/Madrid', viewport }
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const filenames = {
  'households-case': 'vivienda',
  'income-case': 'poder-de-compra',
  'fiscal-case': 'impuestos',
  'population-case': 'edades',
  'electric-case': 'electricidad',
  'water-case': 'agua',
  'olive-case': 'aceite',
}
assert.deepEqual(Object.keys(filenames).sort(), [...guideKeys].sort())
const failures = []
const configure = async (browser, base) => {
  const context = await browser.newContext(disabled)
  const page = await context.newPage()
  page.setDefaultTimeout(11000)
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400 || !r.url().startsWith(base)) failures.push(r.status() + ' ' + r.url())
  })
  await page.addInitScript(() => localStorage.setItem('geomap.map.engine', 'canvas'))
  return page
}
async function shot(page, url, chapter) {
  await page.goto(url + '?vista=' + encodeURIComponent(JSON.stringify(chapter.scene)), {
    waitUntil: 'domcontentloaded',
  })
  await page.locator(chapter.ready).first().waitFor()
  if (chapter.action) {
    await button(page, 'Investigaciones guiadas').click()
    await page.getByRole('radio', { name: /Poder de compra/ }).waitFor()
    if (chapter.action === 'reader') {
      await page.locator('.case-book li button').nth(2).click()
      await page.locator('.reading-page').filter({ hasText: '2,69' }).waitFor()
    }
  }
  await page.mouse.move(2, 2)
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(requestAnimationFrame)
  })
  assert.equal(new URL(page.url()).searchParams.get('v'), revision)
  assert.equal(await page.getByRole('alert').count(), 0, chapter.name)
  const text = await page.locator('body').innerText()
  assert(
    !/\bNaN\b|\bundefined\b|No se pudo|Esta edición es anterior|No se ha podido/.test(text),
    chapter.name,
  )
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width)
  if (chapter.key === 'salario') assert(text.includes('+0,03 %'))
  if (chapter.key === 'catalogo') assert(text.includes('4.986.595.676 USD'))
  if (chapter.key === 'cuaderno') assert(text.includes('2,69'))
  const image = await page.screenshot({
    path: fragment(chapter.key),
    type: 'jpeg',
    quality: 90,
    animations: 'disabled',
  })
  console.log('✓', chapter.name, Math.round(image.length / 1024), 'KiB')
}
async function download(page, label) {
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, label).click()])
  return readFile(await file.path())
}
async function capture(browser) {
  await mkdir(shots, { recursive: true })
  await mkdir(cases, { recursive: true })
  const server = await preview({ root, preview: { host: '127.0.0.1', port: 4286, strictPort: true } })
  try {
    const url = server.resolvedUrls.local[0]
    const page = await configure(browser, url)
    for (const entry of pages) await shot(page, url, entry)
    await button(page, 'Volver a los casos').click()
    assert.equal(await page.getByRole('radio').count(), guideKeys.length + 3)
    for (const key of guideKeys) {
      const name = filenames[key]
      const choice = page.getByRole('radio', { name: new RegExp(guides[key].label) })
      if (!(await choice.isChecked())) await choice.locator('..').click()
      await page.getByRole('heading', { name: guides[key].title, exact: true }).waitFor()
      const json = await download(page, 'Descargar caso · JSON')
      await button(page, 'Leer caso').click()
      const report = await download(page, 'Descargar informe · HTML')
      await writeFile(resolve(cases, name + '.json'), json)
      await writeFile(resolve(cases, 'informe-' + name + '.html'), report)
      await button(page, 'Volver a los casos').click()
    }
    const profile = { mode: 'observatory', watch: { section: 'monitor', board: { preset: 'profile' } } }
    await page.goto(url + '?vista=' + encodeURIComponent(JSON.stringify(profile)))
    await page.locator('.mn-board tbody tr:nth-child(12)').waitFor()
    const dashboard = await download(page, 'Descargar informe del panel')
    await writeFile(resolve(cases, 'panorama-espana.html'), dashboard)
    await page.context().close()
    assert.deepEqual(failures, [])
    await writeFile(stateFile, fingerprint)
  } finally {
    await server.close()
  }
}

async function verifyExamples(browser) {
  const context = await browser.newContext(disabled)
  const page = await context.newPage()
  page.on('request', (req) => failures.push(req.url()))
  const examples = {}
  const ids = new Set()
  for (const key of guideKeys) {
    const name = filenames[key]
    const source = await readFile(resolve(cases, name + '.json'), 'utf8')
    const report = await readFile(resolve(cases, 'informe-' + name + '.html'), 'utf8')
    const data = JSON.parse(source)
    const n = data.entries.length
    assert(n >= 5)
    assert(data.entries.every((e) => e.revision === revision && e.study.comments.length === 1))
    for (const entry of data.entries) {
      assert(!ids.has(entry.id))
      ids.add(entry.id)
    }
    await page.setContent(report)
    assert.equal(await page.locator('article').count(), n)
    assert.equal(await page.locator('script').count(), 0)
    assert(
      await page.evaluate(() =>
        [...document.links]
          .filter((a) => a.hash && a.getAttribute('href')?.startsWith('#'))
          .every((a) => document.getElementById(a.hash.slice(1))),
      ),
    )
    const stored = await page.locator('nav a[download]').getAttribute('href')
    assert.deepEqual(JSON.parse(decodeURIComponent(stored.split(',')[1])), data)
    assert(
      !/\bNaN\b|\bundefined\b|No se pudo|No se ha podido/.test(await page.locator('body').innerText()),
    )
    examples[key] = { ...guides[key], n, name, source: data }
    console.log('✓', n, 'vistas verificadas ·', guides[key].title)
  }
  await page.context().close()
  assert.deepEqual(failures, [])
  return examples
}

async function verifyPanorama(browser) {
  const context = await browser.newContext(disabled)
  const proof = await context.newPage()
  proof.on('request', (req) => failures.push(req.url()))
  await proof.setContent(await readFile(resolve(cases, 'panorama-espana.html'), 'utf8'))
  assert.equal(await proof.locator('article').count(), 12)
  assert.equal(await proof.locator('article figure svg').count(), 12)
  assert.equal(await proof.locator('table.main tbody tr').count(), 12)
  assert.equal(await proof.locator('script').count(), 0)
  assert.equal(await proof.locator('nav a[download]').count(), 2)
  assert.equal(await proof.locator('h1').innerText(), 'España')
  const stored = await proof.locator('a[download$=".json"]').getAttribute('href')
  const saved = JSON.parse(decodeURIComponent(stored.split(',')[1]))
  assert.equal(saved.entries.length, 1)
  assert.equal(saved.entries[0].revision, revision)
  assert.equal(saved.entries[0].scene.watch.board.preset, 'profile')
  for (const width of [1050, 1280, 1440]) {
    await proof.setViewportSize({ width, height: 900 })
    assert.equal(await proof.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await proof.screenshot({ path: resolve(out, 'panorama.png') })
  await proof.pdf({
    path: resolve(out, 'Panorama.pdf'),
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true,
  })
  await context.close()
  assert.deepEqual(failures, [])
  console.log('✓ Panorama de España · 12 áreas, CSV y consulta de seguimiento')
}

async function verifyGuide(browser, html, examples) {
  const context = await browser.newContext(disabled)
  const page = await context.newPage()
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('request', (req) => failures.push(req.url()))
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(message.text())
  })
  await page.setContent(html)
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(requestAnimationFrame)
  })
  assert.equal(await page.locator('script').count(), 0)
  assert.equal(await page.locator('article').count(), pages.length)
  assert.equal(await page.locator('tbody tr').count(), 12)
  assert.equal(await page.locator('a[download]').count(), guideKeys.length)
  const links = await page.evaluate(() =>
    [...document.links]
      .filter((a) => !a.download)
      .map((a) => a.getAttribute('href'))
      .filter((h) => !h?.startsWith('#') || !document.getElementById(h.slice(1))),
  )
  assert.deepEqual(links, [])
  for (const [i, key] of guideKeys.entries()) {
    const data = await page.locator('a[download]').nth(i).getAttribute('href')
    assert.deepEqual(JSON.parse(decodeURIComponent(data.split(',')[1])), examples[key].source)
  }
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const clipped = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'html,header,.links,main,article,.spread,table,.help,.notes,.quantities,.stats',
        ),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.id || el.className || el.tagName),
    )
    assert.deepEqual(clipped, [])
  }
  await page.screenshot({ path: resolve(out, 'portada.png') })
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  assert.deepEqual(
    audit.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)]),
    [],
  )
  await page.locator('nav a[href="#salario"]').click()
  await page.screenshot({ path: resolve(out, 'salario.png') })
  await page.locator('#salario button.thumb').click()
  assert.equal(await page.locator(':popover-open').count(), 1)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator(':popover-open').count(), 0)
  await page.evaluate(() => document.activeElement?.blur())
  await page.pdf({
    path: resolve(out, 'Observatorio.pdf'),
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true,
  })
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('a[download]').first().click(),
  ])
  assert.deepEqual(JSON.parse(await readFile(await file.path(), 'utf8')), examples[guideKeys[0]].source)
  await page.context().close()
  assert.deepEqual(failures, [])
  console.log('✓ Guía local · enlaces, ampliación, descargas, accesibilidad y versión impresa')
}

const browser = await chromium.launch({ executablePath, args: ['--disable-dev-shm-usage'] })
try {
  if (!process.argv.includes('--compose')) await capture(browser)
  assert.equal(
    await readFile(stateFile, 'utf8'),
    fingerprint,
    'Vuelve a generar las capturas con la versión compilada.',
  )
  const examples = await verifyExamples(browser)
  await verifyPanorama(browser)
  if (!process.argv.includes('--captures')) {
    const { compose } = await import('./plantilla.mjs')
    const content = await compose({ examples, pages, revision, bundle, fragment })
    await writeFile(resolve(out, 'Observatorio.html'), content)
    await verifyGuide(browser, content, examples)
  }
} finally {
  await browser.close()
}
