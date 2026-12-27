import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowUpRight, Download, GitFork } from 'lucide-react'
import { relate, useAtlas } from '../lib/store'
import { asFile, csv } from '../lib/exports'
import { normalize } from '../lib/model'
import { ownershipBranches, reviewLevels, stakeInfo, stakeLabel } from './capital'
import type { Capital } from './capital'
import { sources } from './references'
import { Block, SearchBox, Selector } from './components'
import './structure.css'

function Conflicts({ data }: { data: Capital }) {
  const issues = useMemo(() => reviewLevels(data), [data])
  const [chosen, key] = useState(issues[0]?.id)
  const record = issues.find((p) => p.id === chosen)
  if (!record) return null
  const asset = data.assets[chosen]
  return (
    <details className="st-issues">
      <summary>Control de coherencia del registro · {issues.length} sumas superiores al 100,5 %</summary>
      <div>
        <Selector
          label="Nivel a revisar"
          value={chosen}
          options={issues.map((p) => ({
            key: p.id,
            label:
              (data.assets[p.id]?.name ?? data.entities[p.id]?.[0] ?? p.id) + ' · ' + stakeLabel(p.total),
          }))}
          change={key}
        />
        <span>
          {asset ? 'Activo' : 'Entidad'} · {record.id}
        </span>
        <b>{stakeLabel(record.total)} publicados</b>
        {asset && (
          <button
            className="rd-jump"
            onClick={() => {
              relate({ asset: chosen, sector: asset.kind, trail: [] })
              document.querySelector('.rd-main')?.scrollTo(0, 0)
            }}
          >
            Abrir ficha <ArrowUpRight />
          </button>
        )}
      </div>
      <p>
        {record.rows
          .map((e) =>
            [e[0], e[4] || (e[1] && data.entities[e[1]]?.[0]) || e[1], stakeLabel(e[2])].join(' · '),
          )
          .join(' / ')}
      </p>
      <p>
        GeoMap usa medio punto porcentual como tolerancia de revisión por redondeo. Conserva los valores
        del registro sin normalizarlos. Si una suma supera ese margen, se omite el producto de cualquier
        cadena que pase por ese nivel.
      </p>
    </details>
  )
}
export function Structure({ data }: { data: Capital }) {
  const r = useAtlas((s) => s.scene.relations)
  const revision = useAtlas((s) => s.data.manifest.revision)
  const [query, filter] = useState('')
  const [depth, setDepth] = useState('4')
  const { rows, truncated } = useMemo(
    () => ownershipBranches(data, r.asset, +depth),
    [data, r.asset, depth],
  )
  const level = stakeInfo(data, r.asset)
  const label = (key: string) => data.entities[key]?.[0] ?? data.assets[key]?.name ?? key
  const quality = (p: (typeof rows)[number]) =>
    p.reason === 'Publicada' ? 'Cuotas publicadas' : p.reason
  const matches = rows.filter((p) =>
    normalize([p.name, p.edge[0], p.edge[1], p.parent, label(p.parent), p.reason].join(' ')).includes(
      normalize(query),
    ),
  )
  const download = () => {
    const header = [
      'activo',
      'nivel',
      'ruta',
      'sujeto',
      'titular',
      'id',
      'cuota_pct',
      'imputada',
      'producto_ruta_pct',
      'estado_ruta',
      'referencia',
      'limite_niveles',
      'truncada',
      'fuente',
      'edicion',
    ]
    const values = matches.map((p) => [
      r.asset,
      p.depth,
      p.refs.join('|'),
      p.parent,
      p.name,
      p.edge[1],
      p.edge[2],
      p.edge[3] ? 'sí' : 'no',
      p.product,
      quality(p),
      p.edge[5],
      depth,
      truncated ? 'sí' : 'no',
      sources(r).join(' '),
      revision,
    ])
    asFile(
      new Blob([csv([header, ...values])], { type: 'text/csv;charset=utf-8' }),
      'geomap-estructura-' + r.asset + '.csv',
    )
  }
  return (
    <Block
      title="Estructura de propiedad"
      subtitle="Rutas independientes desde la infraestructura. El producto de cada ruta describe participaciones económicas y no acredita control."
      className="st-panel"
      extra={
        <button className="cite-btn" onClick={download} disabled={!matches.length}>
          <Download />
          Rutas · CSV
        </button>
      }
    >
      {!!rows.length && (
        <>
          <div className="st-coverage">
            <span>
              <GitFork /> {rows.length} vínculos en las rutas{truncated ? ' · límite alcanzado' : ''}
            </span>
            <span>
              Directa sin imputar{' '}
              <strong>
                {level.rows.some((e) => !e[3] && e[2] != null) ? stakeLabel(level.reported) : 's/d'}
              </strong>
            </span>
            <span>
              Con estimaciones{' '}
              <strong>{level.missing === level.rows.length ? 's/d' : stakeLabel(level.total)}</strong>
            </span>
            {level.excess && (
              <span className="st-warn">
                <AlertTriangle />
                Suma excesiva
              </span>
            )}
            <span>{level.missing} sin cuota</span>
          </div>
          <div className="st-controls">
            <Selector
              label="Profundidad"
              value={depth}
              options={[1, 2, 3, 4, 6, 8, 12].map((i) => ({
                key: String(i),
                label: i === 1 ? 'Directa' : 'Hasta ' + i + ' niveles',
              }))}
              change={setDepth}
            />
            <SearchBox label="Buscar titular, fila o estado" value={query} change={filter} />
            <span>{matches.length} coincidencias</span>
          </div>
          <div className="st-rows">
            <div className="st-row">
              <span>Nivel</span>
              <span>Titular y fila</span>
              <span>Participa en</span>
              <span>Cuota</span>
              <span>Por esta ruta</span>
              <span>Base del cálculo</span>
            </div>
            {matches.map((p) => (
              <button
                key={p.refs.join('/')}
                className="st-row"
                aria-pressed={p.refs.join('/') === r.trail.join('/')}
                disabled={!p.open}
                onClick={() => {
                  relate({ trail: p.refs, camera: r.camera })
                  document.querySelector('.rd-stakes')?.scrollIntoView({ block: 'center' })
                }}
              >
                <span>{p.depth}</span>
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.edge[0]}
                    {p.edge[1] ? ' · ' + p.edge[1] : ''}
                  </small>
                </span>
                <span>
                  {label(p.parent)}
                  <small>{p.parent}</small>
                </span>
                <span>
                  {stakeLabel(p.edge[2])}
                  {p.edge[3] ? ' *' : ''}
                </span>
                <strong>{p.product === null ? '—' : stakeLabel(p.product)}</strong>
                <span className={p.reason === 'Suma excesiva' ? 'st-warn' : ''}>{quality(p)}</span>
                {p.open && <ArrowUpRight />}
              </button>
            ))}
            {!matches.length && <p>No hay resultados para este filtro.</p>}
          </div>
          <p>
            Elige una fila vinculada para examinar la ruta y la cartera del titular. El asterisco indica
            imputación. Las ramas se exploran por nivel con un máximo de 500 vínculos. Una entidad puede
            aparecer en varias rutas.
          </p>
        </>
      )}
      {!rows.length && <p>Sin vínculos de titularidad publicados para el activo.</p>}
      <Conflicts data={data} />
    </Block>
  )
}
