import { credits, urls } from '../lib/evidence'
import { citations, links } from '../relations/references'
import { assemblyCredit, assemblyUrl } from '../relations/assembly'
import {
  corridorCredit,
  stockCredit,
  consumptionCredit,
  consumptionUrl,
  bulletinCredit,
  bulletinArchive,
  stockFile,
  demandFile,
} from '../corridors/config'

// Only reviewed publication references. Neither notebook text nor a URL found
// in a pasted citation can become an outbound link here.
type Reference = [label: string, href: string]
const references = new Map<string, Reference[]>()
const add = (list: string[], ...sites: Reference[]) => {
  for (const entry of list) references.set(entry, sites)
}
add([credits.gas, citations.eurostat], ['Eurostat anual', urls.gas], ['Archivo DataHub', urls.archive])
add(
  [credits.monthly, citations.monthly],
  ['Eurostat mensual', urls.monthly],
  ['Archivo mensual', urls.monthlyArchive],
)
add([credits.ne], ['Natural Earth', urls.ne])
add([credits.wri, citations.plant], ['WRI', urls.wri])
add([credits.pypsa, citations.pypsa], ['PyPSA', urls.pypsa])
add([credits.minerals], ['USGS', urls.minerals])
add([credits.map], ['Natural Earth', urls.map], ['OSM', urls.osm], ['DGT', urls.dgt], ['DEM', urls.dem])
add([citations.baci, citations.old], ['CEPII', links.baci])
add([citations.entries], ['ENTSOG', links.entries], ['Bruegel', links.bruegel])
add([citations.grid], ['ENTSO-E', links.grid], ['Archivo de electricidad', links.feed])
add([citations.lng], ['LNG-T3', links.lng])
add([citations.gas, citations.terminals], ['GEM · Gas', links.gas])
add([citations.oil], ['GEM · Petróleo', links.oil])
add([citations.stakes], ['GEM · Propiedad', links.stakes])
add([assemblyCredit], ['Biblioteca de la ONU', assemblyUrl])
add([corridorCredit], ['ENTSOG', links.entries], ['Archivo de flujos', links.corridorArchive])
add([stockCredit], ['GIE', links.storage], ['Archivo de existencias', stockFile])
add([consumptionCredit], ['Eurostat · Consumo', consumptionUrl], ['Archivo de consumo', demandFile])
add([bulletinCredit], ['Transcripción del boletín', bulletinArchive])
export function sourceReferences(text: string) {
  return references.get(text) ?? []
}
export function citeSource(text: string) {
  const sources = sourceReferences(text)
  return [
    text,
    ...sources.filter(([, url]) => !text.includes(url)).map(([label, url]) => label + ' · ' + url),
  ].join('\n')
}
export function appendReferences(host: HTMLElement, text: string) {
  for (const [label, href] of sourceReferences(text)) {
    const a = host.ownerDocument.createElement('a')
    a.className = 'reference'
    a.href = href
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.textContent = label + ' ↗'
    host.append(' ', a)
  }
}
