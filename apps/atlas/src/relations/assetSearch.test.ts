import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { decodeCatalogue } from '../lib/catalogue'
import type { Manifest } from '../lib/model'
import type { Capital } from './capital'
import { assetOptions, findAssets } from './assetSearch'

const dir = new URL('../../public/editions/', import.meta.url)
const manifest: Manifest = JSON.parse(readFileSync(new URL('current.json', dir), 'utf8'))
function read<T>(key: string): T {
  return JSON.parse(
    gunzipSync(readFileSync(new URL(manifest.revision + '/' + key + '.bin', dir))).toString(),
  )
}
const data = read<Capital>('capital')
const { plants, countries } = decodeCatalogue(manifest, read('catalogue'), [])
const gas = assetOptions(data, 'gas', plants, countries)
const power = assetOptions(data, 'plant', plants, countries)
describe('Inventario de propiedad', () => {
  it('busca Sines sin incluir Business ni el interior de otras palabras', () => {
    expect(power.length).toBe(34936)
    expect(findAssets(power, 'sINes').map((r) => r.id)).toEqual(['WRI1023227'])
    expect(findAssets(power, 'central de sines')[0].name).toBe('Sines power station')
    expect(findAssets(power, 'ProduCao SínEs', 'PRT', 'Coal', true)[0].id).toBe('WRI1023227')
    expect(findAssets(power, 'sines', 'BRA')).toHaveLength(0)
    expect(findAssets(power, 'sines', 'PRT', 'Gas')).toHaveLength(0)
    expect(findAssets(power, 'sines portugal carbon')[0].holder).toBe('EDP Produção')
  })
  it('recupera códigos parciales y segmentos sin perder la traducción del país ni los identificadores de los titulares', () => {
    expect(gas.length).toBe(4246)
    for (const q of [
      'Medg ESPaña',
      'Medgaz beni-saf',
      '2055 Argelia',
      'p2055',
      'almeria Offshore',
      'E100000000003 Medg',
    ]) {
      expect(
        findAssets(gas, q).map((r) => r.id),
        q,
      ).toContain('P2055')
    }
    expect(findAssets(gas, 'P2055')[0].id).toBe('P2055')
    expect(findAssets(gas, ' / - ')).toEqual([])
    expect(findAssets(gas, ' ')).toBe(gas)
  })
  it('ordena primero el código y los nombres exactos, después los prefijos y las coincidencias de otros campos', () => {
    const base = gas[0]
    const list = ['Empresa', 'Sur', 'Sines'].map((name, i) => ({
      ...base,
      id: 'P' + i,
      name,
      tokens: i ? 'sines ' + name.toLowerCase() : 'sines empresa',
    }))
    list[1].name = 'Sines Norte'
    expect(findAssets(list, 'Sines').map((v) => v.name)).toEqual(['Sines', 'Sines Norte', 'Empresa'])
  })
})
