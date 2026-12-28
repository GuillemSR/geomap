import { useMemo, useState } from 'react'
import { BookOpen, Download, Quote, CircleHelp, ArrowUpRight } from 'lucide-react'
import { countryName, number, type Manifest } from '../lib/model'
import { useAtlas } from '../lib/store'
import { useTable } from '../lib/data'
import { Choices, Field, Layer } from '../observatory/Picker'
import { downloadNote, exportCsv } from '../observatory/download'
import { dollars, money, percent } from '../relations/trade'
import { citations, links } from '../relations/references'
import { type GoodsCatalog } from './packets'
import { cautions, goodsCSV, goodsEvidence, spanish } from './evidence'
import { markets, portfolio, select, type Portfolio } from './analysis'
import { directions, startGoods, type GoodsQuery, type UpdateGoods } from './config'
import { Browse, SearchBar } from './Browse'
import { Details } from './Details'
import './goods.css'

type Props = { manifest: Manifest; q: GoodsQuery; update: UpdateGoods }
function Head({ file, manifest, update }: { file: Portfolio; manifest: Manifest; update: UpdateGoods }) {
  const { base, names, q, view } = file
  const name = countryName(names, q.market)
  const [panel, show] = useState<'cite' | 'method'>()
  const close = () => show(undefined)
  const choices = useMemo(
    () => markets(names, base.catalog).map((id) => ({ id, label: countryName(names, id) })),
    [names, base.catalog],
  )
  const note = panel === 'cite' ? goodsEvidence(file, manifest) : null
  const content = note
    ? [
        note.title,
        note.subtitle,
        '',
        ...note.facts,
        '',
        ...note.caveats,
        '',
        ...note.references,
        'GeoMap · ' + manifest.revision,
      ].join('\n')
    : ''
  const setContext = (patch: Partial<GoodsQuery>) => update({ page: 0, leader: '', ...patch })
  const filtered = q.filter || q.chapter || q.leader || q.lens !== 'all'
  return (
    <>
      <header className="lab-top">
        <div>
          <p className="ob-cap">Laboratorio · Comercio internacional</p>
          <div className="lab-title">
            <h1>Comercio por producto</h1>
            <div className="ob-actions">
              <button className="ob-action" onClick={() => show('method')}>
                <BookOpen size={14} />
                Método
              </button>
              <button className="ob-action" onClick={() => show('cite')}>
                <Quote size={14} />
                Citar
              </button>
              <button
                className="ob-action"
                disabled={!view.rows.length}
                onClick={() =>
                  exportCsv(
                    'HS22-' + q.market + '-' + q.side + '-' + q.year + '-' + manifest.revision,
                    goodsCSV(file, manifest.revision),
                  )
                }
                title="Descargar todos los resultados filtrados"
              >
                <Download size={14} />
                CSV
              </button>
            </div>
          </div>
          <p>¿Qué productos tienen mayor peso en el mercado y de qué socios dependen?</p>
        </div>
      </header>
      <div className="gd-scope">
        <Field
          label="Mercado comercial"
          value={q.market}
          options={choices}
          onChange={(market) => setContext({ market })}
        />
        <Choices
          label="Sentido del comercio"
          value={q.side}
          items={[
            { id: 'imports', label: directions.imports },
            { id: 'exports', label: directions.exports },
          ]}
          action={(side) => setContext({ side })}
        />
        <div>
          <span>{q.year === 2024 ? 'Provisional' : 'BACI · HS22'}</span>
          <Choices
            label="Año comercial"
            value={String(q.year)}
            items={base.catalog.years.map((y) => ({ id: String(y), label: String(y) }))}
            action={(year) => setContext({ year: Number(year) })}
          />
        </div>
      </div>
      {q.market === 'EU27' && (
        <p className="ob-warning">UE-27 fija · se excluyen las operaciones entre miembros.</p>
      )}
      {q.market === 'S19' && (
        <p className="ob-warning">
          S19 agrupa economías asiáticas sin especificar. No se asigna a un país ni se calcula el HHI.
        </p>
      )}
      <section className="gd-stats" aria-label="Resumen del comercio">
        <div className="gd-total" title={money(base.total)}>
          <span>
            {directions[q.side]} · {name}
          </span>
          <strong>{base.total === null ? 'Sin dato' : dollars(base.total)}</strong>
          <small>{number(base.available)} productos con dato · todas las mercancías</small>
        </div>
        <div title={money(view.amount)}>
          <span>{filtered ? 'Importe de la selección' : 'Cobertura del mercado'}</span>
          <strong>
            {filtered
              ? view.amount === null
                ? 'Sin dato'
                : dollars(view.amount)
              : number(base.available) + ' / ' + number(base.rows.length)}
          </strong>
          <small>
            {filtered
              ? view.amount !== null && base.total
                ? percent(view.amount / base.total, 2) + ' del valor total'
                : 'Sin importe para este filtro'
              : 'Subpartidas HS22 con valor publicado'}
          </small>
        </div>
        <div>
          <span>Un socio concentra al menos la mitad</span>
          <strong>
            {view.count ? number(view.majority) : '–'}{' '}
            <em>{view.count ? 'de ' + number(view.count) : ''}</em>
          </strong>
          <small>
            {view.concentrated === null
              ? 'Sin base de cálculo'
              : dollars(view.concentrated) + ' en estos productos'}
          </small>
        </div>
        <div>
          <span>Un solo socio registrado</span>
          <strong>{view.count ? number(view.unique) : '–'}</strong>
          <small>
            {view.count
              ? percent(view.unique / view.count, 1) + ' de los productos con dato'
              : 'Sin base de cálculo'}
          </small>
        </div>
      </section>
      {panel === 'method' && (
        <Layer title="Cómo leer el comercio" close={close} subtitle="Método · HS22">
          <article className="ob-source">
            <h3>Del capítulo al producto</h3>
            <p>
              96 capítulos de dos cifras agrupan 1.228 partidas. Cada fila es una subpartida de seis
              cifras. Se incluyen 5.606 con alguna operación entre 2022 y 2024. Las posiciones 710820,
              711890 y 999999 no tienen operaciones en este corte.
            </p>
            <h3>Qué representa el porcentaje</h3>
            <p>
              El peso divide el importe del producto entre todas las {directions[q.side].toLowerCase()}{' '}
              del mercado. Los filtros mantienen ese total. La cuota del líder usa como denominador el
              valor del producto.
            </p>
            <p>
              «Un socio concentra al menos la mitad» suma el valor completo de los productos en los que un
              único socio identificado alcanza el 50 %. Para ver el importe de ese socio, ordena por
              «Importe del líder». Los empates conservan el orden del archivo de origen. Se excluye al
              agregado S19 del recuento de líderes mayoritarios.
            </p>
            <h3>Concentración y evolución</h3>
            <p>
              HHI = 10.000 × suma de los cuadrados de las cuotas de cada socio. Diez socios al 10 % dan
              1.000. Un socio al 100 % da 10.000. La tabla redondea al entero. La variación compara dos
              años seguidos con dato.
            </p>
            {cautions.map((text) => (
              <p key={text}>{text}</p>
            ))}
            <h3>Fuentes</h3>
            <p>{citations.baci} El ejercicio 2024 es provisional.</p>
            <a href={links.baci} target="_blank" rel="noopener noreferrer">
              Abrir CEPII <ArrowUpRight size={13} />
            </a>
            <p>{spanish}</p>
            <details>
              <summary>Huellas SHA-256</summary>
              <p>Índice GeoMap</p>
              <code>{manifest.files['ob-hs22']}</code>
              <p>Archivo original de BACI según el índice</p>
              <code>{base.catalog.index.archive}</code>
            </details>
          </article>
        </Layer>
      )}
      {panel === 'cite' && (
        <Layer title="Citar esta consulta" subtitle={'Edición ' + manifest.revision} close={close}>
          <div className="lab-cite">
            <pre>{content}</pre>
            <button
              className="ob-action emph"
              onClick={() => downloadNote(content, 'HS22-' + q.market, manifest.revision)}
            >
              <Download size={14} />
              Descargar cita
            </button>
          </div>
        </Layer>
      )}
    </>
  )
}
function Surface({
  manifest,
  q,
  update,
  profile,
  catalog,
}: Props & { profile: Uint8Array; catalog: GoodsCatalog }) {
  const names = useAtlas((s) => s.data.countries)
  const { year, side, market } = q
  const base = useMemo(
    () => portfolio(catalog, profile, market, side, year),
    [catalog, profile, market, side, year],
  )
  const view = useMemo(() => select(base, q), [base, q])
  const file = { base, view, q, names }
  const outside =
    q.product && !view.selected ? base.rows.find((row) => row.code === q.product) : undefined
  return (
    <div className="ob-content gd-content">
      <div className="ob-container lab-main gd-body">
        <Head file={file} manifest={manifest} update={update} />
        <SearchBar file={file} update={update} />
        {q.product && !view.selected && (
          <div className="ob-warning gd-warning" role="status">
            <span>
              {outside
                ? outside.amount === null
                  ? 'No hay importe publicado para ' + q.product + ' en este mercado, año y sentido.'
                  : 'La subpartida ' + q.product + ' queda fuera de los filtros.'
                : 'La subpartida ' + q.product + ' no está en esta edición.'}
            </span>
            {outside && (
              <button
                className="ob-link"
                onClick={() =>
                  update({
                    product: q.product,
                    leader: '',
                    chapter: '',
                    filter: '',
                    page: 0,
                    lens: outside.amount === null ? 'missing' : 'all',
                  })
                }
              >
                Ver ficha de {q.product}
              </button>
            )}
            <button className="ob-link" onClick={() => update({ product: '' })}>
              Quitar selección
            </button>
          </div>
        )}
        <div className="gd-work">
          <Browse file={file} update={update} />
          {view.selected ? (
            <Details file={file} r={view.selected} manifest={manifest} update={update} />
          ) : (
            <div className="gd-tips">
              <CircleHelp size={20} />
              <h3>Buscar en todo el catálogo</h3>
              <p>
                Si un producto no tiene importe en este mercado, elige «Sin operación publicada» en el
                filtro de cobertura.
              </p>
            </div>
          )}
        </div>
        <footer className="ob-footer">
          CEPII · BACI V202601 · {manifest.revision} · USD corrientes. La ausencia de una fila no equivale
          a cero.
        </footer>
      </div>
    </div>
  )
}
export function Goods(props: Props) {
  const { manifest, q, update } = props
  const catalog = useTable<GoodsCatalog>(manifest, 'ob-hs22')
  const names = useAtlas((s) => s.data.countries)
  const key = 'ob-hs-m-' + q.market.toLowerCase()
  const supported = Object.hasOwn(manifest.files, key)
  const profile = useTable<Uint8Array>(manifest, key, supported)
  if (!manifest.files['ob-hs22'])
    return <div className="ob-empty">Este corte es anterior al perfil por producto.</div>
  if (!supported && catalog.data) {
    const name = countryName(names, q.market)
    const options = markets(names, catalog.data).map((id) => ({ id, label: countryName(names, id) }))
    return (
      <div className="ob-content gd-content">
        <section className="gd-unavailable">
          <p className="ob-cap">Laboratorio · Comercio internacional</p>
          <h1>Mercado sin desglose propio</h1>
          <p role="status">
            BACI no distingue {name === 'Por revisar' ? q.market : name + ' (' + q.market + ')'} como
            mercado individual en esta edición. Elige un mercado publicado para consultar sus productos.
          </p>
          <Field
            label="Mercado comercial"
            value=""
            options={[{ id: '', label: 'Elegir otro mercado…' }, ...options]}
            onChange={(market) => {
              if (market) update({ market, leader: '', page: 0 })
            }}
          />
          <button className="ob-action" onClick={() => update({ ...startGoods, market: 'ESP' })}>
            Ver el mercado español
          </button>
        </section>
      </div>
    )
  }
  if (catalog.error || profile.error)
    return (
      <div className="ob-empty" role="alert">
        <p>No se pudo abrir el perfil {q.market}.</p>
        <button
          className="ob-action"
          onClick={() => {
            catalog.retry()
            profile.retry()
          }}
        >
          Reintentar
        </button>
        <button className="ob-link" onClick={() => update(startGoods)}>
          Volver a España
        </button>
      </div>
    )
  if (!catalog.data || !profile.data)
    return (
      <div className="ob-empty" role="status">
        Preparando el perfil comercial de {q.market}…
      </div>
    )
  return <Surface {...props} catalog={catalog.data} profile={profile.data} />
}
