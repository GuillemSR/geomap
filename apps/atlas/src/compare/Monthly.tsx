import { Divider } from '../ui/Divider'
import { ArrowRight, ArrowUpRight, Info } from 'lucide-react'
import { BasisStrip } from '../research/Contrast'
import { useTable } from '../lib/data'
import { compare, go, modal, relate, useAtlas } from '../lib/store'
import { countryName, number } from '../lib/model'
import type { GasData } from '../lib/model'
import { gasAccount } from '../lib/queries'
import type { MonthlyGas } from '../lib/monthly'
import { monthlyAccount, percent, volume, isMonthlyReporter, measures } from '../lib/monthly'
import { Loading } from '../ui/common'
import { Choice } from '../ui/Choice'
import { GasMap } from './GasMap'
import { TopicSelect } from './Compare'
import { countriesOptions } from './compareData'
import './monthly.css'

const years = Array.from({ length: 7 }, (_, i) => ({ key: String(2025 - i), label: String(2025 - i) }))
type Account = ReturnType<typeof monthlyAccount>

function MonthlyChart({ account }: { account: Account }) {
  const { rows, index, measure } = account
  const peak = Math.max(1, ...rows.map((row) => row.amount[measure] ?? 0))
  const tick = 10 ** Math.floor(Math.log10(peak))
  const max = Math.ceil(peak / tick) * tick
  return (
    <section className="monthly-chart">
      <div className="closeable">
        <h2>
          {measures[measure]} · {account.year}
        </h2>
        <button className="text-button" disabled={!index} onClick={() => compare({ monthlyPeriod: 0 })}>
          Ver los doce meses
        </button>
      </div>
      <p>Millones de m³ del socio seleccionado. Elige un mes para consultar la cuota de ese periodo.</p>
      <div className="monthly-columns" role="group" aria-label="Volumen por mes">
        <div className="monthly-scale" aria-hidden>
          <span>{number(max / 1000, 3)}</span>
          <span>{number(max / 2000, 3)}</span>
          <span>0</span>
        </div>
        {rows.map((row) => {
          const value = row.amount[measure]
          const label = volume(value)
          const active = index === row.month
          return (
            <button
              key={row.month}
              aria-pressed={active}
              title={row.label + ' · ' + label}
              aria-label={
                row.label.slice(0, 3) + ' · ' + label + (value === null ? '' : ' millones de m³')
              }
              aria-description={row.label + ' de ' + account.year}
              onClick={() => compare({ monthlyPeriod: active ? 0 : row.month })}
            >
              {value === null ? (
                <span aria-hidden className="missing">
                  —
                </span>
              ) : (
                <i
                  style={{ height: Math.max(0.75, (100 * value) / max) + '%' }}
                  className={value === 0 ? 'empty-volume' : ''}
                />
              )}
              <span>{row.label.slice(0, 3)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Reconciliation({ account }: { account: Account }) {
  const { data } = useTable<GasData>(
    useAtlas((s) => s.data.manifest),
    'gas',
    account.year <= 2024,
  )
  const { partner, reporter, year, values } = account
  const monthly = values[0].value
  const annual = data ? gasAccount(data, reporter, year, false).observations(partner)?.value : undefined
  const total =
    monthly === null
      ? 'No se dispone de doce totales mensuales.'
      : `Los doce totales mensuales suman ${volume(monthly)} millones de m³.`
  return (
    <div className="monthly-jump">
      <span>
        {total}{' '}
        {annual === undefined
          ? year > 2024
            ? 'La serie anual disponible termina en 2024.'
            : ''
          : `La estadística anual publica ${volume(annual)} millones de m³ para este socio. Las definiciones y revisiones pueden diferir.`}
      </span>
      {annual !== undefined && (
        <button
          className="text-button"
          onClick={() =>
            compare({
              topic: 'gas',
              reporter,
              partner,
              gasYear: year,
              external: false,
              showNetwork: false,
              gasMetric: 'ratio',
              camera: null,
            })
          }
        >
          Consultar serie anual
          <ArrowUpRight />
        </button>
      )}
    </div>
  )
}

function Analysis({ gas }: { gas: MonthlyGas }) {
  const reg = useAtlas((s) => s.data.countries)
  const c = useAtlas((s) => s.scene.comparison)
  const enabled = useAtlas((s) => !!s.data.manifest.files.voyages)
  const view = monthlyAccount(gas, c)
  const { reporter, partner, chosen, rows, index, measure, year } = view
  function selectReporter(key: string) {
    if (!isMonthlyReporter(key)) return
    const next = Object.hasOwn(gas.series[key], partner) ? partner : 'DZA'
    compare({ monthlyReporter: key, monthlyPartner: next, camera: null })
  }
  const partners = view.partners.includes(partner) ? view.partners : [partner, ...view.partners]
  return (
    <>
      <div className="comparison-title">
        <h1 className="duo-title">
          <Choice
            label="Socio mensual"
            options={countriesOptions(reg, partners)}
            value={partner}
            onChange={(monthlyPartner) => compare({ monthlyPartner, camera: null })}
          />
          <ArrowRight />
          <Choice
            label="Declarante mensual"
            options={countriesOptions(reg, Object.keys(gas.series))}
            value={reporter}
            onChange={selectReporter}
          />
        </h1>
        <span className="separator" />
        <TopicSelect />
        <Choice
          label="Año de entradas"
          className="edition-tag"
          options={years}
          value={String(year)}
          onChange={(key) => compare({ monthlyYear: Number(key) })}
        />
      </div>
      <BasisStrip />
      <div className="comparison-grid market">
        <Divider desk="compare" />
        <GasMap
          reporter={reporter}
          partner={partner}
          value={chosen.value}
          caption={
            chosen.value === null
              ? 'Serie incompleta'
              : chosen.value === 0
                ? 'Volumen nulo'
                : chosen.title + ' · Relación estadística'
          }
        />
        <section className="market-panel monthly-stat">
          <div className="closeable">
            <h2>Cuota de {countryName(reg, partner)}</h2>
            <button className="icon-btn" onClick={() => modal('sources')} aria-label="Cálculo mensual">
              <Info />
            </button>
          </div>
          <div className="monthly-switch">
            {view.values.map((v) => (
              <button
                key={v.key}
                aria-pressed={v.key === measure}
                onClick={() => compare({ monthlyMeasure: v.key })}
              >
                {v.key === 'lng' ? 'GNL' : v.key === 'other' ? 'No licuado' : 'Total'}
              </button>
            ))}
          </div>
          <strong className="headline-stat">{percent(chosen.quota)}</strong>
          <p>
            {view.period} · {chosen.title}
            {chosen.provisional ? ' · Provisional' : ''}
          </p>
          <dl className="monthly-stats">
            <div>
              <dt>Volumen del socio</dt>
              <dd>
                {volume(chosen.value)}
                {chosen.value !== null ? ' mill. m³' : ''}
              </dd>
            </div>
            <div>
              <dt>Total del declarante</dt>
              <dd>
                {volume(chosen.total)}
                {chosen.total !== null ? ' mill. m³' : ''}
              </dd>
            </div>
            <div>
              <dt>Meses válidos</dt>
              <dd>
                {chosen.coverage}/{view.months} del socio · {chosen.denominators}/{view.months} del total
              </dd>
            </div>
          </dl>
          {view.conflict && (
            <p className="series-warning">
              El GNL supera al gas total en algún mes. Se omite la diferencia afectada.
            </p>
          )}
          {reporter === 'EU27' && <p>La UE-27 incluye las entradas entre Estados miembros.</p>}
          <button className="chart-note" onClick={() => modal('sources')}>
            El total incluye GNL. El gas no licuado se calcula por diferencia. El socio puede ser el
            último expedidor.
            <Info />
          </button>
        </section>
      </div>
      <MonthlyChart account={view} />
      <Reconciliation account={monthlyAccount(gas, { ...c, monthlyPeriod: 0 })} />
      <section className="compare-table monthly-table">
        <header>
          <h2>
            Entradas declaradas <small>Millones de m³</small>
          </h2>
        </header>
        <table className="research-table">
          <thead>
            <tr>
              <th>Mes</th>
              <th>Gas total</th>
              <th>GNL</th>
              <th>No licuado</th>
              <th>Total de referencia</th>
              <th>Cuota</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.month}
                aria-selected={row.month === index}
                onClick={() => compare({ monthlyPeriod: index === row.month ? 0 : row.month })}
              >
                <td>
                  <button>{row.label}</button>
                </td>
                <td>{volume(row.amount.all)}</td>
                <td>{volume(row.amount.lng)}</td>
                <td>{volume(row.amount.other)}</td>
                <td>{volume(row.total[measure])}</td>
                <td>{percent(row.quota)}</td>
                <td>
                  {row.conflict
                    ? 'Incoherencia'
                    : row.amount[measure] === null || row.total[measure] === null
                      ? 'Incompleto'
                      : row.flags
                        ? 'Provisional'
                        : 'Publicado'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {enabled &&
          year >= 2020 &&
          year <= 2024 &&
          reporter !== 'EU27' &&
          partner !== reporter &&
          reg[partner] && (
            <button
              className="text-button relation-branch"
              onClick={() =>
                relate({
                  tab: 'energy',
                  energy: 'lng',
                  origin: partner,
                  destination: reporter,
                  voyageYear: year,
                  voyageMonth: c.monthlyPeriod,
                  voyage: '',
                  confidence: 1,
                  sailing: -1,
                  landing: -1,
                })
              }
            >
              Contrastar con llegadas de GNL <ArrowUpRight />
            </button>
          )}
        <p className="method">
          La cuota es el porcentaje de {chosen.title.toLocaleLowerCase('es')} del socio en el total de la
          misma categoría del declarante. El gas no licuado es la diferencia G3000 − G3200. Se requieren
          los dos valores del mes. Una raya en el gráfico indica falta de observación válida y una marca
          en la base indica cero.
        </p>
      </section>
    </>
  )
}

export function MonthlyCompare() {
  const manifest = useAtlas((s) => s.data.manifest)
  const enabled = !!manifest.files.monthly
  const { data, error, retry } = useTable<MonthlyGas>(manifest, 'monthly', enabled)
  if (!enabled)
    return (
      <div className="load-error">
        Esta edición conserva únicamente la serie anual.{' '}
        <button className="link-btn" onClick={() => go('compare', 'gas')}>
          Abrir serie anual
        </button>
      </div>
    )
  if (error)
    return (
      <div className="load-error">
        No se han podido verificar los datos mensuales.{' '}
        <button className="link-btn" onClick={retry}>
          Reintentar
        </button>{' '}
        <TopicSelect />
      </div>
    )
  return data ? <Analysis gas={data} /> : <Loading>Preparando el desglose mensual…</Loading>
}
