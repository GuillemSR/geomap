import { buyingNote } from './purchasing'
import type { EditionView } from './reader'
import type { Indicator } from './model'
import { originalCode, freqLabels, labels, levelLabels } from './model'
import {
  chart,
  decimal,
  demographic,
  details,
  formatDelta,
  level,
  matchingAreas,
  nameOf,
  observations,
  peerAreas,
  quantity,
  ranked,
  reason,
  resolve,
  stamp,
} from './analysis'
import { catalogRows } from './routes'
import { monitorEvidence } from './tracking'

export type Evidence = {
  title: string
  subtitle: string
  facts: string[]
  caveats: string[]
  references: string[]
}
function universe(view: EditionView) {
  const { q, d } = view
  const kind = level(q.area)
  if (kind === 'world') return q.eu ? 'UE-27' : 'Mundo'
  if (kind === 'town') {
    const town = d.towns[q.area]
    if (q.district === 'county' && town?.[2]) return 'Municipios de ' + nameOf(d, town[2])
    if (q.district === 'province') return 'Municipios de ' + nameOf(d, town[1])
    if (q.district === 'region') return 'Municipios de ' + nameOf(d, d.catalog.zones[town[1]][1])
  }
  if (kind === 'province' && q.district === 'region')
    return 'Provincias de ' + nameOf(d, d.catalog.zones[q.area][1])
  return kind === 'aggregate'
    ? levelLabels.aggregate
    : labels[kind] + ' de ' + (kind === 'county' ? 'Cataluña' : 'España')
}

function source(view: EditionView, m: Indicator) {
  const credit = view.d.catalog.sources[m.source]
  const { q } = view
  const group =
    q.section === 'monitor'
      ? [q.area, view.board?.peer ?? '']
      : q.section === 'territory' || (q.section === 'cross' && q.sample === 'places')
        ? matchingAreas(view.d, q)
        : q.section === 'cross'
          ? [q.area]
          : [q.area, ...q.peers]
  const codes = m.codes
    ? group
        .filter((a) => m.codes?.[a])
        .map((a) => nameOf(view.d, a) + ' ' + originalCode(m, a))
        .join(', ')
    : m.code
  return [credit.provider, credit.title, codes || m.code, credit.edition, m.url ?? credit.url].join(' · ')
}
function extent(first: string, last: string) {
  return first === last ? stamp(first) : stamp(first) + ' – ' + stamp(last)
}
function ageNote(view: EditionView): Evidence {
  const { q, d, ages } = view
  const name = nameOf(d, q.area)
  const data = ages?.[q.area]
  const year =
    q.ageYear === 'last'
      ? Object.keys(data ?? {})
          .sort()
          .at(-1)
      : q.ageYear
  const population = year && data?.[year]
  const meta = d.catalog.pyramids[q.ageSource]
  const credit = d.catalog.sources[meta.source]
  const result: Evidence = {
    title: name + ' · Estructura por edad y sexo',
    subtitle: year ?? 'Sin distribución para este territorio',
    facts: [],
    caveats: [meta.note],
    references: [[credit.provider, credit.title, meta.code, credit.edition, credit.url].join(' · ')],
  }
  if (!population) {
    result.facts.push('La fuente no ofrece esta distribución de edad para la selección.')
    return result
  }
  const age = demographic(population)
  const share = (n: number) => decimal((n * 100) / age.total, 2) + ' %'
  result.facts.push(
    decimal(age.total, 0) +
      ' personas en total · ' +
      decimal(age.male, 0) +
      ' hombres · ' +
      decimal(age.female, 0) +
      ' mujeres',
    'Menores de 15 años · ' + share(age.young),
    'De 15 a 64 años · ' + share(age.working),
    '65 años o más · ' + share(age.seniors),
    '80 años o más · ' + share(age.old),
  )
  if (age.working > 0)
    result.facts.push(
      decimal((100 * (age.young + age.seniors)) / age.working, 1) +
        ' menores de 15 y mayores de 64 años por cada 100 personas de 15 a 64 años.',
    )
  return result
}
function pairNote(view: EditionView): Evidence {
  const { d, m, q, joint } = view
  const location = q.sample === 'time' ? nameOf(d, q.area) : universe(view)
  if (!joint)
    return {
      title: location + ' · ' + m.title,
      subtitle: 'Cruce de indicadores',
      facts: ['Sin segunda serie de la misma frecuencia para la selección.'],
      caveats: [],
      references: [source(view, m)],
    }
  const { group: g, metric: y } = joint
  const row = g.points.find((p) => p.area === q.area && p.period === g.period)
  const count = decimal(g.points.length, 0) + ' de ' + decimal(g.total, 0)
  const sample = q.sample === 'time' ? ' periodos' : ' territorios'
  const facts = [
    'X · ' + m.title + ' (' + m.unit + ')',
    'Y · ' + y.title + ' (' + y.unit + ')',
    'Cobertura · ' + count + sample + ' con ambos indicadores',
  ]
  if (row)
    facts.push(
      [
        nameOf(d, q.area),
        stamp(row.period),
        quantity(row.x, m.digits, m.unit),
        quantity(row.y, y.digits, y.unit),
        details(d.catalog, row.xf + row.yf),
      ]
        .filter(Boolean)
        .join(' · '),
    )
  if (g.points.length) {
    facts.push(
      'Medianas · ' + quantity(g.midX, m.digits, m.unit) + ' y ' + quantity(g.midY, y.digits, y.unit),
    )
    facts.push(
      g.rho === null
        ? 'Correlación no calculable con esta muestra.'
        : 'Correlación de Pearson · ' + decimal(g.rho, 3),
    )
  }
  return {
    title: location + ' · ' + m.title + ' y ' + y.title,
    subtitle:
      freqLabels[m.freq] + ' · ' + (g.first ? extent(g.first, g.last) : 'Sin periodos coincidentes'),
    facts,
    caveats: [
      'Solo se incluyen pares del mismo territorio y periodo. La correlación no implica causalidad.',
    ],
    references: [source(view, m), source(view, y)],
  }
}
function territoryNote(view: EditionView): Evidence {
  const { m, q, d, timeline: t } = view
  const ref = resolve(t, q)
  const period = ref || t.periods.at(-1)!
  const rows = observations(t, m, matchingAreas(d, q), period)
  const field = q.surface === 'change' ? 'delta' : 'value'
  const r = ranked(d, rows, field, 'high')
  const format = (v: number | null) =>
    field === 'delta' ? formatDelta(v, m) : quantity(v, m.digits, m.unit)
  const current = rows.find((p) => p.area === q.area)
  const pos = r.positions.get(q.area)
  const facts = [
    nameOf(d, q.area) +
      ' · ' +
      format(current?.[field] ?? null) +
      (pos ? ' · posición ' + decimal(pos, 0) + ' de ' + decimal(r.count, 0) : ''),
    'Cobertura · ' + decimal(r.count, 0) + ' de ' + decimal(r.total, 0) + ' territorios',
  ]
  if (r.count)
    facts.push(
      'Mediana · ' +
        format(r.median) +
        ' · mínimo ' +
        format(r.minimum) +
        ' · máximo ' +
        format(r.maximum),
    )
  const caveats = [
    'Orden descendente con empates. La mediana asigna el mismo peso a cada territorio con dato.',
  ]
  if (!ref)
    caveats.push(
      'Falta el periodo solicitado. La distribución corresponde al último periodo de la serie.',
    )
  if (current?.flags) caveats.push(nameOf(d, q.area) + ' · ' + details(d.catalog, current.flags))
  return {
    title: universe(view) + ' · ' + m.title,
    subtitle: [
      stamp(period),
      field === 'delta' ? 'Variación interanual' : 'Valor',
      freqLabels[m.freq],
    ].join(' · '),
    facts,
    caveats,
    references: [source(view, m)],
  }
}
export function evidence(view: EditionView): Evidence {
  const { d, q, m, timeline: t } = view
  if (q.section === 'purchasing') return buyingNote(view, (m) => source(view, m))
  if (q.section === 'monitor') return monitorEvidence(view, (m) => source(view, m))
  if (q.section === 'age') return ageNote(view)
  if (q.section === 'cross') return pairNote(view)
  if (q.section === 'territory') return territoryNote(view)
  const name = nameOf(d, q.area)
  if (q.section === 'catalog') {
    const rows = catalogRows(d, q)
    const here = rows.filter((n) => !!d.now[q.area]?.[n.id])
    return {
      title: 'Catálogo · ' + name,
      subtitle: q.topic === 'all' ? 'Todos los temas' : d.catalog.topics[q.topic],
      facts: [
        decimal(rows.length, 0) +
          ' series para el filtro elegido. ' +
          decimal(here.length, 0) +
          ' con observaciones en ' +
          name +
          '.',
        ...(q.filter ? ['Búsqueda «' + q.filter + '»'] : []),
        ...(q.frequency !== 'all' ? ['Frecuencia · ' + freqLabels[q.frequency]] : []),
        ...(q.review !== 'all'
          ? [
              q.review === 'lag'
                ? 'Final anterior al cierre de su nivel territorial'
                : q.review === 'flag'
                  ? 'Último valor con nota estadística'
                  : 'Cierre disponible en el territorio',
            ]
          : []),
      ],
      caveats: ['Las series tienen calendarios y fuentes diferentes.'],
      references: [],
    }
  }
  const ref = resolve(t, q)
  const rows = observations(t, m, peerAreas(t, q), ref)
  const facts = rows.map((row) => {
    const change = row.delta === null ? reason(row, m) : formatDelta(row.delta, m) + ' interanual'
    return [
      nameOf(d, row.area),
      quantity(row.value, m.digits, m.unit),
      change,
      details(d.catalog, row.flags),
    ]
      .filter(Boolean)
      .join(' · ')
  })
  const caveats = [m.note]
  if (!ref) {
    caveats.unshift(
      q.at === 'common'
        ? 'Los territorios elegidos carecen de un periodo común.'
        : 'El periodo está fuera de la serie.',
    )
  } else if (q.transform === 'index') {
    const plot = chart(t, m, q)
    if (plot.base)
      facts.push(
        'Base 100 en ' +
          stamp(plot.base) +
          ' · ' +
          plot.lines
            .map((s) => nameOf(d, s.area) + ' ' + decimal(s.values.at(-1) ?? null, 1))
            .join(' · '),
      )
    else caveats.push('Falta una base común positiva para calcular el índice.')
  }
  if (view.fallback) caveats.push(view.fallback)
  return {
    title: name + ' · ' + m.title,
    subtitle: freqLabels[m.freq] + ' · ' + (ref ? stamp(ref) : 'Sin periodo válido'),
    facts,
    caveats,
    references: [source(view, m)],
  }
}
export function citation(view: EditionView, revision: string) {
  const note = evidence(view)
  return [
    note.title,
    note.subtitle,
    '',
    ...note.facts,
    '',
    ...note.caveats,
    '',
    ...note.references,
    'GeoMap ' +
      view.d.catalog.version +
      ' · Observatorio nacional · ' +
      view.q.area +
      ' · edición ' +
      revision,
  ].join('\n')
}
