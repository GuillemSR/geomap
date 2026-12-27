import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const port = Number(process.env.ATLAS_TEST_PORT ?? 4280)
const desktop = process.env.ATLAS_PACKAGE_DIR
const baseURL = `http://127.0.0.1:${port}`
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
export default defineConfig({
  testDir: './tests',
  outputDir: '../../test-results',
  workers: 1,
  timeout: 65_000,
  expect: { timeout: 12000 },
  reporter: process.env.GITHUB_ACTIONS === 'true' ? [['list'], ['github']] : 'list',
  use: {
    baseURL,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath, args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] },
  },
  webServer: {
    command: desktop
      ? 'node iniciar.mjs'
      : `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: desktop || resolve(import.meta.dirname, '../..'),
    env: { GEOMAP_PORT: String(port) },
    url: baseURL,
    timeout: 30_000,
    reuseExistingServer: false,
  },
})
