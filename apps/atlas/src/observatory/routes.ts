import type { Watch } from './config'
import { identity, startIncome } from './config'
import type { Catalog, DeskData, Indicator, Scope, Subject } from './model'
import { clean, level, topicItems } from './analysis'

const international = [
  'growth-imf',
  'inflation-imf',
  'unemployment',
  'debt',
  'population',
  'person-imf',
  'real-person',
  'gdp',
  'tax-ratio',
  'trade',
  'renewable',
  'stress',
  'life',
  'credit',
  'greenhouse-pc',
  'bis-real',
  'access',
]
const national = [
  'es-growth',
  'es-cpi',
  'es-unemployment',
  'epa-unemployment',
  'es-debt',
  'es-pop',
  'es-earnings',
  'es-hpi',
  'es-affiliated',
  'es-saving',
  'es-rate',
  'es-tax',
  'es-npl',
  'es-gen-wind',
  'es-gen-solar',
  'es-water',
  'es-current',
  'es-pensions',
  'eu-heat',
]
const local = [
  'epa-unemployment',
  'es-cpi',
  'es-gdp-index',
  'es-seniors',
  'es-pop',
  'es-pension-avg',
  'es-hpi',
  'epa-employment',
  'es-unemployment',
  'town-pop',
  'county-pop',
  'sepe',
  'county-sepe',
  'town-rent',
  'town-income',
  'town-firms',
  'county-firms',
  'cat-income',
  'cat-ist',
  'cat-density',
  'cat-gdp',
]
const equivalents = [
  ['es-growth', 'growth-imf', 'growth'],
  ['es-gdp', 'gdp-imf', 'gdp', 'reg-gdp'],
  ['es-gdp-index', 'cat-gdp', 'person-imf', 'gdp-person'],
  ['es-cpi', 'es-cpi-reg', 'inflation-imf', 'inflation', 'eu-cpi'],
  ['es-unemployment', 'epa-unemployment', 'unemployment', 'unemployment-imf'],
  ['es-debt', 'es-debt-eur', 'debt'],
  ['es-balance', 'es-balance-eur', 'gov-balance'],
  ['es-spending', 'es-spending-eur', 'gov-expense'],
  ['es-revenue', 'es-revenue-eur', 'gov-income'],
  ['es-pop', 'population', 'town-pop', 'county-pop'],
  ['es-seniors', 'seniors'],
  ['es-exports', 'exports'],
  ['es-imports', 'imports'],
  ['es-fbcf', 'investment', 'invest-imf'],
  ['es-young', 'young'],
  ['es-hpi', 'eu-hpi', 'bis-nominal'],
  ['eu-median-pps', 'town-income', 'cat-income'],
  ['sepe', 'county-sepe'],
  ['es-bank-credit', 'credit'],
  ['es-cpi-energy', 'eu-fuel'],
  ['town-firms', 'county-firms'],
  ['es-npl', 'arrears'],
  ['es-current', 'current-imf', 'current'],
]
export function ordered(d: DeskData, a: string, subject?: Subject) {
  const available = topicItems(d, a, subject)
  const priority =
    a === 'ESP' ? [...national, ...international] : level(a) === 'world' ? international : local
  const rank = (m: Indicator) => {
    const pos = priority.indexOf(m.id)
    if (pos >= 0) return pos
    if (a === 'ESP' && (m.id.startsWith('es-') || m.id.startsWith('epa-'))) return priority.length
    return priority.length + 1
  }
  return available.sort((a, b) => rank(a) - rank(b))
}
export function leading(d: DeskData, area: string, limit: number, subject?: Subject) {
  const featured: Indicator[] = []
  const other: Indicator[] = []
  for (const m of ordered(d, area, subject)) {
    if (!subject && featured.some((n) => n.topic === m.topic)) other.push(m)
    else featured.push(m)
  }
  return [...featured, ...other].slice(0, limit)
}
export function adapt(d: DeskData, q: Watch, area: string): Partial<Watch> {
  const items = ordered(d, area)
  const prior = d.catalog.indicators.find((m) => m.id === q.id)
  const similar = equivalents.find((group) => group.includes(q.id)) ?? []
  const next =
    items.find((m) => m.id === q.id) ??
    items.find((m) => similar.includes(m.id)) ??
    items.find((m) => m.topic === prior?.topic) ??
    items[0]
  const same = next?.id === q.id
  const kind = level(area)
  const international = kind === 'world'
  const canShowAge = international || kind === 'province' || kind === 'region'
  const ageSource = area === 'ESP' ? q.ageSource : international ? 'world' : 'spain'
  const buying = q.section === 'purchasing'
  const section =
    (q.section === 'age' && !canShowAge) || (buying && !d.now[area]?.['consumer-prices'])
      ? 'overview'
      : q.section
  const peers =
    same && level(q.area) === kind ? q.peers.filter((a) => a !== area && d.now[a]?.[q.id]) : []
  return {
    area,
    income:
      area === q.area
        ? q.income
        : q.income.basis === 'world'
          ? { ...q.income, peer: q.income.peer === area ? '' : q.income.peer }
          : buying
            ? { ...startIncome, basis: 'world' }
            : startIncome,
    board: { ...q.board, peer: level(q.area) !== kind || q.board.peer === area ? '' : q.board.peer },
    id: next?.id ?? q.id,
    frequency: 'all',
    review: 'all',
    against: same ? q.against : '',
    crossAt: same ? q.crossAt : 'last',
    eu: q.eu && d.catalog.eu.includes(area),
    section,
    ageYear: 'last',
    ageSource,
    district: kind === 'town' ? 'province' : 'country',
    ...(!same ? identity : {}),
    peers,
    filter: '',
    global: false,
    topic: 'all',
  }
}
export function replacements(c: Catalog, area: string): Array<{ id: string; name: string }> {
  const cur = level(area)
  const entries = [
    { id: 'ESP', name: 'España' },
    { id: 'A09', name: 'Cataluña' },
    { id: 'P08', name: 'Barcelona · provincia' },
    { id: 'M08019', name: 'Barcelona · municipio' },
    { id: 'C13', name: c.zones.C13?.[0] ?? 'Barcelonès' },
    { id: 'PRT', name: 'Portugal' },
  ]
  return entries.filter((x) => level(x.id) !== cur || x.id !== area)
}
export function availableTargets(m: Indicator) {
  return (['world', 'region', 'province', 'county', 'town'] as Scope[]).filter((s) => m.ranges[s])
}
export function localStatus(d: DeskData, m: Indicator, area: string) {
  const entry = d.now[area]?.[m.id]
  if (!entry) return null
  const through = m.ranges[level(area)]?.[2] ?? m.last
  return { period: entry[0], value: entry[1], flags: entry[3] ?? '', through, behind: entry[0] < through }
}
export function catalogRows(d: DeskData, q: Watch) {
  const query = clean(q.filter).split(/\s+/).filter(Boolean)
  const here = d.now[q.area] ?? {}
  return d.catalog.indicators.filter((m) => {
    if ((!q.global && !here[m.id]) || (q.topic !== 'all' && q.topic !== m.topic)) return false
    if (q.frequency !== 'all' && m.freq !== q.frequency) return false
    if (q.review !== 'all') {
      const status = localStatus(d, m, q.area)
      if (
        !status ||
        (q.review === 'lag' && !status.behind) ||
        (q.review === 'current' && status.behind) ||
        (q.review === 'flag' && !status.flags)
      )
        return false
    }
    const src = d.catalog.sources[m.source]
    const haystack = clean(
      [
        m.title,
        m.short ?? '',
        m.unit,
        m.id,
        m.code,
        m.note,
        m.origin ?? '',
        src.provider,
        src.title,
        d.catalog.topics[m.topic],
      ].join(' '),
    )
    return query.every((word) => haystack.includes(word))
  })
}

/** A user must explicitly switch to the same international series for every country. */
export function internationalAlternatives(d: DeskData, q: Watch) {
  if (q.area !== 'ESP') return []
  const ids = equivalents.find((group) => group.includes(q.id)) ?? []
  return ids.flatMap((id) => {
    if (id === q.id || !d.now.ESP?.[id]) return []
    const item = d.catalog.indicators.find((m) => m.id === id)
    const peers = ['PRT', 'FRA'].filter((key) => d.now[key]?.[id])
    if (!item || !peers.length || !item.ranges.world) return []
    return [{ item, peers }]
  })
}
