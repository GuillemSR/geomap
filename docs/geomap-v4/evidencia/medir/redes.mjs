// Execute the client on positive, absent, grouped and residual trade relations.
// A separate Python program computes the same indicators directly from BACI rows.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../../../..')
const target = resolve(root, 'test-results/mediciones')
mkdirSync(target, { recursive: true })
const profiles = JSON.parse(readFileSync(resolve(import.meta.dirname, '../redes-perfiles.json'), 'utf8'))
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
  const { tradeAccount, stress } = await server.ssrLoadModule('/apps/atlas/src/relations/trade.ts')
  const { networkDelta } = await server.ssrLoadModule('/apps/atlas/src/relations/contributions.ts')
  const { networkAccount } = await server.ssrLoadModule('/apps/atlas/src/relations/indirect.ts')
  const { relationsSchema } = await server.ssrLoadModule('/apps/atlas/src/relations/config.ts')
  const { corridorEdition } = await server.ssrLoadModule('/apps/atlas/src/corridors/config.ts')
  const read = (name) =>
    JSON.parse(
      gunzipSync(
        readFileSync(resolve(root, 'apps/atlas/public/editions', corridorEdition, name + '.bin')),
      ),
    )
  const products = Object.keys(read('market').products).sort()
  const output = []
  for (const product of products) {
    const table = read('trade-' + product)
    const previous = new Map()
    for (const year of Object.keys(table)
      .map(Number)
      .sort((a, b) => a - b)) {
      for (const side of ['imports', 'exports']) {
        for (const [market, peer, ...additional] of profiles) {
          const selection = relationsSchema.parse({
            tab: 'exposure',
            product,
            year,
            side,
            market,
            peer,
            additional,
            indirect: true,
            cut: 50,
            recovery: 20,
          })
          const a = tradeAccount(table, selection)
          const direct = stress(a, selection)
          const n = networkAccount(table, selection, a)
          const code = [side, market, peer, ...additional].join('/')
          const before = previous.get(code)
          const delta = before && networkDelta(before, n)
          previous.set(code, n)
          output.push({
            nCommon: delta?.common ?? null,
            nA: delta?.nA ?? null,
            nB: delta?.nB ?? null,
            change: delta?.total ?? null,
            first: delta?.first ?? null,
            second: delta?.second ?? null,
            onlyA: delta?.onlyA ?? null,
            onlyB: delta?.onlyB ?? null,
            product,
            year,
            side,
            market,
            group: [peer, ...additional],
            amount: a.flow?.amount ?? null,
            total: a.total,
            other: a.counterpart,
            share: a.flow?.share ?? null,
            reciprocal: a.flow?.otherShare ?? null,
            reverse: a.reverse,
            hhi: a.hhi,
            top3: a.top3,
            base: direct.base,
            gap: direct.gap,
            rest: n.rest,
            observed: n.observed,
            coverage: n.coverage,
            weighted: n.weighted,
            residual: n.residual,
            paths: n.paths.length,
            count: n.count,
            via: n.selected?.via ?? null,
            weight: n.selected?.weight ?? null,
          })
        }
      }
    }
  }
  writeFileSync(
    resolve(target, 'redes.json.gz'),
    gzipSync(JSON.stringify({ revision: corridorEdition, output })),
  )
  console.log('Redes comerciales ·', products.length, 'series ·', output.length, 'consultas')
} finally {
  await server.close()
}
