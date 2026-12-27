const { fs, context, browser, save, expect, endpoint, path } = require('./core.cjs')
const { AxeBuilder } = require('@axe-core/playwright')
const { once } = require('node:events')
const { createHash } = require('node:crypto')
const { unzipSync } = require('fflate')
const { createServer } = require('node:http')
const dir = path.resolve(__dirname, '../..')
const output = path.resolve('test-results', 'verificacion')
fs.mkdirSync(output, { recursive: true })
const file = fs.readFileSync(process.argv[2] || 'GeoMap-verificacion.html')
const server = createServer((q, res) => {
  if (q.url !== '/') {
    res.writeHead(204)
    return res.end()
  }
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Content-Length': file.length })
  res.end(file)
})
const audit = { errors: [], widths: {}, samples: [], files: [] }
async function run() {
  const b = await browser(false)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const c = await context(b, 1366, 800),
      p = await c.newPage()
    const url = endpoint(String(server.address().port))
    c.on('request', (req) => {
      if (!req.url().startsWith(url) && !/^(blob:|data:)/.test(req.url()))
        audit.errors.push(req.url().slice(0, 104))
    })
    p.on('pageerror', (e) => audit.errors.push(e.message.slice(0, 230)))
    p.on('console', (e) => {
      if (e.type() === 'error') audit.errors.push(e.text().slice(0, 200))
    })
    await p.goto(url)
    await p.evaluate(() => document.fonts.ready)
    await p.evaluate(() =>
      Promise.all(
        Array.from(document.images)
          .filter((n) => n.src)
          .map((n) => n.decode()),
      ),
    )
    await c.setOffline(true)
    await p.screenshot({ path: path.join(output, 'validation-start.png') })
    await p.locator('a.btn').click()
    await p.waitForTimeout(140)
    await p.screenshot({ path: path.join(output, 'validation-graph.png') })
    await p.locator('#muestras summary').click()
    for (const name of ['desk', 'html']) {
      await p.locator('[data-tipo="' + name + '"]').click()
      const options = await p.locator('#accion option').evaluateAll((ns) => ns.map((n) => n.value))
      expect(options).toHaveLength(16)
      for (const option of options) {
        await p.locator('#accion').selectOption({ value: option })
        await expect(p.locator('.par')).toHaveCount(16)
        await expect(p.locator('#filas tr')).toHaveCount(16)
        const result = await p.evaluate(() => {
          const labels = [...document.querySelectorAll('#resumen dd')].map((e) => e.innerText)
          const raw = [...document.querySelectorAll('#filas tr')].map((n) =>
            n.innerText.split('\t').map((s) => s.trim()),
          )
          const values = raw.map((r) =>
            [r[2], r[3]].map((x) => Number(x.replaceAll('.', '').replace(',', '.'))),
          )
          return { labels, values, gráfico: document.getElementById('diagrama').clientHeight }
        })
        expect(result.values.length).toBe(16)
        expect(result.values.every((v) => v.every((n) => isFinite(n) && n >= 0))).toBe(true)
        const isMemory = option.endsWith('MiB')
        const summary = result.labels
          .slice(0, 2)
          .map((s) => Number(s.split(' ')[0].replaceAll('.', '').replace(',', '.')))
        const answer = [0, 1].map((k) => {
          const all = result.values.map((v) => v[k]).sort((a, b) => a - b)
          return isMemory ? (all[7] + all[8]) / 2 : all[11]
        })
        expect(summary.every((v, k) => Math.abs(v - answer[k]) <= (isMemory ? 0.011 : 0.101))).toBe(true)
        audit.samples.push([name, option, result.labels])
      }
    }
    await p.locator('#inicial summary').click()
    await expect(p.locator('#inicial tbody tr')).toHaveCount(8)
    await p.locator('#primera summary').click()
    await expect(p.locator('#primera tbody tr')).toHaveCount(5)
    await p.locator('#navegacion summary').click()
    await expect(p.locator('#navegacion tbody tr')).toHaveCount(4)
    await p.locator('#navegacion').evaluate((node) => node.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: path.join(output, 'validation-nav.png') })
    await p.locator('.cambio summary').click()
    await expect(p.locator('.cambio tbody tr')).toHaveCount(2)
    await p.locator('#desglose summary').click()
    await expect(p.locator('#desglose tbody tr')).toHaveCount(8)
    await p.locator('#capas summary').click()
    await expect(p.locator('#capas tbody tr')).toHaveCount(2)
    await p.locator('#variacion summary').click()
    await expect(p.locator('#variacion tbody tr')).toHaveCount(2)
    const repeats = JSON.parse(fs.readFileSync(path.join(dir, 'evidencia/variacion.json'))).runs
    expect(repeats).toHaveLength(10)
    for (const [k, name] of ['search', 'filters'].entries()) {
      const ms = repeats.flatMap((r) => r[name]).sort((a, b) => a - b)
      expect(ms).toHaveLength(1000)
      const row = p.locator('#variacion tbody tr').nth(k).locator('td')
      await expect(row.nth(1)).toHaveText(String(ms[949]).replace('.', ',') + ' ms')
      await expect(row.nth(3)).toHaveText(String(ms.filter((t) => t > (k ? 200 : 120)).length))
    }
    await p.locator('#variacion').scrollIntoViewIfNeeded()
    await p.screenshot({ path: path.join(output, 'validation-variation.png') })
    await p.locator('#motores summary').click()
    await expect(p.locator('#motores tbody tr')).toHaveCount(2)
    await p.locator('#balances summary').click()
    await expect(p.locator('#balances tbody tr')).toHaveCount(7)
    await expect(p.locator('#balances .suma td')).toHaveText([
      '1.781',
      '120',
      '379',
      '380',
      '11.406',
      '610.221',
    ])
    await p.locator('#boletin summary').click()
    await expect(p.locator('#boletin tbody tr')).toHaveCount(21)
    const sums = p.locator('#boletin tbody .suma')
    await expect(sums).toHaveCount(2)
    await expect(sums.first()).toContainText('108.662,597')
    await expect(sums.last()).toContainText('4.951,121')
    const choose = p.locator('#ficheros')
    const report = p.locator('#resultado-firma')
    const matches = p.locator('#lista-firma li')
    const example = fs.readFileSync(path.join(dir, 'almeria.json'))
    const tampered = Buffer.from(example)
    tampered[25] ^= 1
    const single = { name: 'mis notas.json', mimeType: 'application/json', buffer: example }
    const shorter = { ...single, name: 'fragmento.json', buffer: example.subarray(0, 23) }
    const different = { ...single, name: 'variación.json', buffer: tampered }
    await choose.setInputFiles([single, shorter, different])
    await expect(matches).toHaveCount(3)
    await expect(matches.nth(0)).toHaveAttribute('data-type', 'actual')
    await expect(matches.nth(1)).toHaveAttribute('data-type', 'size')
    await expect(matches.nth(2)).toHaveAttribute('data-type', 'different')
    await expect(report).toContainText('1 de 3')
    await p.locator('#referencias summary').click()
    await expect(p.locator('#inventario li')).toHaveCount(20)
    await p.locator('#verificar').scrollIntoViewIfNeeded()
    await p.screenshot({ path: path.join(output, 'validation-hashes.png') })
    for (const width of [640, 720, 800, 1024, 1100, 1152, 1280, 1366, 1440, 1536, 1920]) {
      await p.setViewportSize({ width, height: width >= 1536 ? 960 : 768 })
      const info = await p.evaluate(() => {
        const html = document.documentElement
        const visible = (e) => e.getClientRects().length && e.clientWidth > 20
        const nodes = [
          ...document.querySelectorAll(
            'h1,h2,h3,button,.numeros,dl,#resumen div,dt,table,td,.ensayo,summary,header,article,nav,figcaption,.descargas a,.bajar-datos,#paquete,.buscar-datos,.barra,.grupo,.controles,.par,.eje,div.metrica,#verificar,#verificar li,#verificar code,.verificar-cabecera',
          ),
        ]
        return {
          pageWidth: html.scrollWidth,
          clipped: nodes
            .filter((n) => visible(n) && n.scrollWidth > n.clientWidth + 3)
            .map((n) => [n.tagName, n.className, n.innerText.slice(0, 47)]),
        }
      })
      audit.widths[width] = info
      console.log(width, JSON.stringify(info).slice(0, 165))
    }
    await p.setViewportSize({ width: 1366, height: 800 })
    await p.locator('#referencias summary').click()
    await choose.setInputFiles(single)
    await expect(matches).toHaveCount(1)
    await expect(report).toContainText('Copia definitiva')
    const clear = p.locator('#olvidar')
    await clear.click()
    await expect(matches).toHaveCount(0)
    await expect(choose).toBeFocused()
    await expect(report).toBeEmpty()
    await choose.setInputFiles(different)
    await expect(report).toContainText('Contenido distinto')
    await clear.click()
    await p.locator('a[href="#funciones"]').first().click()
    await p.screenshot({ path: path.join(output, 'validation-steps.png') })
    for (const details of await p.locator('.pasos details').all())
      if (!(await details.evaluate((d) => d.open))) await details.locator('summary').click()
    const network = p.locator('#redes')
    await network.locator('summary').click()
    await expect(network.locator('tbody tr')).toHaveCount(3)
    for (const value of ['71,77 %', '53,90 %', '13,383 %', '25,293 %', '+11,910 puntos'])
      await expect(network).toContainText(value)
    await network.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: path.join(output, 'validation-network.png') })
    const marker = p.locator('#tarea')
    const screen = p.locator('#toma')
    const viewer = p.locator('#visor')
    const photo = p.locator('#foto')
    const compare = JSON.parse(fs.readFileSync(path.join(dir, 'evidencia/recorrido.json'))).view
    await expect(marker.locator('option')).toHaveCount(17)
    await p.locator('#recorrido summary').click()
    audit.journey = []
    for (const [i, frame] of compare.entries()) {
      await marker.selectOption(String(i))
      await expect(p.locator('#medidas-tarea td')).toHaveText(
        [
          ['lt12', 'texts'],
          ['lt13', 'texts'],
          ['small', 'controls'],
        ].flatMap(([part, total]) =>
          ['antes', 'ahora'].map((version) => frame[version][part] + ' de ' + frame[version][total]),
        ),
      )
      for (const state of ['antes', 'ahora']) {
        await p.locator('#recorrido [data-era="' + state + '"]').click()
        const data = await screen.evaluate(async (n) => {
          await n.decode()
          const blob = Uint8Array.from(atob(n.src.split(',')[1]), (c) => c.charCodeAt(0))
          const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', blob))]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')
          return [n.naturalWidth, n.naturalHeight, hash]
        })
        expect(data).toEqual([frame.width, frame.height, frame[state].webp])
        audit.journey.push([i + 1, state, ...data])
      }
    }
    await marker.selectOption('5')
    await p.locator('.lienzo').evaluate((n) => n.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: path.join(output, 'validation-journey.png') })
    const enlarge = p.locator('#ampliar')
    await enlarge.focus()
    await p.keyboard.press('Enter')
    await expect(viewer).toBeVisible()
    await expect(p.locator('#cerrar-visor')).toBeFocused()
    await photo.evaluate((n) => n.decode())
    await p.screenshot({ path: path.join(output, 'validation-zoom.png') })
    await p.keyboard.press('a')
    await expect(p.locator('#foto-pie')).toContainText('Auditoría')
    await p.keyboard.press('ArrowRight')
    await expect(marker).toHaveValue('6')
    await p.keyboard.press('b')
    await expect(p.locator('#foto-pie')).toContainText('GeoMap 4')
    await p.locator('#escala').click()
    await expect(p.locator('.foto-marco')).toHaveClass(/original/)
    const actual = await photo.evaluate(async (n) => {
      await n.decode()
      return [n.clientWidth, n.clientHeight]
    })
    expect(actual).toEqual([1366, 768])
    await p.locator('.foto-marco').evaluate((n) => (n.scrollTop = 70))
    await viewer.locator('[data-era="antes"]').click()
    await photo.evaluate((n) => n.decode())
    expect(await p.locator('.foto-marco').evaluate((n) => n.scrollTop)).toBe(70)
    await p.locator('#escala').click()
    for (const width of [640, 1024, 1280, 1440, 1920]) {
      await p.setViewportSize({ width, height: 720 })
      const status = await viewer.evaluate((n) => {
        const el = n.querySelector('img')
        const r = el.getBoundingClientRect()
        return [
          n.scrollWidth <= innerWidth,
          r.left >= 0,
          r.right <= innerWidth,
          r.top >= 0,
          r.bottom <= innerHeight,
        ]
      })
      expect(status.every(Boolean)).toBe(true)
    }
    await p.setViewportSize({ width: 1366, height: 800 })
    await c.setOffline(false)
    const overlayIssues = (
      await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary])])
    expect(overlayIssues).toEqual([])
    await c.setOffline(true)
    await p.keyboard.press('Escape')
    await expect(viewer).not.toBeVisible()
    await expect(enlarge).toBeFocused()
    await enlarge.press('ArrowLeft')
    await expect(marker).toHaveValue('5')
    await p.locator('#recorrido [data-era="ahora"]').click()
    const phaseButtons = p.locator('.pasos .acercar')
    await expect(phaseButtons).toHaveCount(5)
    for (const zoom of await phaseButtons.all()) {
      await zoom.click()
      await expect(viewer).toBeVisible()
      await expect(p.locator('#foto-pares')).toBeHidden()
      await photo.evaluate((n) => n.decode())
      await p.locator('#cerrar-visor').click()
      await expect(zoom).toBeFocused()
    }
    await p.locator('a[href="#cobertura"]').click()
    audit.coverage = {}
    for (const year of ['2021', '2022', '2023', '2024', '2025', '2026']) {
      await p.locator('#anio').selectOption({ label: year })
      audit.coverage[year] = await p.locator('#puntos .apto').count()
      await expect(p.locator('#puntos tr')).toHaveCount(35)
    }
    expect(Object.values(audit.coverage)).toEqual([22, 22, 24, 27, 25, 0])
    for (const [label, total] of [
      ['Bélgica', 5],
      ['Francia', 7],
      ['Italia', 9],
      ['Países Bajos', 3],
      ['Portugal', 1],
      ['España', 10],
    ]) {
      await p.locator('#zona').selectOption({ label })
      await expect(p.locator('#puntos tr')).toHaveCount(total)
    }
    await expect(p.locator('#puntos tr').first()).toContainText('Almería')
    await expect(p.locator('#puntos tr').first()).toContainText('61')
    await p.locator('#anio').selectOption({ label: '2025' })
    await p.locator('a[href="#cobertura"]').click()
    await p.screenshot({ path: path.join(output, 'validation-dates.png') })
    await p.locator('#boletin').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: path.join(output, 'validation-spain.png') })
    const field = p.getByRole('searchbox', { name: 'Buscar archivos' })
    const tally = p.locator('#cuenta-datos')
    const visible = p.locator('.descargas a[download]:visible')
    await expect(tally).toHaveText('38 de 38')
    await field.fill('CSV Almeria')
    await expect(tally).toHaveText('2 de 38')
    await expect(visible).toHaveCount(2)
    await expect(visible.first()).toHaveAttribute('download', 'almeria-a.csv')
    await expect(visible.last()).toHaveAttribute('download', 'almeria-b.csv')
    await field.fill('bAtErIaS')
    await expect(visible).toHaveCount(1)
    await expect(visible).toHaveAttribute('download', 'aportes.csv')
    await field.fill('sin coincidencias')
    await expect(tally).toHaveText('Sin resultados')
    await expect(visible).toHaveCount(0)
    await field.press('Escape')
    await expect(field).toBeFocused()
    await expect(visible).toHaveCount(38)
    await field.fill('redes-perfiles.json')
    await expect(visible).toHaveCount(1)
    await p.locator('#limpiar-busqueda').click()
    await expect(field).toBeFocused()
    await expect(visible).toHaveCount(38)
    await expect(tally).toHaveText('38 de 38')
    await p.locator('.bajar-datos').evaluate((n) => n.scrollIntoView({ block: 'start' }))
    await p.screenshot({ path: path.join(output, 'validation-files.png') })

    const packageLink = p.locator('#paquete')
    await field.fill('mazara')
    await expect(visible).toHaveCount(2)
    await packageLink.focus()
    const [download] = await Promise.all([p.waitForEvent('download'), packageLink.press('Enter')])
    expect(download.suggestedFilename()).toBe('GeoMap-mediciones.zip')
    const data = fs.readFileSync(await download.path())
    const docs = path.dirname(path.resolve(process.argv[2] || 'GeoMap-verificacion.html'))
    expect(data.equals(fs.readFileSync(path.join(docs, 'GeoMap-mediciones.zip')))).toBe(true)
    const expanded = unzipSync(data)
    expect(Object.keys(expanded)).toHaveLength(40)
    const readme = Buffer.from(expanded['LEEME.txt']).toString('utf8')
    const hashes = Buffer.from(expanded.SHA256SUMS).toString('ascii').trim().split('\n')
    expect(hashes).toHaveLength(39)
    expect(new Set(hashes).size).toBe(39)
    for (const [fileName, bytes] of Object.entries(expanded)) {
      if (fileName === 'SHA256SUMS') continue
      const hash = createHash('sha256').update(bytes).digest('hex')
      expect(hashes).toContain(hash + '  ' + fileName)
    }
    audit.package = { bytes: data.length, entries: Object.keys(expanded).length }
    await field.press('Escape')
    await expect(visible).toHaveCount(38)
    // Chromium can suppress the next download after a burst of ten activations
    // in one second. Use a human click cadence and still require every file.
    for (const link of await p.locator('.descargas a[download]').all()) {
      const target = await link.getAttribute('download')
      const [dl] = await Promise.all([p.waitForEvent('download'), link.click({ delay: 150 })])
      const name = dl.suggestedFilename()
      expect(name).toBe(target)
      const expected = path.join(dir, /^(mazara|almeria)-/.test(name) ? 'balances' : 'evidencia', name)
      const original = fs.readFileSync(expected)
      expect(fs.readFileSync(await dl.path()).equals(original)).toBe(true)
      expect(Buffer.from(expanded[name]).equals(original)).toBe(true)
      expect(readme).toContain(name)
      audit.files.push(name)
    }
    expect(audit.files).toHaveLength(38)
    expect(new Set(audit.files).size).toBe(38)
    await c.setOffline(false)
    const axe = (
      await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary])])
    console.log('axe', JSON.stringify(axe).slice(0, 600))
    audit.axe = axe
    expect(audit.errors).toEqual([])
    expect(audit.axe).toEqual([])
    for (const [w, result] of Object.entries(audit.widths)) {
      expect(result.pageWidth).toBe(+w)
      expect(result.clipped).toHaveLength(0)
    }
    console.log(
      '32 comparaciones, 210 filas de cobertura, 19 boletines, 34 capturas verificadas, búsqueda, 38 descargas idénticas, ZIP completo con huellas y verificación de copias, 11 anchos, sin recortes ni errores detectados.',
    )
  } finally {
    save('verificacion.json', audit)
    await b.close()
    server.close()
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 600), e.stack?.split('\n').slice(-2), audit.errors.slice(0, 3))
  process.exitCode = 1
})
