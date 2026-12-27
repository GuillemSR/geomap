import { change, go, notify, relate, searchCountry, setUI, state } from './store'
import { startWatch } from '../observatory/config'
import { startRelations } from '../relations/config'
import { leadMarket } from '../relations/launch'
import { readTable } from './data'
import type { Manifest } from './model'
import type { Catalog } from '../observatory/model'
import type { Evidence } from '../observatory/evidence'
import type { Scene } from './scene'

export function toAtlas(area: string) {
  if (!state().data.countries[area]) {
    notify('Este territorio carece de ficha en la edición cartográfica.')
    return
  }
  searchCountry(area)
}
function cleanScreen() {
  setUI({ dialog: null, panel: null, resultIds: undefined })
}
export function toLab(area: string) {
  const lab = state().scene.lab
  cleanScreen()
  change({
    mode: 'laboratory',
    lab: {
      ...lab,
      area,
      peer: area === lab.peer ? '' : lab.peer,
      period: 'best',
      focus: '',
      panel: 'research',
    },
  })
}

export function observe(area: string, id?: string, period?: string, peer?: string) {
  cleanScreen()
  change({
    mode: 'observatory',
    watch: {
      ...startWatch,
      area,
      id: id ?? (area === 'ESP' ? 'es-growth' : 'growth-imf'),
      section: id ? 'series' : 'overview',
      at: period || 'last',
      peers: peer ? [peer] : [],
    },
  })
}
export async function inspectCountry(area: string, desk: 'observatory' | 'laboratory') {
  const { scene, data } = state()
  try {
    const c = await readTable<Catalog>(data.manifest, 'ob-catalog')
    if (state().scene !== scene) return
    if (!Object.hasOwn(c.areas, area)) {
      notify('Faltan series nacionales de este territorio en la edición seleccionada.')
      return
    }
    if (desk === 'observatory') observe(area)
    else toLab(area)
  } catch {
    notify('No se pudo leer el catálogo nacional. Vuelve a intentarlo.')
  }
}
export async function toTrade(area: string, peer: string, period: string) {
  const { scene, data } = state()
  try {
    const { areas } = await readTable<{ areas: string[] }>(data.manifest, 'market')
    if (scene !== state().scene) return
    if (!areas.includes(area)) {
      notify('BACI no distingue este territorio en la matriz comercial.')
      return
    }
    if (!peer || !areas.includes(peer) || peer === area) {
      await leadMarket('ALL', area)
      return
    }
    const year = ['2022', '2023', '2024'].includes(period) ? Number(period) : 2024
    relate({ ...startRelations, tab: 'trade', market: area, peer, product: 'ALL', year })
    if (String(year) !== period)
      notify('BACI cubre 2022–2024 en este desglose. Se muestra 2024 para la misma pareja.')
  } catch {
    notify('No se pudo consultar la lista de mercados.')
  }
}
export function openLatest() {
  const { data } = state()
  if (data.manifest.files['ob-catalog']) go('observatory')
  else {
    const target = new URL(location.href)
    target.search = ''
    target.hash = ''
    const key = 'vista=' + encodeURIComponent(JSON.stringify({ mode: 'observatory' }))
    if (target.protocol === 'file:') target.hash = key
    else target.search = key
    location.assign(target.toString())
  }
}
export async function statisticalEvidence(manifest: Manifest, scene: Scene): Promise<Evidence> {
  if (scene.mode === 'laboratory') {
    const [{ labEvidence }, { research }] = await Promise.all([
      import('../laboratory/evidence'),
      import('../laboratory/reader'),
    ])
    return labEvidence(await research(manifest, scene.lab))
  }
  const [{ evidence }, { loadView }] = await Promise.all([
    import('../observatory/evidence'),
    import('../observatory/reader'),
  ])
  return evidence(await loadView(manifest, scene.watch))
}
