import type { Evidence } from '../observatory/evidence'
import type { ExportValue } from '../observatory/download'
import { details, quantity, decimal } from '../observatory/analysis'
import type { Dossier } from './analysis'
import { balance } from './power'
import { experiments, simulate } from './simulation'

export function scenario(caseFile: Dossier) {
  const { q, study, comparisons } = caseFile
  if (q.panel !== 'test' || !study.shock) return null
  const shock = study.shock
  const spec = experiments[shock]
  const entry = comparisons.find((c) => c.metric.id === spec.base)
  if (!entry) return null
  const area = simulate(shock, entry.primary.value, q.change, q.offset)
  const peer = simulate(shock, entry.reference?.value ?? null, q.change, q.offset)
  const assumptions =
    spec.change.label +
    ' ' +
    q.change +
    ' ' +
    spec.change.unit +
    ' · ' +
    spec.offset.label +
    ' ' +
    q.offset +
    ' ' +
    spec.offset.unit
  return { shock, spec, entry, area, peer, assumptions }
}

export function labEvidence(caseFile: Dossier): Evidence {
  const { q, d, period, study, comparisons, warnings } = caseFile
  const names = d.catalog.areas
  const hypo = scenario(caseFile)
  const facts = comparisons.map((c) => {
    const m = c.metric
    const values = [c.primary, c.reference].flatMap((p) =>
      p
        ? [
            names[p.area] +
              ' ' +
              quantity(p.value, m.digits, m.unit, true) +
              (p.flags ? ' (' + details(d.catalog, p.flags) + ')' : ''),
          ]
        : [],
    )
    if (c.distribution)
      values.push(
        'Mediana ' +
          (q.group === 'world' ? 'mundial' : 'UE') +
          ' ' +
          quantity(c.distribution.median, m.digits, m.unit, true) +
          ' · ' +
          c.values.length +
          ' observaciones',
      )
    return m.title + ' · ' + values.join(' · ')
  })
  const caveats = [...warnings, study.guide]
  if (q.panel === 'power') {
    for (const id of [q.area, q.peer].filter(Boolean)) {
      const row = balance(caseFile, id)
      if (row.gap !== null)
        facts.push(
          'Demanda menos generación y saldo importador · ' +
            names[id] +
            ' · ' +
            decimal(row.gap, 3) +
            ' TWh',
        )
    }
    caveats.push(
      'La comprobación del balance admite 0,016 TWh o una millonésima de la demanda, el mayor de ambos límites. Los componentes conservan sus valores publicados.',
    )
  }
  if (hypo) {
    const { spec, area, peer } = hypo
    facts.push('Hipótesis · ' + hypo.assumptions)
    for (const [country, value] of [
      [q.area, area],
      [q.peer, peer],
    ] as const) {
      if (country)
        facts.push(
          'Escenario · ' +
            names[country] +
            ' · ' +
            spec.result +
            ' · ' +
            (value ? decimal(value.residual, 3) + ' ' + spec.unit : 'Sin base válida para el cálculo'),
        )
    }
    caveats.push(spec.formula, spec.limit)
  }
  return {
    title: study.title + ' · ' + names[q.area] + (q.peer ? ' y ' + names[q.peer] : ''),
    subtitle:
      'Laboratorio · ' + (period || 'Sin año disponible') + ' · ' + (hypo ? 'Simulación' : 'Comparación'),
    facts,
    caveats,
    references: comparisons.map(({ metric: m }) => {
      const src = d.catalog.sources[m.source]
      return [src.provider, m.origin, src.title, m.code, src.edition, m.url ?? src.url]
        .filter(Boolean)
        .join(' · ')
    }),
  }
}
export function labRows(caseFile: Dossier, revision: string): ExportValue[][] {
  const { q, d, study, comparisons, period, universe } = caseFile
  const c = d.catalog
  const mock = scenario(caseFile)
  const columns = [
    'edición',
    'estudio',
    'año',
    'grupo',
    'ISO',
    'territorio',
    'indicador',
    'código',
    'dato publicado',
    'unidad',
    'marcas',
    'posición descendente',
    'n con dato',
    'mediana',
    'productor',
    'origen',
    'edición fuente',
    'enlace',
    'hipótesis',
    'supuestos',
    'fórmula',
    'resultado teórico',
    'unidad resultado',
    'limitaciones',
  ]
  const rows: ExportValue[][] = [columns]
  for (const entry of comparisons) {
    const m = entry.metric
    const src = c.sources[m.source]
    const positions = new Map(entry.values.map((item) => [item.area, item]))
    for (const country of new Set([q.area, q.peer, ...universe])) {
      if (!country) continue
      const value =
        country === q.area ? entry.primary : country === q.peer ? entry.reference : positions.get(country)
      const include = mock?.entry === entry && (country === q.area || country === q.peer) ? mock : null
      const outcome = include ? (country === q.area ? include.area : include.peer) : null
      rows.push([
        revision,
        study.title,
        period,
        q.group === 'world' ? 'Mundo' : 'UE-27',
        country,
        c.areas[country],
        m.title,
        m.code,
        value?.value ?? null,
        m.unit,
        details(c, value?.flags ?? ''),
        positions.get(country)?.rank ?? null,
        entry.values.length,
        entry.distribution?.median ?? null,
        src.provider,
        m.origin ?? '',
        src.edition,
        m.url ?? src.url,
        include?.spec.title ?? '',
        include?.assumptions ?? '',
        include?.spec.formula ?? '',
        outcome?.residual ?? null,
        include?.spec.unit ?? '',
        include?.spec.limit ?? '',
      ])
    }
  }
  return rows
}
