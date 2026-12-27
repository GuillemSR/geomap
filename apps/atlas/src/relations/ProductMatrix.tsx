import { useState, useEffect } from 'react'
import { ChevronRight, Download, TableProperties } from 'lucide-react'
import { countryName, number } from '../lib/model'
import { asFile, csv } from '../lib/exports'
import { relate, useAtlas } from '../lib/store'
import { Block, Fraction, Pending, Selector } from './components'
import {
  categories,
  matrixRows,
  orderedProducts,
  prepareMatrix,
  readMatrix,
  selectionCoverage,
} from './matrix'
import type { ProductCell } from './matrix'
import { aggregation, dollars, money, nextProduct, percent } from './trade'
import type { Relations } from './config'

function Table({ query }: { query: Relations }) {
  const { manifest, countries } = useAtlas((s) => s.data)
  const r = useAtlas((s) => s.scene.relations)
  const [matrix, set] = useState<{ cells: ProductCell[]; base: number | null }>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [selection] = useState(query)
  const open = r.matrix
  useEffect(() => {
    if (!open || matrix) return
    const abort = new AbortController()
    readMatrix(manifest, selection, abort.signal)
      .then((result) => {
        if (!abort.signal.aborted) set(result)
      })
      .catch(() => {
        if (!abort.signal.aborted) fail(true)
      })
    return () => abort.abort()
  }, [manifest, selection, attempt, open, matrix])
  if (!open) return null
  if (!matrix)
    return (
      <Pending
        error={failed ? 'No se ha podido verificar el conjunto de productos.' : undefined}
        retry={() => {
          fail(false)
          retry(attempt + 1)
        }}
      />
    )
  const rows = orderedProducts(matrix.cells, r)
  const coverage = selectionCoverage(rows, matrix.base)
  const name = (key: string) => countryName(countries, key)
  const save = () =>
    asFile(
      new Blob([csv(matrixRows(rows, r, manifest.revision, matrix.base))], {
        type: 'text/csv;charset=utf-8',
      }),
      `geomap-hs22-${r.year}-${r.market}-${r.peer}.csv`,
    )
  return (
    <div className="rd-matrix">
      <div className="rd-matrix-controls">
        <Selector
          label="Grupo de productos"
          options={[
            { key: '', label: 'Todos los grupos' },
            ...categories.map((key) => ({ key, label: key })),
          ]}
          value={r.sectorGroup}
          change={(sectorGroup) => relate({ sectorGroup, camera: r.camera })}
        />
        <Selector
          label="Ordenar por"
          options={[
            { key: 'share', label: 'Cuota del socio' },
            { key: 'value', label: 'Valor bilateral' },
            { key: 'other', label: 'Cuota recíproca' },
            { key: 'change', label: 'Cambio interanual' },
          ]}
          value={r.sortMatrix}
          change={(k) => relate({ sortMatrix: k as Relations['sortMatrix'], camera: r.camera })}
        />
        <span>
          {rows.filter((v) => v.amount != null).length} de {rows.length} con valor bilateral
        </span>
        <button className="rd-text" onClick={save}>
          <Download />
          Matriz CSV
        </button>
      </div>
      <div className="matrix-basis">
        <b>
          {coverage.ratio == null
            ? 'Sin base comparable'
            : percent(coverage.ratio, 2) + ' del valor bilateral'}
        </b>
        <span>
          <i style={{ width: 100 * (coverage.ratio ?? 0) + '%' }} />
        </span>
        <span title={money(coverage.value) + ' / ' + money(matrix.base)}>
          {dollars(coverage.value)} en las partidas visibles · {dollars(matrix.base)} en todas las
          mercancías
        </span>
      </div>
      <div className="rd-matrix-row rd-columns-head">
        <span>Partida HS22</span>
        <span>Valor en USD</span>
        <span>Cuota en {name(r.market)}</span>
        <span>En {name(r.peer)}</span>
        <span>Δ anual</span>
        <span>HHI</span>
        <span>Primer socio</span>
        <span />
      </div>
      <div className="rd-rank-list" aria-label="Matriz por producto" role="group">
        {rows.map((v) => (
          <button
            key={v.key}
            disabled={!v.total}
            className="rd-rank rd-matrix-row"
            aria-pressed={v.key === r.product}
            title={`${v.title} · ${money(v.amount)} de ${money(v.total)}`}
            onClick={() => {
              relate({ ...nextProduct(r, v.key), matrix: true })
              document.querySelector('.rd-main')?.scrollTo(0, 0)
            }}
          >
            <span>
              <small>{v.key}</small> {v.title}
            </span>
            <b>{dollars(v.amount).replace(' USD', '')}</b>
            <Fraction value={v.share} />
            <Fraction value={v.other} orange />
            <span>
              {v.change == null ? 's/d' : (v.change > 0 ? '+' : '') + number(v.change, 2) + ' pp'}
            </span>
            <span>{v.hhi == null ? 's/d' : number(v.hhi, 0)}</span>
            <span>{v.leader ? name(v.leader) : 's/d'}</span>
            <ChevronRight />
          </button>
        ))}
      </div>
      <p className="rd-note">
        Una fila por partida. Cada cuota usa su propio total de compras o ventas. La variación compara la
        cuota del mercado con el año anterior en puntos porcentuales (pp). Se requiere valor en ambos
        años. El primer socio y el HHI por valor (0–10.000) corresponden a {name(r.market)}. La matriz se
        limita al socio principal.
      </p>
    </div>
  )
}
export function ProductMatrix() {
  const r = useAtlas((s) => s.scene.relations)
  const { manifest, countries: reg } = useAtlas((s) => s.data)
  if (r.year < 2022 || r.product.startsWith('H')) return null
  // Start I/O in the activation event. The effect below consumes the same
  // verified promises. Earlier editions retain the bounded per-product path.
  const prepare = () => {
    if (!r.matrix) prepareMatrix(manifest, r)
  }
  const toggle = () => {
    prepare()
    relate({ matrix: !r.matrix, camera: r.camera })
  }
  return (
    <Block
      className="rd-products"
      title={`${countryName(reg, r.market)} y ${countryName(reg, r.peer)} · 100 productos estratégicos`}
      subtitle={`Compara el peso de los dos mercados en cada partida HS22 · ${r.year}${r.year === 2024 ? ' provisional' : ''}`}
      extra={
        <button
          aria-expanded={r.matrix}
          onClick={toggle}
          onPointerEnter={prepare}
          onFocus={prepare}
          className="rd-text"
        >
          <TableProperties />
          {r.matrix ? 'Cerrar matriz' : 'Comparar productos'}
        </button>
      }
    >
      <Table key={[r.year, r.side, r.market, r.peer, aggregation(r)].join('-')} query={r} />
    </Block>
  )
}
