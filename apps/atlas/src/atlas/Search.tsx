import { isCaseKey } from '../lib/guides'
import { useEffect, useRef, useState, useMemo } from 'react'
import {
  Anchor,
  Boxes,
  ChartSpline,
  FlaskConical,
  MapPin,
  BookOpen,
  Building2,
  ChartNoAxesColumn,
  ChevronRight,
  Factory,
  Globe2,
  Layers3,
  Mountain,
  Route,
  Search as Icon,
  X,
} from 'lucide-react'
import { atPoint, jumpPoint } from '../corridors/launch'
import { leadMarket } from '../relations/launch'
import { openCase, relate, notify } from '../lib/store'
import { readTable } from '../lib/data'
import { observe } from '../lib/statistics'
import { openStudy } from '../laboratory/config'
import { additionalIndex, type Directory } from '../lib/discovery'
import type { Timeline } from '../observatory/model'
import type { Entry } from '../lib/search'
import { buildIndex, search, suggestions, withNotebook } from '../lib/search'
import { attachResearch, prepareSearch, researchIndex } from '../lib/searchClient'
import {
  change,
  focusEntity,
  go,
  modal,
  openView,
  searchCountry,
  setUI,
  state,
  useAtlas,
} from '../lib/store'
import { assetLabel, SINES_PLACE, SINES_PLANT, SINES_PORT } from '../lib/model'
import type { Mineral } from '../lib/model'
import { initial, noFilters } from '../lib/scene'
import type { Topic } from '../lib/scene'

async function series(id: string) {
  const { data, scene } = state()
  try {
    const { values } = await readTable<Timeline>(data.manifest, 'ob-s-' + id)
    if (state().data !== data || state().scene.mode !== scene.mode) return
    const candidates = [
      scene.filters.territory,
      'ESP',
      'A09',
      'P08',
      'M08019',
      'C13',
      'FRA',
      'DEU',
      'USA',
      'GBR',
      ...Object.keys(values).sort(),
    ]
    const area = candidates.find((k) => k && Object.hasOwn(values, k))
    if (area) observe(area, id)
    else notify('Esta serie no incluye observaciones disponibles.')
  } catch {
    notify('No se pudo abrir la serie. Vuelve a intentarlo en el Observatorio.')
  }
}
function openProduct(code: string) {
  const { scene, data } = state()
  const key = scene.filters.territory
  const market =
    key && data.manifest.files['ob-hs-m-' + key.toLowerCase()] ? key : initial.lab.goods.market
  change({
    mode: 'laboratory',
    lab: {
      ...scene.lab,
      panel: 'goods',
      goods: { ...initial.lab.goods, market, product: code, filter: code },
    },
  })
}
function open(entry: Entry) {
  const { data, scene } = state()
  setUI({ panel: null, resultIds: undefined })
  switch (entry.type) {
    case 'saved': {
      const item = state().entries.find((v) => entry.id === v.id)
      if (item) openView(item)
      break
    }
    case 'territory': {
      const area = entry.id
      const id = area.startsWith('M')
        ? 'town-pop'
        : area.startsWith('C')
          ? 'county-pop'
          : area.startsWith('P')
            ? 'es-pop'
            : 'epa-unemployment'
      change({ mode: 'observatory', watch: { ...initial.watch, area, id } })
      break
    }
    case 'indicator':
      void series(entry.id)
      break
    case 'study':
      change({ mode: 'laboratory', lab: { ...scene.lab, ...openStudy(entry.id) } })
      break
    case 'subheading':
      openProduct(entry.id)
      break
    case 'case':
      if (entry.id === 'ob-desk') observe('ESP')
      else if (entry.id === 'buying-desk')
        change({ mode: 'observatory', watch: { ...initial.watch, section: 'purchasing' } })
      else if (entry.id === 'lab-desk') go('laboratory')
      else if (entry.id === 'goods-desk') openProduct('')
      else if (isCaseKey(entry.id)) openCase(entry.id)
      else if (entry.id === 'rd-mazara' || entry.id === 'rd-disruption')
        jumpPoint('ITP-00093', 2023, 0, entry.id === 'rd-disruption')
      else if (entry.id.startsWith('meter-')) {
        const key = entry.id.slice(6)
        if (atPoint(key)) jumpPoint(key)
      } else if (entry.id.startsWith('hs-')) void leadMarket(entry.id.slice(3))
      else if (entry.id === 'rd-entries')
        relate({ ...initial.relations, tab: 'energy', energy: 'entries' })
      else if (entry.id === 'rd-grid' || entry.id === 'rd-lng')
        relate({ ...initial.relations, tab: 'energy', energy: entry.id === 'rd-grid' ? 'grid' : 'lng' })
      else if (entry.id === 'rd-ownership' || entry.id === 'rd-sines')
        relate({
          ...initial.relations,
          tab: 'ownership',
          ...(entry.id === 'rd-sines' ? { sector: 'lng' as const, asset: 'G100002050000' } : {}),
        })
      else if (entry.id === 'rd-exposure' || entry.id === 'rd-trade')
        relate({ ...initial.relations, tab: entry.id === 'rd-exposure' ? 'exposure' : 'trade' })
      else if (entry.id === 'guide') modal('examples')
      else if (entry.id === 'sines-story') change({ mode: 'book', story: 0, event: 1, storyCamera: null })
      else if (entry.id === 'suppliers')
        change({
          mode: 'compare',
          comparison: {
            ...initial.comparison,
            topic: 'suppliers',
            reporter: 'EU27',
            partner: 'RUS',
            external: true,
          },
        })
      else if (entry.id === 'union')
        change({
          mode: 'compare',
          comparison: { ...initial.comparison, topic: 'gas', reporter: 'EUH', gasYear: 2020 },
        })
      else {
        const c = initial.comparison
        change({ mode: 'compare', comparison: { ...c, topic: entry.id as Topic } })
      }
      break
    case 'country':
      searchCountry(entry.id)
      break
    case 'metal': {
      const mineral = entry.id as Mineral
      const defaults: Record<Mineral, [string, string]> = {
        copper: ['CHL', 'PER'],
        lithium: ['AUS', 'CHL'],
        cobalt: ['COD', 'IDN'],
        nickel: ['IDN', 'PHL'],
        'rare-earths': ['CHN', 'USA'],
      }
      const [producer, reference] = defaults[mineral]
      change({
        mode: 'compare',
        comparison: {
          ...scene.comparison,
          topic: 'minerals',
          mineral,
          producer,
          reference,
          process: 'mine',
          camera: null,
        },
      })
      break
    }
    case 'fuel':
      change({
        focus: null,
        camera: null,
        filters: { ...noFilters, layers: ['plant'], fuels: [entry.id] },
      })
      break
    default: {
      const entity = data.byId.get(entry.id)
      if (entity) focusEntity(entity, true)
      else go('atlas')
    }
  }
}

export function Search() {
  const data = useAtlas((s) => s.data)
  const id = useAtlas((s) => s.scene.focus)
  const filters = useAtlas((s) => s.scene.filters)
  const focused = id ? data.byId.get(id) : undefined
  const label = focused
    ? [SINES_PORT, SINES_PLANT, SINES_PLACE].includes(focused.id)
      ? 'Sines'
      : assetLabel(focused)
    : filters.territory
      ? data.countries[filters.territory]?.name
      : ''
  const [active, setActive] = useState(false)
  const [draft, setDraft] = useState('')
  const [highlight, setHighlight] = useState(0)
  const entries = useAtlas((s) => s.entries)
  const [matches, setResponse] = useState<{ query: string; rows: Entry[]; complete: boolean }>()
  const cases = useMemo(() => suggestions(data), [data])
  const response = useMemo(() => {
    if (!draft.trim()) return { query: draft, rows: withNotebook(draft, cases, entries) }
    if (matches?.query === draft) {
      const rows = withNotebook(draft, matches.rows, entries)
      if (
        !matches.complete &&
        (!rows.length || /^(?:hs(?:22)?\s*)?\d{2}[ .]?\d{2}[ .]?\d{2}$/i.test(draft.trim()))
      )
        return
      return { query: draft, rows }
    }
  }, [cases, draft, entries, matches])
  const ref = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(false)
  const pending = useRef<{ query: string; index: number; enter: boolean } | null>(null)
  const worker = useRef<Worker | null>(null)
  useEffect(() => {
    const searcher = prepareSearch(data)
    if (!searcher) {
      queueMicrotask(() => setFallback(true))
      return
    }
    const receive = (event: MessageEvent<{ query: string; rows: Entry[]; complete: boolean }>) =>
      setResponse(event.data)
    const offline = () => setFallback(true)
    searcher.addEventListener('message', receive)
    searcher.addEventListener('error', offline)
    worker.current = searcher
    return () => {
      searcher.removeEventListener('message', receive)
      searcher.removeEventListener('error', offline)
      worker.current = null
    }
  }, [data])
  const backup = useRef<{ index: Entry[]; data: typeof data; size: number; extra?: Directory } | null>(
    null,
  )
  const [indexed, setIndexed] = useState<Directory>()
  // Start the optional reads only once the search has focus. Ordinary atlas
  // hits stay available even when a research table is slow or missing.
  useEffect(() => {
    if (!active || !data.manifest.files['ob-catalog']) return
    let live = true
    void researchIndex(data.manifest).then((directory) => {
      if (!live) return
      if (!fallback && worker.current) attachResearch(worker.current, data.manifest, directory)
      else {
        if (backup.current?.data !== data) {
          const index = buildIndex(data)
          backup.current = { index, data, size: index.length }
        }
        const cache = backup.current
        if (cache.extra !== directory) {
          cache.index.length = cache.size
          cache.index.push(...additionalIndex(directory))
          cache.extra = directory
        }
      }
      setIndexed(directory)
    })
    return () => {
      live = false
    }
  }, [active, data, fallback])
  useEffect(() => {
    if (!active || !draft.trim()) return
    if (!fallback) worker.current?.postMessage({ query: draft })
    else {
      if (backup.current?.data !== data) {
        const index = buildIndex(data)
        backup.current = { index, data, size: index.length }
      }
      const rows = search(backup.current.index, draft)
      const complete = !!backup.current.extra || !data.manifest.files['ob-catalog']
      queueMicrotask(() => setResponse({ query: draft, rows, complete }))
    }
  }, [draft, active, fallback, data, indexed])
  const rows = response?.query === draft ? response.rows : []
  useEffect(() => {
    const request = pending.current
    if (!active || !request || draft !== request.query || response?.query !== draft) return
    pending.current = null
    if (!response.rows.length) return
    const index = ((request.index % response.rows.length) + response.rows.length) % response.rows.length
    if (request.enter) {
      ref.current?.blur()
      open(response.rows[index])
    } else {
      queueMicrotask(() => setHighlight(index))
      results.current?.children[index]?.scrollIntoView({ block: 'nearest' })
    }
  }, [active, draft, response])
  const close = () => {
    setActive(false)
    ref.current?.blur()
  }
  function select(e: Entry) {
    close()
    open(e)
  }
  function move(delta: number) {
    const i = (highlight + delta + rows.length) % Math.max(1, rows.length)
    setHighlight(i)
    results.current?.children[i]?.scrollIntoView({ block: 'nearest' })
  }
  const icons = {
    territory: MapPin,
    indicator: ChartSpline,
    study: FlaskConical,
    subheading: Boxes,
    case: ChartNoAxesColumn,
    saved: BookOpen,
    country: Globe2,
    asset: Route,
    port: Anchor,
    plant: Factory,
    city: Building2,
    metal: Mountain,
    fuel: Layers3,
  }
  return (
    <div
      className={`search-area ${active ? 'editing' : ''}`}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setActive(false)
      }}
    >
      <Icon className="search-icon" />
      <input
        id="atlas-search"
        role="combobox"
        ref={ref}
        aria-label="Buscar en todo el atlas"
        placeholder={
          data.manifest.files['ob-catalog'] ? 'País, dato o producto' : 'Busca país, lugar o recurso'
        }
        aria-autocomplete="list"
        aria-expanded={active}
        autoComplete="off"
        aria-controls={active ? 'search-list' : undefined}
        aria-activedescendant={active && rows[highlight] ? `suggest-${highlight}` : undefined}
        value={active ? draft : label === 'Sines' ? '' : label || ''}
        onFocus={(e) => {
          pending.current = null
          setDraft(label === 'Sines' ? '' : label || '')
          setHighlight(0)
          setActive(true)
          e.target.select()
        }}
        onClick={(e) => {
          if (!active) e.currentTarget.focus()
        }}
        maxLength={200}
        onChange={(e) => {
          pending.current = null
          setDraft(e.target.value)
          setHighlight(0)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (response?.query !== draft && ['Enter', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            const diff = e.key === 'Enter' ? 0 : e.key === 'ArrowDown' ? 1 : -1
            pending.current = {
              query: draft,
              index: (pending.current?.index ?? 0) + diff,
              enter: e.key === 'Enter',
            }
            return
          }
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            close()
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            move(e.key === 'ArrowDown' ? 1 : -1)
          }
          if (e.key === 'Enter' && rows[highlight]) {
            e.preventDefault()
            select(rows[highlight])
          }
        }}
      />
      {!active ? (
        <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
      ) : (
        <button
          aria-label="Vaciar búsqueda"
          className="icon-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            pending.current = null
            setDraft('')
            setHighlight(0)
            ref.current?.focus()
          }}
        >
          <X />
        </button>
      )}
      {active && (
        <div className="search-results">
          <div className="eyebrow">{draft ? 'En todo el atlas' : 'Investigaciones'}</div>
          <div
            role="listbox"
            id="search-list"
            aria-busy={response?.query !== draft}
            ref={results}
            aria-label="Coincidencias"
          >
            {rows.map((entry, i) => {
              const Symbol = ['sines-story', 'guide'].includes(entry.id) ? BookOpen : icons[entry.type]
              return (
                <button
                  id={`suggest-${i}`}
                  key={entry.type + entry.id}
                  tabIndex={-1}
                  role="option"
                  aria-selected={highlight === i}
                  onMouseMove={() => setHighlight(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => select(entry)}
                >
                  <Symbol />
                  <span>
                    {entry.title}
                    <small>{entry.detail}</small>
                  </span>
                  <ChevronRight />
                </button>
              )
            })}
          </div>
          {rows.length === 0 && (
            <p>
              {response?.query === draft
                ? 'Sin coincidencias. Prueba «Sines», «cobre» o «gas de Argelia».'
                : 'Buscando…'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
