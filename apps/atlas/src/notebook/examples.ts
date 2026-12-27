import type { Relations } from '../relations/config'
import type { Manifest } from '../lib/model'
import { initial } from '../lib/scene'
import type { Comparison, SavedView, Scene } from '../lib/scene'

// Questions only. Figures, evidence and caveats are always computed by
// reportPages for the requested edition. This collection never writes personal data.
export function exampleNotebook(manifest: Manifest): SavedView[] {
  const cases: SavedView[] = []
  function add(id: string, title: string, comparison?: Partial<Comparison>) {
    const scene: Scene = comparison
      ? {
          ...initial,
          mode: 'compare',
          comparison: { ...initial.comparison, ...comparison },
        }
      : initial
    cases.push({
      id: 'ejemplo-' + id + '-' + manifest.revision,
      title,
      scene,
      revision: manifest.revision,
      date: '2026-12-26T12:00:00.000Z',
      note: '',
      caveat: '',
    })
  }
  add('sines', '¿Por qué hay dos fechas de inicio en Sines?')
  add('iberia', '¿Qué potencia registró WRI en España y Portugal?', { topic: 'power' })
  add('gas', '¿Qué cuota del gas importado por España corresponde a Argelia?', {
    topic: 'gas',
    showNetwork: true,
  })
  if (manifest.files.monthly)
    add('gnl', '¿Qué cambia al mirar solo el gas licuado?', { topic: 'monthly' })
  add('rusia', '¿Cómo cambió la cuota de Rusia en la UE-27?', {
    topic: 'suppliers',
    reporter: 'EU27',
    partner: 'RUS',
    external: true,
  })
  if (manifest.sources?.['fixtures/eu-membership.csv'])
    add('brexit', '¿Qué cambia con la salida del Reino Unido?', {
      topic: 'suppliers',
      reporter: 'EUH',
      partner: 'GBR',
      external: true,
      gasStart: 2019,
      gasEnd: 2020,
    })
  add('cobre', '¿Cuánto cobre extraen Chile y Perú?', { topic: 'minerals' })
  add('refino', '¿Cuánto cobre refinan esos países?', { topic: 'minerals', process: 'refinery' })
  if (manifest.files.market) {
    const addRelation = (id: string, title: string, settings: Partial<Relations>) => {
      add(id, title)
      cases.at(-1)!.scene = {
        ...initial,
        mode: 'relations',
        relations: { ...initial.relations, ...settings },
      }
    }
    addRelation('comercio', '¿Pesa lo mismo el gas en ambos sentidos?', { tab: 'trade' })
    addRelation('electricidad', '¿Cuál fue el saldo eléctrico entre España y Portugal?', {
      tab: 'energy',
    })
    addRelation('metaneros', '¿Qué volumen de GNL se estima en las llegadas desde Argelia?', {
      tab: 'energy',
      energy: 'lng',
    })
    addRelation('medgaz', '¿Qué participación indirecta vincula a Criteria Caixa con Medgaz?', {
      tab: 'ownership',
      trail: ['D42143', 'E890'],
    })
    addRelation('escenario', '¿Qué valor quedaría sin cubrir al interrumpir dos proveedores?', {
      tab: 'exposure',
      additional: ['USA'],
    })
    if (manifest.files.entries)
      addRelation('almeria', '¿Cuánto gas entró en la red por Almería durante 2022?', {
        tab: 'energy',
        energy: 'entries',
      })
  }
  return cases
}
