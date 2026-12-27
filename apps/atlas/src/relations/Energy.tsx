import { Divider } from '../ui/Divider'
import { ArrowLeftRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { EntryPanel } from './EntryPanel'
import { countryName, normalize, number } from '../lib/model'
import { relate, useAtlas } from '../lib/store'
import { useTable } from '../lib/data'
import { tradeArc } from '../map/geography'
import type { Route, Mark } from '../map/geography'
import { energyPeriods, periodLabel } from './config'
import type { Relations } from './config'
import {
  Block,
  Columns,
  Jump,
  Method,
  Metric,
  MoreRows,
  Pending,
  RelationMap,
  SearchBox,
  Segment,
  Selector,
} from './components'
import { anchor, blue, byName, frame, marker, rust } from './geography'
import type { Grid, Voyages } from './energy'
import {
  balance,
  cargoAccount,
  daily,
  gridAccount,
  gwh,
  gwhShort,
  liquid,
  reverse,
  zones,
  zonePair,
} from './energy'

function SourceButtons() {
  const available = useAtlas((s) => !!s.data.manifest.files.entries)
  const r = useAtlas((s) => s.scene.relations)
  return (
    <Segment
      label="Serie física"
      value={r.energy}
      options={[
        { key: 'grid', label: 'Electricidad' },
        { key: 'lng', label: 'GNL marítimo' },
        ...(available ? [{ key: 'entries', label: 'Entradas de gas' }] : []),
      ]}
      change={(energy) => relate({ energy: energy as Relations['energy'] })}
    />
  )
}
function Years({
  first,
  last,
  value,
  change,
}: {
  first: number
  last: number
  value: number
  change: (k: number) => void
}) {
  return (
    <Selector
      label="Año"
      options={Array.from({ length: last - first + 1 }, (_, i) => ({
        key: String(last - i),
        label: String(last - i),
      }))}
      value={value}
      change={(k) => change(+k)}
    />
  )
}
function Months({ value, change }: { value: number; change: (k: number) => void }) {
  return (
    <Selector
      label="Período"
      options={energyPeriods.map((label, i) => ({ key: String(i), label }))}
      value={value}
      change={(v) => change(+v)}
    />
  )
}
function Border({ grid }: { grid: Grid }) {
  const r = useAtlas((s) => s.scene.relations)
  const names = useAtlas((s) => s.data.countries)
  const name = (key: string) => countryName(names, key)
  const labels = (key: string) => zonePair(key).map(name).join(' → ')
  const account = gridAccount(grid, r)
  const [origin, target] = zonePair(r.border)
  const title = labels(r.border)
  const a = anchor(names, origin)!,
    b = anchor(names, target)!
  const direction = account.net != null && account.net < 0
  const start = direction ? b : a,
    end = direction ? a : b
  const routes: Route[] = account.net
    ? [
        {
          id: 'flow',
          type: 'trade',
          color: blue,
          label: `${labels(direction ? reverse(r.border) : r.border)} · ${gwh(Math.abs(account.net))}`,
          path: tradeArc(start, end),
          width: 3.3,
        },
      ]
    : []
  const sample = account.days[0]
  const active = !!r.gridDay
  const period = periodLabel(r.gridYear, r.gridMonth, r.gridDay)
  const select = (border: string) => relate({ border })
  const options = Object.keys(grid.links)
    .map((key) => ({ key, label: labels(key) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'))
  if (!grid.links[r.border]) options.push({ key: r.border, label: title })
  const changeDate = (gridMonth: number, gridDay = 0) => relate({ gridMonth, gridDay, camera: r.camera })
  const links = Object.keys(grid.links)
    .filter((k) => k.includes(r.border.slice(0, 2)))
    .map((k) => {
      const line = k.startsWith(r.border.slice(0, 2)) ? k : reverse(k)
      return {
        line,
        ...balance(
          daily(grid, line).filter(
            (d) =>
              d.year === r.gridYear &&
              (!r.gridMonth || r.gridMonth === d.month) &&
              (!r.gridDay || r.gridDay === d.day),
          ),
        ),
      }
    })
  const [limit, more] = useState(31)
  const rows = account.days
  return (
    <>
      <div className="rd-bar rd-grid-bar">
        <SourceButtons />
        <Selector label="Interconexión" options={options} value={r.border} change={select} />
        <button
          className="rd-swap"
          title="Invertir sentido"
          aria-label="Invertir sentido"
          onClick={() => select(reverse(r.border))}
        >
          <ArrowLeftRight />
        </button>
        <Years
          first={2022}
          last={2025}
          value={r.gridYear}
          change={(gridYear) => relate({ gridYear, gridDay: 0, camera: r.camera })}
        />
        <Months value={r.gridMonth} change={(value) => changeDate(value)} />
        {!!r.gridMonth && (
          <button className="rd-text" onClick={() => changeDate(active ? r.gridMonth : 0)}>
            <ChevronLeft />
            {active ? 'Mes' : 'Año'}
          </button>
        )}
      </div>
      <div className="rd-heading">
        <div>
          <h2>
            {name(origin)} <span>⇄</span> {name(target)}
          </h2>
          <p>
            {period} · ENTSO-E · zonas {zones(r.border)}
          </p>
        </div>
        {r.gridYear < 2025 && (
          <Jump
            onClick={() =>
              relate({
                tab: 'trade',
                year: r.gridYear,
                market: target,
                peer: origin,
                side: 'imports',
                product: '271600',
                additional: [],
              })
            }
          >
            Comercio anual en USD
          </Jump>
        )}
      </div>
      <div className="rd-metrics">
        <Metric
          title={title}
          value={gwhShort(account.forward)}
          hint={gwh(account.forward)}
          detail={
            active && sample?.values ? `${number(sample.values[0], 0)} MW medios` : 'Energía estimada'
          }
        />
        <Metric
          title={labels(reverse(r.border))}
          value={gwhShort(account.backward)}
          hint={gwh(account.backward)}
          detail={
            active && sample?.values ? `${number(sample.values[2], 0)} MW medios` : 'Energía estimada'
          }
        />
        <Metric
          accent
          title={`Saldo de ${name(origin)}`}
          value={gwhShort(account.net)}
          hint={gwh(account.net)}
          detail={
            account.net == null
              ? 'Sin base común'
              : account.net === 0
                ? 'Intercambio equilibrado'
                : direction
                  ? 'Importador neto'
                  : 'Exportador neto'
          }
        />
        <Metric
          title="Cobertura en ambos sentidos"
          value={`${account.covered} / ${account.expected} d`}
          detail={`${account.partial ? 'Parcial' : 'Completa'} · ${number(account.hours, 0)} h`}
        />
      </div>
      <div className="rd-grid rd-power-grid">
        <Divider />
        <RelationMap
          countries={[origin, target]}
          features={[
            marker(origin, name(origin), a, direction ? rust : blue),
            marker(target, name(target), b, direction ? blue : rust),
          ]}
          target={frame([...routes.flatMap((q) => q.path), a, b], 85)}
          routes={routes}
          onPick={() => select(reverse(r.border))}
          legend={
            <span>
              {account.net
                ? `Saldo hacia ${name(direction ? origin : target)}`
                : account.net === 0
                  ? 'Saldo nulo'
                  : 'Sin saldo'}{' '}
              · enlace entre zonas, esquemático
            </span>
          }
        />
        <Block
          title={`Saldo ${r.gridMonth ? 'diario' : 'mensual'} · GWh`}
          subtitle={`${name(origin)} · exportación neta en azul, importación neta en naranja`}
          extra={
            !!r.gridMonth && (
              <button className="rd-text" onClick={() => changeDate(0)}>
                Ver año
              </button>
            )
          }
        >
          <Columns
            label={`Elige un ${r.gridMonth ? 'día' : 'mes'} · rayas diagonales para cobertura parcial`}
            points={account.periods.map((p) => ({
              label: r.gridMonth ? p.label : p.label.slice(0, 3),
              value: p.net,
              partial: p.partial,
              hint: `${periodLabel(r.gridYear, p.month, p.day)} · ${gwh(p.net)} · ${p.covered}/${p.expected} días`,
              active: active && p.day === r.gridDay,
            }))}
            click={(index) => {
              const p = account.periods[index]
              changeDate(p.month, p.day === r.gridDay ? 0 : p.day)
            }}
            format={number}
          />
          <div className="rd-grid-method">
            {active && sample?.values ? (
              <>
                <b>{sample.hours} h</b> × ({number(sample.values[0])} − {number(sample.values[2])}) MW ={' '}
                {number(sample.net!, 0)} MWh · intervalos de {sample.values[1]} y {sample.values[3]} min
              </>
            ) : (
              <>
                <b>Saldo</b> = salida − entrada. Cada media diaria se multiplica por 23, 24 o 25 horas,
                según el calendario de Bruselas.
              </>
            )}
          </div>
        </Block>
      </div>
      <div className="rd-grid">
        <Block
          title="Registro diario"
          subtitle={`${title} · ${period} · energía en MWh`}
          extra={
            active && (
              <button className="rd-text" onClick={() => changeDate(r.gridMonth)}>
                Ver mes
              </button>
            )
          }
        >
          <div className="rd-day-row rd-columns-head">
            <span>Fecha</span>
            <span>Horas</span>
            <span>Salida</span>
            <span>Entrada</span>
            <span>Saldo</span>
          </div>
          <div className="rd-rank-list">
            {rows.slice(0, limit).map((d) => (
              <button
                key={d.date}
                className="rd-day-row rd-rank"
                aria-pressed={active}
                onClick={() => changeDate(d.month, d.day)}
              >
                <span>{d.date}</span>
                <b>{d.hours}</b>
                {[d.forward, d.backward, d.net].map((n, i) => (
                  <span key={i}>{n == null ? 's/d' : number(n, 0)}</span>
                ))}
              </button>
            ))}
            {rows.length > limit && (
              <button className="rd-more" onClick={() => more(limit + 62)}>
                Más días <ChevronRight />
              </button>
            )}
          </div>
        </Block>
        <Block
          title={`Otros enlaces de ${name(origin)}`}
          subtitle="Saldo neto frente a cada zona disponible"
        >
          <div className="rd-rank-list">
            {links.map((v) => (
              <button
                key={v.line}
                className="rd-adjacent"
                aria-pressed={r.border === v.line}
                onClick={() => select(v.line)}
              >
                <span>
                  {labels(v.line)}
                  <small>
                    {zones(v.line)} · {v.covered}/{v.expected} d
                  </small>
                </span>
                <b>{gwh(v.net)}</b>
                <ChevronRight />
              </button>
            ))}
          </div>
        </Block>
      </div>
      <Method>
        ENTSO-E · 12.1.G. Energía aproximada a partir de potencias medias diarias redondeadas. Se omiten
        los días incompletos en cualquiera de los sentidos. Los intercambios entre zonas pueden cubrir
        solo parte de una frontera.
      </Method>
    </>
  )
}

function Shipping({ data }: { data: Voyages }) {
  const r = useAtlas((s) => s.scene.relations)
  const names = useAtlas((s) => s.data.countries)
  const name = (key: string) => (key ? countryName(names, key) : 'Todo el mundo')
  const [query, filter] = useState('')
  const { stations } = data
  const { legs, routes, amount, active, periods, ports, drawn, drawnPercent } = cargoAccount(data, r)
  const change = (patch: Partial<Relations>) => relate({ voyage: '', ...patch })
  const countries = (index: 3 | 4) => {
    const area = index === 3 ? r.origin : r.destination
    const codes = new Set(data.legs.map((v) => stations[v[index]].country))
    return [
      { key: '', label: 'Todos los países' },
      ...(area && !codes.has(area) ? [{ key: area, label: name(area) + ' · sin cobertura' }] : []),
      ...byName(names, [...codes]),
    ]
  }
  const terminalOptions = (country: string, index: 3 | 4) => {
    const items = [...new Set(data.legs.map((v) => v[index]))]
      .filter((i) => !country || country === stations[i].country)
      .map((i) => ({ key: String(i), label: stations[i].name }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'))
    return [{ key: '-1', label: 'Todas las terminales' }, ...items]
  }
  const marks = new Map<number, Mark>(),
    paths: Route[] = []
  for (const { from, to, amount: volume, count } of drawn) {
    const a = stations[from],
      b = stations[to]
    if (!a.coord || !b.coord) continue
    for (const i of [from, to])
      marks.set(
        i,
        marker('terminal-' + i, stations[i].name, stations[i].coord!, i === from ? blue : rust, 6),
      )
    paths.push({
      id: 'sail-' + from + '-' + to,
      label: `${a.name} → ${b.name} · ${count} viajes · ${liquid(volume)}`,
      path: tradeArc(a.coord, b.coord),
      type: 'trade',
      color: blue,
      opacity: drawn.length > 4 ? 0.68 : 1,
      width: 1.6 + 2 * Math.sqrt(volume / (amount || 1)),
    })
  }
  const selectPair = (from: number, to: number) =>
    change({
      sailing: from,
      landing: to,
      origin: stations[from].country,
      destination: stations[to].country,
    })
  const showTerm = (id: number) => {
    const station = stations[id]
    if (!station) return null
    return (
      <div key={id} className="rd-terminal">
        <b>{station.name}</b>
        <small>
          {name(station.country)} ·{' '}
          {station.units.length
            ? `${station.units.length} unidades GEM por nombre y distancia`
            : 'Sin correspondencia GEM verificada'}
        </small>
        {station.units.length > 0 && (
          <Jump
            onClick={() =>
              relate({ tab: 'ownership', asset: station.units[0], sector: 'lng', trail: [] })
            }
          >
            {station.units.length === 1 ? 'Ver propiedad' : 'Consultar unidades'}
          </Jump>
        )}
      </div>
    )
  }
  const list = legs.filter((v) =>
    normalize(v[0] + ' ' + stations[v[3]].name + ' ' + stations[v[4]].name).includes(normalize(query)),
  )
  const pick = (key: string) => {
    const [, a, b] = key.split('-')
    if (key.startsWith('sail-')) selectPair(+a, +b)
    if (key.startsWith('terminal-')) {
      const load = drawn.some((v) => v.from === +a)
      change(
        load
          ? { sailing: +a, origin: stations[+a].country }
          : { landing: +a, destination: stations[+a].country },
      )
    }
  }
  const selected = active ? [active[3], active[4]] : [r.sailing, r.landing].filter((v) => v >= 0)
  return (
    <>
      <div className="rd-bar rd-shipping-bar">
        <SourceButtons />
        <Selector
          label="País de carga"
          options={countries(3)}
          value={r.origin}
          change={(origin) => change({ origin, sailing: -1 })}
        />
        <Selector
          label="País de descarga"
          options={countries(4)}
          value={r.destination}
          change={(destination) => change({ destination, landing: -1 })}
        />
        <Years
          first={2020}
          last={2024}
          value={r.voyageYear}
          change={(voyageYear) => change({ voyageYear })}
        />
        <Months value={r.voyageMonth} change={(voyageMonth) => change({ voyageMonth })} />
        <Selector
          label="Confianza mín."
          options={[1, 2, 3, 4, 5].map((k) => ({
            key: String(k),
            label: k === 1 ? 'Todas' : k + ' de 5',
          }))}
          value={r.confidence}
          change={(k) => change({ confidence: +k })}
        />
      </div>
      <div className="rd-heading">
        <div>
          <h2>
            {!r.origin && !r.destination ? (
              'Muestra mundial de GNL'
            ) : (
              <>
                {name(r.origin)} <span>→</span> {name(r.destination)}
              </>
            )}
          </h2>
          <p>
            GNL líquido estimado · llegadas de {periodLabel(r.voyageYear, r.voyageMonth).toLowerCase()} ·
            LNG-T3
          </p>
        </div>
        {r.origin && r.destination && r.origin !== r.destination && (
          <Jump
            onClick={() =>
              relate({
                tab: 'trade',
                peer: r.origin,
                market: r.destination,
                product: r.voyageYear < 2022 ? 'H271111' : '271111',
                year: r.voyageYear,
                side: 'imports',
                additional: [],
              })
            }
          >
            Comercio anual de GNL
          </Jump>
        )}
      </div>
      <div className="rd-landing">
        <Selector
          label="Terminal de carga"
          options={terminalOptions(r.origin, 3)}
          value={r.sailing}
          change={(v) => change({ sailing: +v, origin: stations[+v]?.country ?? r.origin })}
        />
        <Selector
          label="Terminal de descarga"
          options={terminalOptions(r.destination, 4)}
          value={r.landing}
          change={(v) => change({ landing: +v, destination: stations[+v]?.country ?? r.destination })}
        />
        <button
          className="rd-text"
          onClick={() =>
            change({
              sailing: -1,
              landing: -1,
              origin: '',
              destination: '',
              confidence: 1,
              voyageMonth: 0,
            })
          }
        >
          Ver el mundo
        </button>
      </div>
      <div className="rd-metrics">
        <Metric
          accent
          title="Volumen estimado"
          value={liquid(amount)}
          detail={'GNL líquido · confianza mínima ' + r.confidence + '/5'}
        />
        <Metric
          title="Llegadas observadas"
          value={number(legs.length)}
          detail={amount ? `Media · ${liquid(amount / legs.length)}` : 'Sin viajes para estos filtros'}
        />
        <Metric
          title="Terminales conectadas"
          value={ports}
          detail={`${routes.length} pares de terminales`}
        />
        <Metric
          title="Confianza 4 o 5"
          value={number(legs.filter((v) => v[6] >= 4).length)}
          detail="Viajes de la selección"
        />
      </div>
      <div className="rd-drawn" role="status">
        <b>
          En el mapa · {drawn.length} de {routes.length} pares
        </b>
        <i aria-hidden>
          <span style={{ width: (drawnPercent ?? 0) + '%' }} />
        </i>
        <strong>{drawnPercent == null ? 'Sin base' : number(drawnPercent, 2) + ' % del volumen'}</strong>
        <span>Conexiones esquemáticas</span>
        <button className="rd-text" onClick={() => document.getElementById('sample-routes')?.focus()}>
          Ver todos los pares <ChevronRight />
        </button>
      </div>
      <div className="rd-grid rd-power-grid">
        <Divider />
        <RelationMap
          countries={[r.origin, r.destination].filter(Boolean)}
          features={[...marks.values()]}
          routes={paths}
          target={frame(
            paths.flatMap((q) => q.path),
            55,
          )}
          onPick={(hit) => pick(hit.ids[0])}
          legend={
            <span>
              {active ? 'Viaje seleccionado' : `${drawn.length} de ${routes.length} pares por volumen`} ·
              conexión esquemática entre terminales
            </span>
          }
          tools={
            active && (
              <button className="rd-text" onClick={() => change({})}>
                Ver todos
              </button>
            )
          }
        />
        <Block
          title="Llegadas por mes"
          subtitle="Volumen estimado · m³ de GNL"
          extra={
            !!r.voyageMonth && (
              <button className="rd-text" onClick={() => change({ voyageMonth: 0 })}>
                Ver año
              </button>
            )
          }
        >
          <Columns
            label="Elige un mes para filtrar los viajes"
            points={periods.map((p) => ({
              label: p.label.slice(0, 3),
              value: p.amount,
              hint: `${p.label} · ${liquid(p.amount)} · ${p.count} llegadas`,
              active: r.voyageMonth === p.month,
            }))}
            click={(index) => change({ voyageMonth: index + 1 === r.voyageMonth ? 0 : index + 1 })}
            format={liquid}
          />
          <div className="rd-grid-method">
            {active ? (
              <>
                <strong>
                  {active[1]} → {active[2]}
                </strong>{' '}
                · {liquid(active[5])} · confianza {active[6]}/5 · {active[0]}
              </>
            ) : (
              <>
                Un mes sin registros queda en blanco. La muestra depende de las señales AIS disponibles y
                de las reglas de identificación del viaje.
              </>
            )}
          </div>
        </Block>
      </div>
      <div id="sample-routes" tabIndex={-1} className="rd-grid rd-cargo-grid">
        <Block
          title="Registro de llegadas"
          subtitle="Elige un viaje para aislar su conexión y consultar las terminales"
          extra={<SearchBox label="Terminal o viaje" value={query} change={filter} />}
        >
          <div className="rd-leg-row rd-columns-head">
            <span>Llegada</span>
            <span>Carga → descarga</span>
            <span>m³</span>
            <span>Conf.</span>
          </div>
          <div className="rd-rank-list">
            <MoreRows
              rows={list}
              render={(v) => (
                <button
                  key={v[0]}
                  className="rd-rank rd-leg-row"
                  aria-pressed={r.voyage === v[0]}
                  onClick={() => change({ voyage: r.voyage === v[0] ? '' : v[0] })}
                >
                  <span>{v[2]}</span>
                  <span>
                    {stations[v[3]].name} → {stations[v[4]].name}
                  </span>
                  <b>{number(v[5], 0)}</b>
                  <span>{v[6]}/5</span>
                </button>
              )}
            />
            {!list.length && (
              <p className="rd-empty">No se han identificado viajes para esta selección.</p>
            )}
          </div>
        </Block>
        <Block
          title={selected.length ? 'Terminales del enlace' : 'Pares de terminales'}
          subtitle={
            selected.length
              ? 'El vínculo se establece con el emplazamiento, sin asignar un viaje a una unidad.'
              : 'Ordenados por volumen estimado'
          }
        >
          {selected.map(showTerm)}
          {selected.length > 0 && (
            <button className="rd-text rd-clear" onClick={() => change({ sailing: -1, landing: -1 })}>
              Todos los pares de estos países
            </button>
          )}
          {!selected.length && (
            <div className="rd-rank-list">
              <MoreRows
                rows={routes}
                render={(route) => (
                  <button
                    key={route.from + '-' + route.to}
                    className="rd-adjacent"
                    onClick={() => selectPair(route.from, route.to)}
                  >
                    <span>
                      {stations[route.from].name} → {stations[route.to].name}
                      <small>{route.count} viajes</small>
                    </span>
                    <b>{liquid(route.amount)}</b>
                    <ChevronRight />
                  </button>
                )}
              />
              {!routes.length && <p className="rd-empty">Sin conexiones observadas.</p>}
            </div>
          )}
        </Block>
      </div>
      <Method>
        LNG-T3 · estimaciones por viaje internacional a partir de señales de identificación automática
        (AIS). La confianza pertenece al registro. No sumar a volúmenes de gas regasificado ni usar como
        medida completa de las importaciones.
      </Method>
    </>
  )
}

export function Energy() {
  const r = useAtlas((s) => s.scene.relations)
  const manifest = useAtlas((s) => s.data.manifest)
  const grid = useTable<Grid>(manifest, 'grid', r.energy === 'grid')
  const lng = useTable<Voyages>(manifest, 'voyages', r.energy === 'lng')
  if (r.energy === 'entries')
    return manifest.files.entries ? (
      <EntryPanel>
        <SourceButtons />
      </EntryPanel>
    ) : (
      <Pending
        error="Esta edición no contiene los puntos de ENTSOG."
        retry={() => relate({ energy: 'grid' })}
      />
    )
  if (r.energy === 'lng') return lng.data ? <Shipping data={lng.data} /> : <Pending {...lng} />
  if (!grid.data) return <Pending {...grid} />
  if (!grid.data.links[r.border] && !grid.data.links[reverse(r.border)])
    return <Pending error="Interconexión fuera de cobertura." retry={() => relate({ border: 'ESPT' })} />
  return <Border grid={grid.data} />
}
