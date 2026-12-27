import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { once } from 'node:events'

// Isolate a single HTML response. Each caller turns networking off immediately
// after navigation, then exercises the complete embedded data archive.
export async function portableBrowser() {
  const filename = resolve(import.meta.dirname, '../../../dist-desktop/GeoMap.html')
  const html = await readFile(filename)
  const server = createServer((req, res) => {
    if (req.url !== '/GeoMap.html') {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': html.length })
    res.end(html)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = process.argv.includes('--file')
    ? pathToFileURL(filename).href
    : `http://127.0.0.1:${server.address().port}/GeoMap.html`
  const executablePath =
    process.env.CHROMIUM_PATH ||
    (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  const browser = await chromium.launch({
    executablePath,
    args: ['--disable-webgl', '--disable-dev-shm-usage'],
  })

  return { url, browser, server }
}
