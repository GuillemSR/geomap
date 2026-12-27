import type { Catalogue, GasData, MineralData, Coord } from '../lib/model'
import { MEDGAZ, SINES_PORT, SINES_PLANT, number } from '../lib/model'
import { gasAccount } from '../lib/queries'
import { tradeArc } from '../map/geography'
import type { Mark, Route, ViewTarget } from '../map/geography'
import type { Topic } from '../lib/scene'

export const stories = [
  {
    name: 'Costa atlántica',
    title: 'El carbón de Sines',
    lines: ['El carbón', 'de Sines'],
    intro: 'Una central y un puerto en la costa portuguesa.',
    eyebrow: 'Portugal',
    subject: 'Energía',
    topic: 'power',
    events: ['Dos fechas de inicio', 'Cierre según PyPSA'],
  },
  {
    name: 'Mediterráneo',
    title: 'El gas de Argelia',
    lines: ['El gas', 'de Argelia'],
    intro: '¿Qué parte del gas importado por España proviene de Argelia?',
    eyebrow: 'España',
    subject: 'Comercio',
    topic: 'gas',
    events: ['Gas natural importado', 'Cuota del año siguiente'],
  },
  {
    name: 'Cordillera andina',
    title: 'El cobre de los Andes',
    lines: ['El cobre', 'de los Andes'],
    intro: 'Dos grandes productores, dos etapas de una misma cadena.',
    eyebrow: 'Sudamérica',
    subject: 'Minería',
    topic: 'minerals',
    events: ['Cobre de mina', 'Cobre refinado'],
  },
] satisfies {
  name: string
  title: string
  lines: string[]
  intro: string
  eyebrow: string
  subject: string
  topic: Topic
  events: string[]
}[]
export type StoryMap = {
  target: ViewTarget
  features: Mark[]
  routes: Route[]
  countries: string[]
  active?: string
  note: string
}

export function storyContent(
  catalogue: Catalogue,
  gas: GasData | undefined,
  minerals: MineralData | undefined,
  index: number,
  event: number,
) {
  const story = stories[index]
  const year = 2023 + event
  const chart: StoryMap = {
    target: 'harbour',
    features: [],
    routes: [],
    countries: [],
    note: 'Costa y relieve generalizados',
  }
  const at = (key: string): Coord => [catalogue.countries[key].lon, catalogue.countries[key].lat]
  let dates = ['', ''],
    detail = ''
  if (index === 0) {
    const plant = catalogue.byId.get(SINES_PLANT)!
    const port = catalogue.byId.get(SINES_PORT)!
    const link = catalogue.links[SINES_PLANT]
    if (plant.kind !== 'plant') throw new Error('No se encuentra la central')
    chart.features = [
      { id: port.id, coord: port.coord, label: 'Puerto de Sines', shape: 'port' },
      { id: plant.id, coord: plant.coord, label: 'Central térmica', shape: 'plant' },
    ]
    dates = [`${link.start} / ${plant.year}`, String(link.end)]
    detail = event
      ? `WRI registra ${number(plant.mw)} MW de potencia histórica.`
      : `PyPSA indica ${link.start}. WRI sitúa el inicio en ${plant.year} y puede ponderar el año por potencia de las unidades.`
  } else if (index === 1) {
    const origin = at('DZA'),
      end = at('ESP')
    chart.target = { bounds: [-11, 23, 6, 47], padding: 47 }
    chart.countries = ['DZA', 'ESP']
    chart.features = [
      { id: 'DZA', coord: origin, label: 'Argelia', shape: 'node', size: 9, color: '#b33918' },
      { id: 'ESP', coord: end, label: 'España', shape: 'node', size: 9, color: '#102e20' },
    ]
    chart.routes = [
      {
        id: 'gas',
        label: 'Importaciones españolas',
        type: 'trade',
        color: '#b33b15',
        path: tradeArc(origin, end),
      },
    ]
    const network = catalogue.byId.get(MEDGAZ)
    if (network?.kind === 'line')
      chart.routes.push({
        id: network.id,
        label: 'Medgaz · Esquema',
        path: network.path,
        type: 'sketch',
        color: '#224532',
      })
    chart.note = 'Arco comercial y trazado esquemático de Medgaz'
    dates = ['2023', '2024']
    if (gas) {
      const selected = gasAccount(gas, 'ESP', year, true).partners.find((p) => p.key === 'DZA')!
      detail = `En ${year}, Argelia representó el ${number(selected.ratio!, 2)} % del volumen según Eurostat. El dato incluye gas licuado y por tubería.`
    }
  } else {
    chart.target = { bounds: [-91, -56, -58, 2], padding: 36 }
    chart.countries = ['CHL', 'PER']
    chart.note = 'Volúmenes nacionales de cobre · Estimación de 2025'
    dates = ['Mina', 'Refino']
    if (minerals) {
      const volume = (k: string) => minerals.copper[k][event ? 3 : 1]!
      chart.features = ['CHL', 'PER'].map((k) => ({
        id: k,
        coord: at(k),
        label: `${k === 'CHL' ? 'Chile' : 'Perú'} · ${number(volume(k))} mil t`,
        shape: 'mine',
        size: Math.sqrt(volume(k)) * 0.36,
        color: '#b33918',
      }))
      detail = `En 2025, Chile ${event ? 'refinó' : 'extrajo'} unas ${number(volume('CHL') * 1000)} toneladas de cobre y Perú, ${number(volume('PER') * 1000)}. Estimación del USGS.`
    }
  }
  return { story, chart, dates, detail }
}
