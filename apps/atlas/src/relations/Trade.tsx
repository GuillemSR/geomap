import { productMeta, type GoodsCatalog } from '../goods/packets'
import { startGoods } from '../goods/config'
import { Divider } from '../ui/Divider'
import { useShallow } from 'zustand/react/shallow'
import { memo, useMemo, useState } from 'react'
import { ArrowDownUp, ArrowLeftRight, ChevronRight } from 'lucide-react'
import { useTable } from '../lib/data'
import { countryName, normalize, number } from '../lib/model'
import type { Coord } from '../lib/model'
import { change, relate, useAtlas } from '../lib/store'
import { tradeArc } from '../map/geography'
import type { Mark, Route } from '../map/geography'
import type { Option } from '../ui/Choice'
import {
  Block,
  Columns,
  Fraction,
  Jump,
  Method,
  Metric,
  Pending,
  RelationMap,
  SearchBox,
  Segment,
  Selector,
} from './components'
import { switchRelationTab } from './launch'
import { blue, rust, anchor, byName, frame, marker } from './geography'
import { eu27, member, startRelations } from './config'
import type { Relations } from './config'
import type { Grid } from './energy'
import { toLng, zonePair, reverse } from './energy'
import type { Account, Market, TradeTable } from './trade'
import {
  availableTrade,
  dollars,
  flipped,
  historical,
  imports,
  money,
  nextProduct,
  parties,
  percent,
  share,
  stress,
  switchParty,
  tradeSeries,
} from './trade'
import { ProductMatrix } from './ProductMatrix'
import { GasContrast } from './GasContrast'
import { jumpPoint, observationFor } from '../corridors/launch'
import { pointLabels } from '../corridors/config'
import { NetworkStudy } from './NetworkStudy'
import { networkAccount, networkFilter } from './indirect'
import { ExposureControls, ExposureDetails, ExposureMetrics } from './Exposure'
import { AssemblyJump, Diplomacy } from './Assembly'

// Opening, ordering or filtering the matrix must not rebuild the map,
// options or the trade history. The matrix subscribes to its own controls.
function useTradeQuery() {
  return useAtlas(
    useShallow((s) => ({
      ...s.scene.relations,
      matrix: false,
      sectorGroup: '',
      sortMatrix: 'share' as const,
    })),
  )
}

const TradeToolbar = memo(function TradeToolbar({
  catalogue,
  table,
  query: r,
}: {
  catalogue: Market
  table: TradeTable
  query: Relations
}) {
  const reg = useAtlas((s) => s.data.countries)
  const groups: Record<string, Option[]> = { Agregados: [], Energía: [] }
  for (const [key, [title, group]] of Object.entries(catalogue.products)) {
    ;(groups[group] ??= []).push({
      key,
      label: `${title}${/^\d+$/.test(key) ? ' · ' + key : key.startsWith('H') ? ' · HS92' : ''}`,
    })
  }
  const codes = useMemo(() => {
    const { markets, peers } = availableTrade(table[r.year] ?? [], r.side, r.market)
    const all = byName(reg, ['EU27', ...catalogue.areas])
    const ranked = (seen: Set<string>) =>
      all
        .map((o) => ({ ...o, label: o.label + (seen.has(o.key) ? '' : ' · s/d') }))
        .sort((a, b) => +seen.has(b.key) - +seen.has(a.key))
    return { markets: ranked(markets), peers: ranked(peers) }
  }, [table, reg, catalogue, r.year, r.side, r.market])
  const inbound = imports(r)
  return (
    <div className="rd-bar rd-trade-bar">
      <Selector
        label="Producto"
        className="rd-product"
        options={[]}
        groups={groups}
        value={r.product}
        change={(k) => relate(nextProduct(r, k))}
      />
      <Selector
        label="Año"
        options={Object.keys(table)
          .reverse()
          .map((key) => ({ key, label: key }))}
        value={r.year}
        change={(k) => relate({ year: +k })}
      />
      <Selector
        label="Perspectiva"
        options={[
          { key: 'imports', label: 'Importaciones' },
          { key: 'exports', label: 'Exportaciones' },
        ]}
        value={r.side}
        change={(k) => relate({ side: k as Relations['side'], additional: [] })}
      />
      <Selector
        label={inbound ? 'Importador' : 'Exportador'}
        options={codes.markets}
        value={r.market}
        change={(k) => relate(switchParty(r, 'market', k))}
      />
      <button
        className="rd-swap"
        title="Ver la misma operación desde el socio"
        aria-label="Cambiar al punto de vista del socio"
        onClick={() => relate(flipped(r))}
      >
        <ArrowLeftRight />
      </button>
      <Selector
        label={inbound ? 'Proveedor' : 'Destino'}
        options={codes.peers}
        value={r.peer}
        change={(k) => relate(switchParty(r, 'peer', k))}
      />
    </div>
  )
})

const TradeMap = memo(function TradeMap({
  account,
  query: r,
  network,
  group,
}: {
  account: Account
  query: Relations
  network: boolean
  group: boolean
}) {
  const reg = useAtlas((s) => s.data.countries)
  const market = anchor(reg, r.market)
  const name = (key: string) => countryName(reg, key)
  const points: Mark[] = [],
    routes: Route[] = []
  const [src, dst] = parties(r)
  const cohort = group ? [r.peer, ...r.additional] : [r.peer]
  const company = account.rows
    .filter((row, i) => cohort.includes(row.country) || (network && i < 8))
    .reverse()
  if (market) points.push(marker(r.market, name(r.market), market, blue, 8))
  let shown = 0,
    drawn = 0
  if (market)
    for (const row of company) {
      const location = anchor(reg, row.country)
      if (!location) continue
      const focused = row.country === r.peer
      const critical = cohort.includes(row.country)
      const source: Coord = imports(r) ? location : market
      const target: Coord = imports(r) ? market : location
      const color = critical ? rust : blue
      const label = `${name(row.country)} · ${dollars(row.amount)} · ${percent(row.share)}`
      points.push(
        marker(
          row.country,
          row.country === 'EU27' ? 'UE-27' : label,
          location,
          color,
          focused ? 8 : 4 + Math.sqrt(row.share) * 4,
        ),
      )
      routes.push({
        id: row.country,
        label,
        type: 'trade',
        color,
        width: focused ? 3.5 : 1 + 3 * Math.sqrt(row.share),
        opacity: critical ? 1 : 0.66,
        path: tradeArc(source, target),
      })
      shown++
      drawn += row.share
    }
  const coords = routes.flatMap((q) => q.path)
  if (!coords.length)
    for (const code of [r.market, r.peer]) {
      const pt = anchor(reg, code)
      if (pt) coords.push(pt)
    }
  const pick = (key: string) => {
    if (key !== r.market && account.rows.some((row) => row.country === key))
      relate({ peer: key, additional: [] })
  }
  return (
    <RelationMap
      symbolLabels={[r.market, r.peer, ...points.map((q) => q.id)]}
      countries={[src, dst]}
      cohort={account.bloc ? eu27 : undefined}
      target={frame(coords, 50)}
      features={points}
      active={r.peer}
      routes={routes}
      onPick={(hit) => pick(hit.ids[0])}
      onRegion={pick}
      legend={
        <span>
          <i className="rd-key" />{' '}
          {shown
            ? `${shown} de ${account.rows.length} socios · ${percent(drawn, 2)} del valor · esquema`
            : 'Sin enlace cartografiable'}
        </span>
      }
      tools={
        <Segment
          label="Extensión del mapa"
          options={[
            { key: 'all', label: 'Red' },
            { key: 'pair', label: cohort.length > 1 ? 'Grupo' : 'Par' },
          ]}
          value={network ? 'all' : 'pair'}
          change={(k) => relate({ network: k === 'all' })}
        />
      }
    />
  )
})

function Partners({ account }: { account: Account }) {
  const r = useTradeQuery()
  const reg = useAtlas((s) => s.data.countries)
  const [query, filter] = useState('')
  const [order, sort] = useState(false)
  const inbound = imports(r)
  const normalized = normalize(query)
  const name = (key: string) => countryName(reg, key)
  const rows = account.rows.filter((row) =>
    normalize(`${name(row.country)} ${row.country}`).includes(normalized),
  )
  if (order) rows.sort((a, b) => b.otherShare - a.otherShare || b.amount - a.amount)
  return (
    <Block
      className="rd-partners"
      title={`${inbound ? 'Proveedores' : 'Destinos'} · ${account.rows.length}`}
      extra={<SearchBox value={query} change={filter} label="Buscar socio" />}
    >
      <div className="rd-columns-head">
        <span>Socio</span>
        <button aria-pressed={!order} onClick={() => sort(false)}>
          Valor <ArrowDownUp />
        </button>
        <span>Cuota</span>
        <button
          aria-pressed={order}
          onClick={() => sort(true)}
          title={
            inbound
              ? 'Parte de sus exportaciones que compra el mercado elegido'
              : 'Parte de sus importaciones que vende el mercado elegido'
          }
        >
          Recíproca <ArrowDownUp />
        </button>
      </div>
      <div className="rd-rank-list" role="group" aria-label="Socios comerciales">
        {rows.map((v) => (
          <button
            key={v.country}
            className="rd-rank"
            aria-pressed={v.country === r.peer}
            title={`${name(v.country)} · ${money(v.amount)} de ${money(account.total)} · ${percent(v.otherShare)} de ${money(v.otherTotal)}`}
            onClick={() => relate({ peer: v.country, additional: [] })}
          >
            <span>{name(v.country)}</span>
            <b>{dollars(v.amount).replace(' USD', '')}</b>
            <Fraction value={v.share} />
            <span>{percent(v.otherShare)}</span>
          </button>
        ))}
        {!rows.length && (
          <p className="rd-empty">
            {account.rows.length ? 'No hay coincidencias.' : 'Sin operaciones para esta selección.'}
          </p>
        )}
      </div>
      <div className="rd-note">
        USD corrientes · M = millones. La cuota recíproca mide el peso de {name(r.market)} en las{' '}
        {inbound ? 'ventas' : 'compras'} de cada socio.
      </div>
    </Block>
  )
}

function TradeLinks({ account }: { account: Account }) {
  const scene = useAtlas((s) => s.scene),
    r = scene.relations
  const [a, b] = parties(r)
  const bothGas = ['GAS', '271121', '271111', 'H271111'].includes(r.product)
  const gaseous = r.product === '271121'
  const lng = r.product === '271111' || r.product === 'H271111'
  const reg = useAtlas((s) => s.data.countries)
  const vs = r.year
  const eu = member(b) || b === 'EU27'
  const eurostat = eu && a !== 'EU27' && a !== 'S19'
  const names = (k: string) => countryName(reg, k)
  const linked = account.reverse == null || !account.flow ? null : account.flow.amount - account.reverse
  const manifest = useAtlas((s) => s.data.manifest)
  const grid = useTable<Grid>(manifest, 'grid', r.product === '271600')
  const border =
    grid.data &&
    Object.keys(grid.data.links)
      .flatMap((k) => [k, reverse(k)])
      .find((k) => {
        const [from, to] = zonePair(k)
        return from === a && to === b
      })
  const common = vs >= 2022 && !r.product.startsWith('H')
  return (
    <Block title="Contrastar la relación" className="rd-cross">
      <dl className="rd-facts">
        <div>
          <dt>
            {names(a)} → {names(b)}
          </dt>
          <dd>{money(account.flow?.amount)}</dd>
        </div>
        <div>
          <dt>
            {names(b)} → {names(a)}
          </dt>
          <dd>{money(account.reverse)}</dd>
        </div>
        <div>
          <dt>Saldo desde {names(a)}</dt>
          <dd>{money(linked)}</dd>
        </div>
      </dl>
      <div className="rd-links">
        <Jump onClick={() => switchRelationTab('exposure')}>Simular una interrupción</Jump>
        {bothGas && !gaseous && vs >= 2020 && ![a, b].some((k) => k === 'S19' || k === 'EU27') && (
          <Jump onClick={() => relate(toLng(a, b, vs))}>Viajes de GNL</Jump>
        )}
        {bothGas && eurostat && (
          <Jump
            onClick={() =>
              change({
                mode: 'compare',
                comparison: {
                  ...scene.comparison,
                  topic: 'gas',
                  reporter: b,
                  partner: a,
                  gasYear: vs,
                  external: b === 'EU27',
                  showNetwork: false,
                  camera: null,
                },
              })
            }
          >
            Gas total · Eurostat
          </Jump>
        )}
        {bothGas && a === 'DZA' && b === 'ESP' && !lng && (
          <Jump onClick={() => relate({ tab: 'ownership', asset: 'P2055', sector: 'gas', trail: [] })}>
            Propiedad de Medgaz
          </Jump>
        )}
        {manifest.files.entries && bothGas && a === 'DZA' && b === 'ESP' && !lng && (
          <Jump
            onClick={() =>
              relate({
                tab: 'energy',
                energy: 'entries',
                meter: 'ITP-00048',
                meterYear: vs === 2023 ? 2023 : 2022,
                meterMonth: 0,
              })
            }
          >
            Entrada en Almería · {vs === 2023 ? 'enero–marzo de 2023' : '2022'}
          </Jump>
        )}
        {r.product === '271600' && border && (
          <Jump
            onClick={() =>
              relate({ tab: 'energy', energy: 'grid', border, gridYear: vs, gridMonth: 0, gridDay: 0 })
            }
          >
            Flujos eléctricos del enlace
          </Jump>
        )}
        {common && ['270900', '271111'].includes(r.product) && (
          <Jump onClick={() => relate(nextProduct(r, r.product === '270900' ? 'H2709' : 'H271111'))}>
            Histórico HS92 desde 1995
          </Jump>
        )}
        {!common && (
          <Jump onClick={() => relate(nextProduct(r, r.product === 'H2709' ? '270900' : '271111'))}>
            Serie HS22 desde 2022
          </Jump>
        )}
      </div>
    </Block>
  )
}

export function Trade() {
  const r = useTradeQuery()
  const { manifest, countries } = useAtlas((s) => s.data)
  const metadata = useTable<Market>(manifest, 'market')
  const extended = !manifest.files['trade-' + r.product]
  const catalog = useTable<GoodsCatalog>(manifest, 'ob-hs22', extended && !!manifest.files['ob-hs22'])
  const lab = useAtlas((s) => s.scene.lab)
  const productSet = useMemo(() => {
    if (!metadata.data || !extended) return metadata.data
    if (!catalog.data || !Object.hasOwn(catalog.data.values, r.product)) return
    return {
      ...metadata.data,
      products: { ...metadata.data.products, [r.product]: productMeta(catalog.data, r.product) },
    }
  }, [metadata.data, extended, r.product, catalog.data])
  const series = useTable<TradeTable>(manifest, 'trade-' + r.product)
  // A shock slider or a change of map scale does not change commercial
  // accounts. Additional partners matter because EU membership changes the bloc.
  const { market, peer, year, product, side, additional } = r
  const query = useMemo(
    () => ({ ...startRelations, market, peer, year, product, side, additional }),
    [market, peer, year, product, side, additional],
  )
  const accounts = useMemo(
    () => (series.data ? tradeSeries(series.data, query) : []),
    [series.data, query],
  )
  const account = accounts.find((a) => a.year === r.year)
  const [metric, set] = useState('share')
  if (
    extended &&
    (!manifest.files['ob-hs22'] || (catalog.data && !Object.hasOwn(catalog.data.values, r.product)))
  )
    return (
      <div className="rd-empty rd-warning" role="alert">
        La edición no contiene este producto HS22.{' '}
        <button onClick={() => relate(nextProduct(r, 'ALL'))}>Ver todas las mercancías</button>
      </div>
    )
  if (!productSet || !series.data || !account)
    return (
      <Pending
        error={metadata.error || catalog.error || series.error}
        retry={() => {
          metadata.retry()
          if (extended) catalog.retry()
          series.retry()
        }}
      />
    )
  const [e, i] = parties(r)
  const exposure = r.tab === 'exposure'
  const shock = exposure ? stress(account, r) : null
  const point = manifest.files.corridors && ['GAS', '271121'].includes(r.product) && observationFor(i, e)
  const name = (key: string) => countryName(countries, key)
  const { total, flow, counterpart, rows } = account
  const [title, , desc] = productSet.products[r.product]
  const abbreviation = historical(r.product)
    ? 'HS92 · ' + r.product.slice(1)
    : 'HS22 · ' + (r.product === 'ALL' ? 'total' : r.product === 'GAS' ? '271111 + 271121' : r.product)
  const current = imports(r)
  const numerator = current ? flow?.share : flow?.otherShare
  const denominator = current ? flow?.otherShare : flow?.share
  const lead = !total ? availableTrade(series.data[r.year] ?? [], r.side, r.market).lead : null
  const status = !total
    ? `Sin ${current ? 'importaciones' : 'exportaciones'} registradas para ${name(r.market)}.`
    : !flow
      ? `Sin valor publicado para ${name(e)} → ${name(i)}. Una ausencia no equivale a cero.`
      : ''
  const prev = accounts.find((a) => a.year === r.year - 1)
  const trend = flow && prev?.flow ? share(flow.amount - prev.flow.amount, prev.flow.amount) : null
  return (
    <>
      <TradeToolbar catalogue={productSet} table={series.data} query={query} />
      <div className="rd-heading">
        <div>
          <h2>
            {name(e)} <span>→</span> {name(i)}
          </h2>
          <p title={desc}>
            {title} · {abbreviation} · {r.year}
            {r.year === 2024 ? ' provisional' : ''}
            {account.bloc ? ' · UE-27 fija sin comercio interno' : ''}
          </p>
        </div>
        <div className="rd-heading-actions">
          {manifest.files['ob-hs22'] && !exposure && (
            <Jump
              onClick={() =>
                change({
                  mode: 'laboratory',
                  lab: {
                    ...lab,
                    panel: 'goods',
                    goods: {
                      ...startGoods,
                      market: r.market,
                      year: Math.max(2022, r.year),
                      side: r.side,
                      product: /^\d{6}$/.test(r.product) ? r.product : '',
                      lens: /^\d{6}$/.test(r.product) && !account.total ? 'missing' : 'all',
                    },
                  },
                })
              }
            >
              Catálogo HS22
            </Jump>
          )}
          {exposure && (
            <>
              <Jump onClick={() => relate({ indirect: !r.indirect, camera: r.camera })}>
                {r.indirect ? 'Corte directo' : 'Red indirecta'}
              </Jump>
              <AssemblyJump />
            </>
          )}
          {point && (
            <Jump onClick={() => jumpPoint(point, r.year, 0, exposure)}>
              {exposure ? 'Simular corte en ' : 'Mediciones en '}
              {pointLabels[point]}
            </Jump>
          )}
          <Jump onClick={() => switchRelationTab(exposure ? 'trade' : 'exposure')}>
            {exposure ? 'Volver al comercio' : 'Analizar dependencia'}
          </Jump>
        </div>
      </div>
      {status && (
        <p className="rd-empty rd-warning" role="status">
          {status}
          {lead && (
            <button onClick={() => relate({ ...lead, additional: [] })}>
              Ver mayor operación <ChevronRight />
            </button>
          )}
          {rows.length > 0 && (
            <button onClick={() => relate({ peer: rows[0].country, additional: [] })}>
              Ver primer socio <ChevronRight />
            </button>
          )}
        </p>
      )}
      {exposure && r.indirect && (
        <>
          <NetworkStudy key={networkFilter(r)} net={networkAccount(series.data, r, account)} />
          <h2 className="nw-direct">Corte directo</h2>
        </>
      )}
      {shock ? (
        <ExposureMetrics account={account} shock={shock} />
      ) : (
        <div className="rd-metrics">
          <Metric
            accent
            title="Valor bilateral"
            hint={money(flow?.amount)}
            value={dollars(flow?.amount)}
            detail={
              trend == null
                ? 'USD corrientes'
                : `${trend > 0 ? '+' : ''}${percent(trend)} frente a ${r.year - 1}`
            }
          />
          <Metric
            title={`Compras de ${name(i)}`}
            value={percent(numerator)}
            detail={`de ${dollars(current ? total : counterpart)} importados`}
            hint={money(current ? total : counterpart)}
          />
          <Metric
            title={`Ventas de ${name(e)}`}
            value={percent(denominator)}
            detail={`de ${dollars(current ? counterpart : total)} exportados`}
            hint={money(current ? counterpart : total)}
          />
          <Metric
            title={`HHI por valor · 0–10.000`}
            value={account.hhi == null ? 's/d' : number(account.hhi, 0) + ' HHI'}
            detail={
              account.top3 != null
                ? `Tres primeros · ${percent(account.top3)}`
                : total
                  ? 'Incluye un agregado residual'
                  : 'Sin base publicada'
            }
          />
        </div>
      )}
      {/* Both tools examine the same routes. Keep a single canvas mounted
          across the switch and let its observer adapt to the new split. */}
      <div className={shock ? 'rd-grid rd-stress' : 'rd-grid rd-trade-grid'}>
        <Divider key={r.tab} desk={shock ? 'exposure' : 'relations'} />
        {shock && <ExposureControls account={account} shock={shock} />}
        <TradeMap
          account={account}
          query={query}
          network={r.network}
          group={exposure && r.additional.length > 0}
        />
        {!shock && <Partners account={account} />}
      </div>
      {shock ? (
        <ExposureDetails account={account} shock={shock} />
      ) : (
        <div className="rd-grid">
          <Block
            title={`Evolución · ${r.year}`}
            subtitle={
              current
                ? 'Sobre las importaciones del mercado elegido'
                : 'Sobre las exportaciones del mercado elegido'
            }
            extra={
              <Segment
                value={metric}
                change={set}
                label="Medida histórica"
                options={[
                  { key: 'share', label: 'Cuota' },
                  { key: 'usd', label: 'Valor' },
                ]}
              />
            }
          >
            <Columns
              label={`${abbreviation} · pulsa una barra para cambiar de año`}
              points={accounts.map((q) => ({
                label: String(q.year),
                value: (metric === 'share' ? q.flow?.share : q.flow?.amount) ?? null,
                hint: `${q.year} · ${money(q.flow?.amount)} · ${percent(q.flow?.share)}`,
                active: q.year === r.year,
              }))}
              click={(j) => relate({ year: accounts[j].year })}
              format={(v) => (metric === 'share' ? percent(v) : dollars(v))}
            />
          </Block>
          <TradeLinks account={account} />
        </div>
      )}
      <GasContrast account={account} />
      {exposure && <Diplomacy account={account} />}
      <ProductMatrix />
      <Method>
        BACI · CEPII, V202601. Valores reconciliados en USD corrientes.{' '}
        {historical(r.product)
          ? 'Serie HS92 independiente. Se excluyeron agregados en el archivo histórico. '
          : ''}
        {account.bloc ? 'Se agrupan los 27 miembros actuales también en años anteriores. ' : ''}La cuota
        comercial no mide el consumo interno ni prueba una ruta física.
      </Method>
    </>
  )
}
