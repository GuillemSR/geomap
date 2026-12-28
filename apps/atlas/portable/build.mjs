// Build one file that opens without a server or hardware acceleration.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile, rename } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import react from '@vitejs/plugin-react'

const root = resolve(import.meta.dirname, '..')
const output = resolve(root, '../../dist-desktop')
const directory = resolve(root, 'public')
const assets = { paths: {}, data: {} }
async function include(folder) {
  for (const entry of (await readdir(resolve(directory, folder), { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const path = folder + '/' + entry.name
    if (entry.isDirectory()) await include(path)
    else {
      if (!entry.isFile() || !/^[-A-Za-z0-9_/.]+$/.test(path)) throw Error('Archivo inesperado ' + path)
      const raw = await readFile(resolve(directory, path))
      const key = createHash('sha256').update(raw).digest('hex')
      assets.paths['/' + path] = key
      assets.data[key] ??= raw.toString('base64')
    }
  }
}
const result = await build({
  root,
  configFile: false,
  logLevel: 'error',
  plugins: [
    react(),
    {
      name: 'embedded-search',
      enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/lib/searchClient.ts')) return null
        const worker = "new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' })"
        if (!source.includes(worker)) throw Error('Revisar el empaquetado del buscador')
        return (
          "import EmbeddedWorker from './search.worker.ts?worker&inline'\n" +
          source.replace(worker, 'new EmbeddedWorker()')
        )
      },
    },
  ],
  resolve: { alias: [{ find: /^maplibre-gl$/, replacement: resolve(import.meta.dirname, 'canvas.js') }] },
  build: {
    target: 'es2022',
    write: false,
    assetsInlineLimit: 1000000,
    cssCodeSplit: false,
    modulePreload: false,
    license: { fileName: 'licenses.md' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const assetsOf = (pattern) => result.output.filter((a) => pattern.test(a.fileName))
const only = (pattern) => {
  const options = assetsOf(pattern)
  if (options.length !== 1)
    throw Error('Artefactos inesperados ' + result.output.map((a) => a.fileName).join(', '))
  return options[0]
}
let js = only(/\.js$/).code
let css = String(only(/\.css$/).source)
let html = String(only(/^index\.html$/).source)
const licenses =
  String(only(/licenses\.md$/).source) +
  '\n\n' +
  (await readFile(resolve(directory, 'fonts.txt'), 'utf8'))
if (result.output.length !== 4)
  throw Error('Revisar los recursos sin integrar ' + result.output.map((f) => f.fileName))
for (const name of ['marca.webp', 'rosa.webp', 'papel.webp']) {
  const inline = 'data:image/webp;base64,' + (await readFile(resolve(directory, name))).toString('base64')
  js = js.replaceAll('/' + name, inline)
  css = css.replaceAll('/' + name, inline)
  html = html.replaceAll('/' + name, inline)
}
const provenance = await readFile(resolve(root, '../../data-pipeline/README.md'), 'utf8')
const heading = '## Procedencia y criterios'
if (!provenance.includes(heading)) throw Error('Se necesita el método de las fuentes.')
const notices = provenance
  .slice(provenance.indexOf(heading))
  .replace(/\[([^\]]+)\]\(\.\.\/fixtures\/[^)]+\)/g, '$1')
const active = JSON.parse(await readFile(resolve(directory, 'editions/current.json'), 'utf8'))
const methods = active.files['ob-catalog']
  ? await Promise.all(
      ['METODO.md', 'LABORATORIO.md', 'COMERCIO.md'].map((name) =>
        readFile(resolve(root, '../../docs/geomap-v6', name), 'utf8'),
      ),
    )
  : []
const credits = Buffer.from(
  ['# GeoMap', notices, ...methods, '## Bibliotecas y tipografías', licenses].join('\n\n'),
)
const licenseKey = createHash('sha256').update(credits).digest('hex')
assets.paths['/licenses.md'] = licenseKey
assets.data[licenseKey] = credits.toString('base64')
await include('cartography')
await include('editions')
// Keep the small directory separate. A single inert text block can then
// serve a PMTiles byte range without parsing every other table into JS.
const chunks = []
const ranges = Object.create(null)
let length = 0
for (const [hash, encoded] of Object.entries(assets.data)) {
  const size = Buffer.byteLength(encoded, 'base64')
  ranges[hash] = [length, size]
  chunks.push(encoded)
  length += encoded.length
}
const payload = chunks.join('')
for (const [hash, [start, size]] of Object.entries(ranges)) {
  const content = Buffer.from(payload.slice(start, start + 4 * Math.ceil(size / 3)), 'base64')
  if (content.length !== size || createHash('sha256').update(content).digest('hex') !== hash)
    throw Error('Objeto integrado incoherente ' + hash)
}
const json = (s) => JSON.stringify(s).replaceAll('<', '\\u003c')
const csp =
  "default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'"
html = html
  .replace(/<script [^>]+src="[^"]+"[^>]*><\/script>/, '')
  .replace(/<link [^>]*rel="stylesheet"[^>]+>/, '')
  .replace(
    '<meta charset="UTF-8" />',
    (tag) => tag + '\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">',
  )
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    '</body>',
    () =>
      '<script type="application/json" id="geomap-data">' +
      json({ paths: assets.paths, ranges, length }) +
      '</script>\n' +
      '<script type="application/octet-stream" id="geomap-archive">' +
      payload +
      '</script>\n' +
      '<script type="module">' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script></body>',
  )
if (!html.includes('geomap-data') || /\b(?:src|href)="\/assets\//.test(html))
  throw Error('La edición todavía contiene referencias externas.')
await mkdir(output, { recursive: true })
const file = resolve(output, 'GeoMap.html')
await writeFile(file + '.tmp', html)
await rename(file + '.tmp', file)
console.log(
  `✓ ${file} · ${Object.keys(assets.paths).length} archivos · ${(Buffer.byteLength(html) / 1048576).toFixed(1)} MiB`,
)
