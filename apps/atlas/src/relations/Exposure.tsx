import { useState } from 'react'
import { Plus, X, ArrowUp } from 'lucide-react'
import { countryName, normalize, number } from '../lib/model'
import { relate, useAtlas } from '../lib/store'
import { member } from './config'
import type { Account } from './trade'
import { dollars, imports, money, percent, stress } from './trade'
import { Block, Fraction, Metric, SearchBox, Segment } from './components'

function Scale({
  label,
  value,
  update,
}: {
  label: string
  value: number
  update: (value: number) => void
}) {
  return (
    <label className="rd-scale">
      <span>
        {label} <strong>{value} %</strong>
      </span>
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        value={value}
        onChange={(e) => update(+e.target.value)}
      />
    </label>
  )
}

type ExposureProps = { account: Account; shock: ReturnType<typeof stress> }

export function ExposureMetrics({ account, shock }: ExposureProps) {
  const r = useAtlas((s) => s.scene.relations)
  const inbound = imports(r)
  const unit = account.total
  return (
    <div className="rd-metrics">
      <Metric
        title={inbound ? 'Compras expuestas' : 'Ventas expuestas'}
        value={percent(shock.exposed)}
        detail={dollars(shock.base)}
        hint={money(shock.base)}
      />
      <Metric
        title="Valor interrumpido"
        value={dollars(shock.removed)}
        detail={`Corte del ${r.cut} %`}
        hint={money(shock.removed)}
      />
      <Metric
        title="Valor sustituido"
        value={dollars(shock.restored)}
        detail={`${r.recovery} % de la interrupción`}
        hint={money(shock.restored)}
      />
      <Metric
        accent
        title="Sin cubrir"
        value={percent(shock.lost)}
        detail={`${dollars(shock.gap)} de ${dollars(unit)}`}
        hint={money(shock.gap)}
      />
    </div>
  )
}

export function ExposureControls({ account, shock }: ExposureProps) {
  const r = useAtlas((s) => s.scene.relations)
  const names = useAtlas((s) => s.data.countries)
  const name = (key: string) => countryName(names, key)
  const options = account.rows.filter((v) => !shock.basket.includes(v.country) && v.country !== 'S19')
  const inbound = imports(r)
  const warning = shock.missing.length
    ? `Falta el valor para ${shock.missing.map(name).join(', ')}. Se suspende el cálculo.`
    : ''
  const update = (patch: { cut?: number; recovery?: number }) =>
    relate({ ...patch, camera: r.camera }, false)
  const unit = account.total

  return (
    <Block
      title="Simular una interrupción"
      subtitle={`${inbound ? 'Suministro de' : 'Demanda para'} ${name(r.market)} · ${r.year}`}
      extra={
        <button className="rd-text" onClick={() => relate({ additional: [], cut: 50, recovery: 20 })}>
          Reiniciar
        </button>
      }
    >
      <div className="rd-scenario">
        <div className="rd-basket">
          {shock.basket.map((code, i) => (
            <span key={code}>
              {name(code)} · {percent(account.rows.find((v) => v.country === code)?.share)}
              {i > 0 && (
                <button
                  aria-label={`Retirar ${name(code)}`}
                  onClick={() => relate({ additional: r.additional.filter((k) => k !== code) })}
                >
                  <X />
                </button>
              )}
            </span>
          ))}
          {!!options.length && r.additional.length < 19 && (
            <label>
              <Plus />
              Añadir socio
              <select
                aria-label="Añadir socio al escenario"
                value=""
                onChange={(e) => relate({ additional: [...r.additional, e.target.value] })}
              >
                <option disabled value="">
                  Selecciona un socio
                </option>
                {options.map((v) => (
                  <option key={v.country} value={v.country}>
                    {name(v.country)} · {percent(v.share)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="rd-scales">
          <Scale label="Corte simultáneo" value={r.cut} update={(cut) => update({ cut })} />
          <Scale label="Sustitución" value={r.recovery} update={(recovery) => update({ recovery })} />
        </div>
        {warning ? (
          <p className="rd-empty">{warning}</p>
        ) : (
          <>
            <div
              className="rd-stacked"
              role="img"
              aria-label={`Sin interrumpir ${percent(1 - shock.removed! / unit!)}, sustituido ${percent(shock.restored! / unit!)}, sin cubrir ${percent(shock.lost)}`}
            >
              <i style={{ width: `${(1 - shock.removed! / unit!) * 100}%` }} />
              <i style={{ width: `${(shock.restored! / unit!) * 100}%` }} />
              <i style={{ width: `${shock.lost! * 100}%` }} />
            </div>
            <div className="rd-scale-legend">
              <span>Sin interrumpir · {percent(1 - shock.removed! / unit!)}</span>
              <span>Sustituido · {percent(shock.restored! / unit!)}</span>
              <span>Sin cubrir · {percent(shock.lost)}</span>
            </div>
          </>
        )}
        <p className="rd-note">
          Escenario a precios constantes del año elegido. Se aplica el mismo corte a los socios
          seleccionados. No estima precios futuros, reservas, producción ni capacidad para encontrar
          sustitutos.
        </p>
      </div>
    </Block>
  )
}

export function ExposureDetails({ account, shock }: ExposureProps) {
  const r = useAtlas((s) => s.scene.relations)
  const names = useAtlas((s) => s.data.countries)
  const name = (key: string) => countryName(names, key)
  const [query, filter] = useState('')
  const [sort, order] = useState('share')
  const rows = account.markets.filter((v) =>
    normalize(name(v.country) + ' ' + v.country).includes(normalize(query)),
  )
  if (sort === 'usd') rows.sort((a, b) => b.amount - a.amount)
  if (sort === 'partner') rows.sort((a, b) => b.otherShare - a.otherShare)

  const inbound = imports(r)
  const unit = account.total
  return (
    <>
      <div className="rd-anchor">
        <strong>
          {name(r.market)} · {r.year}
        </strong>
        <span title={shock.basket.map(name).join(', ')}>{shock.basket.map(name).join(', ')}</span>
        <span>
          Corte {r.cut} % · Sustitución {r.recovery} %
        </span>
        <b>
          {shock.gap === null
            ? 'Faltan datos'
            : 'Sin cubrir · ' + dollars(shock.gap) + ' · ' + percent(shock.lost, 2)}
        </b>
        <button
          onClick={() => {
            document.querySelector('.rd-stress')?.scrollIntoView({ block: 'center' })
            document.querySelector<HTMLInputElement>('.rd-stress input')?.focus({ preventScroll: true })
          }}
        >
          Ajustar escenario <ArrowUp />
        </button>
      </div>
      <div className="rd-grid rd-sensitivity">
        <Block
          title={
            inbound
              ? `¿Quién depende de las ventas de ${name(r.peer)}?`
              : `¿Quién depende de las compras de ${name(r.peer)}?`
          }
          subtitle={`Comparación bilateral · ${account.markets.length} mercados. Elegir uno abre su escenario con el socio principal.`}
          extra={<SearchBox value={query} change={filter} label="Filtrar mercados" />}
        >
          <div className="rd-order">
            <Segment
              label="Orden de mercados"
              value={sort}
              change={order}
              options={[
                { key: 'share', label: 'Dependencia' },
                { key: 'usd', label: 'Valor' },
                { key: 'partner', label: 'Recíproca' },
              ]}
            />
          </div>
          <div className="rd-columns-head">
            <span>Mercado</span>
            <span>Valor en USD</span>
            <span>Cuota</span>
            <span>Recíproca</span>
          </div>
          <div className="rd-rank-list">
            {rows.map((v) => (
              <button
                key={v.country}
                className="rd-rank"
                aria-pressed={r.market === v.country}
                title={`${money(v.amount)} de ${money(v.total)}`}
                onClick={() => relate({ market: v.country, additional: [] })}
              >
                <span>{name(v.country)}</span>
                <b>{dollars(v.amount).replace(' USD', '')}</b>
                <Fraction value={v.share} />
                <span>{percent(v.otherShare)}</span>
              </button>
            ))}
            {!rows.length && <p className="rd-empty">Sin observaciones para este socio y período.</p>}
          </div>
        </Block>
        <Block title="Dependencia en ambos sentidos" subtitle={`Solo el socio principal · ${r.year}`}>
          <div className="rd-mutual">
            {[
              [name(r.market), inbound ? 'importaciones' : 'exportaciones', account.flow?.share, unit],
              [
                name(r.peer),
                inbound ? 'exportaciones' : 'importaciones',
                account.flow?.otherShare,
                account.counterpart,
              ],
            ].map(([label, scope, val, total]) => (
              <div key={String(label)}>
                <span>
                  <b>{label}</b>
                  <strong>{percent(val as number)}</strong>
                </span>
                <div>
                  <i style={{ width: `${Number(val ?? 0) * 100}%` }} />
                </div>
                <small>
                  {money(account.flow?.amount)} de {money(total as number)} en {scope}
                </small>
              </div>
            ))}
          </div>
          <dl className="rd-facts">
            <div>
              <dt>HHI de {name(r.market)} · escala 0–10.000</dt>
              <dd>{account.hhi == null ? 's/d' : number(account.hhi, 1)}</dd>
            </div>
            <div>
              <dt>Cuota de los tres primeros socios</dt>
              <dd>{percent(account.top3)}</dd>
            </div>
          </dl>
          <p className="rd-note">
            {account.bloc
              ? 'Se ha consolidado la UE como un bloque fijo. '
              : member(r.market)
                ? 'Se incluyen las operaciones con otros miembros de la UE. '
                : ''}
            Una cuota alta puede reflejar operaciones pequeñas. Consulta los importes antes de inferir
            capacidad de presión política.
          </p>
        </Block>
      </div>
    </>
  )
}
