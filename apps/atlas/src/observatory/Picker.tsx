import { aliasFor } from '../lib/areaNames'
import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, Globe2, Search, X } from 'lucide-react'
import type { Catalog, DeskData, Indicator, Scope, Timeline } from './model'
import { labels, levelLabels } from './model'
import { clean, compareNames, level, nameOf, parents, stamp } from './analysis'
import { availableTargets } from './routes'

type Option<T extends string> = { id: T; label: string }
export function Choices<T extends string>({
  items,
  value,
  action,
  label,
  compact = false,
}: {
  items: Option<T>[]
  value: T
  action: (id: T) => void
  label: string
  compact?: boolean
}) {
  return (
    <div className={'ob-options' + (compact ? ' compact' : '')} role="group" aria-label={label}>
      {items.map((i) => (
        <button type="button" key={i.id} aria-pressed={i.id === value} onClick={() => action(i.id)}>
          {i.label}
        </button>
      ))}
    </div>
  )
}
export function Field<T extends string>({
  label,
  value,
  options,
  onChange,
  styleName = '',
}: {
  label: string
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  styleName?: string
}) {
  return (
    <label className={'ob-field ' + styleName}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value as T)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden />
    </label>
  )
}
export function Layer({
  title,
  subtitle,
  close,
  children,
  wide = false,
}: {
  title: string
  subtitle?: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <Dialog open onClose={close} className="ob-dialog">
      <div className="ob-screen" aria-hidden="true" />
      <div className="ob-wrap">
        <DialogPanel className={'ob-layer ob-theme' + (wide ? ' wide' : '')}>
          <div className="ob-layer-title">
            <div>
              {subtitle && <p className="ob-cap">{subtitle}</p>}
              <DialogTitle as="h2">{title}</DialogTitle>
            </div>
            <button type="button" className="ob-icon" aria-label="Cerrar ventana" onClick={close}>
              <X size={18} />
            </button>
          </div>
          {children}
        </DialogPanel>
      </div>
    </Dialog>
  )
}
type TerritoryProps = {
  d: DeskData
  area: string
  close: () => void
  select: (id: string) => void
  /** In comparison mode candidates must supply this exact series. */
  timeline?: Timeline
  indicator?: Indicator
  omit?: string[]
  initial?: Scope
  worldOnly?: boolean
  sameLevel?: boolean
  eu?: boolean
}
const tabs = ['world', 'region', 'province', 'county', 'town'] as const
const quick = [
  'ESP',
  'PRT',
  'FRA',
  'DEU',
  'ITA',
  'USA',
  'CHN',
  'A09',
  'A13',
  'A01',
  'P08',
  'P28',
  'C13',
  'M08019',
  'M28079',
]
export function AreaPicker({
  d,
  area,
  close,
  select,
  timeline,
  indicator,
  omit = [],
  initial,
  eu,
  worldOnly = false,
  sameLevel = false,
}: TerritoryProps) {
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const scope = level(area)
  const comparing = Boolean(sameLevel || (timeline && !indicator))
  const available = worldOnly
    ? tabs.filter((k) => k === 'world')
    : indicator
      ? availableTargets(indicator)
      : comparing
        ? tabs.filter((k) => k === scope)
        : [...tabs]
  const [active, setActive] = useState<Scope | 'all'>(
    initial ?? (available.length > 1 ? 'all' : available[0]),
  )
  const [limit, setLimit] = useState(60)
  const records = useMemo(() => {
    const keys = [
      ...Object.keys(d.catalog.areas),
      ...Object.keys(d.catalog.zones),
      ...Object.keys(d.towns),
    ]
    if (!worldOnly && comparing && scope === 'world') keys.unshift(...Object.keys(d.catalog.aggregates))
    return keys
      .filter((a) => !timeline || timeline.values[a])
      .map((a) => {
        const kind = level(a)
        const lineage = parents(d, a).reverse()
        const name = d.towns[a]?.[0] ?? nameOf(d, a)
        const context =
          kind === 'town'
            ? [lineage[0], d.towns[a][2]]
                .filter(Boolean)
                .map((k) => nameOf(d, k!))
                .join(' · ')
            : kind === 'province' || kind === 'county'
              ? nameOf(d, lineage[0])
              : ''
        const text = clean(
          [
            name,
            context,
            a,
            kind === 'world' ? aliasFor(a) : a.slice(1),
            kind === 'town'
              ? lineage
                  .slice(1)
                  .map((k) => nameOf(d, k))
                  .join(' ')
              : '',
          ].join(' '),
        )
        return { id: a, name, context, kind, text, start: clean(name) }
      })
  }, [d, comparing, scope, timeline, worldOnly])
  const needle = clean(query)
  const words = needle.split(/\s+/)
  const candidates = records.filter(
    (r) =>
      (active === 'all' || active === r.kind || (r.kind === 'aggregate' && active === 'world')) &&
      !omit.includes(r.id) &&
      (!eu || r.kind !== 'world' || d.catalog.eu.includes(r.id)) &&
      words.every((word) => r.text.includes(word)),
  )
  const rank = (row: (typeof records)[number]) => {
    if (needle) {
      if (
        row.start === needle ||
        row.id.toLowerCase() === needle ||
        (row.kind !== 'world' && row.kind !== 'aggregate' && row.id.slice(1) === needle)
      )
        return 0
      if (row.start.startsWith(needle)) return 1
      return 2
    }
    const idx = quick.indexOf(row.id)
    return idx < 0 ? 100 : idx
  }
  candidates.sort((a, b) => rank(a) - rank(b) || compareNames(a.name, b.name))
  const visible = candidates.slice(0, limit)
  const first = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && visible[0]) {
      e.preventDefault()
      select(visible[0].id)
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      list.current?.querySelector('button')?.focus()
    }
  }
  function focusSibling(e: KeyboardEvent<HTMLDivElement>) {
    if (!(e.target instanceof HTMLButtonElement)) return
    const to =
      e.key === 'Home'
        ? e.currentTarget.querySelector('button')
        : e.key === 'End'
          ? e.currentTarget.lastElementChild
          : e.key === 'ArrowDown'
            ? e.target.nextElementSibling
            : e.key === 'ArrowUp'
              ? e.target.previousElementSibling
              : null
    if (to instanceof HTMLButtonElement) {
      e.preventDefault()
      to.focus()
    }
  }
  return (
    <Layer
      title={
        comparing ? 'Añadir referencia' : indicator ? 'Dónde consultar esta serie' : 'Elegir territorio'
      }
      subtitle={indicator?.title ?? (worldOnly ? 'Laboratorio' : 'Observatorio nacional')}
      close={close}
    >
      <div className="ob-search" role="search">
        <Search size={17} aria-hidden />
        <input
          data-autofocus
          aria-label="Buscar territorio"
          maxLength={70}
          value={query}
          onKeyDown={first}
          onChange={(e) => {
            setQuery(e.currentTarget.value)
            setLimit(60)
            list.current?.scrollTo(0, 0)
          }}
          placeholder={
            comparing || worldOnly
              ? 'Nombre o código…'
              : 'País, comunidad, provincia, comarca o municipio…'
          }
        />
        {query && (
          <button
            type="button"
            className="ob-icon"
            onClick={() => setQuery('')}
            aria-label="Borrar búsqueda"
          >
            <X size={15} />
          </button>
        )}
      </div>
      {available.length > 1 && (
        <div className="ob-tabs">
          <Choices<Scope | 'all'>
            compact
            label="Nivel territorial"
            value={active}
            action={(a) => {
              setActive(a)
              setLimit(60)
              list.current?.scrollTo(0, 0)
            }}
            items={[
              { id: 'all', label: 'Todos' },
              ...available.map((k) => ({
                id: k,
                label: k === 'world' ? 'Países' : labels[k],
              })),
            ]}
          />
        </div>
      )}
      <div className="ob-picker-count" role="status">
        {candidates.length.toLocaleString('es-ES')} resultados
        {active === 'county' ? ' · Cataluña' : active !== 'world' && active !== 'all' ? ' · España' : ''}
        {sameLevel
          ? ' · Se conserva el mismo nivel territorial'
          : comparing
            ? ' · Con datos en la serie'
            : ''}
      </div>
      <div className="ob-places" ref={list} onKeyDown={focusSibling}>
        {visible.map(({ id, name, kind, context }) => (
          <button type="button" key={id} onClick={() => select(id)} className="ob-place">
            <span className="ob-code">{kind === 'world' || kind === 'aggregate' ? id : id.slice(1)}</span>
            <span>
              <strong>{name}</strong>
              {context && <small>{context}</small>}
            </span>
            <span>{levelLabels[kind]}</span>
            {area === id ? <Check size={16} /> : <ChevronRight size={15} aria-hidden />}
          </button>
        ))}
        {!candidates.length && (
          <p className="ob-empty">
            Ningún territorio coincide con esta selección. Prueba otro término o nivel geográfico.
          </p>
        )}
        {visible.length < candidates.length && (
          <button type="button" className="ob-more" onClick={() => setLimit((n) => n + 90)}>
            Mostrar más territorios
          </button>
        )}
      </div>
    </Layer>
  )
}
export function SeriesSource({ catalog, m, area }: { catalog: Catalog; m: Indicator; area?: string }) {
  const src = catalog.sources[m.source]
  const files = m.inputs ?? src.inputs
  const exclusions = catalog.audit?.filter((entry) => entry.id === m.id) ?? []
  return (
    <div className="ob-source">
      <div className="ob-identity">
        <Globe2 size={17} />
        <strong>{src.provider}</strong>
        <span>{src.edition}</span>
      </div>
      <p>{src.title}</p>
      <a href={m.url ?? src.url} target="_blank" rel="noopener noreferrer">
        {(area && m.codes?.[area]) || m.code} <ArrowUpRight size={13} />
      </a>
      {m.codes && (
        <details>
          <summary>Códigos originales por territorio · {Object.keys(m.codes).length}</summary>
          {Object.entries(m.codes).map(([id, code]) => (
            <p key={id}>
              <strong>{catalog.areas[id] ?? catalog.zones[id]?.[0] ?? id}</strong> · {code}
            </p>
          ))}
        </details>
      )}
      <h3>Cómo se interpreta</h3>
      <p>{m.note}</p>
      {m.breaks?.length ? <p>Ruptura de serie en {m.breaks.map(stamp).join(', ')}.</p> : null}
      {!!exclusions.length && (
        <details>
          <summary>Notas de calidad · {exclusions.reduce((n, x) => n + x.areas.length, 0)} casos</summary>
          {exclusions.map(({ period, areas, reason }, i) => (
            <p key={i}>
              <strong>
                {areas.map((a) => catalog.areas[a] ?? a).join(', ')}
                {period ? ' · ' + stamp(period) : ''}
              </strong>{' '}
              · {reason}
            </p>
          ))}
        </details>
      )}
      <h3>Procedencia y uso</h3>
      {m.origin && <p>{m.origin}</p>}
      <p>{src.credit}</p>
      {files.length > 0 && (
        <details>
          <summary>Archivos de origen · {files.length}</summary>
          <p>
            Copias públicas versionadas. GeoMap verifica su tamaño y su huella SHA-256 al reconstruir la
            edición.
          </p>
          {files.map((key) => {
            const pin = catalog.pins[key]
            return (
              <div key={key} className="ob-pin">
                <a href={pin.url} target="_blank" rel="noopener noreferrer">
                  {key}
                  <ArrowUpRight size={13} />
                </a>
                <small>
                  {new URL(pin.url).pathname.split('/').slice(1, 3).join('/')} ·{' '}
                  {pin.bytes.toLocaleString('es-ES')} bytes
                </small>
                <code>{pin.sha256}</code>
              </div>
            )
          })}
        </details>
      )}
    </div>
  )
}
