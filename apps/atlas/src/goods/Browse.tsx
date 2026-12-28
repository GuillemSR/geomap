import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { useMemo, useRef } from 'react'
import { countryName, number } from '../lib/model'
import { compareNames } from '../observatory/analysis'
import { Field } from '../observatory/Picker'
import { dollars, money, percent } from '../relations/trade'
import { pageSize, type Portfolio } from './analysis'
import { columns, scopeNames, startGoods, type GoodsQuery, type UpdateGoods } from './config'
import { productName } from './evidence'

type Props = { file: Portfolio; update: UpdateGoods }
export function SearchBar({ file, update }: Props) {
  const { base, q, names } = file
  const name = (key: string) => countryName(names, key)
  const chapters = useMemo(
    () => [
      { id: '', label: 'Todos los capítulos' },
      ...Object.entries(base.catalog.chapters)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([id, title]) => ({ id, label: id + ' · ' + title })),
    ],
    [base.catalog],
  )
  const leaders = [...new Set([...base.leaders, ...(q.leader ? [q.leader] : [])])].sort((a, b) =>
    compareNames(name(a), name(b)),
  )
  const scopes = Object.entries(scopeNames).map(([id, label]) => ({
    id: id as GoodsQuery['lens'],
    label,
  }))
  const filter = (patch: Partial<GoodsQuery>) => update({ page: 0, product: '', ...patch })
  const active =
    q.chapter || q.leader || q.filter || q.lens !== 'all' || q.sort !== 'amount' || q.ascending
  return (
    <div className="gd-filters">
      <div role="search" className="gd-search">
        <Search size={16} />
        <input
          type="search"
          aria-label="Buscar producto o código HS22"
          value={q.filter}
          maxLength={80}
          placeholder="Buscar por producto o código HS22"
          onChange={(event) => filter({ filter: event.target.value })}
        />
        {q.filter && (
          <button aria-label="Vaciar búsqueda" className="ob-icon" onClick={() => filter({ filter: '' })}>
            <X size={14} />
          </button>
        )}
      </div>
      <Field
        label="Capítulo HS22"
        value={q.chapter}
        options={chapters}
        onChange={(chapter) => filter({ chapter })}
      />
      <Field
        label="Primer socio"
        value={q.leader}
        options={[
          { id: '', label: 'Todos los líderes' },
          ...leaders.map((id) => ({ id, label: name(id) })),
        ]}
        onChange={(leader) => filter({ leader, lens: q.lens === 'missing' ? 'all' : q.lens })}
      />
      <Field
        label="Concentración y cobertura"
        value={q.lens}
        options={scopes}
        onChange={(lens) => filter({ lens, leader: lens === 'missing' ? '' : q.leader })}
      />
      <button
        className="ob-action"
        aria-label="Restablecer filtros"
        title="Restablecer filtros"
        disabled={!active}
        onClick={() => update({ ...startGoods, year: q.year, market: q.market, side: q.side })}
      >
        <RotateCcw size={14} />
      </button>
    </div>
  )
}
export function Browse({ file, update }: Props) {
  const { view, q, names, base } = file
  const { page, pages, rows, selected } = view
  const slice = rows.slice(page * pageSize, (page + 1) * pageSize)
  const sortOptions = Object.entries(columns).map(([id, label]) => ({
    id: id as GoodsQuery['sort'],
    label,
  }))
  const by = (sort: GoodsQuery['sort']) =>
    update({ sort, ascending: q.sort === sort ? !q.ascending : sort === 'code', page: 0, product: '' })
  const order = (sort: GoodsQuery['sort']) =>
    q.sort === sort ? (q.ascending ? 'ascending' : 'descending') : undefined
  const label = (sort: GoodsQuery['sort'], caption: string) => (
    <button onClick={() => by(sort)}>
      {caption}
      {q.sort === sort ? q.ascending ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : null}
    </button>
  )
  const results = useRef<HTMLElement>(null)
  const move = (page: number) => {
    update({ page, product: '' })
    requestAnimationFrame(() => {
      const area = results.current
      if (!area) return
      area.querySelector<HTMLButtonElement>('tbody th button')?.focus({ preventScroll: true })
      area.scrollIntoView({ block: 'start' })
    })
  }
  return (
    <section ref={results} className="gd-results" aria-label="Productos comerciales">
      <header>
        <div>
          <h2>Productos</h2>
          <span role="status">
            {number(rows.length)} de {number(base.rows.length)}
            {pages > 1 && (
              <span className="gd-page">
                {' '}
                · Pág. {page + 1} / {pages}
              </span>
            )}
          </span>
        </div>
        <div>
          <small>Orden</small>
          <Field label="Ordenar productos por" options={sortOptions} value={q.sort} onChange={by} />
          <button
            className="ob-icon"
            aria-label={q.ascending ? 'Orden descendente' : 'Orden ascendente'}
            onClick={() => by(q.sort)}
          >
            <ArrowUpDown size={14} />
          </button>
        </div>
      </header>
      {slice.length ? (
        <>
          <table>
            <colgroup>
              <col />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th aria-sort={order('code')} scope="col">
                  {label('code', 'HS22 · Producto')}
                </th>
                <th aria-sort={order('amount')} scope="col">
                  {label('amount', 'Importe')}
                </th>
                <th aria-sort={order('share')} scope="col">
                  {label('share', 'Líder · cuota')}
                </th>
                <th aria-sort={order('hhi')} scope="col">
                  {label('hhi', 'HHI')}
                </th>
              </tr>
            </thead>
            <tbody>
              {slice.map((r) => {
                const lead = r.leader ? countryName(names, r.leader) : ''
                const name = productName(r)
                const active = r.code === selected?.code
                const select = () => {
                  update({ product: r.code, page })
                  if (matchMedia('(max-width: 1150px)').matches) {
                    requestAnimationFrame(() =>
                      results.current?.parentElement?.scrollIntoView({ block: 'start' }),
                    )
                  }
                }
                return (
                  <tr key={r.code} className={active ? 'chosen' : ''} onClick={select}>
                    <th scope="row">
                      <button
                        title={name + ' · ' + r.description}
                        aria-pressed={active}
                        onClick={(event) => {
                          event.stopPropagation()
                          select()
                        }}
                      >
                        <span>{r.code}</span>
                        <b>{r.label === r.heading ? r.heading : r.label}</b>
                        <small>{r.heading === r.label ? r.description : r.heading}</small>
                      </button>
                    </th>
                    <td title={money(r.amount)}>
                      <b>{r.amount === null ? 'Sin dato' : dollars(r.amount)}</b>
                      <small>
                        {q.sort === 'change'
                          ? r.change === null
                            ? 'Sin base'
                            : (r.change > 0 ? '+' : '') + percent(r.change, 1)
                          : r.weight === null
                            ? '–'
                            : percent(r.weight, 2) + ' del total'}
                      </small>
                    </td>
                    <td>
                      {r.leader ? (
                        <>
                          <b title={lead}>{lead}</b>
                          <div className="gd-lead">
                            {q.sort === 'exposed' ? (
                              <small>{dollars(r.exposed)}</small>
                            ) : (
                              <>
                                <span className="gd-mini">
                                  <i style={{ width: 100 * r.share! + '%' }} />
                                </span>
                                <small>{percent(r.share, 1)}</small>
                              </>
                            )}
                          </div>
                        </>
                      ) : (
                        <small>Sin dato</small>
                      )}
                    </td>
                    <td>
                      <b>{r.hhi === null ? '–' : number(r.hhi)}</b>
                      <small>
                        {r.partners === null
                          ? '–'
                          : r.partners === 1
                            ? '1 socio'
                            : r.partners + ' socios'}
                      </small>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <footer>
            <span>
              {number(page * pageSize + 1)}–{number(page * pageSize + slice.length)} de{' '}
              {number(rows.length)}
            </span>
            <div>
              <button
                className="ob-icon"
                aria-label="Página anterior"
                onClick={() => move(page - 1)}
                disabled={!page}
              >
                <ChevronLeft size={15} />
              </button>
              <span>
                {page + 1} / {pages}
              </span>
              <button
                className="ob-icon"
                aria-label="Página siguiente"
                onClick={() => move(page + 1)}
                disabled={page + 1 >= pages}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </footer>
        </>
      ) : (
        <div className="gd-empty">
          <h3>Sin coincidencias</h3>
          <p>
            {base.available
              ? 'Prueba con un código de seis cifras o quita un filtro.'
              : 'Este mercado no tiene operaciones publicadas para este ejercicio y sentido.'}
          </p>
          <button
            className="ob-action"
            onClick={() => update({ ...startGoods, market: q.market, side: q.side, year: q.year })}
          >
            Limpiar filtros
          </button>
        </div>
      )}
    </section>
  )
}
