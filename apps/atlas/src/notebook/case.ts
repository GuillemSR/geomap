import type { SavedView, Scene, Study, Annotation } from '../lib/scene'
import { initial, studySchema, savedSchema } from '../lib/scene'
import { corridorEdition } from '../corridors/config'
import { pairViews } from './difference'
import type { Relations } from '../relations/config'

export const caseTitle = 'Gas en el Mediterráneo'
export const casePrefix = 'med26-'
export function recorder(
  revision: string,
  project: string,
  prefix: string,
  date: string,
  stars: number[],
) {
  return (
    n: number,
    title: string,
    scene: Scene,
    stage: Study['stage'],
    tags: string[],
    text: string,
    kind: Annotation['kind'] = 'question',
  ): SavedView => {
    const study = studySchema.parse({
      project,
      tags,
      stage,
      starred: stars.includes(n),
      comments: [{ id: prefix + 'n' + n, date, kind, text }],
    })
    return savedSchema.parse({ id: prefix + n, title, date, scene, revision, study })
  }
}
export function italianCase(revision = corridorEdition) {
  const record = recorder(revision, caseTitle, casePrefix, '2026-12-26T00:00:00.000Z', [1, 8])
  const relations = (p: Partial<Relations>): Scene => ({
    ...initial,
    mode: 'relations',
    relations: { ...initial.relations, market: 'ITA', peer: 'DZA', ...p },
  })
  const gas: Scene = {
    ...initial,
    mode: 'compare',
    comparison: { ...initial.comparison, topic: 'gas', reporter: 'ITA', partner: 'DZA', external: false },
  }
  const a = record(
    6,
    'Mazara · corte total de 90 días',
    relations({ tab: 'corridor', simulation: true }),
    'draft',
    ['escenario', '90 días'],
    'Se asigna un 5 % de las existencias nacionales de referencia. Habría que comprobar quién puede usarlas.',
    'hypothesis',
  )
  const b = record(
    7,
    'Mazara · ahorro y sustitución',
    relations({ tab: 'corridor', simulation: true, reroute: 60, ramp: 4, demand: 50 }),
    'draft',
    ['escenario', 'ahorro'],
    '¿Qué cobertura se ganaría si el uso del margen subiera al 60 %, la rampa durara cuatro días y la demanda bajara 50 GWh al día?',
  )
  const pair = record(
    8,
    'Efecto de la respuesta al corte',
    a.scene,
    'draft',
    ['sensibilidad', '90 días'],
    'Varían tres supuestos a la vez. Aísla uno de ellos antes de atribuirle todo el cambio en el saldo.',
    'hypothesis',
  )
  pair.pair = pairViews(a, b, pair.title).pair
  return [
    record(
      1,
      '¿Cuánto gas compra Italia a Argelia?',
      gas,
      'check',
      ['Italia', 'Argelia', 'Eurostat'],
      'Contrasta las dos cuotas de 2023. El socio declarado puede responder a criterios diferentes en las tablas anual y mensual.',
      'fact',
    ),
    record(
      2,
      'Dependencia por valor comercial',
      relations({ tab: 'trade' }),
      'reviewed',
      ['BACI', 'USD'],
      'Los precios y la mezcla de gas licuado y gaseoso pueden separar la cuota en dólares de la cuota en metros cúbicos.',
      'hypothesis',
    ),
    record(
      3,
      'El papel de Francia y otros socios',
      relations({ tab: 'exposure', indirect: true, via: 'FRA' }),
      'check',
      ['red comercial'],
      '¿Cuánto de lo adquirido por el intermediario se consume dentro del país? Dos operaciones comerciales no acreditan reexportación.',
    ),
    record(
      4,
      'La entrada física por Mazara del Vallo',
      relations({ tab: 'corridor' }),
      'reviewed',
      ['Sicilia', 'ENTSOG'],
      'El flujo de entrada se mide en energía. La red vecina es Túnez. No se asigna automáticamente ese volumen a Argelia.',
      'fact',
    ),
    record(
      5,
      'Quién figura en el tramo submarino',
      relations({ tab: 'ownership', asset: 'P6649' }),
      'check',
      ['GEM', 'Transmed'],
      'La ficha corresponde a un tramo. Distingue al operador declarante de los titulares e identifica la fecha de cada registro.',
      'fact',
    ),
    a,
    b,
    pair,
  ]
}
