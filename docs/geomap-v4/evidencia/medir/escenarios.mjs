// Run the actual client implementation against every selectable period.
// The independent reference uses Python, the original fixture and these inputs.
import { readFileSync, mkdirSync, createWriteStream } from 'node:fs'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createGzip, gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../../../..')
const target = resolve(root, 'test-results/mediciones')
mkdirSync(target, { recursive: true })
const output = resolve(target, 'escenarios.jsonl.gz')
const profiles = JSON.parse(readFileSync(resolve(import.meta.dirname, '../perfiles.json'), 'utf8'))
const server = await createServer({
  root,
  configFile: false,
  publicDir: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
})
try {
  const { flowAccount, simulate } = await server.ssrLoadModule('/apps/atlas/src/corridors/model.ts')
  const { relationsSchema, startRelations } = await server.ssrLoadModule(
    '/apps/atlas/src/relations/config.ts',
  )
  const { corridorEdition } = await server.ssrLoadModule('/apps/atlas/src/corridors/config.ts')
  const data = JSON.parse(
    gunzipSync(
      readFileSync(resolve(root, 'apps/atlas/public/editions', corridorEdition, 'corridors.bin')),
    ),
  )
  const points = Object.keys(data.points).sort()
  const encode = createGzip({ level: 1 })
  const finished = pipeline(encode, createWriteStream(output))
  // For a failed write let both the current drain and the final await report the failure.
  void finished.catch(() => undefined)
  let count = 0,
    complete = 0,
    simulated = 0,
    totalDays = 0
  try {
    for (const point of points) {
      const station = data.points[point]
      const peers = points.filter((p) => p !== point && data.points[p].country === station.country)
      for (const direction of station.exit ? ['entry', 'exit'] : ['entry']) {
        for (let flowYear = 2021; flowYear <= 2026; flowYear++) {
          for (let flowMonth = 0; flowMonth <= (flowYear === 2026 ? 10 : 12); flowMonth++) {
            const selection = {
              ...startRelations,
              tab: 'corridor',
              point,
              direction,
              flowYear,
              flowMonth,
            }
            const query = relationsSchema.parse(selection)
            const account = flowAccount(data, query)
            const entry = {
              point,
              direction,
              flowYear,
              flowMonth,
              days: account.ref.days,
              value: account.ref.value,
              net: account.net,
              share: account.share,
              tests: [],
            }
            count++
            if (direction === 'exit' || !account.ref.complete) {
              assert.equal(simulate(data, { ...query, simulation: true }, account), null)
              if (direction === 'exit')
                assert(!relationsSchema.safeParse({ ...query, simulation: true }).success)
            } else {
              complete++
              for (const { nombre, rutas, ...settings } of profiles) {
                const restricted = peers.filter(
                  (_, i) => rutas === 'ninguna' || (rutas === 'alternas' && i % 2 === 0),
                )
                const chosen = relationsSchema.parse({
                  ...query,
                  ...settings,
                  restricted,
                  simulation: true,
                })
                const { alt, result: r, weeks, sensitivity } = simulate(data, chosen, account)
                assert.equal(r.days.length, settings.duration)
                for (let next = 1; next < sensitivity.length; next++) {
                  const prev = sensitivity[next - 1]
                  const curr = sensitivity[next]
                  assert(curr.rate > prev.rate)
                  assert(
                    curr.result.days.every((d, i) => d.uncovered <= prev.result.days[i].uncovered + 1e-8),
                    nombre,
                  )
                }
                assert(
                  weeks.every((w) => w.low <= w.selected + 1e-8 && w.selected <= w.high + 1e-8),
                  nombre,
                )
                entry.tests.push({
                  active: alt.active.map((p) => p.key).sort(),
                  margin: alt.margin,
                  limit: r.limit,
                  draw: r.draw,
                  cap: r.constraint?.margin ?? null,
                  consumption: r.consumption,
                  stock: r.stock,
                  first: r.first,
                  exhausted: r.exhausted,
                  totals: [
                    r.lost,
                    r.saved,
                    r.rerouted,
                    r.withdrawn,
                    r.uncovered,
                    r.remaining,
                    r.fraction,
                    r.corrected,
                  ],
                  days: r.days.map((d) => [
                    d.lost,
                    d.saved,
                    d.rerouted,
                    d.withdrawn,
                    d.uncovered,
                    d.remaining,
                  ]),
                  weeks: weeks.map((w) => [w.from, w.through, w.selected]),
                })
                simulated++
                totalDays += r.days.length
              }
            }
            if (!encode.write(JSON.stringify(entry) + '\n')) await once(encode, 'drain')
          }
        }
      }
    }
  } finally {
    encode.end()
    await finished
  }
  console.log({ count, complete, simulated, totalDays })
} finally {
  await server.close()
}
