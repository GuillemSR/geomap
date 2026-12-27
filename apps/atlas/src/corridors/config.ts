import { z } from 'zod'

// Stable point identifiers belong in the scene. The application stores no
// third-party day series and no computed outcomes in a shared URL.
export const pointLabels = {
  'ITP-00093': 'Mazara del Vallo',
  'ITP-00074': 'Gela',
  'ITP-00136': 'Passo Gries',
  'LNG-00015': 'Cavarzere',
  'LNG-00004': 'Livorno',
  'LNG-00019': 'Panigaglia',
  'LNG-00069': 'Piombino',
  'LNG-00082': 'Rávena',
  'ITP-00048': 'Almería',
  'ITP-00082': 'Tarifa',
  'LNG-00012': 'Barcelona',
  'LNG-00013': 'Bilbao',
  'LNG-00016': 'El Musel',
  'LNG-00018': 'Huelva',
  'LNG-00021': 'Mugardos',
  'LNG-00022': 'Cartagena',
  'LNG-00023': 'Sagunto',
  'LNG-00026': 'Sines',
  'ITP-00045': 'Dunkerque',
  'ITP-00039': 'Oltingue',
  'LNG-00003': 'Dunkerque GNL',
  'LNG-00024': 'Montoir-de-Bretagne',
  'LNG-00029': 'Fos · Tonkin y Cavaou',
  'LNG-00071': 'Le Havre',
  'ITP-00061': 'Zeebrugge IZT',
  'ITP-00106': 'Zeebrugge ZPT',
  'LNG-00017': 'Zeebrugge GNL',
  'ITP-00160': 'Emden · EPT1',
  'LNG-00027': 'Gate · Róterdam',
  'LNG-00068': 'Eemshaven',
}
export type PointKey = keyof typeof pointLabels
export const exitPoints = ['ITP-00082', 'ITP-00136', 'ITP-00106', 'ITP-00061', 'ITP-00039']
const key = z.enum(Object.keys(pointLabels) as [PointKey, ...PointKey[]])
const rate = z.number().int().min(0).max(100)
export const corridorOptions = {
  point: key.default('ITP-00093'),
  flowYear: z.number().int().min(2021).max(2026).default(2023),
  flowMonth: z.number().int().min(0).max(12).default(0),
  direction: z.enum(['entry', 'exit']).default('entry'),
  simulation: z.boolean().default(false),
  duration: z.number().int().min(1).max(180).default(90),
  loss: rate.default(100),
  reroute: rate.default(35),
  stock: rate.default(5),
  ramp: z.number().int().min(0).max(60).default(7),
  lngAccess: rate.nullable().default(null),
  firmLimit: z.number().int().min(0).max(5000).nullable().default(null),
  demand: z.number().int().min(0).max(1500).default(0),
  restricted: z
    .array(key)
    .max(12)
    .refine((a) => a.length === new Set(a).size)
    .default([]),
}
export const corridorEdition = 'c1f112539296'
export const corridorArchive =
  'https://github.com/LorenzoArbolino/gas_tightness_monitor/tree/6f6fb930ead09065aa1dbb3b66deb5a6ccc5d774'
export const stockArchive =
  'https://github.com/yieldchaser/Supply-Demand-Flows/tree/b1f4cf2c45201808850c03d26edba4d66cb56b0f/data/curated'
export const stockFile = stockArchive.replace('/tree/', '/blob/') + '/gie_agsi.parquet'
export const demandFile = stockArchive.replace('/tree/', '/blob/') + '/eurostat_gas.parquet'
export const bulletinArchive =
  'https://github.com/AnderCortaTH12/Enagas/blob/8a7e91e37876bece5bec6fc8d32313a0a51cb3f1/data/gas.csv'
export const bulletinCredit =
  'Enagás · Boletín Estadístico del Gas, saldos y regasificación TVB. Transcripción automática de AnderCortaTH12/Enagas 8a7e91e, enero de 2025 a julio de 2026. Contrastar con el boletín original.'
export const consumptionCredit =
  'Eurostat · nrg_cb_gasm, IC_OBS, G3000, TJ_GCV (CC BY 4.0). Supply-Demand-Flows b1f4cf2, 22-12-2026. Datos convertidos a GWh.'
export const consumptionUrl = 'https://ec.europa.eu/eurostat/databrowser/view/nrg_cb_gasm/default/table'
export const corridorCredit =
  'Source: ENTSOG TP [26-12-2026] https://transparency.entsog.eu/ · Flujo físico por punto y día de gas. Archivo gas_tightness_monitor 6f6fb93. Cálculos mensuales de GeoMap.'
export const stockCredit =
  'GIE AGSI+ · https://agsi.gie.eu/ · Reservas y extracciones nacionales vía Supply-Demand-Flows b1f4cf2. Cálculos de GeoMap.'
