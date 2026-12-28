import { useState } from 'react'
import { ArrowRight, BookOpen, Download, MoveRight, RotateCcw, Table2 } from 'lucide-react'
import type { Manifest } from '../lib/model'
import type { EditionView } from './reader'
import { Field, Layer, SeriesSource } from './Picker'
import { PlotFigure } from './Plot'
import { exportCsv } from './download'
import { compareNames, nameOf, quantity, stamp } from './analysis'
import { freqLabels } from './model'
import { seriesView, startIncome, type IncomeQuery, type Update } from './config'
import {
  asPercent,
  basketLabels,
  buyingCSV,
  coverage,
  incomeLabels,
  incomeLimit,
  incomeMethod,
  measures,
  unitAtBase,
  type Reading,
  type Result,
  type Basis,
} from './purchasing'
import './purchasing.css'

function PrivateAmount({ r, a }: { r: Reading; a: Result }) {
  const [input, type] = useState('100')
  const compact = input.trim().replaceAll(' ', '')
  const parsed = /^(?:\d{1,3}(?:\.\d{3})+|\d{1,12})(?:,\d{1,2})?$/.test(compact)
    ? Number(compact.replaceAll('.', '').replace(',', '.'))
    : /^\d{1,12}\.\d{1,2}$/.test(compact)
      ? Number(compact)
      : NaN
  const valid = Number.isFinite(parsed) && parsed > 0 && parsed < 1e12
  const unit = r.basis === 'world' ? 'u. m.' : '€'
  return (
    <section className="pc-input">
      <h3>Actualizar un importe</h3>
      <div className="pc-own">
        <label>
          {stamp(r.start)}
          <span>
            <input
              inputMode="decimal"
              autoComplete="off"
              maxLength={18}
              aria-invalid={!valid}
              aria-label="Importe inicial para actualizar"
              value={input}
              onChange={(e) => type(e.target.value)}
            />
            {unit}
          </span>
        </label>
        <ArrowRight size={16} />
        <div>
          {stamp(r.end)}
          <output aria-live="polite">
            {valid ? quantity((parsed * a.last.prices!) / 100, 2, unit, true) : '—'}
          </output>
        </div>
      </div>
      <p>
        {valid
          ? 'Importe necesario al cierre para adquirir la misma cesta.'
          : 'Escribe un importe positivo con dos decimales como máximo.'}
      </p>
      <small>
        Este importe solo se usa aquí. Los enlaces, informes y CSV conservan la referencia de 100.
      </small>
    </section>
  )
}

function Details({ r, a, name }: { r: Reading; a: Result; name: string }) {
  const money = r.income
  const adjusted = unitAtBase(r)
  if (!money) return <PrivateAmount r={r} a={a} />
  return (
    <section>
      <div className="pc-sub">
        <span className="ob-cap">Cálculo · {name}</span>
        <small>{freqLabels[r.freq]}</small>
      </div>
      <h3>¿Cuánto haría falta al cierre?</h3>
      <div className="pc-target">{quantity(a.target, 2, r.unit, true)}</div>
      <p>
        Para mantener la capacidad de compra de {stamp(r.start)} con los precios de {stamp(r.end)}.
      </p>
      <dl className="pc-ledger">
        <div>
          <dt>Importe observado</dt>
          <dd>{quantity(a.last.money, 2, r.unit, true)}</dd>
        </div>
        <div>
          <dt>Diferencia al cierre</dt>
          <dd>{quantity(a.last.money! - a.target, 2, r.unit, true, true)}</dd>
        </div>
        <div>
          <dt>Cambio en euros de 2025</dt>
          <dd>{quantity(a.realDifference, 2, adjusted, true, true)}</dd>
        </div>
      </dl>
    </section>
  )
}

function Breakdown({ r }: { r: Reading }) {
  return (
    <div className="pc-table" role="region" aria-label="Detalle por periodo" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">Periodo</th>
            <th scope="col">
              Precios
              <br />
              <small>{r.price.unit}</small>
            </th>
            <th scope="col">
              Importe
              <br />
              <small>{r.unit}</small>
            </th>
            <th scope="col">
              Ajustado
              <br />
              <small>{unitAtBase(r)}</small>
            </th>
            <th scope="col">
              Precios
              <br />
              <small>base 100</small>
            </th>
            <th scope="col">
              Poder de compra
              <br />
              <small>base 100</small>
            </th>
            {r.peer && (
              <th scope="col">
                {r.peer} · Poder de compra
                <br />
                <small>base 100</small>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {r.rows.map((p) => (
            <tr key={p.period}>
              <th scope="row">{stamp(p.period)}</th>
              <td>
                {p.price !== null && p.price < 0.0005
                  ? p.price.toExponential(3).replace('.', ',')
                  : quantity(p.price, 3)}
              </td>
              <td>{quantity(p.money, 2)}</td>
              <td>{quantity(p.capacity, 2)}</td>
              <td>{quantity(p.prices, 2)}</td>
              <td>{quantity(p.real, 2)}</td>
              {r.peer && <td>{quantity(p.parallel, 2)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type Props = { view: EditionView; update: Update; manifest: Manifest }
const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((id) => ({ id, label: labels[id] }))
export function Purchasing({ view, update, manifest }: Props) {
  const { d, q } = view,
    r = view.buying!
  const a = measures(r, d, q.area)
  const [panel, set] = useState<'sources' | 'table'>()
  const name = nameOf(d, q.area)
  const world = r.basis === 'world'
  const showIncome = q.area === 'ESP' && !!d.now.ESP?.['es-price-index']
  const write = (changes: Partial<IncomeQuery>) =>
    update({ income: { ...q.income, basis: r.basis, ...changes } })
  const reset = () => update({ income: startIncome })
  const basis = options(incomeLabels).filter((b) => b.id === 'world' || showIncome)
  const choose = (id: Basis) =>
    write({ ...startIncome, basis: id, deflator: id === 'world' ? 'es-price-index' : q.income.deflator })
  const dates = r.dates.map((p) => ({ id: p, label: stamp(p) }))
  const allowed = (date: string, list: typeof dates) =>
    list.some((v) => v.id === date)
      ? list
      : [{ id: date, label: date ? stamp(date) + ' · sin dato' : 'Sin periodo' }, ...list]
  const countries = world
    ? Object.keys(d.catalog.areas)
        .filter((area) => area !== q.area && coverage(d, area))
        .map((id) => ({ id, label: nameOf(d, id) }))
        .sort((a, b) => compareNames(a.label, b.label))
    : []
  const indicators = r.income ? [r.price, r.income] : [r.price]
  const download = () =>
    exportCsv(
      'poder-de-compra-' + q.area + '-' + r.start + '-' + r.end + '-' + manifest.revision,
      buyingCSV(view, manifest.revision),
    )
  return (
    <section className="pc-analysis" aria-label="Poder de compra">
      <header className="pc-sub">
        <div>
          <p className="ob-cap">Precios · {freqLabels[r.freq]}</p>
          <h2>Poder de compra</h2>
        </div>
        <div className="pc-buttons">
          <button className="ob-action" type="button" onClick={reset}>
            <RotateCcw size={14} />
            Restablecer
          </button>
          <button className="ob-action" type="button" onClick={() => set('sources')}>
            <BookOpen size={15} />
            Fuente y método
          </button>
          <button className="ob-action" type="button" disabled={!a} onClick={() => set('table')}>
            <Table2 size={15} />
            Tabla
          </button>
          <button className="ob-action" type="button" disabled={!a} onClick={download}>
            <Download size={15} />
            CSV
          </button>
        </div>
      </header>
      <div className="pc-controls">
        <div>
          <span>Magnitud</span>
          <Field label="Magnitud de poder de compra" value={r.basis} options={basis} onChange={choose} />
        </div>
        {world ? (
          <div>
            <span>Comparar con</span>
            <Field
              label="País de referencia para precios"
              value={r.peer}
              options={[{ id: '', label: 'Sin referencia' }, ...countries]}
              onChange={(peer) => write({ peer, start: 'auto', end: 'auto' })}
            />
          </div>
        ) : (
          <div>
            <span>Cesta de precios</span>
            <Field
              label="Cesta de precios"
              value={q.income.deflator}
              options={options(basketLabels)}
              onChange={(deflator) => write({ deflator })}
            />
          </div>
        )}
        <div>
          <span>Desde</span>
          <Field
            label="Periodo inicial"
            value={r.start}
            options={allowed(
              r.start,
              dates.filter((x) => x.id < r.end || !r.end),
            )}
            onChange={(start) => write({ start, end: r.end || 'auto' })}
          />
        </div>
        <div>
          <span>Hasta</span>
          <Field
            label="Periodo final"
            value={r.end}
            options={allowed(
              r.end,
              dates.filter((x) => x.id > r.start),
            )}
            onChange={(end) => write({ end, start: r.start || 'auto' })}
          />
        </div>
      </div>
      {a ? (
        <>
          <div className="pc-kpis" aria-live="polite">
            <div>
              <span>
                {r.income ? 'Importe nominal' : 'Precios acumulados'}
                {r.peer && ' · ' + q.area}
              </span>
              <strong>{asPercent(r.income ? a.nominalChange : a.priceChange)}</strong>
              <div>
                {r.income ? (
                  <>
                    {quantity(a.first.money, 2, '', true)} <MoveRight size={15} />
                    {quantity(a.last.money, 2, r.unit, true)}
                  </>
                ) : (
                  <>
                    100 <MoveRight size={15} />
                    {quantity(a.last.prices, 2, r.unit, true)}
                  </>
                )}
              </div>
            </div>
            <div>
              <span>
                {r.income ? 'Precios acumulados' : r.peer ? 'Precios · ' + r.peer : 'Importe nominal'}
              </span>
              <strong>
                {asPercent(r.income ? a.priceChange : r.peer ? a.last.reference! - 100 : 0)}
              </strong>
              <div>
                {r.income
                  ? r.basket
                  : r.peer
                    ? nameOf(d, r.peer)
                    : 'Constante en ' + quantity(100, 0, r.unit)}
              </div>
            </div>
            <div className="pc-real">
              <span>{r.income ? 'Variación real' : 'Poder de compra · ' + q.area}</span>
              <strong>{asPercent(a.realChange)}</strong>
              <div>
                {r.income ? (
                  <>
                    {quantity(a.first.capacity, 2, '', true)}
                    <MoveRight size={15} />
                    {quantity(a.last.capacity, 2, unitAtBase(r), true)}
                  </>
                ) : r.peer ? (
                  <>
                    {r.peer} · {asPercent(a.last.parallel! - 100)}
                  </>
                ) : (
                  <>
                    100 <MoveRight size={15} />
                    {quantity(a.last.real, 2, unitAtBase(r), true)}
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="pc-two">
            <article className="pc-plot">
              <div className="pc-sub">
                <h3>
                  {r.peer
                    ? 'Evolución del poder de compra'
                    : r.income
                      ? 'Importe, precios y poder de compra'
                      : 'Efecto de los precios'}
                </h3>
                <small>Base 100 · {stamp(r.start)}</small>
              </div>
              <PlotFigure
                key={[r.start, r.end, r.basis, r.price.id, r.peer].join('.')}
                view={view}
                revision={manifest.revision}
                derived={{
                  chart: a.chart,
                  title: 'Poder de compra · ' + name + ' · ' + r.basket,
                  indicators,
                }}
              />
            </article>
            <Details key={q.area + r.basis} r={r} a={a} name={name} />
          </div>
          <div className="pc-foot">
            {a.last.real! < 0.005 && (
              <p className="pc-warning" role="status">
                Con 100 unidades al cierre se compra el equivalente de menos de 0,01 unidades iniciales.
                La pérdida se aproxima al 100 %. Comprueba la escala y los cambios de moneda.
              </p>
            )}
            <p>
              <b>{r.basket}</b> · {incomeMethod(r)} {incomeLimit(r)}
            </p>
            {r.freq === 'Q' && r.start.slice(-2) !== r.end.slice(-2) && (
              <p className="pc-warning" role="status">
                Estás comparando trimestres distintos. Prueba el mismo trimestre de ambos años para
                reducir la estacionalidad.
              </p>
            )}
            <div className="pc-buttons">
              {indicators.map((m) => (
                <button
                  type="button"
                  className="ob-link"
                  key={m.id}
                  onClick={() =>
                    update({
                      ...seriesView(m.id),
                      peers: world && r.peer ? [r.peer] : [],
                      at:
                        m.freq === r.freq
                          ? r.end
                          : r.end.length === 4
                            ? r.end + '-12'
                            : r.end.slice(0, 4) + '-' + String(3 * Number(r.end[6])).padStart(2, '0'),
                    })
                  }
                >
                  {m.title}
                  <ArrowRight size={13} />
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="ob-warning" role="status">
          {r.issue}{' '}
          <button type="button" className="ob-link" onClick={reset}>
            Restablecer selección
          </button>
        </div>
      )}
      {panel === 'table' && a && (
        <Layer
          title="Detalle por periodo"
          subtitle={name + ' · ' + r.basket}
          close={() => set(undefined)}
        >
          <Breakdown r={r} />
        </Layer>
      )}
      {panel === 'sources' && (
        <Layer
          title="Poder de compra"
          subtitle={'Fuente y método · ' + name}
          close={() => set(undefined)}
        >
          <div className="pc-sources">
            <p>{incomeMethod(r)}</p>
            <p>{incomeLimit(r)}</p>
            {indicators.map((m) => (
              <section key={m.id}>
                <h3>{m.title}</h3>
                <SeriesSource catalog={d.catalog} m={m} area={q.area} />
              </section>
            ))}
          </div>
        </Layer>
      )}
    </section>
  )
}
