import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Download,
  Network,
  SlidersHorizontal,
  ChevronDown,
  Info,
} from 'lucide-react'
import { asFile, csv } from '../lib/exports'
import { countryName, normalize, number } from '../lib/model'
import { relate, useAtlas } from '../lib/store'
import { CopyText } from '../research/Contrast'
import { SearchBox } from './components'
import type { NetworkAccount } from './indirect'
import { indirectNote, networkRows, networkSummary } from './indirect'
import { sources } from './references'
import { imports, money, percent, dollars } from './trade'
import './network.css'

const points = (v: number | null) =>
  v == null ? 's/d' : v * 100 < 0.0001 && v > 0 ? '< 0,0001 pp' : number(v * 100, 4) + ' pp'
function Diagram({ net }: { net: NetworkAccount }) {
  const r = useAtlas((s) => s.scene.relations)
  const names = useAtlas((s) => s.data.countries)
  const name = (key: string) => countryName(names, key)
  const inbound = imports(r)
  const { paths, selected, focus } = net
  const shown = paths.slice(0, 6)
  if (!shown.includes(selected)) shown[shown.length - 1] = selected
  const focusLabel = focus.length === 1 ? name(focus[0]) : focus.length + ' socios'
  const left = inbound ? focusLabel : name(r.market)
  const right = inbound ? name(r.market) : focusLabel
  const select = (via: string) => relate({ via, camera: r.camera })
  const unit = 100 / shown.length
  const weights = (q: number) => 1.2 + Math.sqrt(q / paths[0].weight!) * 13
  const end = (pos: 'left' | 'right') => (
    <div className={'nw-end ' + pos}>
      <small>{(pos === 'left') === inbound ? 'Grupo afectado' : 'Mercado'}</small>
      <b>{pos === 'left' ? left : right}</b>
      <span>
        {(pos === 'left') === inbound ? (focus.length === 1 ? focus[0] : 'Corte común') : r.market}
      </span>
    </div>
  )
  return (
    <figure className="nw-diagram">
      <header>
        <span>Origen</span>
        <strong>Mercado intermedio · aporte</strong>
        <span>Destino</span>
      </header>
      <div className="nw-lines">
        <svg aria-hidden="true" viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id="nw-color">
              <stop stopColor="#73f5df" />
              <stop offset="1" stopColor="#719cff" />
            </linearGradient>
          </defs>
          {shown.map((p, i) => {
            const y = unit * (i + 0.5),
              end = 50 + (i - (shown.length - 1) / 2) * 3.1
            return (
              <path
                key={p.via}
                d={`M173 ${end} C244 ${end} 229 ${y} 315 ${y} M685 ${y} C771 ${y} 756 ${end} 827 ${end}`}
                stroke={p === selected ? 'url(#nw-color)' : '#77a4e7'}
                strokeOpacity={p === selected ? 1 : 0.4}
                strokeWidth={weights(p.weight!)}
                vectorEffect="non-scaling-stroke"
                fill="none"
              />
            )
          })}
        </svg>
        {end('left')}
        <div className="nw-lanes" style={{ gridTemplateRows: 'repeat(' + shown.length + ',1fr)' }}>
          {shown.map((p) => (
            <button
              key={p.via}
              aria-pressed={p === selected}
              title={name(p.via) + ' · ' + points(p.weight)}
              onClick={() => select(p.via)}
            >
              <b>{name(p.via)}</b>
              <span>{points(p.weight)}</span>
              <ArrowRight />
            </button>
          ))}
        </div>
        {end('right')}
      </div>
      <figcaption>
        {shown.length} de {paths.length} mercados intermedios · El grosor indica el peso relativo en
        escala de raíz cuadrada.
      </figcaption>
    </figure>
  )
}
function Breakdown({ net }: { net: NetworkAccount }) {
  const r = useAtlas((s) => s.scene.relations),
    reg = useAtlas((s) => s.data.countries)
  const p = net.selected
  const name = (key: string) => countryName(reg, key)
  const isBuy = imports(r)
  const link = p.matches[0]
  const take = (second: boolean) => {
    relate({
      tab: 'trade',
      market: second ? p.via : r.market,
      peer: second ? link.country : p.via,
      additional: [],
      via: '',
      indirect: false,
    })
  }
  const partner = net.focus.length === 1 ? name(net.focus[0]) : 'el grupo'
  const relation = isBuy ? 'compra a' : 'vende a'
  return (
    <section className="nw-detail">
      <header>
        <span>Desglose · {r.year}</span>
        <h3>{name(p.via)}</h3>
      </header>
      <div>
        <div>
          <p>
            {name(r.market)} {relation} {name(p.via)}
          </p>
          <strong>{percent(p.first.share, 3)}</strong>
          <small>
            {dollars(p.first.amount)} de {dollars(net.total)}
          </small>
        </div>
        <div>
          <p>
            {name(p.via)} {relation} {partner}
          </p>
          <strong>{percent(p.rate, 3)}</strong>
          <small>
            {dollars(p.amount)} de {dollars(p.total)}
          </small>
        </div>
      </div>
      <div className="nw-formula">
        <span>Producto de cuotas</span>
        <b>{points(p.weight)}</b>
        <small>
          {percent(p.first.share, 3)} × {percent(p.rate, 3)} sobre el total de {name(r.market)}
        </small>
      </div>
      {net.focus.length > 1 && (
        <details>
          <summary>
            {p.matches.length} de {net.focus.length} socios con operación publicada
          </summary>
          {p.matches.map((m) => (
            <p key={m.country}>
              {name(m.country)} · {money(m.amount)}
            </p>
          ))}
        </details>
      )}
      <footer>
        <button onClick={() => take(false)}>
          Ver {isBuy ? 'compras' : 'ventas'} de {r.market}
          <ArrowUpRight />
        </button>
        <button onClick={() => take(true)}>
          Ver {p.via} y {link.country}
          <ArrowUpRight />
        </button>
      </footer>
    </section>
  )
}

export function NetworkStudy({ net }: { net: NetworkAccount }) {
  const r = useAtlas((s) => s.scene.relations)
  const { manifest, countries } = useAtlas((s) => s.data)
  const [query, filter] = useState('')
  const name = (key: string) => countryName(countries, key)
  const selected = net.selected
  const inbound = imports(r)
  const summary = networkSummary(r, net, name)
  const rows = net.rows.filter((p) => normalize(name(p.via) + ' ' + p.via).includes(normalize(query)))
  const anchor = () => document.querySelector<HTMLElement>('.rd-stress input')?.focus()
  const save = () =>
    asFile(
      new Blob([csv(networkRows(net, r, manifest.revision))], { type: 'text/csv;charset=utf-8' }),
      'geomap-red-' + r.market + '-' + r.product + '-' + r.year + '.csv',
    )
  return (
    <section className="network-study" aria-label="Red de exposición indirecta">
      <header>
        <h2>
          <Network /> Exposición indirecta
        </h2>
        <button className="nw-jump" onClick={anchor}>
          Corte {r.cut} % · Sustitución {r.recovery} % <SlidersHorizontal />
        </button>
        <CopyText
          value={
            summary + ' ' + indirectNote + ' ' + sources(r)[0] + ' GeoMap ' + manifest.revision + '.'
          }
        />
        <button className="cite-btn" disabled={!net.count} onClick={save}>
          <Download />
          Conexiones · CSV
        </button>
      </header>
      {net.blocked || !selected ? (
        <p className="rd-empty">{summary}</p>
      ) : (
        <>
          <div className="nw-stats">
            <div>
              Conexiones publicadas<strong>{net.count}</strong>
              <small>Vía {net.paths.length} mercados</small>
            </div>
            <div>
              Peso indirecto<strong>{percent(net.weighted, 3)}</strong>
              <small>Suma de productos de cuotas</small>
            </div>
            <div>
              Tras corte y sustitución<strong>{percent(net.residual, 3)}</strong>
              <small>Indicador con los supuestos actuales</small>
            </div>
            <div>
              Cobertura por valor<strong>{percent(net.coverage, 2)}</strong>
              <small>
                {net.measured.length} de {net.rows.length} socios ajenos al grupo con base
              </small>
            </div>
          </div>
          <div className="nw-view">
            <Diagram net={net} />
            <Breakdown net={net} />
          </div>
        </>
      )}
      <p className="nw-note">
        <Info />
        <span>
          {indirectNote} La producción propia y el uso interno pueden alterar la interpretación.
          {r.product === 'ALL' ? ' La categoría agregada puede mezclar productos distintos.' : ''}
        </span>
      </p>
      {!!net.rows.length && !net.blocked && (
        <details className="nw-list">
          <summary>
            Examinar los {net.rows.length} mercados intermedios posibles <ChevronDown />
          </summary>
          <SearchBox label="Buscar mercado intermedio" value={query} change={filter} />
          <div>
            <div className="nw-table">
              <span>Mercado</span>
              <span>
                {inbound ? 'Compras' : 'Ventas'} de {name(r.market)}
              </span>
              <span>Cuota en {name(r.market)}</span>
              <span>Con el grupo</span>
              <span>Cuota local</span>
              <span>Aporte</span>
            </div>
            {rows.map((p) => (
              <button
                className="nw-table"
                key={p.via}
                disabled={!p.matches.length}
                aria-pressed={p.via === selected?.via}
                onClick={() => {
                  relate({ via: p.via, camera: r.camera })
                  document.querySelector('.nw-view')?.scrollIntoView({ block: 'center' })
                }}
              >
                <span>{name(p.via)}</span>
                <span>{money(p.first.amount)}</span>
                <span>{percent(p.first.share, 3)}</span>
                {p.matches.length ? (
                  <>
                    <span>{money(p.amount)}</span>
                    <span>{percent(p.rate, 3)}</span>
                    <b>{points(p.weight)}</b>
                  </>
                ) : (
                  <em>
                    {p.valid ? 'Sin operación publicada con el grupo' : 'Sin base territorial comparable'}
                  </em>
                )}
              </button>
            ))}
            {!rows.length && <p>No hay mercados con ese nombre.</p>}
          </div>
        </details>
      )}
    </section>
  )
}
