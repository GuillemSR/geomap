import type { PointKey } from './config'
import { pointLabels } from './config'
import { relate } from '../lib/store'
import { startRelations } from '../relations/config'
export const atPoint = (key: string): key is PointKey => Object.hasOwn(pointLabels, key)
export function observationFor(market: string, peer: string) {
  if (peer === 'DZA') return market === 'ITA' ? 'ITP-00093' : market === 'ESP' ? 'ITP-00048' : undefined
  if (market === 'ITA' && peer === 'LBY') return 'ITP-00074'
  if (market === 'ESP' && peer === 'MAR') return 'ITP-00082'
  if (market === 'FRA' && peer === 'NOR') return 'ITP-00045'
  if (market === 'BEL' && peer === 'NOR') return 'ITP-00106'
  if (market === 'NLD' && peer === 'NOR') return 'ITP-00160'
}
export function jumpPoint(point: PointKey, flowYear = 2023, flowMonth = 0, simulation = false) {
  const { loss, stock, reroute, duration, demand, ramp, firmLimit } = startRelations
  relate({
    tab: 'corridor',
    point,
    flowYear,
    flowMonth,
    direction: 'entry',
    restricted: [],
    lngAccess: null,
    simulation,
    ...(simulation ? { loss, stock, reroute, duration, demand, ramp, firmLimit } : {}),
  })
}
