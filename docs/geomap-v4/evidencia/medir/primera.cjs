// Observe an immediate query, including unfinished indexing in both builds.
// No pre-filled results or keyboard delays are counted as a valid answer.
const { browser, context, save, expect, endpoint, urls } = require('./core.cjs')
const target = { auditoria: endpoint(process.env.V3_PORT || '4172'), actual: urls.desk }
const pairs = Number(process.env.PAIRS || 12)
const network = { offline: false, latency: 60, downloadThroughput: 2_500_000, uploadThroughput: 625_000 }
const experiment = {
  date: new Date().toISOString(),
  network,
  query: 'WRI1023227',
  pairs,
  samples: [],
  errors: [],
}

async function sample(b, build, pair, order) {
  const c = await context(b, 1440, 900)
  try {
    const p = await c.newPage()
    p.setDefaultTimeout(45000)
    p.on('pageerror', (err) => experiment.errors.push(err.message))
    const client = await c.newCDPSession(p)
    await client.send('Network.enable')
    await client.send('Network.setCacheDisabled', { cacheDisabled: true })
    await client.send('Network.emulateNetworkConditions', network)
    await p.addInitScript((query) => {
      const now = () => Math.round(performance.now())
      const el = (sel) => document.querySelector(sel)
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      const t = (window.firstQuery = {})
      const observe = new MutationObserver(() => {
        const field = el('#atlas-search')
        if (field && el('#inspector-title') && !t.summary) {
          t.summary = now()
          requestAnimationFrame(() => {
            field.focus()
            requestAnimationFrame(() => {
              t.input = now()
              set.call(field, query)
              field.dispatchEvent(new Event('input', { bubbles: true }))
            })
          })
        }
        const list = el('#search-list')
        if (
          t.input &&
          !t.result &&
          field?.value === query &&
          list?.getAttribute('aria-busy') === 'false' &&
          list.querySelectorAll('[role=option]').length === 1 &&
          list.textContent.includes('Central de Sines')
        ) {
          t.result = now()
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              t.frame = now()
              t.wait = t.frame - t.input
            }),
          )
        }
        if (!t.map && el('canvas[data-ready=true]')) t.map = now()
        if (t.result && t.map) observe.disconnect()
      })
      observe.observe(document, {
        subtree: true,
        attributes: true,
        attributeFilter: ['data-ready', 'aria-busy'],
        childList: true,
      })
    }, experiment.query)
    await p.goto(target[build])
    await p.waitForFunction(() => window.firstQuery?.map && window.firstQuery.frame)
    const values = await p.evaluate(() => ({ ...window.firstQuery }))
    await expect(p.locator('#search-list [role=option]')).toHaveCount(1)
    await expect(p.locator('#search-list [role=option]')).toContainText('Central de Sines')
    await p.locator('#atlas-search').press('Enter')
    await expect(p.locator('#inspector-title')).toHaveText('Central de Sines')
    const requests = await p.evaluate(() =>
      performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname),
    )
    for (const required of ['/catalogue.bin', '/places.bin', '/current.json']) {
      expect(requests.filter((path) => path.endsWith(required))).toHaveLength(1)
    }
    const catalogue = requests.find((path) => path.endsWith('/catalogue.bin'))
    const revision = catalogue.split('/').at(-2)
    experiment.samples.push({ pair, order, build, revision, ...values })
    console.log(pair, build, revision, values.input, values.frame, values.wait)
    save('primera.json', experiment)
  } finally {
    await c.close()
  }
}
async function run() {
  const b = await browser()
  try {
    for (let i = 1; i <= pairs; i++) {
      const builds = i % 2 ? ['auditoria', 'actual'] : ['actual', 'auditoria']
      for (let j = 0; j < builds.length; j++) await sample(b, builds[j], i, j + 1)
    }
    expect(experiment.errors).toEqual([])
  } finally {
    await b.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
