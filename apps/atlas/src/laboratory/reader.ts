import type { Manifest } from '../lib/model'
import { readIndex, readSeries } from '../observatory/reader'
import { studyById, powerStudy } from './studies'
import type { LabQuery } from './config'
import { analyze } from './analysis'
import type { Entry } from './analysis'

export function canShowPower(manifest: Manifest) {
  return powerStudy.metrics.every((key) => Boolean(manifest.files['ob-s-' + key]))
}
export async function studyTables(manifest: Manifest, id: string) {
  const d = await readIndex(manifest)
  const study = id === powerStudy.id && canShowPower(manifest) ? powerStudy : studyById(id)
  const entries: Entry[] = await Promise.all(
    study.metrics.flatMap((id) => {
      const metric = d.catalog.indicators.find((m) => m.id === id && m.freq === 'A')
      return metric ? [readSeries(manifest, metric.id).then((data) => ({ metric, data }))] : []
    }),
  )
  return { d, study, entries }
}
export async function research(manifest: Manifest, q: LabQuery) {
  const { d, study, entries } = await studyTables(manifest, q.panel === 'power' ? powerStudy.id : q.study)
  return analyze(d, study, q, entries)
}
