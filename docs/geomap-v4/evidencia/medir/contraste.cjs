// Download exactly what a reader receives from the comparison dialog.
const { browser, context, expect, fs, path, urls } = require('./core.cjs')
async function run() {
  const b = await browser()
  try {
    const c = await context(b, 1366, 768)
    const p = await c.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const query = {
      mode: 'compare',
      comparison: { topic: 'gas', reporter: 'ITA', partner: 'DZA', gasYear: 2023, external: false },
    }
    await p.goto(urls.desk + '?vista=' + encodeURIComponent(JSON.stringify(query)))
    await p.getByRole('button', { name: 'Contrastar series', exact: true }).click()
    await expect(p.locator('.diag-list button')).toHaveCount(361)
    const [file] = await Promise.all([
      p.waitForEvent('download'),
      p.getByRole('dialog').getByRole('button', { name: 'Descargar CSV', exact: true }).click(),
    ])
    const target = path.resolve('test-results', 'mediciones', 'contraste.csv')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    await file.saveAs(target)
    expect(errors).toEqual([])
    console.log(target)
  } finally {
    await b.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
