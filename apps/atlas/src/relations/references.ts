import {
  corridorCredit,
  stockCredit,
  consumptionCredit,
  bulletinCredit,
  pointLabels,
  corridorArchive,
  stockArchive,
} from '../corridors/config'
import { assemblyAvailable, assemblyCredit } from './assembly'
import type { Catalogue, Manifest } from '../lib/model'
import { countryName } from '../lib/model'
import { kindName, names, periodLabel, titles, meterNames } from './config'
import type { Relations } from './config'
import { gasSeries } from './gasContrast'
import { zonePair } from './energy'
import { historical, parties } from './trade'

const nag = 'N. Nag (2026), Global Energy Map 1.1'
const gem = 'Global Energy Monitor'
const gemSite = 'https://globalenergymonitor.org/projects/'
export const citations = {
  eurostat: 'Eurostat, nrg_ti_gas. Datos anuales vía DataHub, 20 de diciembre de 2026. CC BY 4.0.',
  monthly:
    'Eurostat, nrg_ti_gasm. Datos mensuales vía European LNG Market Intelligence, 16 de diciembre de 2026. CC BY 4.0.',
  baci: 'CEPII, BACI V202601. Gaulier y Zignago (2010), CEPII WP 2010-23. Actualización del 30 de enero de 2026. Licencia abierta Etalab 2.0. HS22 vía Supply Chain Nexus.',
  old: `CEPII, BACI V202601. Gaulier y Zignago (2010), CEPII WP 2010-23. Actualización del 30 de enero de 2026. Etalab 2.0. Extracto HS92 vía ${nag}.`,
  entries:
    'Source: ENTSOG TP [26-12-2026] https://transparency.entsog.eu/ · Indicador Physical Flow, dirección de entrada. Consulta del archivo de Bruegel (greenbruegel/gas-imports, 01c4882) en esa fecha. La extracción original no está fechada en cada observación. Agregados mensuales de GeoMap.',
  grid: 'ENTSO-E Transparency Platform, Cross-border Physical Flow, 12.1.G (A11). Medias diarias vía eupowerdata-feed, revisión 010a465. CC BY 4.0. Conversión a energía por GeoMap.',
  lng: `Zhou, C. (2026), LNG-T3, DOI 10.5281/zenodo.19571058. CC BY 4.0. Extracto vía ${nag}.`,
  gas: `${gem}, Global Gas Infrastructure Tracker, gasoductos, noviembre de 2025. CC BY 4.0.`,
  oil: `${gem}, Global Oil Infrastructure Tracker, marzo de 2025. CC BY 4.0.`,
  terminals: `${gem}, Global Gas Infrastructure Tracker, terminales de GNL, septiembre de 2025. CC BY 4.0.`,
  stakes: `${gem}, Global Energy Ownership Tracker, marzo de 2026. CC BY 4.0. Hojas de activos, entidades y participaciones vía GulfView.`,
  lines: `${gem}, GGIT y GOIT. Trazado simplificado a partir de ${nag}. CC BY 4.0.`,
  pypsa:
    'Gotzens, Heinrichs, Hörsch y Hofmann. PyPSA powerplantmatching, powerplants.csv, revisión 4832b83. CC BY 4.0.',
  plant:
    'Global Energy Observatory, Google, KTH Royal Institute of Technology, Enipedia y World Resources Institute. Global Power Plant Database, v1.3.0, junio de 2021. CC BY 4.0.',
}
export const links = {
  corridorArchive,
  stockArchive,
  storage: 'https://agsi.gie.eu/',
  baci: 'https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37',
  etalab: 'https://www.data.gouv.fr/pages/legal/licences/etalab-2-0',
  entries: 'https://transparency.entsog.eu/',
  terms: 'https://transparency.entsog.eu/pdf/TRA0394_20161115_ENTSOG_TP_Privacy_TC_of_Use_Rev_3.pdf',
  bruegel:
    'https://github.com/greenbruegel/gas-imports/tree/01c488248b7b18a16c6450ec14c62ad76ecf07da/raw%20data',
  grid: 'https://transparency.entsoe.eu/transmission-domain/physicalFlow/show',
  feed: 'https://github.com/joaopasbento/eupowerdata-feed/tree/010a46557450a03b85a5256590fc9c96d6f88deb',
  lng: 'https://doi.org/10.5281/zenodo.19571058',
  gas: gemSite + 'global-gas-infrastructure-tracker/',
  oil: gemSite + 'global-oil-infrastructure-tracker/',
  stakes: gemSite + 'global-energy-ownership-tracker/',
  plant: 'https://github.com/wri/global-power-plant-database',
}
const spanishPoints = new Set([
  'ITP-00048',
  'ITP-00082',
  'LNG-00012',
  'LNG-00013',
  'LNG-00016',
  'LNG-00018',
  'LNG-00021',
  'LNG-00022',
  'LNG-00023',
])
export function sources(r: Relations, manifest?: Manifest): string[] {
  if (r.tab === 'corridor')
    return [
      corridorCredit,
      ...(r.point !== 'LNG-00026' ? [consumptionCredit] : []),
      ...(spanishPoints.has(r.point) &&
      (r.flowYear === 2025 || (r.flowYear === 2026 && r.flowMonth > 0 && r.flowMonth < 8))
        ? [bulletinCredit]
        : []),
      ...(r.simulation && r.point !== 'LNG-00026' ? [stockCredit] : []),
      citations.gas,
      citations.terminals,
      citations.lines,
    ]
  if (r.tab === 'energy' && r.energy === 'entries')
    return [citations.entries, citations.gas, citations.terminals, citations.lines]
  if (r.tab === 'energy')
    return r.energy === 'grid' ? [citations.grid] : [citations.lng, citations.terminals]
  if (r.tab === 'ownership') {
    if (r.sector === 'plant') return [citations.plant, citations.pypsa]
    if (r.sector === 'lng') return [citations.terminals, citations.stakes, citations.lng]
    return [citations[r.sector], citations.stakes, citations.lines]
  }
  const source = gasSeries(r)
  return [
    historical(r.product) ? citations.old : citations.baci,
    ...(source ? [source === 'gas' ? citations.eurostat : citations.monthly] : []),
    ...(assemblyAvailable(r, manifest) ? [assemblyCredit] : []),
  ]
}
export function heading(data: Catalogue, r: Relations) {
  if (r.tab === 'corridor')
    return (
      (r.simulation
        ? 'Corte del ' + r.loss + ' % · ' + r.duration + ' días'
        : r.direction === 'entry'
          ? 'Entrada'
          : 'Salida') +
      ' · ' +
      pointLabels[r.point] +
      ' · ' +
      periodLabel(r.flowYear, r.flowMonth) +
      (r.flowYear === 2026 && (!r.flowMonth || r.flowMonth === 10) ? ' (cierre parcial)' : '')
    )
  const name = (key: string) => (key ? countryName(data.countries, key) : 'Mundo')
  if (r.tab === 'energy' && r.energy === 'entries')
    return `Entrada de gas · ${meterNames[r.meter]} · ${periodLabel(r.meterYear, r.meterMonth)}${r.meterYear === 2023 && !r.meterMonth ? ' (parcial)' : ''}`
  if (r.tab === 'energy')
    return r.energy === 'grid'
      ? `Electricidad · ${zonePair(r.border).map(name).join(' ⇄ ')} · ${periodLabel(r.gridYear, r.gridMonth, r.gridDay)}`
      : `GNL · ${name(r.origin)} → ${name(r.destination)} · ${periodLabel(r.voyageYear, r.voyageMonth)}`
  if (r.tab === 'ownership')
    return `${kindName[r.sector]} · ${r.sector === 'plant' ? (data.byId.get(r.asset)?.name ?? r.asset) : r.asset === 'P2055' ? 'Medgaz' : r.asset === 'G100002050000' ? 'Sines' : r.asset}${r.trail.length ? ' · nivel ' + r.trail.length : ''}`
  return `${r.tab === 'exposure' && r.indirect ? 'Red indirecta' : titles[r.tab]} · ${parties(r).map(name).join(' → ')} · ${names[r.product] ?? 'HS22 ' + r.product} · ${r.year}`
}
export function caveat(r: Relations) {
  if (r.tab === 'corridor')
    return r.simulation
      ? 'Simulación histórica con medias constantes y sustitución hipotética. Los flujos y las reservas observados no garantizan capacidad disponible, contratos ni acceso a existencias. El saldo se limita a la muestra.'
      : 'Suma de los días informados. La localización del punto es orientativa. La red vecina, el país de origen, el operador declarante y el propietario de un activo son conceptos distintos.'
  if (r.tab === 'energy' && r.energy === 'entries')
    return 'Gas inyectado a la red en un único punto. Solo se suman los días disponibles, sin estimar períodos ausentes ni atribuir el gas a un vendedor. La propiedad indicada corresponde al inventario posterior de GEM.'
  if (r.tab === 'energy')
    return r.energy === 'grid'
      ? 'Energía aproximada a partir de medias redondeadas de potencia. Se informan zonas de intercambio y días con ambas direcciones completas.'
      : 'El volumen estimado corresponde a GNL líquido. La cobertura de AIS es parcial. Los arcos solo vinculan terminales.'
  if (r.tab === 'ownership')
    return r.sector === 'plant'
      ? 'Las coincidencias del nombre literal de WRI no acreditan titularidad vigente.'
      : 'Las ediciones del inventario y de propiedad tienen distintas fechas. Las cuotas no prueban control efectivo. La capacidad de diseño no mide flujo.'
  return (
    (r.tab === 'exposure'
      ? 'Simulación contable con corte y sustitución hipotéticos, sin modelar efectos económicos ni políticos. '
      : '') +
    'Valor comercial en dólares corrientes, sin equivalencia directa con consumo ni dependencia física. La ausencia de una operación no implica cero.' +
    (r.year === 2024 ? ' 2024 es provisional.' : '')
  )
}
