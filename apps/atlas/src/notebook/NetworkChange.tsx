import { useState } from 'react'
import { ArrowUpRight, ChevronDown, Download } from 'lucide-react'
import type { SavedView } from '../lib/scene'
import { asFile, csv } from '../lib/exports'
import { countryName, normalize, number } from '../lib/model'
import { openView, useAtlas } from '../lib/store'
import {
  contributionRows,
  componentBars,
  contributionRule,
  points,
  type LinkChange,
  type NetworkDelta,
} from '../relations/contributions'

export function NetworkChange({
  group,
  left,
  right,
}: {
  group: NetworkDelta
  left: SavedView
  right: SavedView
}) {
  const registry = useAtlas((s) => s.data.countries)
  const [filter, search] = useState('')
  const [limit, expand] = useState(6)
  const label = (key: string) => (key === 'EU27' ? 'UE-27' : countryName(registry, key))
  const a = left.scene.relations,
    b = right.scene.relations
  const query = normalize(filter)
  const rows = group.rows.filter(
    (row) =>
      !query ||
      normalize([row.via, label(row.via), row.partner, label(row.partner)].join(' ')).includes(query),
  )
  const { drivers, size } = componentBars(group)
  const save = () => {
    const raw = csv(contributionRows(group, a, b, left.revision))
    asFile(
      new Blob([raw], { type: 'text/csv;charset=utf-8' }),
      `GeoMap-red-${a.market}-${a.product}-${a.year}-${b.year}.csv`,
    )
  }
  const show = (v: SavedView, via: string) =>
    openView({ ...v, scene: { ...v.scene, relations: { ...v.scene.relations, via } } })
  const value = (row: LinkChange, key: 'a' | 'b') => {
    const term = row[key]
    if (!term) return <span title="Sin par publicado">s/d</span>
    const side = key === 'a' ? 'A' : 'B'
    const detail = number(term.first * 100, 4) + ' % × ' + number(term.second * 100, 4) + ' %'
    return (
      <button
        aria-label={`Abrir ${side} vía ${label(row.via)} con ${label(row.partner)} · ${points(term.weight)}`}
        title={detail}
        onClick={() => show(side === 'A' ? left : right, row.via)}
      >
        {points(term.weight).replace(/^\+/, '')} <ArrowUpRight />
      </button>
    )
  }
  return (
    <details className="wb-drivers wb-net">
      <summary>
        <ChevronDown />
        <span>¿Qué explica el cambio de la red?</span>
        <small>{group.common} pares comunes</small>
      </summary>
      <div className="wb-net-body">
        <div className="wb-net-title">
          <span>Variación del peso indirecto · B − A</span>
          <strong>{points(group.total)}</strong>
        </div>
        <dl>
          {drivers.map(([title, n]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>
                <span aria-hidden="true">
                  {n != null && size > 0 && n !== 0 && (
                    <i
                      className={n < 0 ? 'negative' : ''}
                      style={{ width: (Math.abs(n) * 50) / size + '%' }}
                    />
                  )}
                </span>
                <b>{points(n)}</b>
              </dd>
            </div>
          ))}
        </dl>
        <p>{contributionRule}</p>
        <div className="wb-net-tools">
          <input
            type="search"
            aria-label="Buscar intermediario o socio"
            value={filter}
            onChange={(event) => {
              search(event.target.value)
              expand(6)
            }}
            placeholder="Intermediario o socio"
          />
          <button onClick={save}>
            <Download />
            Red completa · CSV
          </button>
        </div>
        <div
          role="region"
          aria-label="Cambios por intermediario y socio"
          tabIndex={0}
          className="wb-net-table"
        >
          <table>
            <caption>
              Orden por magnitud del aporte. Abre un peso para revisar la conexión. Los aportes se
              expresan en puntos porcentuales.
            </caption>
            <thead>
              <tr>
                <th scope="col">Intermediario · socio</th>
                <th scope="col">A · {a.year}</th>
                <th scope="col">B · {b.year}</th>
                <th scope="col">Aporte</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((row) => (
                <tr key={row.via + row.partner}>
                  <th scope="row">
                    {label(row.via)}
                    <small>
                      {label(row.partner)}
                      {!row.a ? ' · solo B' : !row.b ? ' · solo A' : ''}
                    </small>
                  </th>
                  <td>{value(row, 'a')}</td>
                  <td>{value(row, 'b')}</td>
                  <td>{points(row.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="wb-net-more">
          <span role="status">
            {rows.length
              ? `${Math.min(limit, rows.length)} de ${rows.length} conexiones`
              : 'Sin coincidencias'}
          </span>
          {rows.length > 6 && (
            <button onClick={() => expand(limit >= rows.length ? 6 : limit + 30)}>
              {limit >= rows.length ? 'Mostrar las seis primeras' : 'Mostrar más'}
            </button>
          )}
        </div>
      </div>
    </details>
  )
}
