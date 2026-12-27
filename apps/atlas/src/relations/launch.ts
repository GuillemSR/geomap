import { readTable } from '../lib/data'
import { notify, relate, state } from '../lib/store'
import { availableTrade, tradeAccount } from './trade'
import type { TradeTable } from './trade'
import { startRelations } from './config'
import type { Relations, Tab, Sector } from './config'

export function ownershipTables(sector: Sector) {
  const keys = ['capital']
  if (sector === 'gas' || sector === 'oil') keys.push('paths')
  if (sector === 'gas' || sector === 'lng') keys.push('entries', 'corridors')
  if (sector === 'lng') keys.push('voyages')
  return keys
}

// Start the requested reads at activation, while React updates the page.
// useTable consumes the same verified promises and handles errors/retry.
export function switchRelationTab(tab: Tab) {
  const { scene, data } = state()
  const r = scene.relations
  const isTrade = (t: Tab) => t === 'trade' || t === 'exposure'
  const sameChart = isTrade(tab) && isTrade(r.tab)
  const required: string[] = []
  if (isTrade(tab)) {
    required.push('market', 'trade-' + r.product)
    if (tab === 'exposure' && r.year >= 2022) required.push('assembly')
  } else if (tab === 'corridor') {
    required.push('corridors')
    if (!r.simulation) required.push('paths')
  } else if (tab === 'energy') {
    required.push(r.energy === 'lng' ? 'voyages' : r.energy)
  } else if (tab === 'ownership') {
    required.push(...ownershipTables(r.sector))
  }
  for (const key of required) {
    if (data.manifest.files[key]) void readTable(data.manifest, key).catch(() => undefined)
  }
  relate({ tab, camera: sameChart ? r.camera : null })
}

// Open a meaningful pair from the catalogue. Explicitly requested countries
// always survive, including a country without any recorded transaction.
export async function leadMarket(product: string, focus?: string, side: Relations['side'] = 'imports') {
  const { scene, data } = state()
  try {
    const table = await readTable<TradeTable>(data.manifest, 'trade-' + product)
    if (scene !== state().scene) return
    const { lead } = availableTrade(table[2023] ?? [], side, focus ?? '')
    if (!lead) {
      notify('No hay operaciones para ese producto en 2023.')
      return
    }
    const market = focus ?? lead.market
    const fallback = market === 'USA' ? 'CHN' : 'USA'
    const next = { ...startRelations, product, market, peer: fallback, side }
    const account = tradeAccount(table, next)
    relate({ ...next, peer: account.rows[0]?.country ?? fallback })
    if (!focus) notify('Se muestra el par de mayor valor publicado en 2023.')
  } catch {
    if (scene === state().scene) notify('No se pudo consultar la serie comercial.')
  }
}
