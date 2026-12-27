import { useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { ArrowUpRight, ChevronDown, Search, X, Table2, Info } from 'lucide-react'
import { Loading } from '../ui/common'
import { modal, relate, useAtlas } from '../lib/store'
import { MapView } from '../map/SafeMap'
import type { ChartProps } from '../map/geography'
import type { Option } from '../ui/Choice'
import { percent } from './trade'

export function Pending({ error, retry }: { error?: string; retry: () => void }) {
  return error ? (
    <section className="rd-error" role="alert">
      <h2>No se ha podido abrir esta tabla</h2>
      <p>{error}</p>
      <button className="secondary" onClick={retry}>
        Volver a intentar
      </button>
    </section>
  ) : (
    <Loading>Preparando las series…</Loading>
  )
}

export function Selector({
  label,
  value,
  options,
  change,
  className = '',
  groups,
}: {
  label: string
  value: string | number
  options: Option[]
  change: (k: string) => void
  className?: string
  groups?: Record<string, Option[]>
}) {
  const render = (o: Option) => (
    <option key={o.key} value={o.key} disabled={o.disabled}>
      {o.label}
    </option>
  )
  return (
    <label className={`rd-selector ${className}`}>
      <span>{label}</span>
      <div>
        <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
          {options.map(render)}
          {groups &&
            Object.entries(groups).map(([name, items]) => (
              <optgroup key={name} label={name}>
                {items.map(render)}
              </optgroup>
            ))}
        </select>
        <ChevronDown />
      </div>
    </label>
  )
}
export function SearchBox({
  inputRef,
  value,
  label,
  change,
}: {
  inputRef?: Ref<HTMLInputElement>
  value: string
  label: string
  change: (text: string) => void
}) {
  return (
    <div className="rd-find">
      <Search />
      <input
        ref={inputRef}
        placeholder={label}
        aria-label={label}
        type="text"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      {value && (
        <button aria-label="Borrar búsqueda" onClick={() => change('')}>
          <X />
        </button>
      )}
    </div>
  )
}
export function Segment({
  value,
  options,
  change,
  label,
}: {
  value: string
  options: Option[]
  change: (value: string) => void
  label: string
}) {
  return (
    <div className="rd-segment" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.key}
          disabled={o.disabled}
          aria-pressed={value === o.key}
          onClick={() => change(o.key)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
export function Metric({
  title,
  value,
  detail,
  accent = false,
  hint,
}: {
  title: ReactNode
  value: ReactNode
  detail?: ReactNode
  accent?: boolean
  hint?: string
}) {
  return (
    <div className={`rd-metric${accent ? ' rd-accent' : ''}`}>
      <span>{title}</span>
      <strong title={hint}>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  )
}
export function Block({
  title,
  extra,
  children,
  className = '',
  subtitle,
}: {
  title: ReactNode
  extra?: ReactNode
  children: ReactNode
  className?: string
  subtitle?: ReactNode
}) {
  return (
    <section className={`rd-block ${className}`}>
      <header>
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {extra}
      </header>
      {children}
    </section>
  )
}
export function Jump({
  children,
  onClick,
  disabled = false,
  title,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  title?: string
}) {
  return (
    <button className="rd-jump" disabled={disabled} onClick={onClick} title={title}>
      {children}
      <ArrowUpRight />
    </button>
  )
}
export function Method({
  children,
  label = 'Ver cálculo y fuentes',
}: {
  children: ReactNode
  label?: string
}) {
  return (
    <div className="rd-method">
      <Info />
      <p>{children}</p>
      <button onClick={() => modal('sources')}>{label}</button>
    </div>
  )
}

export function RelationMap({
  legend,
  tools,
  ...props
}: Omit<ChartProps, 'catalogue' | 'palette' | 'camera' | 'onMove'> & {
  legend: ReactNode
  tools?: ReactNode
}) {
  const catalogue = useAtlas((s) => s.data)
  const camera = useAtlas((s) => s.scene.relations.camera)
  return (
    <figure className="rd-map">
      <div>
        <MapView
          {...props}
          palette="compare"
          catalogue={catalogue}
          camera={camera}
          onMove={(view, _, manual) => {
            if (manual) relate({ camera: view }, false)
          }}
        />
      </div>
      <figcaption>
        {legend}
        {tools}
      </figcaption>
    </figure>
  )
}

export function Fraction({ value, orange = false }: { value: number | null; orange?: boolean }) {
  return (
    <span className={`rd-fraction${orange ? ' rd-orange' : ''}`}>
      <span>
        <i style={{ width: `${100 * (value ?? 0)}%` }} />
      </span>
      {percent(value)}
    </span>
  )
}

export function MoreRows<T>({
  rows,
  render,
  step = 50,
  focusNew = false,
}: {
  rows: T[]
  render: (row: T, i: number) => ReactNode
  step?: number
  focusNew?: boolean
}) {
  const [limit, set] = useState(step)
  return (
    <>
      {rows.slice(0, limit).map(render)}
      {rows.length > limit && (
        <button
          className="rd-more"
          onClick={(event) => {
            const previous = event.currentTarget.previousElementSibling
            set(limit + step)
            if (focusNew && !event.detail)
              requestAnimationFrame(() => {
                const next = previous?.nextElementSibling
                if (next instanceof HTMLButtonElement) next.focus()
              })
          }}
        >
          <Table2 />
          Ver {Math.min(step, rows.length - limit)} más · {rows.length - limit} pendientes
        </button>
      )}
    </>
  )
}

type Point = { label: string; value: number | null; hint: string; active?: boolean; partial?: boolean }
export function Columns({
  points,
  label,
  click,
  format,
  showValues = points.length < 7,
}: {
  showValues?: boolean
  points: Point[]
  label: string
  click: (index: number) => void
  format: (value: number) => string
}) {
  const [hover, set] = useState<number>()
  const max = Math.max(...points.map((v) => Math.abs(v.value ?? 0)), 1)
  const diverges = points.some((p) => p.value != null && p.value < 0)
  const detailed = hover === undefined ? undefined : points[hover]
  return (
    <div role="group" className={`rd-columns${diverges ? ' diverges' : ''}`} aria-label={label}>
      <div className="rd-readout" aria-hidden="true">
        {detailed ? detailed.hint : label}
      </div>
      <div className="rd-bins" onMouseLeave={() => set(undefined)}>
        {points.map((p, i) => {
          const numbered = showValues && p.value != null
          const neg = p.value != null && p.value < 0
          const ratio = Math.abs(p.value ?? 0) / max
          const height = ratio * (diverges ? 48 : 93)
          const bottom = diverges ? (neg ? 50 - height : 50) : 0
          return (
            <button
              key={p.label}
              className={`${neg ? 'negative' : ''} ${p.partial ? 'part' : ''} ${p.value == null ? 'na' : ''}`}
              aria-label={numbered ? undefined : `${p.label} · ${p.hint}`}
              aria-description={numbered ? p.hint : undefined}
              aria-pressed={p.active}
              onMouseEnter={() => set(i)}
              onFocus={() => set(i)}
              onBlur={() => set(undefined)}
              onClick={() => click(i)}
            >
              <span>
                {p.value == null ? (
                  <em>–</em>
                ) : (
                  <i style={{ height: `${height}%`, bottom: `${bottom}%` }}>
                    {showValues && <b>{format(p.value)} </b>}
                  </i>
                )}
              </span>
              <small>{points.length > 15 && i % 3 !== 0 && !p.active ? ' ' : p.label}</small>
            </button>
          )
        })}
      </div>
    </div>
  )
}
