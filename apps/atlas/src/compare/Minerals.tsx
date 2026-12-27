import { Divider } from '../ui/Divider'
import { leadMarket } from '../relations/launch'
import { ArrowUpRight, Info } from 'lucide-react'
import { useTable } from '../lib/data'
import { cameraChanged, compare, modal, useAtlas } from '../lib/store'
import { countryName, materials, number } from '../lib/model'
import type { Mineral, MineralData } from '../lib/model'
import { mineralAccount } from '../lib/queries'
import { Loading } from '../ui/common'
import { Choice } from '../ui/Choice'
import { TopicSelect } from './Compare'
import { countriesOptions } from './compareData'
import { countryBounds } from '../map/geography'
import type { Mark } from '../map/geography'
import { blue, coral } from '../map/paint'
import { MapView } from '../map/SafeMap'

function MineralAnalysis({ data }: { data: MineralData }) {
  const catalog = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const { rows, world, unit, refining, title } = mineralAccount(data, c)
  const codes = rows.filter((r) => r.key !== 'OTHER').map((r) => r.key)
  if (
    !codes.includes(c.producer) ||
    !codes.includes(c.reference) ||
    (c.process === 'refinery' && c.mineral !== 'copper')
  ) {
    return (
      <div className="load-error" role="status">
        La fuente no desglosa esta combinación de países y proceso.
        <button className="link-btn" onClick={() => changeMetal(c.mineral)}>
          Ver extracción de {title.toLocaleLowerCase('es')}
        </button>
        <TopicSelect />
      </div>
    )
  }
  const selection = [c.producer, c.reference]
  const names = selection.map((key) => countryName(catalog.countries, key))
  const values = selection.map((k) => rows.find((r) => r.key === k)!)
  const max = Math.max(1, ...values.flatMap((v) => [v.prev, v.next]))
  const features: Mark[] = rows
    .filter((r) => r.key !== 'OTHER' && r.value > 0)
    .map((r) => {
      const location = catalog.countries[r.key]
      return {
        shape: 'mine',
        id: r.key,
        label: `${location.name} · ${number(r.value)} ${unit}`,
        coord: [location.lon, location.lat],
        color: r.key === selection[0] ? blue : r.key === selection[1] ? coral : '#9188bdf5',
        size: 6 + Math.sqrt(r.value / rows[0].value) * 16,
      }
    })
  function select(key: string, pos = 0) {
    if (key === 'OTHER' || key === selection[pos]) return
    const [producer, reference] = selection
    if (selection.includes(key)) compare({ producer: reference, reference: producer, camera: null })
    else compare({ [pos === 0 ? 'producer' : 'reference']: key, camera: null })
  }
  function changeMetal(metal: string) {
    const mineral = metal as Mineral
    const choices = Object.keys(data[mineral])
      .filter((k) => catalog.countries[k])
      .sort((a, b) => data[mineral][b][1] - data[mineral][a][1])
    compare({
      mineral,
      process: 'mine',
      producer: mineral === 'copper' ? 'CHL' : choices[0],
      reference: mineral === 'copper' ? 'PER' : choices[1],
      camera: null,
    })
  }
  const shortUnit =
    unit === 'miles de t'
      ? 'miles de toneladas de cobre'
      : unit === 't REO'
        ? 'toneladas equivalentes de óxidos'
        : 'toneladas'
  return (
    <>
      <div className="comparison-title">
        <h1 className="duo-title">
          <Choice
            label="Primer productor"
            options={countriesOptions(catalog.countries, codes, selection[1])}
            value={selection[0]}
            onChange={(k) => select(k)}
          />
          <span>y</span>
          <Choice
            label="Segundo productor"
            options={countriesOptions(catalog.countries, codes, selection[0])}
            value={selection[1]}
            onChange={(k) => select(k, 1)}
          />
        </h1>
        <span className="separator" />
        <TopicSelect />
        <Choice
          label="Mineral"
          className="edition-tag"
          value={c.mineral}
          options={Object.entries(materials).map(([key, label]) => ({ key, label }))}
          onChange={changeMetal}
        />
        <Choice
          label="Año de producción"
          className="edition-tag"
          options={[
            { key: '2024', label: '2024' },
            { key: '2025', label: '2025 · Est.' },
          ]}
          value={String(c.mineralYear)}
          onChange={(k) => compare({ mineralYear: Number(k) as 2024 | 2025 })}
        />
      </div>
      <div className="comparison-grid market">
        <Divider desk="compare" />
        <div className="comparison-map">
          <MapView
            palette="compare"
            countries={selection}
            catalogue={catalog}
            features={features}
            camera={c.camera}
            target={countryBounds(catalog, selection)}
            onMove={(camera, _, manual) => {
              if (manual) cameraChanged(camera, 'compare')
            }}
            onPick={(hit) => select(hit.ids[0])}
          />

          <div className="map-meaning">
            <span>
              <i />
              Producción por país · {c.mineralYear}
            </span>
          </div>
        </div>
        <section className="market-panel">
          <div className="closeable">
            <h2>
              {title} · {refining ? 'Refino' : 'Extracción'}
            </h2>
            <button
              className="icon-btn"
              onClick={() => modal('sources')}
              aria-label="Fuente de producción"
            >
              <Info />
            </button>
          </div>
          {c.mineral === 'copper' && (
            <div className="mini-tabs metal-tabs">
              <button aria-pressed={!refining} onClick={() => compare({ process: 'mine' })}>
                Extracción minera
              </button>
              <button aria-pressed={refining} onClick={() => compare({ process: 'refinery' })}>
                Producción refinada
              </button>
            </div>
          )}
          <p>Producción en {shortUnit}</p>
          <div className="rankings mineral-bars">
            {values.map((row, i) => (
              <div key={row.key}>
                <strong>{names[i]}</strong>
                {[row.prev, row.next].map((n, j) => (
                  <button
                    key={j}
                    onClick={() => compare({ mineralYear: j ? 2025 : 2024 })}
                    aria-pressed={c.mineralYear === 2024 + j}
                  >
                    <span>{j === 0 ? '2024' : '2025 · Est.'}</span>
                    <i>
                      <b style={{ width: `${(n / max) * 100}%`, background: i ? coral : blue }} />
                    </i>
                    <strong>{number(n)}</strong>
                  </button>
                ))}
              </div>
            ))}
          </div>
          <button className="chart-note" onClick={() => modal('sources')}>
            Cifras nacionales. Los símbolos se sitúan en el país, sin identificar minas ni instalaciones
            concretas.
            <Info />
          </button>
        </section>
      </div>
      <section className="compare-table">
        <header>
          <h2>
            {refining ? 'Producción refinada' : 'Producción minera'} <small>{unit}</small>
          </h2>
          <span className="spacer" />
          <button className="text-button" onClick={() => modal('sources')}>
            Total mundial · {number(world)} {unit} <Info />
          </button>
        </header>
        <table className="research-table">
          <thead>
            <tr>
              <th>País</th>
              <th>2024</th>
              <th>2025 · Est.</th>
              <th>Cuota en {c.mineralYear}</th>
              <th>Fuente</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.key}
                aria-selected={selection.includes(row.key)}
                onClick={() => select(row.key)}
              >
                <td>
                  <button disabled={row.key === 'OTHER'}>
                    {countryName(catalog.countries, row.key)}
                  </button>
                </td>
                <td>{number(row.prev)}</td>
                <td>{number(row.next)}</td>
                <td>{number(row.ratio!, 2)} %</td>
                <td>USGS · 2026</td>
              </tr>
            ))}
          </tbody>
        </table>
        {catalog.manifest.files.market && (
          <button
            className="text-button relation-branch"
            onClick={() =>
              void leadMarket(
                {
                  copper: refining ? '740311' : '260300',
                  lithium: '283691',
                  cobalt: '260500',
                  nickel: '260400',
                  'rare-earths': '284690',
                }[c.mineral],
                c.producer,
                'exports',
              )
            }
          >
            Explorar exportaciones relacionadas en 2023 <ArrowUpRight />
          </button>
        )}
        <p className="method">
          Estimaciones de 2025 y cifras de 2024 sujetas a revisión. El total mundial está redondeado.{' '}
          {c.mineral === 'lithium'
            ? 'En litio, EE. UU. tiene producción reservada y se excluye del total mundial. '
            : ''}
          {c.mineral === 'copper'
            ? 'El cobre refinado puede proceder de mineral importado o de material reciclado. No se suman las dos etapas.'
            : ''}
        </p>
      </section>
    </>
  )
}
export function MineralsCompare() {
  const manifest = useAtlas((s) => s.data.manifest)
  const { data, error, retry } = useTable<MineralData>(manifest, 'minerals')
  if (error)
    return (
      <div className="load-error">
        La tabla de minerales no está disponible.{' '}
        <button className="link-btn" onClick={retry}>
          Reintentar
        </button>{' '}
        <TopicSelect />
      </div>
    )
  return data ? <MineralAnalysis data={data} /> : <Loading>Preparando la comparación minera…</Loading>
}
