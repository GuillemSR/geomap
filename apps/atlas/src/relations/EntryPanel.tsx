import { CopyText } from '../research/Contrast'
import { sources } from './references'
import { jumpPoint, atPoint } from '../corridors/launch'
import { Divider } from '../ui/Divider'
import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useTable } from '../lib/data'
import { countryName, number } from '../lib/model'
import { relate, useAtlas } from '../lib/store'
import type { Route } from '../map/geography'
import type { Capital, Paths } from './capital'
import { Block, Columns, Jump, Method, Metric, Pending, RelationMap, Selector } from './components'
import { energyPeriods, meterNames, periodLabel } from './config'
import type { Entries } from './entries'
import { asGwh, entryAccount, entryContext, entryDate, entryLimit, entryTotal, pipeline } from './entries'
import { blue, frame, marker, rust, teal } from './geography'
import { percent } from './trade'

function EntryMap({
  points,
  capital,
  paths,
}: {
  points: Entries['points']
  capital: Capital
  paths: Paths
}) {
  const meter = useAtlas((s) => s.scene.relations.meter)
  const markers = Object.entries(points).map(([id, p]) => {
    const coord = capital.assets[p.asset].coord ?? paths[p.asset].at(-1)!.at(-1)!
    return marker(
      id,
      p.name,
      coord,
      id === meter ? rust : pipeline(id) ? blue : teal,
      id === meter ? 9 : 6,
    )
  })
  const routes: Route[] = Object.entries(points).flatMap(([id, p]) =>
    (paths[p.asset] ?? []).map((path) => ({
      id,
      label: capital.assets[p.asset].name,
      path,
      color: id === meter ? rust : blue,
      type: 'pipeline' as const,
      width: id === meter ? 3 : 2,
      opacity: id === meter ? 1 : 0.65,
    })),
  )
  return (
    <RelationMap
      countries={['ESP', 'PRT']}
      features={markers}
      active={meter}
      target={frame(
        markers.map((p) => p.coord),
        46,
      )}
      routes={routes}
      onPick={(pick) => {
        const id = pick.ids.find((k) => Object.hasOwn(points, k))
        if (id) relate({ meter: id })
      }}
      legend={
        <span className="rd-meter-key">
          <span>
            <i style={{ background: blue }} />
            Gasoducto
          </span>
          <span>
            <i style={{ background: teal }} />
            Terminal de GNL
          </span>
          <span>
            <i style={{ background: rust }} />
            Selección
          </span>
          <span>Ubicación orientativa · GEM</span>
        </span>
      }
    />
  )
}

export function EntryPanel({ children }: { children: ReactNode }) {
  const r = useAtlas((s) => s.scene.relations)
  const { manifest, countries } = useAtlas((s) => s.data)
  const records = useTable<Entries>(manifest, 'entries')
  const inventory = useTable<Capital>(manifest, 'capital')
  const geo = useTable<Paths>(manifest, 'paths')
  if (!records.data) return <Pending {...records} />
  const { points } = records.data
  const { meter, meterYear: year, meterMonth: month } = r
  const point = points[meter]
  if (!point)
    return <Pending error="Punto fuera de cobertura." retry={() => relate({ meter: 'ITP-00048' })} />
  const a = entryAccount(point, r)
  const selectYear = (meterYear: number) =>
    relate({ meterYear, meterMonth: month > entryLimit(meterYear) ? 0 : month, camera: r.camera })
  const selectMonth = (meterMonth: number) => relate({ meterMonth, camera: r.camera })
  const others = Object.entries(points)
    .map(([key, p]) => ({ key, p, ...entryTotal(p, year, month) }))
    .sort((a, b) => (b.kwh ?? -1) - (a.kwh ?? -1))
  const asset = pipeline(meter)
  const value = a.kwh === null ? 's/d' : asGwh(a.kwh, a.kwh < 1e9 ? 3 : 1)
  return (
    <>
      <div className="rd-bar rd-grid-bar">
        {children}
        <Selector
          label="Punto de entrada"
          value={meter}
          options={Object.entries(meterNames).map(([key, name]) => ({
            key,
            label: name + ' · ' + (pipeline(key) ?? 'GNL'),
          }))}
          change={(meter) => relate({ meter })}
        />
        <Selector
          label="Año"
          value={year}
          options={Array.from({ length: 8 }, (_, i) => ({
            key: String(2023 - i),
            label: String(2023 - i),
          }))}
          change={(v) => selectYear(+v)}
        />
        <Selector
          label="Período"
          value={month}
          options={energyPeriods.map((label, i) => ({
            key: String(i),
            label: i === 0 ? 'Acumulado' : label,
            disabled: i > entryLimit(year),
          }))}
          change={(v) => selectMonth(+v)}
        />
        {!!month && (
          <button className="rd-text" onClick={() => selectMonth(0)}>
            <ChevronLeft />
            Año
          </button>
        )}
      </div>
      <div className="rd-heading">
        <div>
          <h2>
            {point.name} <span>→</span> Red de {countryName(countries, point.country)}
          </h2>
          <p>
            {entryContext(meter)} · {a.period} · ENTSOG · {meter}
          </p>
        </div>
        <div className="rd-heading-actions">
          <CopyText
            value={`${point.name} · ${r.meter} · ${a.period}. ${asGwh(a.kwh, 6)}. ${a.days}/${a.expected} días. ${a.commonText} ${sources(r)[0]} GeoMap ${manifest.revision}.`}
          />
          {manifest.files.corridors && atPoint(meter) && (
            <Jump onClick={() => jumpPoint(meter, year < 2021 ? 2023 : year, year < 2021 ? 0 : month)}>
              Serie 2021–2026
            </Jump>
          )}
          <Jump
            onClick={() =>
              relate({ tab: 'ownership', asset: point.asset, sector: asset ? 'gas' : 'lng', trail: [] })
            }
          >
            {asset ? 'Propiedad de ' + asset : 'Propiedad de la terminal'}
          </Jump>
        </div>
      </div>
      <div className="rd-metrics">
        <Metric
          accent
          title={a.partial ? 'Entrada parcial' : 'Entrada a la red'}
          value={value}
          detail={a.kwh == null ? 'Sin medición' : number(a.kwh, 0) + ' kWh'}
        />
        <Metric
          title="Días observados"
          value={`${a.days} / ${a.expected}`}
          detail={a.partial ? 'Parcial · hasta ' + entryDate(a.last) : 'Cobertura completa'}
        />
        <Metric
          title="Días con entrada cero"
          value={number(a.zeros, 0)}
          detail={
            a.expected === a.days
              ? 'Sin huecos'
              : a.expected - a.days === 1
                ? '1 día sin medida válida'
                : a.expected - a.days + ' días sin medida válida'
          }
        />
        <Metric
          title="Variación interanual"
          value={a.change === null ? '—' : (a.change > 0 ? '+' : '') + percent(a.change, 2)}
          detail={a.reason}
        />
      </div>
      {a.commonText && (
        <div className="rd-common" role="status">
          {a.commonText}
        </div>
      )}
      <div className="rd-grid rd-power-grid">
        <Divider />
        {!inventory.data ? (
          <Pending {...inventory} />
        ) : !geo.data ? (
          <Pending {...geo} />
        ) : (
          <EntryMap points={points} capital={inventory.data} paths={geo.data} />
        )}
        <Block
          title={month ? energyPeriods[month] + ' por año · GWh' : 'Entrada anual · GWh'}
          subtitle={
            point.name +
            ' · ' +
            (month ? 'El mismo mes de cada año' : 'Suma de los días con dato') +
            (!month || month === 3 ? ' · 2023 parcial' : '')
          }
        >
          <Columns
            label="Pulsa un año · Las rayas indican cobertura parcial"
            points={a.years.map((v) => ({
              label: String(v.year),
              value: v.kwh === null ? null : v.kwh / 1e6,
              partial: v.partial,
              active: year === v.year,
              hint: `${periodLabel(v.year, month)} · ${asGwh(v.kwh)} · ${v.days}/${v.expected} días`,
            }))}
            click={(i) => selectYear(a.years[i].year)}
            showValues
            format={(value) =>
              value > 0 && value < 0.01 ? '< 0,01' : number(value, value >= 100 ? 0 : 2)
            }
          />
          <div className="rd-grid-method">
            {a.partial ? (
              <>
                <b>Período parcial.</b> Del {entryDate(a.first)} al {entryDate(a.last)}. Solo se suman los
                días registrados.{' '}
                {a.conflicts > 0 && `${a.conflicts} día con valores contradictorios excluido.`}
              </>
            ) : asset ? (
              <>
                <b>Sentido de entrada.</b> La serie mide el paso a la red. No identifica al vendedor, el
                origen último del gas ni el flujo de salida.
              </>
            ) : (
              <>
                <b>Después de la regasificación.</b> Mide el gas inyectado a la red. La descarga de GNL de
                un barco puede producirse en otro período.
              </>
            )}
          </div>
        </Block>
      </div>
      <div className="rd-grid">
        <Block
          title="Entradas de la península ibérica"
          subtitle={a.period + ' · Selección de ocho puntos, sin total nacional'}
        >
          <div className="rd-columns-head rd-entry-line">
            <span>Punto</span>
            <span>Tipo</span>
            <span>Días</span>
            <span>GWh</span>
          </div>
          {others.map((v) => (
            <button
              key={v.key}
              className="rd-rank rd-entry-line"
              aria-pressed={v.key === meter}
              onClick={() => relate({ meter: v.key })}
            >
              <strong>{v.p.name}</strong>
              <span>{pipeline(v.key) ? 'Gasoducto' : 'GNL'}</span>
              <span>
                {v.days}/{v.expected}
              </span>
              <b>{v.kwh === null ? 's/d' : number(v.kwh / 1e6, 3)}</b>
            </button>
          ))}
          <p className="rd-grid-method">
            El punto virtual agregado de GNL queda fuera para evitar el doble recuento. Los datos se
            refieren a entradas brutas.
          </p>
        </Block>
        <Block
          title={`Registro mensual · ${year}`}
          subtitle={point.name + ' · ' + point.operator + (year === 2023 ? ' · Hasta marzo' : '')}
          extra={
            !!month && (
              <button className="rd-text" onClick={() => selectMonth(0)}>
                Ver año
              </button>
            )
          }
        >
          <div className="rd-columns-head rd-entry-line">
            <span>Mes</span>
            <span>Días a cero</span>
            <span>Días</span>
            <span>GWh</span>
          </div>
          {a.samples.map((v) => (
            <button
              key={v.month}
              className="rd-rank rd-entry-line"
              aria-pressed={v.month === month}
              onClick={() => selectMonth(v.month === month ? 0 : v.month)}
            >
              <strong>{energyPeriods[v.month]}</strong>
              <span>{v.zeros}</span>
              <span>
                {v.days}/{v.expected}
              </span>
              <b>{v.kwh === null ? 's/d' : number(v.kwh / 1e6, 3)}</b>
            </button>
          ))}
        </Block>
      </div>
      <Method>
        Archivo de Bruegel · ENTSOG TP · enero de 2016 a marzo de 2023. Las cifras se expresan en energía.
        Los años incompletos no se extrapolan. El inventario de propiedad de GEM corresponde a fechas
        posteriores.
      </Method>
    </>
  )
}
