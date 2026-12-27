import type { Scene } from '../lib/scene'
import { initial } from '../lib/scene'
import { recorder } from './case'
import { pairViews } from './difference'
import type { Relations } from '../relations/config'
import { corridorEdition } from '../corridors/config'

export const batteryTitle = 'Del litio a las baterías'

export function batteryCase(revision = corridorEdition) {
  const record = recorder(revision, batteryTitle, 'litio26-', '2026-12-27T00:00:00.000Z', [1, 5, 8])
  const purchases = (changes: Partial<Relations>): Scene => ({
    ...initial,
    mode: 'relations',
    relations: {
      ...initial.relations,
      side: 'imports',
      market: 'ESP',
      peer: 'CHN',
      year: 2024,
      product: '850760',
      tab: 'trade',
      ...changes,
    },
  })
  const before = purchases({ year: 2023 })
  const after = purchases({})
  const network = (year: number, via: string) => purchases({ tab: 'exposure', indirect: true, year, via })
  const first = network(2023, 'CZE')
  const last = network(2024, 'DEU')
  const views = [
    record(
      1,
      'Extracción de litio en Chile y Australia',
      {
        ...initial,
        mode: 'compare',
        comparison: {
          ...initial.comparison,
          topic: 'minerals',
          mineral: 'lithium',
          producer: 'CHL',
          reference: 'AUS',
          mineralYear: 2024,
          process: 'mine',
        },
      },
      'check',
      ['USGS', 'extracción'],
      'En 2024, el USGS recoge 48.900 toneladas de litio en Chile y 82.700 en Australia. La masa de litio contenido y el valor de los carbonatos se miden en unidades distintas.',
      'fact',
    ),
    record(
      2,
      'Carbonatos de litio de Chile a China',
      purchases({ product: '283691', market: 'CHN', peer: 'CHL' }),
      'check',
      ['HS 283691', 'Chile', 'China'],
      'Una misma operación tiene dos denominadores. ¿Qué cuota de las compras chinas procede de Chile? ¿Qué parte del valor que exporta Chile se destina a China?',
    ),
    record(
      3,
      'Baterías · España compra a China en 2023',
      before,
      'reviewed',
      ['HS 850760', 'España', '2023'],
      'La partida incluye acumuladores de ion de litio para distintos usos. La fuente registra el valor comercial en dólares corrientes. No se pueden rastrear aquí los átomos extraídos en Chile.',
      'fact',
    ),
    record(
      4,
      'Baterías · España compra a China en 2024',
      after,
      'check',
      ['HS 850760', 'España', '2024'],
      'Consulta la categoría territorial sin desagregar S19. Con esa agrupación se puede leer la cuota de China, pero se omite la concentración HHI.',
      'fact',
    ),
    record(
      5,
      'Variación de la cuota directa de China',
      before,
      'check',
      ['cuota directa', '2023–2024'],
      'Compara el valor bilateral y el total de compras españolas. El cambio puede reflejar precios, cantidades o composición. ¿Qué evidencia necesitarías para distinguirlos?',
    ),
    record(
      6,
      'Red de 2023 · el papel de Chequia',
      first,
      'check',
      ['red indirecta', 'Chequia'],
      'Examina dos cuotas de la misma partida. España compra baterías a Chequia y Chequia compra baterías a China. Esas dos relaciones no acreditan una reexportación.',
      'fact',
    ),
    record(
      7,
      'Red de 2024 · el papel de Alemania',
      last,
      'check',
      ['red indirecta', 'Alemania'],
      '¿Qué parte del indicador procede de Alemania? Revisa el peso de sus ventas en España y la cuota de China en las compras alemanas antes de interpretar el producto de ambas cuotas.',
    ),
    record(
      8,
      'Variación de la exposición indirecta',
      first,
      'check',
      ['red indirecta', '2023–2024'],
      'La conexión vía Alemania pesa más en 2024, pero el mayor aumento entre años se observa vía Hong Kong. Revisa la cobertura y distingue el nivel del cambio. Sumar el indicador indirecto a la cuota directa atribuiría un origen físico que esta fuente no identifica.',
      'fact',
    ),
    record(
      9,
      'Interrupción comercial y voto en la ONU',
      purchases({ tab: 'exposure', cut: 50, recovery: 20, abstentions: false }),
      'draft',
      ['hipótesis', 'ONU'],
      '¿Qué valor quedaría sin cubrir al interrumpir la mitad y sustituir el 20 % del corte? El acuerdo de voto usa un conjunto distinto de observaciones y no proporciona una probabilidad de interrupción.',
      'hypothesis',
    ),
    record(
      10,
      'La UE como un único mercado',
      purchases({ market: 'EU27' }),
      'check',
      ['UE-27', 'frontera'],
      'El total europeo excluye el comercio interno. En la consulta española, Alemania y otros miembros sí aparecen como proveedores. No promedies porcentajes nacionales para reconstruir la cuota del bloque.',
      'fact',
    ),
  ]
  views[4].pair = pairViews(views[2], views[3], views[4].title).pair
  views[7].pair = pairViews(views[5], views[6], views[7].title).pair
  return views
}
