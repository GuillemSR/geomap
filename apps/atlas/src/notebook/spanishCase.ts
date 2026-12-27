import type { Scene } from '../lib/scene'
import { initial } from '../lib/scene'
import { recorder } from './case'
import { pairViews } from './difference'
import type { Relations } from '../relations/config'
import { corridorEdition } from '../corridors/config'

export const spanishTitle = 'Almería y el gas de España'
export function spanishCase(revision = corridorEdition) {
  const record = recorder(revision, spanishTitle, 'almeria26-', '2026-12-27T00:00:00.000Z', [1, 7])
  const scene = (changes: Partial<Relations>, gas = false): Scene => ({
    ...initial,
    mode: gas ? 'compare' : 'relations',
    comparison: {
      ...initial.comparison,
      monthlyMeasure: 'all',
      ...(gas ? { topic: 'gas' as const, external: false } : {}),
    },
    relations: { ...initial.relations, point: 'ITP-00048', flowYear: 2025, ...changes },
  })
  const views = [
    record(
      1,
      '¿Cuánto gas entró por Almería?',
      scene({ tab: 'corridor' }),
      'check',
      ['España', 'ENTSOG'],
      'En 2025, ENTSOG mide 108.662,597 GWh de entrada. El boletín de Enagás transcrito recoge 107.179 GWh de saldo. Hay que contrastar por separado las dos definiciones y las revisiones.',
      'fact',
    ),
    record(
      2,
      'Quién participa en Medgaz',
      scene({ tab: 'ownership', trail: ['D42143', 'E890'] }),
      'check',
      ['Medgaz', 'GEM'],
      'En la cadena que pasa por Naturgy, 49 % por 26 % da 12,74 %. La cifra corresponde a esta ruta de participación. No identifica al comprador del gas ni acredita control.',
      'fact',
    ),
    record(
      3,
      'España y Argelia en los datos de Eurostat',
      scene({}, true),
      'check',
      ['volumen', '2023'],
      '¿Cómo se asigna el país de origen en cada tabla? La referencia comercial es 2023. No atribuyas sus porcentajes al flujo físico de 2025.',
      'question',
    ),
    record(
      4,
      'Comercio y votaciones en 2023',
      scene({ tab: 'exposure', abstentions: false }),
      'check',
      ['BACI', 'ONU'],
      'La cuota comercial usa dólares. En la ONU hay 40 coincidencias en las 64 votaciones con sí o no por ambas partes. Prueba a incluir las abstenciones y revisa la base antes de comparar.',
      'fact',
    ),
    record(
      5,
      'Almería A · 90 días sin entrada',
      scene({ simulation: true, tab: 'corridor' }),
      'draft',
      ['90 días', 'margen'],
      'Se moviliza el 35 % del margen histórico de las demás entradas, con siete días de rampa, sin ahorro y con el 5 % de las existencias de referencia. Se omite el tope de regasificación.',
      'hypothesis',
    ),
    record(
      6,
      'Almería B · sin más regasificación',
      scene({ simulation: true, lngAccess: 0, tab: 'corridor' }),
      'draft',
      ['90 días', 'GNL'],
      'Mantén los flujos de referencia de las terminales y restringe su aumento conjunto a cero. La capacidad del Tanque Virtual de Balance se ha transcrito automáticamente. Comprueba el boletín original antes de usarla.',
      'hypothesis',
    ),
    record(
      7,
      'Qué cambia al limitar la regasificación',
      scene({ simulation: true, tab: 'corridor' }),
      'draft',
      ['A y B', 'GNL'],
      'El saldo simulado sube unos 2.367 GWh en los 90 días. ¿Cómo cambia la diferencia si una parte de la capacidad disponible sí resulta accesible?',
      'question',
    ),
    record(
      8,
      'Septiembre de 2026 · cuatro ceros',
      scene({ flowYear: 2026, flowMonth: 9, tab: 'corridor' }),
      'reviewed',
      ['calendario', 'cero'],
      'Del 18 al 21 de septiembre constan cuatro registros a cero. Abre el calendario para comprobar las fechas. La medición por sí sola no explica la causa del flujo nulo.',
      'fact',
    ),
    record(
      9,
      'Octubre de 2026 · cinco días sin medida',
      scene({ flowYear: 2026, flowMonth: 10, tab: 'corridor' }),
      'reviewed',
      ['calendario', 'cobertura'],
      'El archivo carece de los días 24, 25, 29, 30 y 31. Los huecos impiden simular este mes. Conserva el período parcial al citar lo observado.',
      'fact',
    ),
  ]
  views[6].pair = pairViews(views[4], views[5], views[6].title).pair
  return views
}
