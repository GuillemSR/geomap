import type { Catalogue } from '../lib/model'
import type { Scene } from '../lib/scene'
import { readTable } from '../lib/data'
import { paintBalance } from './chart'
import type { Corridors } from './model'
import { simulate } from './model'

export function isBalance(scene: Scene) {
  return scene.mode === 'relations' && scene.relations.tab === 'corridor' && scene.relations.simulation
}
export async function balanceSnapshot(data: Catalogue, scene: Scene) {
  const d = await readTable<Corridors>(data.manifest, 'corridors')
  const s = simulate(d, scene.relations)
  if (!s) return
  const image = document.createElement('canvas'),
    scale = 2
  paintBalance(
    image,
    s.result,
    false,
    1160,
    360,
    scale,
    'Balance diario en GWh · Totales del período por componente · GeoMap ' + data.manifest.revision,
  )
  return { image, scale }
}
