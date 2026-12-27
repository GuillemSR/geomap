import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect, button, ready, toTopic, closeModal, save } from './helpers'

async function review(page: Page, phase: string) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(
      violations.map((v) => ({
        rule: v.id,
        help: v.helpUrl,
        issues: v.nodes.map((n) => [n.target, n.failureSummary]),
      })),
      phase,
    )
    .toEqual([])
}

test('revisión automática de accesibilidad en los tres escritorios y diálogos', async ({ page }) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await ready(page)
  await review(page, 'Atlas')
  await button(page, 'Ver fuentes').click()
  await review(page, 'Fuentes')
  await closeModal(page)
  await page.keyboard.press('/')
  await expect(page.getByRole('option').first()).toBeVisible()
  await review(page, 'Buscador')
  await page.keyboard.press('Escape')
  await button(page, 'Tabla de resultados').click()
  await review(page, 'Tabla de resultados')
  await page.keyboard.press('Escape')
  await button(page, 'Guardar vista').click()
  await review(page, 'Guardar')
  await closeModal(page)
  await button(page, 'Comparar').click()
  await ready(page)
  await review(page, 'Potencia')
  for (const name of ['gas', 'monthly', 'minerals']) {
    await toTopic(page, name)
    await expect(page.locator('.market-panel')).toBeVisible()
    await ready(page)
    await review(page, name)
    if (name === 'gas') {
      await page.getByLabel('Territorio importador').selectOption('EUH')
      await page.locator('.members-table summary').click()
      await review(page, 'Miembros de la UE')
    }
  }
  await toTopic(page, 'suppliers')
  await expect(page.locator('.supplier-maps canvas[data-ready=true]')).toHaveCount(2)
  await review(page, 'Proveedores en dos mapas')
  await button(page, 'Cuaderno').click()
  await ready(page)
  await review(page, 'Cuaderno')
  await button(page, 'Compartir').click()
  await review(page, 'Compartir')
  await closeModal(page)
  await save(page, 'Sines anotado', 'Nota de prueba')
  await button(page, 'Mis vistas (1)').click()
  await review(page, 'Biblioteca')
  await button(page, 'Leer cuaderno').click()
  await expect(page.locator('.reader-facts')).toBeVisible()
  await review(page, 'Lector de informes')
})

test('acciones de escritorio a distintos tamaños de pantalla y niveles de zoom', async ({ page }) => {
  test.setTimeout(100000)
  await page.goto('/')
  await ready(page)
  const sizes = [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
    [1024, 576],
    [800, 512],
    [640, 360],
  ]
  for (const mode of ['Atlas', 'Comparar', 'Cuaderno']) {
    if (mode !== 'Atlas') {
      await button(page, mode).click()
      await ready(page)
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      const outside = await page.evaluate(() => {
        return Array.from(
          document.querySelectorAll(
            'header.topbar button,header.topbar input,.tools button,.zoom-controls button',
          ),
        ).flatMap((el) => {
          const rect = el.getBoundingClientRect()
          if (!rect.width || !rect.height) return []
          return rect.left < -0.5 ||
            rect.right > innerWidth + 0.5 ||
            rect.bottom > innerHeight + 0.5 ||
            rect.top < -0.5
            ? [el.getAttribute('aria-label') || el.textContent]
            : []
        })
      })
      expect.soft(outside, mode + ' ' + width + '×' + height).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
  }
})
