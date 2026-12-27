import { useState } from 'react'
import { Download, Info, Table2 } from 'lucide-react'
import type { Update } from './config'
import type { EditionView } from './reader'
import { decimal, demographic, nameOf } from './analysis'
import { downloadAge } from './download'
import { Choices, Field, Layer } from './Picker'

export function Ages({
  view,
  update,
  revision,
}: {
  view: EditionView
  update: Update
  revision: string
}) {
  const [dialog, setDialog] = useState<'data' | 'source' | null>(null)
  const [active, setActive] = useState<number>()
  const { q, d, ages } = view
  const cubes = ages?.[q.area]
  const years = Object.keys(cubes ?? {}).sort()
  const year = q.ageYear === 'last' ? years.at(-1) : q.ageYear
  const meta = d.catalog.pyramids[q.ageSource]
  const source = d.catalog.sources[meta.source]
  const close = () => setDialog(null)
  const filters = (
    <div className="ob-age-controls">
      {q.area === 'ESP' && (
        <Choices
          compact
          label="Fuente demográfica"
          value={q.ageSource}
          action={(ageSource) => update({ ageSource, ageYear: 'last' })}
          items={[
            { id: 'spain', label: 'INE · España' },
            { id: 'world', label: 'Banco Mundial' },
          ]}
        />
      )}
      <Field
        label="Año de la pirámide"
        value={q.ageYear}
        onChange={(ageYear) => update({ ageYear })}
        options={[
          { id: 'last', label: 'Último año' },
          ...years
            .slice()
            .reverse()
            .map((y) => ({ id: y, label: y })),
        ]}
      />
      <Choices
        compact
        label="Unidad demográfica"
        value={q.ageUnit}
        action={(ageUnit) => update({ ageUnit })}
        items={[
          { id: 'share', label: 'Porcentaje' },
          { id: 'count', label: 'Personas' },
        ]}
      />
    </div>
  )
  if (!cubes || !year || !cubes[year])
    return (
      <section className="ob-card ob-age">
        {filters}
        <p className="ob-empty">
          La fuente no ofrece esta distribución de edad para el territorio y año seleccionados.
        </p>
        <button type="button" className="ob-link" onClick={() => update({ section: 'overview' })}>
          Volver al panel general
        </button>
      </section>
    )
  const pair = cubes[year]
  const pyramid = demographic(pair)
  const largest = Math.max(1, ...pair[0], ...pair[1])
  const share = q.ageUnit === 'share'
  const pct = (n: number) => decimal((n * 100) / pyramid.total, 1) + ' %'
  const display = (n: number) => (share ? pct(n) : decimal(n, 0))
  const selected =
    pyramid.bars[active ?? -1] ??
    pyramid.bars.reduce((a, b) => (a.male + a.female > b.male + b.female ? a : b))
  const value = selected.male + selected.female
  const compare = years.length > 1 && q.ageSource === 'world'
  return (
    <div className="ob-age-layout">
      <section className="ob-card ob-age">
        <div className="ob-row ob-start">
          <div>
            <p className="ob-cap">
              {source.provider} · {year}
            </p>
            <h2>Pirámide de población</h2>
          </div>
          <div className="ob-actions">
            <button
              type="button"
              className="ob-icon"
              aria-label="Método de la pirámide"
              onClick={() => setDialog('source')}
            >
              <Info size={16} />
            </button>
            <button
              type="button"
              className="ob-icon"
              aria-label="Tabla por edades"
              onClick={() => setDialog('data')}
            >
              <Table2 size={16} />
            </button>
            <button
              type="button"
              className="ob-action"
              onClick={() => downloadAge(view, revision, pair, year)}
            >
              <Download size={15} />
              CSV
            </button>
          </div>
        </div>
        {filters}
        <div className="ob-age-heading">
          <span>
            Hombres <b>{pct(pyramid.male)}</b>
          </span>
          <span>Edad</span>
          <span>
            <b>{pct(pyramid.female)}</b> Mujeres
          </span>
        </div>
        <div className="ob-age-bars" role="group" aria-label={'Población por grupos de edad · ' + year}>
          <span className="ob-sr">
            Usa las flechas verticales para recorrer las edades. Inicio y Fin saltan a los extremos.
          </span>
          {pyramid.bars
            .map((bar, i) => (
              <button
                type="button"
                className="ob-age-row"
                key={bar.label}
                onMouseEnter={(e) => {
                  if (!e.currentTarget.parentElement?.matches(':focus-within')) setActive(i)
                }}
                onClick={() => setActive(i)}
                onFocus={() => setActive(i)}
                tabIndex={bar === selected ? 0 : -1}
                onKeyDown={(e) => {
                  const row = e.currentTarget
                  const next =
                    e.key === 'Home'
                      ? row.parentElement?.querySelector('button')
                      : e.key === 'End'
                        ? row.parentElement?.lastElementChild
                        : e.key === 'ArrowDown'
                          ? row.nextElementSibling
                          : e.key === 'ArrowUp'
                            ? row.previousElementSibling
                            : null
                  if (next instanceof HTMLButtonElement) {
                    e.preventDefault()
                    next.focus()
                  }
                }}
                aria-pressed={bar === selected}
                aria-label={
                  bar.label + ' años · Hombres ' + display(bar.male) + ' · Mujeres ' + display(bar.female)
                }
              >
                <span>{display(bar.male)}</span>
                <i>
                  <em style={{ width: (100 * bar.male) / largest + '%' }} />
                </i>
                <b>{bar.label}</b>
                <i>
                  <em style={{ width: (100 * bar.female) / largest + '%' }} />
                </i>
                <span>{display(bar.female)}</span>
              </button>
            ))
            .reverse()}
        </div>
        {years.length > 1 && (
          <div className="ob-year-range">
            <span>{years[0]}</span>
            <input
              aria-label="Recorrer los años"
              type="range"
              min={0}
              max={years.length - 1}
              value={years.indexOf(year)}
              aria-valuetext={year}
              onChange={(e) => update({ ageYear: years[e.currentTarget.valueAsNumber] })}
            />
            <span>{years.at(-1)}</span>
          </div>
        )}
        <p className="ob-hint">
          {share ? 'Cada barra indica el porcentaje de la población total. ' : ''}
          {compare ? 'Las cifras por edad se estiman con las distribuciones del Banco Mundial. ' : ''}
          {meta.note}
        </p>
      </section>
      <aside className="ob-card ob-age-side">
        <p className="ob-cap">
          {nameOf(d, q.area)} · {year}
        </p>
        <h2>{decimal(pyramid.total, 0)}</h2>
        <p>
          {q.ageSource === 'world' ? 'Habitantes estimados a mitad de año' : 'Habitantes a 1 de enero'}
        </p>
        <div className="ob-age-parts" aria-hidden>
          {[pyramid.young, pyramid.working, pyramid.seniors].map((n, i) => (
            <span key={i} style={{ width: (100 * n) / pyramid.total + '%' }} />
          ))}
        </div>
        <dl className="ob-age-metrics">
          {[
            [pyramid.young, '0–14 años'],
            [pyramid.working, '15–64 años'],
            [pyramid.seniors, '65 años o más'],
          ].map(([n, label]) => (
            <div key={label}>
              <dt>
                {label}
                <small>{decimal(Number(n), 0)}</small>
              </dt>
              <dd>{pct(Number(n))}</dd>
            </div>
          ))}
        </dl>
        <div className="ob-age-focus">
          <p className="ob-cap">{selected.label} años</p>
          <h3>{decimal(value, 0)} personas</h3>
          <p>{pct(value)} de la población</p>
          <div className="ob-row">
            <span>Hombres</span>
            <strong>{decimal(selected.male, 0)}</strong>
          </div>
          <div className="ob-row">
            <span>Mujeres</span>
            <strong>{decimal(selected.female, 0)}</strong>
          </div>
        </div>
        {pyramid.working > 0 && (
          <div className="ob-depend">
            <h3>Dependencia demográfica</h3>
            <p>
              Por cada 100 personas de 15 a 64 años hay{' '}
              <strong>{decimal((100 * (pyramid.seniors + pyramid.young)) / pyramid.working, 1)}</strong>{' '}
              menores de 15 o mayores de 64.
            </p>
          </div>
        )}
      </aside>
      {dialog === 'source' && (
        <Layer title="Cómo se calcula" subtitle={meta.code} close={close}>
          <div className="ob-source">
            <p>{meta.note}</p>
            <p>{source.credit}</p>
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title} · {source.edition}
            </a>
          </div>
        </Layer>
      )}
      {dialog === 'data' && (
        <Layer title={'Población por edad · ' + year} subtitle={nameOf(d, q.area)} close={close}>
          <div className="ob-history">
            <table>
              <thead>
                <tr>
                  <th>Edad</th>
                  <th>Hombres</th>
                  <th>Mujeres</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {pyramid.bars.map((b) => (
                  <tr key={b.label}>
                    <th>{b.label}</th>
                    <td>{decimal(b.male, 0)}</td>
                    <td>{decimal(b.female, 0)}</td>
                    <td>{decimal(b.male + b.female, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Layer>
      )}
    </div>
  )
}
