import { readFile } from 'node:fs/promises'
import { test as fixture, expect } from '@playwright/test'
import type { Page, Locator } from '@playwright/test'

export { expect }
export const test = fixture.extend({
  page: async ({ page }, run) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await run(page)
    expect(errors).toEqual([])
  },
})
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
export const closeModal = async (page: Page) => {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
export const ready = (page: Page) => expect(page.locator('canvas[data-ready=true]')).toBeVisible()
export const toTopic = async (page: Page, key: string) => {
  await page.getByLabel('Tema de comparación').selectOption(key)
  await expect(page.getByLabel('Tema de comparación')).toHaveValue(key)
}
export async function download(page: Page, control: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), control.click()])
  return { name: file.suggestedFilename(), content: await readFile(await file.path()) }
}
export async function save(page: Page, title: string, note = '') {
  await button(page, 'Guardar vista').click()
  await page.getByLabel('Título', { exact: true }).fill(title)
  if (note) await page.getByLabel('Nota privada', { exact: true }).fill(note)
  await button(page, 'Guardar en el cuaderno').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
export async function search(page: Page, term: string) {
  const box = page.getByRole('combobox', { name: 'Buscar en todo el atlas' })
  await expect(page.locator('.app')).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(box).toBeFocused()
  await box.fill(term)
  return page.getByRole('option')
}
