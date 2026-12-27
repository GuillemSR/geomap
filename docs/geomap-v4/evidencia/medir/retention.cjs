const { open, prepare, server, memory, measure, specs, errors } = require('./perf.cjs')
const { browser, save } = require('./core.cjs')
const { once } = require('node:events')
const result = { errors }
async function run() {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    for (const name of ['desk', 'html']) {
      const b = await browser(name === 'desk')
      try {
        const env = await prepare(b, name)
        await open(env)
        const series = (result[name] = [{ ...(await memory(env)), i: 0 }])
        for (let i = 1; i <= 12; i++) {
          const actions = {}
          for (const op of ['mat', 'hide', 'exposure', 'grid', 'lng', 'capital', 'back']) {
            if (op === 'capital') {
              specs.electricity = ['Electricidad', '.rd-metrics', '365 / 365']
              await measure(env, 'electricity')
            }
            actions[op] = await measure(env, op)
          }
          const snapshot = await memory(env)
          series.push({ ...snapshot, i, actions })
          save('metrics/retention.json', result)
          console.log(name, i, snapshot.heapMiB, snapshot.nodes, snapshot.listeners)
        }
      } finally {
        await b.close()
      }
    }
  } finally {
    server.close()
  }
}
run().catch((e) => {
  process.exitCode = 1
  console.error(e)
})
