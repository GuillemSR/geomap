// Offline reference for comparing the calendar of two national datasets.
// Only the sealed, public-facing observations are eligible. No network or browser storage.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

const here = import.meta.dirname
const project = resolve(here, '../../..')
const input = resolve(project, 'apps/atlas/public')
const output = resolve(project, 'dist-desktop')
const file = resolve(output, 'Comparador.html')
const catalogueSource = resolve(project, 'data-pipeline/observatory')
const read = (name) => readFile(resolve(here, name), 'utf8')
const sum = (data, format = 'hex') => createHash('sha256').update(data).digest(format)
const manifest = await readFile(resolve(input, 'editions/current.json'))
const { layer, revision, files, ...other } = JSON.parse(manifest)
assert.match(revision, /^[0-9a-f]{12}$/)
assert.equal(layer, 'observatory', 'Activa el Observatorio antes de preparar el comparador')
const known = JSON.parse(await readFile(resolve(catalogueSource, 'editions.lock.json')))
assert.equal(
  sum(manifest),
  known[revision],
  'La edición debe estar verificada en el inventario de investigación.',
)
const folder = resolve(input, 'editions', revision)
assert.deepEqual(manifest, await readFile(resolve(folder, 'manifest.json')))
assert.equal(other.schema, 1)
async function table(key) {
  assert.match(key, /^ob-[a-z0-9-]+$/)
  const data = await readFile(resolve(folder, key + '.bin'))
  assert.equal(sum(data), files[key], key + ' no coincide con su huella')
  return JSON.parse(gunzipSync(data))
}
const { vintage, topics, flags, areas, sources, audit, pins, indicators } =
  await table('ob-catalog')
const labels = JSON.parse(await readFile(resolve(catalogueSource, 'area-names.json')))
const countries = Object.fromEntries(
  Object.entries(areas).map(([id, name]) => [id, labels[id]?.name ?? name]),
)
assert.equal(new Set(Object.values(countries)).size, Object.keys(countries).length)
const rows = []
const allowed = new Set()
let count = 0
for (const meta of indicators) {
  if (!meta.ranges.world) continue
  const id = 'ob-s-' + meta.id
  const data = await table(id)
  const national = (raw) =>
    Object.fromEntries(Object.entries(raw).filter(([id]) => Object.hasOwn(countries, id)))
  const values = national(data.values)
  const codes = national(meta.codes ?? {})
  const marks = national(data.flags ?? {})
  const periods = data.periods
  assert.equal(Object.keys(values).length, meta.ranges.world[0])
  for (const [id, v] of Object.entries(values)) {
    assert.equal(v.length, periods.length)
    for (const amount of v)
      if (amount !== null) {
        assert.ok(Number.isFinite(amount))
        count++
      }
    if (marks[id])
      for (const period of Object.keys(marks[id]))
        assert.ok(Number.isFinite(v[periods.indexOf(period)]))
  }
  const { ranges, codes: _, ...indicator } = meta
  const credit = sources[meta.source]
  const link = new URL(meta.url || credit.url)
  assert.equal(link.protocol, 'https:')
  allowed.add(meta.source)
  rows.push({ ...indicator, codes, values, periods, marks, h: files[id] })
}
const credits = Object.fromEntries([...allowed].map((k) => [k, sources[k]]))
const used = new Set(Object.values(credits).flatMap((c) => c.inputs))
const evidence = Object.fromEntries(Object.entries(pins).filter(([k]) => used.has(k)))
const raw = JSON.stringify({
  revision,
  vintage,
  countries,
  topics,
  flags,
  credits,
  evidence,
  audit,
  rows,
  count,
  regional: indicators.length - rows.length,
}).replaceAll('<', '\\u003c')
const fonts = [
  ['Inter', '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', '100 900'],
  [
    'GeoSerif',
    '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2',
    '200 900',
  ],
  ['Plex', '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', '500'],
]
let style = ''
for (const [family, path, weight] of fonts) {
  const src = (await readFile(resolve(project, 'node_modules', path))).toString('base64')
  style += `@font-face{font-family:${family};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${src}) format('woff2')}`
}
const script = (await read('consulta.js')).replaceAll('\r\n', '\n')
assert.ok(!/<\/script/i.test(script))
const parts = {
  ICON: (await readFile(resolve(input, 'marca.webp'))).toString('base64'),
  CSS: style + (await read('estilo.css')),
  PAYLOAD: raw,
  HASH: sum(script, 'base64'),
  SCRIPT: script,
  LICENCE: (await readFile(resolve(input, 'fonts.txt'), 'utf8'))
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;'),
}
const result = (await read('base.html')).replace(/@@([A-Z]+)@@/g, (_, name) => {
  assert.ok(parts[name])
  return parts[name]
})
await mkdir(output, { recursive: true })
const temp = file + '.' + process.pid + '.tmp'
await writeFile(temp, result)
await rename(temp, file)
console.log(
  revision,
  '·',
  rows.length,
  'series nacionales ·',
  Object.keys(countries).length,
  'economías ·',
  count,
  'observaciones ·',
  Buffer.byteLength(result),
  'bytes',
)
