import { Divider } from '../ui/Divider'
import { useMemo } from 'react'
import { BasisStrip } from '../research/Contrast'
import { ArrowRight, ArrowUpRight, Info } from 'lucide-react'
import { useTable } from '../lib/data'
import { compare, focusEntity, go, modal, relate, useAtlas } from '../lib/store'
import { countryName, MEDGAZ, number } from '../lib/model'
import type { GasData } from '../lib/model'
import { gasAccount, isUnion as unionCode } from '../lib/queries'
import { Loading } from '../ui/common'
import { Choice } from '../ui/Choice'
import { TopicSelect } from './Compare'
import { GasMembers, UnionNote } from './GasMembers'
import { GasHistory } from './GasHistory'
import { countriesOptions } from './compareData'
import { GasMap } from './GasMap'
import { Suppliers } from './Suppliers'
import { isMonthlyReporter } from '../lib/monthly'

function GasAnalysis({ gas }: { gas: GasData }) {
  const data = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const reg = data.countries
  const reporter = c.reporter
  const isUnion = unionCode(reporter)
  const account = gasAccount(gas, reporter, c.gasYear, c.external)
  const { partners, total, internal, original, sourceBreak, historic, members } = account
  const excluded = account.useExternal && members.includes(c.partner)
  const selected = account.observations(c.partner)
  const partner = c.partner
  const label = countryName(reg, partner)
  const partnerChoices = useMemo(
    () =>
      Array.from(new Set(Object.values(gas.series[reporter]).flatMap(Object.keys))).filter(
        (k) => k !== 'TOTAL' && (!isUnion || !c.external || !members.includes(k)),
      ),
    [gas, reporter, isUnion, c.external, members],
  )
  const origins = countriesOptions(reg, partnerChoices)
  if (origins.length && !partnerChoices.includes(partner))
    origins.unshift({ key: partner, label, disabled: true })
  const reporters = countriesOptions(reg, Object.keys(gas.series)).map((o) =>
    o.key === 'EU27'
      ? { ...o, label: 'Unión Europea · 27 fijos' }
      : o.key === 'EUH'
        ? { ...o, label: 'UE histórica · miembros al cierre' }
        : o,
  )
  const relation = reporter === 'ESP' && partner === 'DZA'
  const network = data.byId.get(MEDGAZ)
  const yearOptions = Object.keys(gas.series[reporter])
    .reverse()
    .map((key) => ({ key, label: key }))
  function choose(reporter: string, external = c.external) {
    const row = gasAccount(gas, reporter, c.gasYear, external)
    const series = gas.series[reporter]
    const candidates = Object.values(series)
      .flatMap(Object.keys)
      .filter((k) => k !== 'TOTAL' && (!row.useExternal || !row.members.includes(k)))
    const partner = candidates.includes(c.partner)
      ? c.partner
      : (row.partners[0]?.key ?? candidates[0] ?? 'NSP')
    compare({ reporter, partner, camera: null, external, showNetwork: false })
  }
  function select(partner: string) {
    compare({ partner, camera: null, showNetwork: false })
  }
  const visiblePartners = partners.slice(0, 5)
  if (selected?.value && !visiblePartners.some((p) => p.key === selected.key))
    visiblePartners[4] = selected
  return (
    <>
      <div className="comparison-title">
        <h1 className="duo-title">
          {partnerChoices.length ? (
            <Choice label="Origen del gas" options={origins} value={partner} onChange={select}>
              {label}
            </Choice>
          ) : (
            <span>Sin orígenes</span>
          )}
          <ArrowRight />
          <Choice label="Territorio importador" options={reporters} value={reporter} onChange={choose}>
            {countryName(reg, reporter)}
          </Choice>
        </h1>
        <span className="separator" />
        <TopicSelect />
        <Choice
          className="edition-tag"
          label="Año de importación"
          options={yearOptions}
          value={String(c.gasYear)}
          onChange={(y) => compare({ gasYear: Number(y) })}
        />
        <button className="text-button supplier-link" onClick={() => go('compare', 'suppliers')}>
          Comparar dos años
          <ArrowUpRight />
        </button>
      </div>
      <BasisStrip />
      <div className="comparison-grid market">
        <Divider desk="compare" />
        <GasMap
          reporter={reporter}
          partner={partner}
          value={selected?.value}
          cohort={isUnion ? members : undefined}
        />
        <section className="market-panel">
          <div className="closeable">
            <h2>
              {partnerChoices.length
                ? 'Cuota de ' + label + ' por volumen'
                : 'Sin importaciones registradas'}
            </h2>
            <button
              className="icon-btn"
              onClick={() => modal('sources')}
              title="Consultar el cálculo"
              aria-label="Consultar el cálculo"
            >
              <Info />
            </button>
          </div>
          <button className="headline-stat" onClick={() => modal('sources')}>
            {excluded
              ? 'Socio interno'
              : selected?.ratio != null
                ? number(selected.ratio, 2) + ' %'
                : total
                  ? 'Sin dato'
                  : 'No calculable'}
          </button>
          <p>
            {excluded
              ? `${label} pertenecía al grupo al cierre de ${c.gasYear}. Sus intercambios están excluidos.`
              : selected
                ? `${number(selected.value / 1000, 3)} de ${number((total ?? 0) / 1000, 3)} millones de m³ en ${c.gasYear}.`
                : total
                  ? `Esta edición no incluye una observación con este origen en ${c.gasYear}.`
                  : 'El total publicado es cero o no está disponible.'}
          </p>
          {isUnion && (
            <label className="check">
              <input
                type="checkbox"
                checked={c.external}
                onChange={() => choose(reporter, !c.external)}
              />
              Excluir intercambios entre los {members.length} miembros
            </label>
          )}
          {sourceBreak && (
            <p className="series-warning">Bélgica presenta una ruptura de serie en 2017.</p>
          )}
          <div className="rankings">
            {visiblePartners.map((p) => (
              <button key={p.key} aria-pressed={p.key === partner} onClick={() => select(p.key)}>
                <span>{countryName(reg, p.key)}</span>
                <i>
                  <b style={{ width: `${(p.value / partners[0].value) * 100}%` }} />
                </i>
                <strong>{p.ratio === null ? 'No calculable' : number(p.ratio, 2) + ' %'}</strong>
              </button>
            ))}
          </div>
          <button className="chart-note" onClick={() => modal('sources')}>
            Gas natural por tubería y gas licuado, agregados. El origen declarado no demuestra la ruta
            física.
            <Info />
          </button>
        </section>
      </div>
      {isUnion && <UnionNote account={account} />}
      {data.manifest.files.monthly && isMonthlyReporter(reporter) && c.gasYear >= 2019 && (
        <div className="monthly-jump">
          <span>
            El registro mensual distingue el gas natural licuado (GNL). La suma de los meses puede diferir
            de la serie anual.
          </span>
          <button
            className="text-button"
            onClick={() =>
              compare({
                topic: 'monthly',
                monthlyPartner: partner,
                monthlyReporter: reporter,
                monthlyYear: c.gasYear,
                monthlyMeasure: 'all',
                monthlyPeriod: 0,
                camera: null,
              })
            }
          >
            Contrastar con la serie mensual
            <ArrowUpRight />
          </button>
        </div>
      )}
      <GasHistory gas={gas} />
      <GasMembers gas={gas} />
      <section className="compare-table">
        <header>
          <h2>Orígenes de las importaciones</h2>
          <span className="spacer" />
          {relation && network && (
            <button className="text-button" onClick={() => focusEntity(network, true)}>
              Investigar Medgaz
              <ArrowUpRight />
            </button>
          )}
        </header>
        <table className="research-table">
          <thead>
            <tr>
              <th>Origen</th>
              <th>Código Eurostat</th>
              <th>Millones de m³</th>
              <th>Cuota</th>
              <th>Fuente</th>
            </tr>
          </thead>
          <tbody>
            {partners.map((p) => (
              <tr key={p.key} aria-selected={partner === p.key} onClick={() => select(p.key)}>
                <td>
                  <button>{countryName(reg, p.key)}</button>
                </td>
                <td>{gas.codes[p.key]}</td>
                <td>{number(p.value / 1000, 3)}</td>
                <td>{p.ratio === null ? 'No calculable' : number(p.ratio, 2) + ' %'}</td>
                <td>Eurostat · {c.gasYear}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.manifest.files.market &&
          c.gasYear >= 2022 &&
          !historic &&
          /^[A-Z]{3}$/.test(partner) &&
          reporter !== partner &&
          reg[partner] &&
          !(reporter === 'EU27' && gas.members.includes(partner)) && (
            <button
              className="text-button relation-branch"
              onClick={() =>
                relate({
                  tab: 'trade',
                  market: reporter,
                  peer: partner,
                  side: 'imports',
                  year: c.gasYear,
                  product: 'GAS',
                  additional: [],
                })
              }
            >
              Contrastar el valor comercial en BACI <ArrowUpRight />
            </button>
          )}
        <p className="method">
          Se muestran las filas con volumen positivo.{' '}
          {isUnion && c.external
            ? `Total del grupo (${number((original ?? 0) / 1000, 3)}) menos compras internas (${number(internal / 1000, 3)}). `
            : ''}
          Las cuotas se calculan sobre el total publicado y pueden diferir de la suma por redondeo.{' '}
          {isUnion && !historic && 'La composición de la UE-27 se mantiene fija en toda la serie.'}
        </p>
      </section>
    </>
  )
}

export function GasCompare() {
  const manifest = useAtlas((s) => s.data.manifest)
  const reporter = useAtlas((s) => s.scene.comparison.reporter)
  const paired = useAtlas((s) => s.scene.comparison.topic === 'suppliers')
  const { data, error, retry } = useTable<GasData>(manifest, 'gas')
  if (error)
    return (
      <div className="load-error">
        No se han podido verificar las series de Eurostat.{' '}
        <button className="link-btn" onClick={retry}>
          Reintentar
        </button>{' '}
        <TopicSelect />
      </div>
    )
  if (data && !Object.hasOwn(data.series, reporter))
    return (
      <div className="load-error" role="status">
        Esta edición no contiene el grupo o el declarante solicitado.{' '}
        <button
          className="link-btn"
          onClick={() => compare({ reporter: 'ESP', partner: 'DZA', camera: null })}
        >
          Ver España y Argelia
        </button>{' '}
        <TopicSelect />
      </div>
    )
  return data ? (
    paired ? (
      <Suppliers gas={data} />
    ) : (
      <GasAnalysis gas={data} />
    )
  ) : (
    <Loading>Preparando las series de Eurostat…</Loading>
  )
}
