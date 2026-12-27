import {
  Activity,
  Grid3X3,
  ArrowRight,
  Beaker,
  CircleAlert,
  GitFork,
  MapPinned,
  ChevronRight,
  BookOpenText,
  Bookmark,
} from 'lucide-react'
import { focusPoint } from './inventory'
import { useTable } from '../lib/data'
import { countryName } from '../lib/model'
import { modal, relate, useAtlas } from '../lib/store'
import { encodeScene } from '../lib/scene'
import type { Route } from '../map/geography'
import type { Paths } from '../relations/capital'
import { Block, Method, Metric, Pending, RelationMap, Selector } from '../relations/components'
import { energyPeriods } from '../relations/config'
import type { Relations } from '../relations/config'
import { blue, frame, marker, rust, teal } from '../relations/geography'
import { CopyText } from '../research/Contrast'
import { Divider } from '../ui/Divider'
import type { PointKey } from './config'
import { corridorEdition } from './config'
import { flowCitation } from './memo'
import {
  pointKeys,
  flowAccount,
  simulate,
  energyText,
  rateText,
  shareText,
  annualSeries,
  dateOf,
  yearOf,
} from './model'
import type { Corridors, FlowAccount } from './model'
import { CoverageCalendar } from './Calendar'
import { MonthlyProfile } from './MonthlyProfile'
import { Scenario } from './Scenario'
import './corridor.css'
import { National } from './National'

function PlaceMap({ a, r, choose }: { a: FlowAccount; r: Relations; choose: (p: PointKey) => void }) {
  const { manifest } = useAtlas((s) => s.data)
  const paths = useTable<Paths>(manifest, 'paths')
  const points = a.peers.slice().sort((x, y) => Number(y.key === r.point) - Number(x.key === r.point))
  const dots = points.map(({ key, point }) =>
    marker(
      key,
      point.name,
      point.coord,
      key === r.point ? rust : point.neighbor === 'LNG' ? teal : blue,
      key === r.point ? 10 : 6,
    ),
  )
  const routes: Route[] = points.flatMap(({ key, point }) => {
    const id = point.asset
    if (!id) return []
    return (paths.data?.[id] ?? []).map((path) => ({
      id: key,
      label: point.name + ' · ' + id,
      path,
      color: key === r.point ? rust : blue,
      type: 'pipeline' as const,
      width: key === r.point ? 3 : 1.75,
      opacity: key === r.point ? 0.94 : 0.58,
    }))
  })
  return (
    <RelationMap
      countries={[a.station.country]}
      active={r.point}
      target={frame(
        [...dots.map((m) => m.coord), ...routes.filter((t) => t.id === r.point).flatMap((t) => t.path)],
        47,
      )}
      features={dots}
      routes={routes}
      onPick={(pick) => {
        const p = points.find((p) => pick.ids.includes(p.key))
        if (p) choose(p.key)
      }}
      legend={
        <span className="rd-meter-key">
          <span>
            <i style={{ background: rust }} />
            Selección
          </span>
          <span>
            <i style={{ background: blue }} />
            Gasoducto
          </span>
          <span>
            <i style={{ background: teal }} />
            GNL
          </span>
          {paths.error ? (
            <button className="rd-text" onClick={paths.retry}>
              Reintentar trazados
            </button>
          ) : (
            <span>Ubicación orientativa</span>
          )}
        </span>
      }
    />
  )
}

function Samples({ a, r, choose }: { a: FlowAccount; r: Relations; choose: (p: PointKey) => void }) {
  const { countries } = useAtlas((s) => s.data)
  const country = countryName(countries, a.station.country)
  const available = a.covered.length
  const max = Math.max(1, ...a.peers.map((p) => p.value ?? 0))
  const peak = Math.max(
    1,
    ...a.peers.flatMap((p) => annualSeries(p.point, r.direction, r.flowYear).map((m) => m.mean ?? 0)),
  )
  return (
    <Block
      title={'Puntos de ' + country}
      className="cp-samples"
      subtitle={
        a.period +
        ' · ' +
        available +
        ' de ' +
        a.peers.length +
        ' con cobertura completa. La cuota excluye los puntos incompletos.'
      }
      extra={
        <span className="cp-base">
          Base de la muestra <strong>{available ? energyText(a.base) : 'Sin dato'}</strong>
        </span>
      }
    >
      <div className="cp-sample-head">
        <span>Punto y conexión</span>
        <span>Media diaria · ene–dic</span>
        <span>Volumen observado</span>
        <span>Días</span>
        <span>Media diaria</span>
        <span>Cuota</span>
      </div>
      {a.peers.map((row) => (
        <button
          key={row.key}
          className="cp-sample"
          aria-current={row.key === r.point ? 'true' : undefined}
          onClick={() => choose(row.key)}
        >
          <span>
            <b>{row.point.name}</b>{' '}
            {row.point.neighbor === 'LNG' ? 'GNL' : countryName(countries, row.point.neighbor)}
          </span>
          <span className="cp-spark" aria-hidden="true">
            {annualSeries(row.point, r.direction, r.flowYear).map((m, i) => (
              <i
                key={i}
                style={{ height: m.mean == null ? '0px' : Math.max(4, (m.mean * 100) / peak) + '%' }}
                className={m.complete ? '' : 'partial'}
              />
            ))}
          </span>
          <span className="cp-quantity">
            <i style={{ width: (100 * (row.value ?? 0)) / max + '%' }} />
            {energyText(row.value, 1)}
          </span>
          <span className={row.complete ? '' : 'cp-partial'}>
            {row.days}/{row.calendar}
          </span>
          <span>{rateText(row.mean)}</span>
          <strong>{row.complete && a.base > 0 ? shareText(row.value! / a.base) : '—'}</strong>
          <ChevronRight />
        </button>
      ))}
    </Block>
  )
}

function StationHeader({
  d,
  r,
  a,
  choose,
}: {
  d: Corridors
  r: Relations
  a: FlowAccount
  choose: (p: PointKey) => void
}) {
  const { countries } = useAtlas((s) => s.data)
  const { station: p } = a
  const keys = pointKeys(d)
  const country = (key: string) => countryName(countries, key)
  const labels = Array.from(new Set(keys.map((k) => d.points[k].country)))
    .map((key) => ({ key, label: country(key) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'))
  const inZone = (id: string) => keys.filter((k) => d.points[k].country === id)
  const patch = (patch: Partial<Relations>) => relate({ camera: r.camera, ...patch })
  return (
    <div className="rd-bar cp-bar">
      <Selector
        label="País del punto"
        value={p.country}
        options={labels}
        change={(k) => choose(inZone(k)[0])}
      />
      <Selector
        label="Punto de medición"
        value={r.point}
        options={inZone(p.country).map((k) => ({ key: k, label: d.points[k].name }))}
        change={(v) => choose(v as PointKey)}
      />
      <Selector
        label="Sentido"
        value={r.direction}
        options={[
          { key: 'entry', label: 'Entrada' },
          { key: 'exit', label: 'Salida', disabled: !p.exit || r.simulation },
        ]}
        change={(v) => patch({ direction: v as Relations['direction'] })}
      />
      <Selector
        label="Año de referencia"
        value={r.flowYear}
        options={[2026, 2025, 2024, 2023, 2022, 2021].map((y) => ({
          key: String(y),
          label: y === 2026 ? '2026 · parcial' : String(y),
        }))}
        change={(v) =>
          patch({ flowYear: +v, flowMonth: +v === 2026 && r.flowMonth > 10 ? 0 : r.flowMonth })
        }
      />
      <Selector
        label="Período"
        value={r.flowMonth}
        options={energyPeriods.slice(0, r.flowYear === 2026 ? 11 : 13).map((label, i) => ({
          key: String(i),
          label: r.flowYear === 2026 && i === 0 ? 'Ene–oct · parcial' : label,
        }))}
        change={(v) => patch({ flowMonth: +v })}
      />
      <div className="cp-mode" role="group" aria-label="Tipo de análisis">
        <button aria-pressed={!r.simulation} onClick={() => patch({ simulation: false })}>
          <Activity />
          Mediciones
        </button>
        <button
          aria-pressed={r.simulation}
          onClick={() => patch({ simulation: true, direction: 'entry' })}
          title="Simular una interrupción de la entrada"
        >
          <Beaker />
          Simular corte
        </button>
      </div>
    </div>
  )
}
function Measurements({ a, r, choose }: { a: FlowAccount; r: Relations; choose: (p: PointKey) => void }) {
  const { ref, change, station: p } = a
  const at = r.direction === 'entry'
  const useAsset = () =>
    p.asset &&
    relate({ tab: 'ownership', asset: p.asset, sector: p.neighbor === 'LNG' ? 'lng' : 'gas', trail: [] })
  return (
    <>
      <div className="rd-metrics cp-metrics">
        <Metric
          accent
          title={at ? 'Entrada observada' : 'Salida observada'}
          value={energyText(ref.value, 2)}
          detail={a.coverage}
        />
        <Metric
          title="Media por día informado"
          value={rateText(ref.mean)}
          detail={ref.peak != null ? 'Máx. de 7 días · ' + rateText(ref.peak) : 'Sin semana completa'}
        />
        <Metric
          title="Cuota en la muestra"
          value={a.covered.length === 1 && a.share !== null ? 'Único punto' : shareText(a.share)}
          detail={a.covered.length + ' de ' + a.peers.length + ' puntos completos'}
        />
        <Metric
          title={a.counter ? 'Neto de entrada' : 'Variación interanual'}
          value={
            a.counter
              ? energyText(a.net)
              : change == null
                ? 'Sin base'
                : (change > 0 ? '+' : '') + shareText(change)
          }
          detail={
            a.counter
              ? (at ? 'Salida · ' : 'Entrada · ') + energyText(a.counter.value)
              : change == null
                ? 'Se requieren dos períodos completos'
                : 'Respecto a ' + String(r.flowYear - 1)
          }
        />
      </div>
      {!ref.complete && (
        <div className="cp-warning" role="status">
          <CircleAlert />{' '}
          {ref.days
            ? 'Cobertura parcial. Solo se suman los días informados.'
            : 'No se recibieron observaciones en este período.'}
          {a.latest >= 0 && (
            <button
              onClick={() => relate({ flowYear: yearOf(a.latest), flowMonth: (a.latest % 12) + 1 })}
            >
              Ir a {dateOf(a.latest).toLowerCase()} <ArrowRight />
            </button>
          )}
        </div>
      )}
      <div className="rd-grid cp-grid">
        <Divider desk="corridor" />
        <PlaceMap a={a} r={r} choose={choose} />
        <MonthlyProfile a={a} r={r} />
      </div>
      <div className="cp-trace">
        <div>
          <MapPinned />
          <span>
            <b>{p.operatorName}</b> declara este flujo.{' '}
            {p.neighbor === 'LNG'
              ? 'La entrega de gas a red y la descarga de un buque son operaciones distintas.'
              : 'La conexión física no identifica al vendedor ni al país de origen.'}
          </span>
        </div>
        {p.asset && (
          <button onClick={useAsset}>
            <GitFork />
            Investigar propiedad <ArrowRight />
          </button>
        )}
      </div>
      <CoverageCalendar a={a} r={r} />
      <National a={a} r={r} />
      <Samples a={a} r={r} choose={choose} />
      <Method>
        ENTSOG · Flujo físico en el punto. Máximo semanal de medias móviles de siete días consecutivos
        dentro del mismo mes. La selección abarca 30 puntos y seis países. Cinco puntos tienen también
        registros de salida. El inventario de activos de GEM tiene fechas distintas.
      </Method>
    </>
  )
}
export function Corridor() {
  const scene = useAtlas((s) => s.scene)
  const { manifest, countries } = useAtlas((s) => s.data)
  const r = scene.relations
  const records = useTable<Corridors>(manifest, 'corridors', !!manifest.files.corridors)
  if (!manifest.files.corridors)
    return (
      <section className="rd-prior">
        <h2>Los corredores de gas requieren otra edición</h2>
        <a href={encodeScene(scene, corridorEdition, location.href)}>
          Abrir la edición con corredores de gas <ChevronRight />
        </a>
      </section>
    )
  if (!records.data) return <Pending {...records} />
  const d = records.data
  const a = flowAccount(d, r),
    p = a.station
  const choose = (point: PointKey) => {
    if (point === r.point) return
    relate(focusPoint(d, r, point))
    document.querySelector('.rd-main')?.scrollTo(0, 0)
  }
  const s = r.simulation ? simulate(d, r, a) : null
  return (
    <div className={'cp' + (r.simulation ? ' is-scenario' : '')}>
      <StationHeader d={d} r={r} a={a} choose={choose} />
      <div className="rd-heading cp-heading">
        <div>
          <h2>
            {p.name} <span>·</span> {countryName(countries, p.country)}
            {r.simulation && <small>Hipótesis</small>}
          </h2>
          <p>
            {p.neighbor === 'LNG'
              ? 'Entrega de GNL regasificado'
              : (r.direction === 'entry' ? 'Conexión desde ' : 'Conexión hacia ') +
                countryName(countries, p.neighbor)}{' '}
            · {r.point} · {a.period}
            {r.simulation ? ' · Base diaria de ' + rateText(a.ref.mean) : ' · ENTSOG'}
          </p>
        </div>
        <div className="cp-actions">
          {!r.simulation && (
            <button type="button" className="cp-inventory" onClick={() => modal('coverage')}>
              <Grid3X3 />
              Todos los puntos
            </button>
          )}
          <CopyText value={flowCitation(a, r, manifest.revision, s)} />
          <button className="cp-save" onClick={() => modal('save')}>
            <Bookmark />
            {r.simulation ? 'Guardar escenario' : 'Guardar medición'}
          </button>
        </div>
      </div>
      {r.simulation ? (
        s ? (
          <Scenario a={a} s={s} r={r} />
        ) : (
          <div className="cp-empty">
            <CircleAlert />
            <h3>Falta un período completo de entrada</h3>
            <p>
              {a.coverage}. Para evitar extrapolar días ausentes, el simulador requiere todos los días del
              mes o del año elegido.
            </p>
            {a.latest >= 0 && (
              <button
                className="primary"
                onClick={() => relate({ flowYear: yearOf(a.latest), flowMonth: (a.latest % 12) + 1 })}
              >
                Usar {dateOf(a.latest).toLowerCase()} <ArrowRight />
              </button>
            )}
            <button className="text-button" onClick={() => relate({ simulation: false })}>
              Ver mediciones <BookOpenText />
            </button>
          </div>
        )
      ) : (
        <Measurements a={a} r={r} choose={choose} />
      )}
    </div>
  )
}
