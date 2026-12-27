import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import { embeddedReader } from '../src/lib/embedded.ts'

async function* inventory(base, folder) {
  for (const entry of await readdir(resolve(base, folder), { withFileTypes: true })) {
    const file = folder + '/' + entry.name
    if (entry.isDirectory()) yield* inventory(base, file)
    else {
      assert.ok(entry.isFile(), file)
      yield file
    }
  }
}

// Exercise the same byte reader as the browser against the finished file,
// including all retained editions and offsets that are not multiples of three.
export async function checkDirectory() {
  const html = await readFile(resolve(import.meta.dirname, '../../../dist-desktop/GeoMap.html'), 'utf8')
  function block(id) {
    const tag = 'id="' + id + '">'
    const start = html.indexOf(tag)
    const end = html.indexOf('</script>', start + tag.length)
    assert.ok(start >= 0 && end > start + tag.length, id)
    return html.slice(start + tag.length, end)
  }
  const manifest = JSON.parse(block('geomap-data'))
  const text = block('geomap-archive')
  const read = embeddedReader(manifest, [
    { length: text.length, substringData: (start, count) => text.slice(start, start + count) },
  ])
  const source = resolve(import.meta.dirname, '../public')
  const files = ['/licenses.md']
  const seen = new Set()
  const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
  for (const folder of ['cartography', 'editions']) {
    for await (const name of inventory(source, folder)) {
      const path = '/' + name
      files.push(path)
      const raw = await readFile(resolve(source, name))
      const key = digest(raw)
      assert.equal(manifest.paths[path], key, path)
      if (!seen.has(key)) {
        assert.equal(digest(read(path)), key, path)
        seen.add(key)
      }
      if (name.endsWith('.pmtiles')) {
        for (const [from, to] of [
          [0, 16384],
          [133, 197],
          [Math.floor(raw.length / 2), Math.floor(raw.length / 2) + 228],
          [raw.length - 23, raw.length + 8],
        ]) {
          assert.ok(raw.subarray(from, to).equals(read(path, from, to)), path + ' · ' + from)
        }
      }
    }
  }
  const license = read('/licenses.md')
  const key = digest(license)
  assert.equal(manifest.paths['/licenses.md'], key)
  seen.add(key)
  assert.match(new TextDecoder().decode(license), /Procedencia y criterios/)
  assert.deepEqual(Object.keys(manifest.paths).sort(), files.sort())
  assert.deepEqual(Object.keys(manifest.ranges).sort(), [...seen].sort())
  console.log(
    '✓',
    files.length,
    'rutas integradas,',
    seen.size,
    'objetos completos y lecturas parciales de cartografía',
  )
}
