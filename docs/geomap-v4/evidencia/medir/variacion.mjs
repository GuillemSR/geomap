// Run the normal synthetic workload ten more times. A separate path keeps the
// original sample intact, including a failed budget. Each run starts Chromium.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'

const root = resolve(import.meta.dirname, '../../../..')
const folder = resolve(root, 'test-results/mediciones')
const dist = resolve(root, 'apps/atlas/dist')
const json = (name) => JSON.parse(readFileSync(name, 'utf8'))
const receipt = () => {
  const page = readFileSync(resolve(dist, 'index.html'))
  return {
    revision: json(resolve(dist, 'editions/current.json')).revision,
    pageSha256: createHash('sha256').update(page).digest('hex'),
  }
}

mkdirSync(folder, { recursive: true })
const series = { ...receipt(), runs: [] }
for (let i = 1; i <= 10; i++) {
  execFileSync(process.execPath, ['apps/atlas/measure.ts', '--stress', '--replica'], {
    cwd: root,
    env: { ...process.env, ATLAS_QUERIES: '100' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const sample = json(resolve(folder, 'replica.json'))
  if (
    sample.revision !== 'synthetic' ||
    sample.filters.length !== 100 ||
    sample.search.length !== 100 ||
    series.pageSha256 !== receipt().pageSha256
  )
    throw Error('Cambió la compilación o la muestra.')
  series.runs.push(sample)
  console.log(
    i,
    'de 10 · p95 en ms · búsqueda',
    sample.metrics.search.p95,
    '· filtro',
    sample.metrics.filter.p95,
    '· filtros por encima de 200 ms',
    sample.filters.filter((v) => v > 200).length,
  )
  writeFileSync(resolve(folder, 'variacion.json'), JSON.stringify(series, null, 2) + '\n')
}
