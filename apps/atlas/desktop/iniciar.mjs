// GeoMap local. Only Node's built-ins are needed. Never open a path from
// an HTTP request. The files listed by the packager are verified at startup.
import { createHash } from 'node:crypto'
import { closeSync, openSync, readSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'

const port = Number(process.env.GEOMAP_PORT || 4173)
const host = '127.0.0.1'
const root = import.meta.dirname
const mime = {
  '.html': 'text/html;charset=utf-8',
  '.css': 'text/css;charset=utf-8',
  '.js': 'text/javascript;charset=utf-8',
  '.md': 'text/markdown;charset=utf-8',
  '.txt': 'text/plain;charset=utf-8',
  '.json': 'application/json;charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.pmtiles': 'application/vnd.pmtiles',
  '.bin': 'application/octet-stream',
}
const files = new Map()
const tables = new Set()
// Check every unique object at startup without keeping 2,000 tables in RAM.
// The variable-size binary contents live on disk, never in the request URL.
const scratch = Buffer.alloc(256 * 1024)
function fileHash(path) {
  const fd = openSync(path, 'r')
  const h = createHash('sha256')
  try {
    let n
    while ((n = readSync(fd, scratch, 0, scratch.length, null))) h.update(scratch.subarray(0, n))
    return h.digest('hex')
  } finally {
    closeSync(fd)
  }
}
const list = JSON.parse(readFileSync(join(root, 'archivos.json'), 'utf8'))
for (const [name, digest] of Object.entries(list)) {
  const type = mime[extname(name)]
  if (!type || !name.split('/').every((part) => /^[\w-]+(?:\.[\w-]+)*$/.test(part))) {
    throw Error('Hay una entrada desconocida en el catálogo local.')
  }
  if (!/^[a-f0-9]{64}$/.test(digest)) throw Error('Huella de archivo inválida.')
  const table = /^editions\/[a-f0-9]{12}\/[\w-]+\.bin$/.test(name)
  const stored = join(root, 'sitio', table ? 'editions/objetos/' + digest + '.bin' : name)
  const bytes = table ? undefined : readFileSync(stored)
  if (!table || !tables.has(digest)) {
    const actual = table ? fileHash(stored) : createHash('sha256').update(bytes).digest('hex')
    if (actual !== digest) {
      throw Error('Archivo incompleto o modificado. Vuelve a extraer el ZIP de GeoMap. ' + name)
    }
    if (table) tables.add(digest)
  }
  files.set('/' + name, { stored, digest, bytes, type, etag: '"' + digest + '"' })
}

function slice(value, size) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(value)
  if (!range || !(range[1] || range[2])) return null
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
  if (start > end || start >= size) return null
  return { start, end }
}

const server = createServer(async (request, response) => {
  function finish(status) {
    response.writeHead(status)
    response.end()
  }
  if (request.headers.host !== host + ':' + port) return finish(403)
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD')
    return finish(405)
  }
  const path = request.url.split('?', 1)[0]
  const file = files.get(path === '/' ? '/index.html' : path)
  if (!file) return finish(404)
  const { type, etag } = file
  let bytes = file.bytes
  if (!bytes) {
    // A removable drive or an edited file can change after the initial check.
    try {
      bytes = await readFile(file.stored)
      if (createHash('sha256').update(bytes).digest('hex') !== file.digest) return finish(500)
    } catch {
      return finish(500)
    }
  }
  response.setHeader('Content-Type', type)
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('Cache-Control', 'private, no-cache')
  response.setHeader('Accept-Ranges', 'bytes')
  response.setHeader('ETag', etag)
  if (type.startsWith('text/html')) {
    response.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "img-src 'self' blob: data:",
        "style-src 'self' 'unsafe-inline'",
        "worker-src 'self' blob:",
        "connect-src 'self' blob: data:",
        "frame-ancestors 'none'",
        "object-src 'none'",
        "base-uri 'none'",
      ].join('; '),
    )
  }
  if (request.headers['if-none-match'] === etag) return finish(304)
  let out = bytes
  if (request.headers.range && (!request.headers['if-range'] || request.headers['if-range'] === etag)) {
    const range = slice(request.headers.range, bytes.length)
    if (!range) {
      response.setHeader('Content-Range', 'bytes */' + bytes.length)
      return finish(416)
    }
    const { start, end } = range
    out = bytes.subarray(start, end + 1)
    response.statusCode = 206
    response.setHeader('Content-Range', `bytes ${start}-${end}/${bytes.length}`)
  }
  response.setHeader('Content-Length', out.length)
  response.end(request.method === 'HEAD' ? undefined : out)
})

if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error('Indica un puerto entre 1024 y 65535.')
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `El puerto ${port} está ocupado. Cierra la otra sesión o cambia GEOMAP_PORT.`
      : error.message,
  )
  process.exitCode = 1
})
server.listen(port, host, () => {
  console.log(
    `GeoMap · Abre http://${host}:${port}/ en tu navegador.\nMantén esta ventana abierta. Pulsa Ctrl+C para terminar.`,
  )
})
