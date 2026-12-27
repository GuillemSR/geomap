import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  ChartNoAxesColumn,
  ChevronDown,
  Download,
  Info,
  TableProperties,
} from 'lucide-react'
import type { GasData, MineralData } from '../lib/model'
import { countryName, number } from '../lib/model'
import { useTable } from '../lib/data'
import { change, modal, notify, panel, setUI, state, useAtlas } from '../lib/store'
import { initial } from '../lib/scene'
import type { Comparison } from '../lib/scene'
import { connections, gasPeriod, inventory, productionPeriod, resources } from '../lib/territory'
import type { GasRelation } from '../lib/territory'
import { leadMarket } from '../relations/launch'
import { inspectCountry } from '../lib/statistics'
import { Close } from '../ui/common'
import './profile.css'

function openComparison(patch: Partial<Comparison>) {
  setUI({ dialog: null, panel: null, resultIds: undefined })
  change({ mode: 'compare', comparison: { ...state().scene.comparison, camera: null, ...patch } })
}

function GasList({ title, rows }: { title: string; rows: GasRelation[] }) {
  const reg = useAtlas((s) => s.data.countries)
  const [all, seeAll] = useState(false)
  if (!rows.length) return null
  return (
    <section className="profile-block">
      <h3>{title}</h3>
      <p>Eurostat · {gasPeriod} · Millones de m³</p>
      <div className="profile-list">
        {(all ? rows : rows.slice(0, 3)).map((row) => (
          <button
            key={row.key}
            className="profile-row"
            onClick={() =>
              openComparison({
                topic: 'gas',
                reporter: row.reporter,
                partner: row.partner,
                external: true,
                gasYear: gasPeriod,
                showNetwork: false,
                gasMetric: 'ratio',
              })
            }
            title={countryName(reg, row.partner) + ' → ' + countryName(reg, row.reporter)}
          >
            <span>
              {countryName(reg, row.key)}
              <small>
                {row.ratio === null
                  ? 'Sin cuota'
                  : number(row.ratio, 2) + ' % de lo importado por ' + countryName(reg, row.reporter)}
              </small>
            </span>
            <b>{number(row.value / 1000, 3)}</b>
            <ArrowUpRight />
          </button>
        ))}
      </div>
      {rows.length > 3 && (
        <button className="text-button profile-fold" aria-expanded={all} onClick={() => seeAll(!all)}>
          {all ? 'Mostrar menos' : 'Ver los ' + rows.length + ' registros'}
          <ChevronDown />
        </button>
      )}
    </section>
  )
}

export function CountryProfile({ code }: { code: string }) {
  const data = useAtlas((s) => s.data)
  const country = data.countries[code]
  const gas = useTable<GasData>(data.manifest, 'gas')
  const minerals = useTable<MineralData>(data.manifest, 'minerals')
  const stock = useMemo(() => inventory(data, code), [data, code])
  const trade = useMemo(() => (gas.data ? connections(gas.data, code) : null), [code, gas.data])
  const ores = useMemo(
    () => (minerals.data ? resources(minerals.data, code) : null),
    [minerals.data, code],
  )
  const [all, display] = useState(false)
  const comparePower = (fuel = '') => {
    const pair = state().scene.comparison
    const b = [pair.a, pair.b, 'ESP', 'PRT'].find(
      (other) => other !== code && data.plants.some((p) => p.country === other),
    )!
    openComparison({
      topic: 'power',
      a: code,
      b,
      fuel,
      linked: false,
      inView: false,
      area: null,
      marked: [],
      list: 'all',
      sort: initial.comparison.sort,
      desc: false,
    })
  }
  const exportFacts = async () => {
    if (!gas.data || !minerals.data) return
    try {
      const { asFile, csv, exportProfile } = await import('../lib/exports')
      const rows = exportProfile(data, code, gas.data, minerals.data)
      asFile(
        new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' }),
        `geomap-${code}-${data.manifest.revision}.csv`,
      )
      notify('Ficha de ' + country.name + ' preparada.')
    } catch {
      notify('No se pudo descargar la ficha. Comprueba los archivos de la instalación.')
    }
  }
  const hasTrade = !!trade && (trade.origins.length > 0 || trade.destinations.length > 0)
  return (
    <aside aria-label="Ficha de país" className="inspector country-profile" id="atlas-inspector">
      <div className="closeable">
        <p className="eyebrow">
          {country.region}
          <span>/</span>
          {code}
        </p>
        <button
          className="icon-btn profile-source"
          onClick={() => modal('sources')}
          title="Fuentes del país"
          aria-label="Fuentes del país"
        >
          <Info />
        </button>
        <Close label="Cerrar ficha de país" onClick={() => change({ profile: false })} />
      </div>
      <h2 tabIndex={-1} id="profile-title">
        {country.name}
      </h2>
      <p className="profile-intro">Totales del territorio, independientes de los filtros del mapa.</p>
      {data.manifest.files['ob-catalog'] && (
        <div className="profile-statistics">
          <button type="button" onClick={() => void inspectCountry(code, 'observatory')}>
            Datos nacionales <ArrowUpRight size={14} />
          </button>
          <button type="button" onClick={() => void inspectCountry(code, 'laboratory')}>
            Investigar <ArrowUpRight size={14} />
          </button>
        </div>
      )}
      <div className="profile-stock">
        <div>
          <b>{number(stock.plants)}</b>
          <span>{stock.plants === 1 ? 'Central' : 'Centrales'}</span>
        </div>
        <div>
          <b>{number(stock.ports)}</b>
          <span>{stock.ports === 1 ? 'Puerto' : 'Puertos'}</span>
        </div>
        <button
          className="icon-btn"
          onClick={() => panel('table')}
          aria-label="Ver resultados filtrados"
          title="Ver resultados filtrados"
        >
          <TableProperties />
        </button>
      </div>
      {data.manifest.files.market && (
        <div className="profile-controls profile-trade">
          <button className="text-button" onClick={() => void leadMarket('ALL', code)}>
            Importaciones <ArrowUpRight />
          </button>
          <button className="text-button" onClick={() => void leadMarket('ALL', code, 'exports')}>
            Exportaciones <ArrowUpRight />
          </button>
        </div>
      )}
      {!!stock.plants && (
        <section className="profile-block">
          <h3>Potencia histórica</h3>
          <p>WRI · 2021 · {number(stock.capacity, 2)} MW registrados</p>
          <div className="profile-list">
            {(all ? stock.mix : stock.mix.slice(0, 3)).map((r) => (
              <button
                key={r.key}
                className="profile-row mix-row"
                title={'Comparar ' + r.label}
                onClick={() => comparePower(r.key)}
              >
                <span>{r.label}</span>
                <b>{number(r.mw, 2)} MW</b>
                <ArrowUpRight />
                <i aria-hidden>
                  <span style={{ width: (r.ratio ?? 0) + '%' }} />
                </i>
              </button>
            ))}
          </div>
          <div className="profile-controls">
            <button className="text-button" aria-label="Comparar potencia" onClick={() => comparePower()}>
              <ChartNoAxesColumn />
              Comparar
            </button>
            {stock.mix.length > 3 && (
              <button
                className="text-button profile-fold"
                aria-expanded={all}
                onClick={() => display(!all)}
              >
                {all ? 'Ver menos' : 'Ver todas (' + stock.mix.length + ')'}
                <ChevronDown />
              </button>
            )}
          </div>
        </section>
      )}
      {!!ores?.length && (
        <section className="profile-block">
          <h3>Extracción minera</h3>
          <p>USGS · {productionPeriod} · Estimación nacional</p>
          <div className="profile-list">
            {ores.map((r) => (
              <button
                key={r.mineral}
                className="profile-row"
                onClick={() =>
                  openComparison({
                    topic: 'minerals',
                    mineral: r.mineral,
                    process: 'mine',
                    mineralYear: productionPeriod,
                    producer: code,
                    reference: r.reference,
                  })
                }
              >
                <span>
                  {r.title}
                  <small>{number(r.ratio!, 2)} % mundial</small>
                </span>
                <b>
                  {number(r.value)} {r.unit}
                </b>
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </section>
      )}
      {trade && (
        <>
          <GasList title="Orígenes del gas importado" rows={trade.origins} />
          <GasList title="Destinos del gas en la UE" rows={trade.destinations} />
        </>
      )}
      {hasTrade && (
        <p className="profile-context">
          Los volúmenes incluyen gas licuado y por tubería. Cada cuota usa el total del país importador.
        </p>
      )}
      <div className="profile-foot">
        {(!ores && !minerals.error) || (!trade && !gas.error) ? (
          <p role="status">Comprobando datos nacionales…</p>
        ) : null}
        {minerals.error && (
          <button className="text-button" onClick={minerals.retry}>
            Reintentar carga de minerales
          </button>
        )}
        {gas.error && (
          <button className="text-button" onClick={gas.retry}>
            Reintentar carga del gas
          </button>
        )}
        {ores && !ores.length && (
          <p>El USGS no desglosa este territorio en los cinco minerales seleccionados.</p>
        )}
        {trade && !hasTrade && (
          <p>Sin relaciones de gas con volumen positivo en esta muestra europea de {gasPeriod}.</p>
        )}
        <p>
          Los recuentos se limitan al inventario. La ausencia de registros no acredita ausencia de
          actividad.
        </p>
        <div className="profile-controls">
          <button className="text-button" onClick={() => modal('sources')}>
            <Info />
            Ver fuentes
          </button>
          <button className="text-button" disabled={!gas.data || !minerals.data} onClick={exportFacts}>
            <Download />
            Ficha CSV
          </button>
        </div>
      </div>
    </aside>
  )
}
