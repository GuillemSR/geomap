import { describe, expect, it } from 'vitest'
import { embeddedReader } from './embedded'

function archive() {
  const bytes = [0, 1, 2, 3, 7, 31, 256, 1025].map((length) =>
    Uint8Array.from({ length }, (_, i) => (i * 31 + 91) % 256),
  )
  const paths: Record<string, string> = {}
  const ranges: Record<string, [number, number]> = {}
  let data = ''
  bytes.forEach((v, i) => {
    const key = 'key' + i
    paths['/doc/' + i] = key
    ranges[key] = [data.length, v.length]
    data += Buffer.from(v).toString('base64')
  })
  paths['/older'] = paths['/doc/5']
  let accessed = 0
  const fragments = (data.match(/.{1,13}/g) ?? []).map((s) => ({
    length: s.length,
    substringData(start: number, count: number) {
      accessed += count
      return s.slice(start, start + count)
    },
  }))
  return { bytes, fragments, index: { paths, ranges, length: data.length }, chars: () => accessed }
}
describe('HTML autónomo · lectura acotada', () => {
  it('reconstruye objetos de cualquier longitud, alias y bloques partidos entre nodos', () => {
    const { index, bytes, fragments } = archive()
    const read = embeddedReader(index, fragments)
    bytes.forEach((v, i) => {
      const url = '/doc/' + i
      expect(read(url)).toEqual(v)
      for (let start = 0; start <= Math.min(v.length, 14); start++)
        for (const count of [0, 1, 2, 5, 14, 1000, 2048])
          expect(read(url, start, start + count)).toEqual(v.slice(start, start + count))
    })
    expect(read('/older', 7)).toEqual(bytes[5].slice(7))
  })
  it('no lee la cadena completa para servir un intervalo parcial', () => {
    const { index, bytes, fragments, chars } = archive()
    const read = embeddedReader(index, fragments)
    expect(read('/doc/7', 897, 905)).toEqual(bytes[7].slice(897, 905))
    expect(chars()).toBe(12)
  })
  it('rechaza un archivo truncado, claves heredadas, posiciones negativas o fuera del archivo', () => {
    const { index, fragments } = archive()
    expect(() => embeddedReader(index, fragments.slice(1))).toThrow('incompletos')
    const read = embeddedReader(index, fragments)
    expect(() => read('constructor')).toThrow('no incluido')
    expect(() => read('/doc/2', -1, 1)).toThrow('Rango')
    expect(() => read('/doc/2', 3)).toThrow('Rango')
    expect(() => read('/doc/2', 2, 1)).toThrow('Rango')
    expect(() => read('/doc/2', 0.5, 1.5)).toThrow('Rango')
    index.ranges.key3 = [index.length - 1, 4]
    expect(() => read('/doc/3')).toThrow('Rango')
  })
})
