// Run from the repository root after npm ci. Only targets loopback servers.
const fs = require('node:fs')
const path = require('node:path')
const { chromium, expect } = require('@playwright/test')
const executablePath =
  process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const out = path.resolve('test-results', 'mediciones')
function endpoint(port) {
  if (!/^[1-9][0-9]{0,4}$/.test(port) || Number(port) > 65535)
    throw Error('Se necesita un puerto local entre 1 y 65535.')
  return 'http://127.0.0.1:' + port + '/'
}
const urls = {
  desk: endpoint(process.env.GEO_DESK_PORT || '4173'),
  html: endpoint(process.env.GEO_HTML_PORT || '4174') + 'GeoMap.html',
}
async function browser(gl = true) {
  return chromium.launch({
    executablePath,
    args: [gl ? '--enable-unsafe-swiftshader' : '--disable-webgl', '--disable-dev-shm-usage'],
  })
}
const context = (b, width = 1366, height = 768) =>
  b.newContext({
    viewport: { width, height },
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
const button = (p, name) => p.getByRole('button', { name, exact: true })
const field = (p, name) => p.getByLabel(name, { exact: true })
async function ready(page, waitCanvas = true) {
  if (waitCanvas)
    await page.locator('canvas[data-ready=true]').first().waitFor({ state: 'visible', timeout: 30000 })
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(
    () =>
      new Promise((res) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))),
      ),
  )
}
function save(name, data) {
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(path.join(out, path.basename(name)), JSON.stringify(data, null, 2) + '\n')
}
module.exports = { browser, context, ready, button, field, save, urls, fs, path, expect, endpoint }
