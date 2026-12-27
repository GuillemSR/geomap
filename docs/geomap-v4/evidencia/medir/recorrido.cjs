// Repite el recorrido publicado de la edición 3af5cc1b85d1 sin ejecutar instrucciones externas.
const { browser, context, ready, button, field, urls, fs, path, expect, save } = require('./core.cjs')
const { AxeBuilder } = require('@axe-core/playwright')
const names = [
  'puerto',
  'comparar',
  'volumen',
  'comercio',
  'escenario',
  'votos',
  'propiedad',
  'flujo',
  'fuente',
  'cuaderno',
  'portatil',
  'gnl',
  'mundo',
  'italia',
  'mensual',
  'total',
  'contraste',
]
const dir = path.resolve('test-results', 'mediciones', 'recorrido')
fs.mkdirSync(dir, { recursive: true })
const errors = [],
  steps = []
const html = process.env.GEO_DELIVERY === 'html'
const name = html ? 'html' : 'desk'
let p
const btn = (n) => button(p, n)
const $ = (s) => p.locator(s)
const click = (n) => btn(n).click()
const sel = (n, v) => field(p, n).selectOption(v)
const has = (selector, text) => expect($(selector)).toContainText(text, { timeout: 25000 })
const center = (selector) =>
  $(selector)
    .first()
    .evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }))
async function start(b, width = 1366, height = 768) {
  const c = await context(b, width, height)
  p = await c.newPage()
  p.setDefaultTimeout(30000)
  c.on('request', (req) => {
    if (!req.url().startsWith(urls[name]) && !/^(data:|blob:)/.test(req.url()))
      errors.push('Petición externa')
  })
  p.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)))
  p.on('response', (resp) => {
    if (resp.status() >= 400) errors.push('HTTP ' + resp.status())
  })
  await p.goto(urls[name])
  await ready(p)
  if (html) await c.setOffline(true)
}
async function capture(n, canvas = false) {
  const index = String(n).padStart(2, '0') + '-' + names[n - 1]
  await ready(p, canvas)
  await p.mouse.move(5, 2)
  await p.waitForTimeout(380)
  const frame = await p.evaluate(() => {
    const visible = (n) => {
      const box = n.getBoundingClientRect()
      return (
        box.bottom > 0 &&
        box.top < innerHeight &&
        box.height > 0 &&
        box.width > 5 &&
        getComputedStyle(n).visibility !== 'hidden'
      )
    }
    const labels = [
      ...document.querySelectorAll('p,h1,h2,h3,span,small,button,div,select,li,a,label,strong'),
    ].filter(
      (n) => visible(n) && Array.from(n.childNodes).some((t) => t.nodeType === 3 && t.textContent.trim()),
    )
    const controls = [...document.querySelectorAll('button,input,select,a,[role=button]')].filter(visible)
    // A compact checkbox can also be activated through its label. Keep
    // raw boxes comparable to the prior audit and inspect the nearest
    // distinct control. Geometry is a review aid, not a WCAG verdict.
    const short = controls.filter((n) => {
      const r = n.getBoundingClientRect()
      return Math.min(r.width, r.height) < 24
    })
    const modal = document.querySelector('dialog:modal')
    const inactive = (n) => !!(n.disabled || n.closest('[inert]') || (modal && !modal.contains(n)))
    const describe = (n) => {
      const r = n.getBoundingClientRect()
      const x = r.x + r.width / 2
      const y = r.y + r.height / 2
      const hit = document.elementFromPoint(x, y)
      const name = (n) =>
        (n.getAttribute('aria-label') || n.title || n.textContent || n.name || n.tagName)
          .trim()
          .slice(0, 60)
      const size = (n) => {
        const { width, height } = n.getBoundingClientRect()
        return [Math.round(width * 10) / 10, Math.round(height * 10) / 10]
      }
      const label = n.closest('label')
      const expanded =
        label?.control === n && label.querySelectorAll('button,input,select,a,[role=button]').length === 1
      const distances = controls
        .filter((c) => c !== n && !c.contains(n) && !n.contains(c) && !inactive(c))
        .map((c) => {
          const b = c.getBoundingClientRect()
          const distance = Math.hypot(
            Math.max(b.left - x, x - b.right, 0),
            Math.max(b.top - y, y - b.bottom, 0),
          )
          const centers = Math.hypot((b.left + b.right) / 2 - x, (b.top + b.bottom) / 2 - y)
          return {
            name: name(c),
            gap: Math.min(b.width, b.height) < 24 ? Math.min(distance, centers - 12) : distance,
          }
        })
        .sort((a, b) => a.gap - b.gap)
      const near = distances[0]
      return {
        label: name(n),
        tag: n.tagName,
        category: n.type,
        style: n.className || n.parentElement.className,
        box: size(n),
        wider: expanded ? size(label) : null,
        inactive: inactive(n),
        center:
          hit && (n.contains(hit) || (expanded && label.contains(hit)))
            ? 'propio'
            : !hit
              ? 'fuera'
              : 'otro',
        nearest: near?.name,
        distance: near && Math.round(near.gap * 10) / 10,
      }
    }
    const sizes = labels.map((n) => parseFloat(getComputedStyle(n).fontSize))
    return {
      width: innerWidth,
      height: innerHeight,
      pageWidth: document.documentElement.scrollWidth,
      sizes: {
        texts: labels.length,
        lt12: sizes.filter((v) => v < 12).length,
        lt13: sizes.filter((v) => v < 13).length,
      },
      controls: controls.length,
      small: short.length,
      boxes: short.map(describe),
    }
  })
  expect(frame.pageWidth).toBe(frame.width)
  await p.screenshot({ path: path.join(dir, index + '.png'), animations: 'disabled', caret: 'hide' })
  const result = await new AxeBuilder({ page: p })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const violations = result.violations.map((v) => [
    v.id,
    v.nodes.map((n) => [n.target, n.failureSummary]),
  ])
  console.log(index, frame.sizes, violations.length, 'incidencias')
  steps.push({ index, ...frame, violations })
  save('recorrido-' + name + '.json', { steps, errors })
}
async function desktop(b) {
  await start(b)
  await has('#inspector-title', 'Sines')
  await capture(1, true)
  await click('Comparar')
  await has('.app', 'Inventario de 2021')
  await capture(2, true)
  await sel('Tema de comparación', 'gas')
  await has('.basis-strip', '29,32 %')
  await capture(3, true)
  await sel('Año de importación', '2024')
  await has('.basis-strip', '38,69 %')
  await click('Relaciones')
  await expect(field(p, 'Año')).toHaveValue('2024')
  await expect(field(p, 'Importador')).toHaveValue('ESP')
  await expect(field(p, 'Proveedor')).toHaveValue('DZA')
  await capture(4, true)
  // Volver explícitamente a 2023 para comparar el mismo escenario que en la auditoría.
  await sel('Año', '2023')
  await click('Analizar dependencia')
  await sel('Añadir socio al escenario', 'USA')
  await has('.rd-volume-stress', '20,09 %')
  await center('.rd-volume-stress')
  await expect($('.rd-anchor')).toBeInViewport()
  await capture(5)
  await click('Votos en la ONU')
  await click('Solo sí o no')
  await has('.rd-ga-score', '40 coincidencias de 64')
  await capture(6)
  await click('Propiedad')
  await $('.rd-owner').filter({ hasText: 'Naturgy' }).click()
  await has('.rd-chain', '49 %')
  await capture(7)
  await $('.rd-owner').filter({ hasText: 'Criteria Caixa' }).click()
  await has('.rd-interest', '12,74 %')
  await click('Entradas de gas · Almería')
  await sel('Año', '2023')
  await has('.rd-metrics', '86 / 365')
  await has('.app', 'Meses completos comunes')
  await capture(8)
  await click('Fuentes y método')
  await expect(p.getByRole('dialog')).toContainText('P2055')
  await capture(9)
  await p.keyboard.press('Escape')
  await expect(btn('Fuentes y método')).toBeFocused()
  await click('Guardar vista')
  await field(p, 'Nota privada').fill('Revisar el mismo periodo de 2022.')
  await click('Guardar en el cuaderno')
  await click('Cuaderno')
  await has('.wb-reading', 'Almería')
  await capture(10)
}
async function portable(b) {
  await start(b)
  await has('#inspector-title', 'Sines')
  await capture(11, true)
  await click('Relaciones')
  await click('Flujos físicos')
  await click('GNL marítimo')
  await p.setViewportSize({ width: 1280, height: 720 })
  await has('.rd-accent', '2.970.475 m³')
  await capture(12, true)
  await p.setViewportSize({ width: 1920, height: 1080 })
  await click('Ver el mundo')
  await has('.app', '20,97 %')
  await capture(13, true)
  await p.context().close()
  await start(b, 1440, 900)
  await click('Relaciones')
  await sel('Importador', 'ITA')
  await click('Abrir Eurostat')
  await has('.basis-strip', '41,56 %')
  await capture(14, true)
  await click('Contrastar con la serie mensual')
  await expect(btn('Total')).toHaveAttribute('aria-pressed', 'true')
  await has('.monthly-stat', '3,96 %')
  await capture(15)
  // Repetir la elección manual de Total después de revisar GNL.
  await click('GNL')
  await has('.monthly-stat', '14,76 %')
  await click('Total')
  await has('.basis-strip', '37,59 pp')
  await btn('Consultar serie anual').scrollIntoViewIfNeeded()
  await capture(16)
  await click('Contrastar series')
  await field(p, 'Filtrar por país o socio').fill('Argelia Italia 2023')
  await expect($('.diag-list button')).toHaveCount(1)
  await has('.diag-list button', 'Argelia → Italia')
  await capture(17)
}
async function run() {
  const b = await browser(!html)
  try {
    if (html) await portable(b)
    else await desktop(b)
    expect(errors).toEqual([])
    expect(steps).toHaveLength(html ? 7 : 10)
    expect(steps.filter((s) => s.violations.length)).toEqual([])
  } catch (error) {
    if (p && !p.isClosed()) {
      await p.screenshot({ path: path.join(dir, 'error-' + name + '.png') })
      fs.writeFileSync(path.join(dir, 'error-' + name + '.txt'), await $('body').ariaSnapshot())
    }
    throw error
  } finally {
    await b.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
