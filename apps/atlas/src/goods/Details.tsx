import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronDown, ChevronUp, Network, Map as MapIcon } from 'lucide-react'
import type { Manifest } from '../lib/model'
import { countryName, number } from '../lib/model'
import { useTable } from '../lib/data'
import { relate } from '../lib/store'
import { dollars, money, percent, type TradeTable } from '../relations/trade'
import { detail, timeline, type GoodsRow, type Portfolio } from './analysis'
import { directions, type UpdateGoods } from './config'
import { productName } from './evidence'

function Partners({ file, r, manifest }: { file: Portfolio; r: GoodsRow; manifest: Manifest }) {
  const { base, names, q } = file
  const { data, error, retry } = useTable<TradeTable>(manifest, 'trade-' + r.code)
  const pair = useMemo(() => (data ? detail(base, r, data) : null), [base, r, data])
  const [expanded, show] = useState(false)
  if (error)
    return (
      <p role="alert" className="ob-warning">
        No se pudo leer el desglose.{' '}
        <button className="ob-link" onClick={retry}>
          Reintentar
        </button>
      </p>
    )
  if (!data)
    return (
      <p role="status" className="gd-await">
        Leyendo los socios de {r.code}…
      </p>
    )
  if (!pair)
    return (
      <p role="alert" className="ob-warning">
        Las operaciones publicadas no cuadran con el perfil. Se ha suspendido el cálculo.
      </p>
    )
  const { query, account } = pair
  const rows = account.rows
  if (!rows.length)
    return (
      <p className="ob-warning">
        No se publicó ninguna operación para este mercado, año y sentido. El dato queda vacío.
      </p>
    )
  const incoming = q.side === 'imports'
  const open = (peer: string, exposure = false) =>
    relate({ ...query, peer, tab: exposure ? 'exposure' : 'trade' })
  return (
    <>
      <div className="gd-links">
        <button className="ob-action emph" onClick={() => open(query.peer)}>
          <MapIcon size={15} />
          Abrir en el mapa
        </button>
        <button className="ob-action" onClick={() => open(query.peer, true)}>
          <Network size={15} />
          Dependencia
        </button>
      </div>
      <div className="gd-partners">
        <div>
          <h3>{incoming ? 'Proveedores' : 'Destinos'}</h3>
          <span>{number(rows.length)} con dato</span>
        </div>
        <ol className={expanded ? 'unfolded' : ''}>
          {rows.slice(0, expanded ? rows.length : 5).map((p, i) => {
            const name = countryName(names, p.country)
            return (
              <li key={p.country}>
                <button
                  onClick={() => open(p.country)}
                  aria-label={'Ver relación con ' + name + ' · ' + money(p.amount)}
                  title={name + ' · ' + money(p.amount)}
                >
                  <span className="gd-position">{i + 1}</span>
                  <span className="gd-name">{name}</span>
                  <span className="gd-mini" aria-hidden="true">
                    <i style={{ width: p.share * 100 + '%' }} />
                  </span>
                  <strong>{percent(p.share, 1)}</strong>
                  <ArrowUpRight size={13} />
                </button>
              </li>
            )
          })}
        </ol>
        {rows.length > 5 && (
          <button className="ob-link" aria-expanded={expanded} onClick={() => show(!expanded)}>
            {expanded ? (
              <>
                Mostrar cinco <ChevronUp size={13} />
              </>
            ) : (
              <>
                Ver los {number(rows.length)} socios <ChevronDown size={13} />
              </>
            )}
          </button>
        )}
        {account.hhi === null ? (
          <p className="gd-method">
            S19 reúne varias economías de Asia sin especificar. No se calcula la concentración de países.
          </p>
        ) : (
          <div className="gd-concentration">
            <span>
              Tres primeros <b>{percent(account.top3, 2)}</b>
            </span>
            <span>
              HHI <b>{number(account.hhi, 1)}</b>
            </span>
          </div>
        )}
      </div>
    </>
  )
}
export function Details({
  file,
  r,
  manifest,
  update,
}: {
  file: Portfolio
  r: GoodsRow
  manifest: Manifest
  update: UpdateGoods
}) {
  const { base, q, names } = file
  const series = timeline(base, r)
  const highest = Math.max(1, ...series.map((v) => v.amount ?? 0))
  return (
    <aside className="gd-details" aria-label="Ficha del producto">
      <header>
        <div>
          <b>HS22 · {r.code}</b>
          <span>{base.catalog.chapters[r.code.slice(0, 2)]}</span>
        </div>
        <h2>{productName(r)}</h2>
        <p lang="en">{r.description}</p>
      </header>
      <div className="gd-value">
        <div>
          <p>
            {directions[q.side]} · {countryName(names, q.market)} · {q.year}
          </p>
          <strong>{r.amount === null ? 'Sin dato' : money(r.amount)}</strong>
        </div>
        {r.change !== null && (
          <span className={r.change < 0 ? 'negative' : ''} title="Cambio interanual">
            {r.change > 0 ? '+' : ''}
            {percent(r.change, 1)}
          </span>
        )}
      </div>
      <div className="gd-trend" role="group" aria-label="Evolución anual del importe">
        {series.map((item) => (
          <button
            key={item.year}
            type="button"
            aria-pressed={q.year === item.year}
            onClick={() =>
              update({
                year: item.year,
                product: r.code,
                page: 0,
                lens: item.amount === null ? 'missing' : 'all',
                leader: '',
              })
            }
            title={item.year + ' · ' + money(item.amount)}
          >
            <small>{item.amount === null ? 'Sin dato' : dollars(item.amount)}</small>
            <span>
              <i style={{ height: ((item.amount ?? 0) * 100) / highest + '%' }} />
            </span>
            <b>{item.year}</b>
          </button>
        ))}
      </div>
      <Partners file={file} r={r} manifest={manifest} key={r.code + q.side + q.market + q.year} />
    </aside>
  )
}
