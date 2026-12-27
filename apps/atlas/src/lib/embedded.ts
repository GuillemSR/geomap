// One content-addressed directory and one inert base64 text block. Reading
// PMTiles must not turn a 50 MB document into a second large JS string.
type Directory = {
  paths: Record<string, string>
  ranges: Record<string, [start: number, size: number]>
  length: number
}
type Fragment = Pick<CharacterData, 'length' | 'substringData'>
export function embeddedReader(index: Directory, chunks: readonly Fragment[]) {
  if (chunks.reduce((n, c) => n + c.length, 0) !== index.length)
    throw Error('Los datos del HTML están incompletos.')

  // An HTML parser is allowed to split a long script into several text nodes.
  // Read only complete base64 groups spanning the requested byte interval.
  function part(start: number, end: number) {
    let out = ''
    for (const chunk of chunks) {
      if (start < chunk.length) out += chunk.substringData(start, Math.min(end, chunk.length) - start)
      if (end <= chunk.length) break
      start = Math.max(0, start - chunk.length)
      end -= chunk.length
    }
    return out
  }
  return (path: string, start = 0, end?: number): Uint8Array<ArrayBuffer> => {
    const key = Object.hasOwn(index.paths, path) ? index.paths[path] : undefined
    if (!key || !Object.hasOwn(index.ranges, key))
      throw Error('Archivo no incluido en la edición portátil.')
    const [offset, size] = index.ranges[key]
    const stop = Math.min(end ?? size, size)
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      offset + 4 * Math.ceil(size / 3) > index.length ||
      !Number.isSafeInteger(start) ||
      start < 0 ||
      (end !== undefined && !Number.isSafeInteger(end)) ||
      stop < start
    )
      throw Error('Rango de lectura no válido.')
    if (stop === start) return new Uint8Array()
    const first = Math.floor(start / 3)
    const encoded = part(offset + first * 4, offset + Math.ceil(stop / 3) * 4)
    const text = atob(encoded)
    const skip = start - first * 3
    if (text.length < skip + stop - start) throw Error('Datos truncados en la edición portátil.')
    const result = new Uint8Array(stop - start)
    for (let i = 0; i < result.length; i++) result[i] = text.charCodeAt(skip + i)
    return result
  }
}
let reader: ReturnType<typeof embeddedReader> | undefined
export const portable = typeof document !== 'undefined' && !!document.getElementById('geomap-data')
export function bytes(path: string, start = 0, end?: number) {
  if (!reader) {
    const header = document.getElementById('geomap-data')
    const payload = document.getElementById('geomap-archive')
    if (!header || !payload) throw Error('No se encuentra el archivo de datos integrado.')
    const pieces = Array.from(payload.childNodes).filter((n): n is Text => n.nodeType === Node.TEXT_NODE)
    reader = embeddedReader(JSON.parse(header.textContent!), pieces)
    header.remove()
  }
  return reader(path, start, end)
}
export function localDownloads() {
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[download]') : null
    const path = a?.getAttribute('href')
    if (!a || !path?.startsWith('/')) return
    e.preventDefault()
    const link = document.createElement('a')
    link.download = a.download || path.split('/').at(-1)!
    link.href = URL.createObjectURL(
      new Blob([bytes(path)], {
        type: path.endsWith('.json') ? 'application/json' : 'application/octet-stream',
      }),
    )
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  })
}
