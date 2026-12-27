// Functional QA only. Synthetic timings and answers must never be treated as user data.
const { browser, context, ready, expect, path, fs, endpoint } = require('../evidencia/medir/core.cjs')
const { AxeBuilder } = require('@axe-core/playwright')
const { createServer } = require('node:http')
const { once } = require('node:events')
const pageBytes = fs.readFileSync(process.argv[2] || 'GeoMap-prueba-de-uso.html')
const folder = path.resolve('test-results', 'prueba-de-uso')
const failures = []
const server = createServer((req, res) => {
  if (req.url !== '/') {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Content-Length': pageBytes.length })
  res.end(pageBytes)
})
async function run() {
  const b = await browser(false)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const root = endpoint(String(server.address().port))
  try {
    const c = await context(b)
    const p = await c.newPage()
    c.on('request', (req) => {
      if (req.url() !== root && !req.url().startsWith('blob:') && !req.url().startsWith('data:'))
        failures.push('Recurso inesperado.')
    })
    p.on('pageerror', (err) => failures.push(err.message))
    p.on('console', (e) => {
      if (e.type() === 'error') failures.push(e.text().slice(0, 170))
    })
    const get = (id) => p.locator('#' + id)
    const click = (id) => get(id).click()
    const check = async (name) => {
      const codes = (
        await new AxeBuilder({ page: p })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations
      for (const v of codes)
        failures.push([name, v.id, v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary])])
      for (const [width, height] of [
        [1024, 768],
        [1280, 720],
        [1366, 768],
        [1536, 960],
        [1920, 1080],
      ]) {
        await p.setViewportSize({ width, height })
        const data = await p.evaluate(() => {
          const clips = [
            ...document.querySelectorAll(
              'button,h1,h2,.clock,.summary article,.tabs,#personas,.table-wrap,.pad,td,main',
            ),
          ]
            .filter((n) => n.getClientRects().length && n.scrollWidth > n.clientWidth + 3)
            .map((n) => n.id || n.className || n.tagName)
          return [document.documentElement.scrollWidth, clips]
        })
        expect(data).toEqual([width, []])
        if (width === 1366 || width === 1280)
          await p.screenshot({ path: path.join(folder, name + '-' + width + '.png') })
      }
      await p.setViewportSize({ width: 1366, height: 768 })
    }
    async function download(id) {
      const [file] = await Promise.all([p.waitForEvent('download'), click(id)])
      return fs.readFileSync(await file.path(), 'utf8')
    }
    async function upload(value) {
      await get('fichero').setInputFiles({
        name: 'temporal.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(value)),
      })
    }
    await p.goto(root)
    await ready(p, false)
    await expect(get('progreso')).toHaveText('0 de 15')
    await check('inicio')
    await click('s-metodo')
    await check('protocolo')
    await click('volver')
    await click('mostrar')
    await expect(get('dialogo')).toBeVisible()
    await expect(get('dialogo')).not.toContainText('41,56')
    await check('enunciado')
    await p.keyboard.press('Escape')
    await expect(get('mostrar')).toBeFocused()
    await click('s-resultados')
    await expect(get('resumen')).toContainText('Sin evaluar')
    await check('sin-resultados')
    await click('s-sesion')
    await click('reloj')
    await expect(get('guardar')).toBeDisabled()
    await expect(get('p-1')).toBeDisabled()
    await click('cita')
    await get('reloj').focus()
    await p.keyboard.press('Space')
    await expect(get('avance')).toHaveText('En pausa')
    const paused = JSON.parse(await download('guardar'))
    expect(paused.rows[0].phase).toBe('paused')
    expect(paused.rows[0].cite).toBeLessThanOrEqual(paused.rows[0].ms)
    await click('terminar')
    await expect(get('correcto-0')).toBeFocused()
    await check('evaluacion')
    await click('correcto-0')
    await click('correcto-1')
    await click('correcto-2')
    await click('evaluar')
    await expect(get('avance')).toHaveText('Correcta')
    await click('siguiente')
    await expect(get('titulo')).toHaveText('La entrada de Almería')
    await upload(paused)
    await expect(get('dialogo')).toBeVisible()
    await click('cancelar')
    await expect(get('progreso')).toHaveText('1 de 15')
    await upload(paused)
    await click('aceptar')
    await expect(get('avance')).toHaveText('En pausa')
    await click('reiniciar')
    await click('aceptar')
    await expect(get('progreso')).toHaveText('0 de 15')
    await c.setOffline(true)
    for (let i = 0; i < 15; i++) {
      await click('reloj')
      await click('cita')
      await click('terminar')
      const pos = paused.rows[i]
      const incomplete = pos.task === 'propiedad' && ['P02', 'P03'].includes(pos.person)
      if (!incomplete) await click('correcto-0')
      await click('correcto-1')
      await click('correcto-2')
      if (pos.task === 'cuotas' && pos.person === 'P04') await click('ayudado')
      if (pos.task === 'corte' && pos.person === 'P03') await click('confusion')
      await click('evaluar')
      await click('siguiente')
    }
    await expect(get('resultados')).toBeVisible()
    const cards = p.locator('#resumen article')
    await expect(cards.nth(0)).toContainText('4 de 5 correctas')
    await expect(cards.nth(0)).toContainText('Objetivo alcanzado')
    await expect(cards.nth(1)).toContainText('3 de 5 correctas')
    await expect(cards.nth(1)).toContainText('Revisar la tarea')
    await expect(cards.nth(2)).toContainText('5 de 5 correctas')
    const csv = (await download('csv')).trim().split(/\r?\n/)
    expect(csv).toHaveLength(16)
    expect(csv.every((line) => line.split(',').length === 14)).toBe(true)
    const full = JSON.parse(await download('guardar'))
    expect(full.rows.every((r) => r.phase === 'graded' && r.cite <= r.ms)).toBe(true)
    await c.setOffline(false)
    await check('simulado')
    const invalid = structuredClone(full)
    invalid.rows[0].cite = invalid.rows[0].ms + 1
    await upload(invalid)
    await expect(get('estado')).toContainText('No se pudo abrir')
    await expect(cards.nth(1)).toContainText('3 de 5 correctas')
    await click('borrar')
    await click('aceptar')
    await expect(get('progreso')).toHaveText('0 de 15')
    await upload(full)
    await expect(get('resultados')).toBeVisible()
    const restored = JSON.parse(await download('guardar'))
    expect(restored).toEqual(full)
    await click('borrar')
    await click('aceptar')
    await expect(get('progreso')).toHaveText('0 de 15')
    expect(failures).toEqual([])
    console.log(
      'Ficha verificada · 6 estados en 5 anchos, 15 tareas sintéticas, JSON, CSV y recuperación. Sin participantes reales.',
    )
  } finally {
    await b.close()
    server.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
