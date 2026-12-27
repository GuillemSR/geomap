import { memo, useState, useLayoutEffect, useRef, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { ArrowDown, ArrowUpRight, Landmark } from 'lucide-react'
import { encodeScene } from '../lib/scene'
import { assemblyEdition, firstRelationsEdition } from './config'
import { useTable } from '../lib/data'
import { countryName, normalize, number } from '../lib/model'
import { relate, useAtlas } from '../lib/store'
import { Block, Pending, Segment, SearchBox } from './components'
import type { Account, Share } from './trade'
import { imports, percent } from './trade'
import { agreement, assemblyAvailable, assemblyUrl, voteRule, tradeAxis, spreadTargets } from './assembly'
import type { Assembly, Votes } from './assembly'
import './assembly.css'

// The shock percentages change at pointer speed. They affect the
// economic result but never alter a recorded vote.
function useVotingQuery() {
  return useAtlas(useShallow((s) => ({ ...s.scene.relations, cut: 0, recovery: 0 })))
}

type Position = Share & { label: string; votes: Votes | null }
const colors = ['#1549cb', '#163062', '#c04b27', '#147c71', '#d9a238', '#a9b5cb']
const labels = [
  'Ambos sí',
  'Ambos no',
  'Sí frente a no',
  'Ambos se abstienen',
  'Uno se abstiene',
  'Sin voto de alguno',
]
export function AssemblyJump() {
  const scene = useAtlas((s) => s.scene)
  const r = scene.relations
  const manifest = useAtlas((s) => s.data.manifest)
  if (manifest.revision === firstRelationsEdition && r.year >= 2022)
    return (
      <a className="rd-text" href={encodeScene(scene, assemblyEdition, location.href)}>
        Abrir edición con votos ONU <ArrowUpRight />
      </a>
    )
  if (!assemblyAvailable(r, manifest)) return null
  return (
    <button
      className="rd-text rd-vote-jump"
      onClick={() => {
        const area = document.getElementById('assembly')
        area?.scrollIntoView({ block: 'start', behavior: 'instant' })
        area?.focus({ preventScroll: true })
      }}
    >
      Votos en la ONU <ArrowDown />
    </button>
  )
}

function Detail({ data }: { data: Assembly }) {
  const r = useVotingQuery()
  const names = useAtlas((s) => s.data.countries)
  const partner = countryName(names, r.peer)
  const market = countryName(names, r.market)
  const get = (year: number) => agreement(data, year, r.market, r.peer, r.abstentions)
  const roll = get(r.year)
  const alternative = agreement(data, r.year, r.market, r.peer, !r.abstentions)
  const delta =
    roll?.ratio != null && alternative?.ratio != null ? (roll.ratio - alternative.ratio) * 100 : null
  return (
    <Block
      className="rd-ga-detail"
      title={`${market} y ${partner}`}
      subtitle={`Asamblea General · ${r.year} · ${data.years[r.year].total} resoluciones con votación registrada`}
    >
      {roll ? (
        <>
          <div className="rd-ga-score">
            <strong>{percent(roll.ratio, 2)}</strong>
            <span>
              {roll.aligned} coincidencias de {roll.compared} votos comparables
            </span>
          </div>
          <p className="rd-vote-base" aria-live="polite">
            <b>Composición de {roll.total} resoluciones</b>
            <span>
              {roll.total - roll.compared} excluidas del cálculo
              {delta == null
                ? ''
                : ' · ' + (delta > 0 ? '+' : '') + number(delta, 2) + ' pp frente al otro criterio'}
            </span>
          </p>
          <div className="rd-ga-stack" aria-hidden="true">
            {roll.counts.map((count, i) => (
              <i
                key={i}
                style={{
                  width: `${(count / roll.total) * 100}%`,
                  background: colors[i],
                  opacity: i === 5 || (!r.abstentions && i >= 3) ? 0.38 : 1,
                }}
              />
            ))}
          </div>
          <dl className="rd-ga-split">
            {roll.counts.map((v, i) => (
              <div key={i}>
                <dt>
                  <i style={{ background: colors[i] }} />
                  {labels[i]}
                  {i === 5 || (!r.abstentions && i >= 3) ? ' · fuera' : ''}
                </dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="rd-ga-time" role="group" aria-label="Cambiar año de comercio y votaciones">
            {Object.keys(data.years).map((k) => {
              const value = get(+k)!
              return (
                <button
                  key={k}
                  aria-pressed={+k === r.year}
                  title={`${value.aligned} de ${value.compared} votos comparables en ${k}`}
                  onClick={() => relate({ year: +k })}
                >
                  <span>{k}</span>
                  <b>{percent(value.ratio)}</b>
                </button>
              )
            })}
          </div>
          <p className="rd-note">
            {r.abstentions
              ? 'Las abstenciones de ambos cuentan como coincidencia. Si solo uno se abstiene, las posiciones difieren.'
              : 'Se excluyen las votaciones en las que uno o ambos se abstienen.'}{' '}
            La falta de voto de cualquiera de los dos queda siempre fuera de la base.
          </p>
        </>
      ) : (
        <p className="rd-empty">
          La comparación requiere dos Estados miembros con voto propio. No se asigna un voto conjunto a la
          UE ni a los agregados estadísticos.
        </p>
      )}
    </Block>
  )
}

function Scatter({
  rows,
  selected,
  inspect,
}: {
  rows: Position[]
  selected: string
  inspect: (key: string) => void
}) {
  const { logTrade, camera } = useVotingQuery()
  const [dimensions, resize] = useState([520, 240])
  const [width, height] = dimensions
  const { known, axis, targets } = useMemo(() => {
    const known = rows.filter((v) => v.votes?.ratio != null)
    const axis = tradeAxis(
      known.map((v) => v.share),
      logTrade,
    )
    const coords = known.map((row) => ({
      x: axis.position(row.share) * 100,
      y: (1 - row.votes!.ratio!) * 100,
    }))
    return { known, axis, targets: spreadTargets(coords, width, height) }
  }, [rows, logTrade, width, height])
  const tickLabel = (v: number) =>
    v > 0 && v < 0.000001 ? (
      <>
        10<sup>{Math.round(Math.log10(v)) + 2}</sup> %
      </>
    ) : (
      number(100 * v, 5) + ' %'
    )
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const area = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = area.current
    if (!node) return
    const obs = new ResizeObserver(([e]) => resize([e.contentRect.width, e.contentRect.height]))
    obs.observe(node)
    return () => obs.disconnect()
  }, [known.length])
  const boxes: { x: number; y: number }[] = []
  const positionsRaw = known
    .map((row, i) => ({ ...targets[i], row }))
    .sort((a, b) => Number(b.row.country === selected) - Number(a.row.country === selected))
  const dots = positionsRaw.map(({ row, x, y, ox, oy, moved, size }, i) => {
    const alternatives = [
      [x, y - 13],
      [x, y + 13],
      [x + 7, y],
      [x - 7, y],
      [x + 6, y - 9],
      [x - 6, y + 9],
    ]
    const anchor =
      i < 9
        ? alternatives.find(
            ([lx, ly]) =>
              lx >= 4 &&
              lx <= 96 &&
              ly >= 4 &&
              ly <= 96 &&
              !positionsRaw.some((p) => Math.abs(p.x - lx) < 5.5 && Math.abs(p.y - ly) < 10) &&
              !boxes.some((b) => Math.abs(b.x - lx) < 10 && Math.abs(b.y - ly) < 12),
          )
        : undefined
    const [labelX, labelY] = anchor ?? [x > 88 ? x - 7 : x + 7, y < 14 ? y + 11 : y - 11]
    const label = !!anchor || i === 0
    if (label) boxes.push({ x: labelX, y: labelY })
    return { x, y, ox, oy, moved, size, labelX, labelY, label, row }
  })
  if (!dots.length)
    return <p className="rd-empty">No hay pares con posiciones comparables en este mercado y año.</p>
  const move = (i: number, step: number) => {
    const group = document.getElementById('ga-chart')
    const buttons = group?.querySelectorAll<HTMLButtonElement>('.rd-ga-dot')
    if (buttons?.length) buttons[(i + step + buttons.length) % buttons.length]?.focus()
  }
  // Keep DOM order fixed for arrow navigation. Bring the highlighted point to
  // the foreground with z-index instead of altering the keyboard sequence.
  const positions = dots.sort(
    (a, b) => b.row.amount - a.row.amount || a.row.country.localeCompare(b.row.country),
  )
  const focal = known.some((q) => q.country === selected) ? selected : known[0]?.country
  return (
    <div className="rd-ga-plot">
      <div className="rd-ga-axes">
        <span>Coincidencia de voto ↑</span>
        <label>
          <input
            type="checkbox"
            checked={logTrade}
            onChange={(e) => relate({ logTrade: e.target.checked, camera })}
          />{' '}
          Escala logarítmica en X
        </label>
      </div>
      <div
        id="ga-chart"
        ref={area}
        className="rd-ga-area"
        role="group"
        aria-label="Socios por cuota comercial y coincidencia de voto. Usa las flechas para recorrerlos."
      >
        {ticks.map((v) => (
          <div key={v} aria-hidden="true">
            <i className="rd-ga-y" style={{ bottom: `${v * 100}%` }}>
              <span>{100 * v} %</span>
            </i>
          </div>
        ))}
        {axis.ticks.map((t) => (
          <i key={t.x} className="rd-ga-x" aria-hidden="true" style={{ left: `${t.x * 100}%` }}>
            <span>{tickLabel(t.value)}</span>
          </i>
        ))}
        <svg className="ga-leaders" aria-hidden="true">
          {positions
            .filter((d) => d.moved)
            .map((d) => (
              <g key={d.row.country} stroke={d.row.country === selected ? '#aa3b12' : '#94aac9'}>
                <line x1={d.ox + '%'} y1={d.oy + '%'} x2={d.x + '%'} y2={d.y + '%'} />
                <circle cx={d.ox + '%'} cy={d.oy + '%'} r="1.6" />
              </g>
            ))}
        </svg>
        {positions.map(({ x, y, size, row, label, labelX, labelY }, j) => (
          <div key={row.country}>
            <button
              type="button"
              className="rd-ga-dot"
              aria-pressed={row.country === selected}
              tabIndex={row.country === focal ? 0 : -1}
              aria-label={`${row.label} · ${percent(row.share, 2)} del comercio · ${percent(row.votes?.ratio, 2)} de coincidencia`}
              style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }}
              onFocus={() => inspect(row.country)}
              onMouseEnter={() => inspect(row.country)}
              onClick={() => inspect(row.country)}
              onKeyDown={(e) => {
                if (!['ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight'].includes(e.key)) return
                e.preventDefault()
                move(j, ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1)
              }}
            />
            {label && (
              <b
                className="rd-ga-tag"
                aria-hidden="true"
                style={{ left: `${labelX}%`, top: `${labelY}%` }}
              >
                {row.country}
              </b>
            )}
          </div>
        ))}
      </div>
      <span>
        Cuota del socio · Los trazos unen cada punto desplazado con su valor
        {logTrade ? ' · escala logarítmica' : ''} →
      </span>
    </div>
  )
}

function Partners({ account, data }: { account: Account; data: Assembly }) {
  const r = useVotingQuery()
  const names = useAtlas((s) => s.data.countries)
  const [query, filter] = useState('')
  const [hover, inspect] = useState('')
  const [sortVotes, order] = useState(false)
  const rows = useMemo(
    () =>
      account.rows.map((v) => ({
        ...v,
        label: countryName(names, v.country),
        votes: agreement(data, r.year, r.market, v.country, r.abstentions),
      })),
    [account.rows, names, data, r.year, r.market, r.abstentions],
  )
  const observed = rows.filter((v) => v.votes?.ratio != null)
  const selected = rows.find((v) => v.country === (hover || r.peer)) ?? observed[0]
  const active = selected?.country ?? r.peer
  const market = countryName(names, r.market)
  const show = rows.filter((q) => normalize(q.label + ' ' + q.country).includes(normalize(query)))
  if (sortVotes) show.sort((a, b) => (b.votes?.ratio ?? -1) - (a.votes?.ratio ?? -1))
  return (
    <Block
      title="Comercio y votación"
      className="rd-ga-peers"
      subtitle={`${observed.length} de ${rows.length} ${imports(r) ? 'proveedores' : 'destinos'} de ${market} con votos comparables`}
      extra={
        <Segment
          value={r.diplomaticView}
          options={[
            { key: 'chart', label: 'Gráfico' },
            { key: 'rows', label: 'Lista' },
          ]}
          label="Vista de socios y votos"
          change={(k) => relate({ diplomaticView: k === 'chart' ? 'chart' : 'rows', camera: r.camera })}
        />
      }
    >
      {r.diplomaticView === 'chart' ? (
        <Scatter rows={rows} selected={active} inspect={inspect} />
      ) : (
        <>
          <div className="rd-ga-tools">
            <SearchBox label="Buscar socio de la ONU" value={query} change={filter} />
            <Segment
              label="Orden de socios en la ONU"
              options={[
                { key: 'trade', label: 'Cuota' },
                { key: 'votes', label: 'Coincidencia' },
              ]}
              value={sortVotes ? 'votes' : 'trade'}
              change={(k) => order(k === 'votes')}
            />
          </div>
          <div className="rd-ga-row rd-ga-col">
            <span>Socio</span>
            <span>Cuota</span>
            <span>Votos iguales</span>
            <span>Coincidencia</span>
          </div>
          <div
            className="rd-rank-list"
            role="group"
            aria-label="Comercio y votaciones de todos los socios"
          >
            {show.map((v) => (
              <button
                key={v.country}
                className="rd-ga-row rd-rank"
                aria-pressed={v.country === active}
                onClick={() => inspect(v.country)}
              >
                <span>{v.label}</span>
                <span>{percent(v.share, 2)}</span>
                <span>{v.votes ? `${v.votes.aligned} / ${v.votes.compared}` : 's/d'}</span>
                <b>{percent(v.votes?.ratio, 2)}</b>
              </button>
            ))}
            {!show.length && <p className="rd-empty">Sin resultados para esta consulta.</p>}
          </div>
        </>
      )}
      {selected && (
        <div className="rd-ga-inspect">
          <div aria-live="polite">
            <b>
              {selected.label} · {selected.country}
            </b>
            <p>
              {percent(selected.share, 2)} del comercio · {percent(selected.votes?.ratio, 2)} de
              coincidencia{' '}
              {selected.votes ? `(${selected.votes.aligned} / ${selected.votes.compared})` : ''}
            </p>
          </div>
          {selected.country !== r.peer && (
            <button
              className="rd-text"
              title="Sustituye el grupo por este socio"
              onClick={() => relate({ peer: selected.country, additional: [], camera: null })}
            >
              Usar solo este socio <ArrowUpRight />
            </button>
          )}
        </div>
      )}
    </Block>
  )
}

export const Diplomacy = memo(function Diplomacy({ account }: { account: Account }) {
  const r = useVotingQuery()
  const manifest = useAtlas((s) => s.data.manifest)
  const available = assemblyAvailable(r, manifest)
  const table = useTable<Assembly>(manifest, 'assembly', available)
  if (!available) return null
  return (
    <section className="rd-ga" id="assembly" tabIndex={-1} aria-labelledby="rd-ga-heading">
      <header>
        <h2 id="rd-ga-heading">
          <Landmark /> Votos en la ONU
        </h2>
        <Segment
          label="Criterio de coincidencia"
          value={r.abstentions ? 'all' : 'binary'}
          options={[
            { key: 'all', label: voteRule(true) },
            { key: 'binary', label: voteRule(false) },
          ]}
          change={(k) => relate({ abstentions: k === 'all', camera: r.camera })}
        />
      </header>
      {table.data ? (
        <div className="rd-grid">
          <Detail data={table.data} />
          <Partners
            key={[r.year, r.side, r.product, r.market, r.peer].join('-')}
            account={account}
            data={table.data}
          />
        </div>
      ) : (
        <Pending {...table} />
      )}
      <div className="rd-ga-caption">
        <p>
          La votación se compara entre el mercado y cada socio por separado. El índice cuenta posiciones
          iguales, sin ponderar por tema. No mide alianzas ni explica las relaciones comerciales.
        </p>
        <a className="rd-text" href={assemblyUrl} target="_blank" rel="noopener noreferrer">
          © Naciones Unidas · Biblioteca Digital <ArrowUpRight />
        </a>
      </div>
    </section>
  )
})
