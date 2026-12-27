import { ArrowUpRight, ChevronDown, Download } from 'lucide-react'
import type { GasData } from '../lib/model'
import { countryName, number } from '../lib/model'
import { nationalReports } from '../lib/queries'
import type { gasAccount } from '../lib/queries'
import { asFile, csv, exportNationalReports } from '../lib/exports'
import { compare, modal, notify, useAtlas } from '../lib/store'

export function UnionNote({ account }: { account: ReturnType<typeof gasAccount> }) {
  const reg = useAtlas((s) => s.data.countries)
  const { gasYear } = useAtlas((s) => s.scene.comparison)
  const { historic, members, joined, left, fixedDifference, gap } = account
  const names = (codes: string[]) =>
    new Intl.ListFormat('es').format(codes.map((k) => countryName(reg, k)))
  return (
    <section className="union-note" aria-label="Composición del grupo">
      <strong>
        {historic ? 'CEE / UE al cierre de ' + gasYear : 'UE-27 fija'} · {members.length} miembros
      </strong>
      <div>
        {historic
          ? 'GeoMap suma las declaraciones de todo el año de los países que pertenecían al grupo el 31 de diciembre.'
          : 'Eurostat mantiene los 27 miembros de 2020 durante toda la serie.'}
        {!!joined.length && (
          <p>
            Adhesiones de {gasYear} · {names(joined)}.
          </p>
        )}
        {!!left.length && (
          <p>
            Salida en {gasYear} · {names(left)}.
          </p>
        )}
        {!!fixedDifference && (
          <p>
            La suma nacional difiere del agregado oficial de la UE-27 en{' '}
            {number(fixedDifference / 1000, 3)} millones de m³.
          </p>
        )}
        {!!gap && (
          <p>La suma de los orígenes menos el total es de {number(gap / 1000, 3)} millones de m³.</p>
        )}
      </div>
      <button className="text-button" onClick={() => modal('sources')}>
        Ver composición
        <ArrowUpRight />
      </button>
    </section>
  )
}

export function GasMembers({ gas }: { gas: GasData }) {
  const data = useAtlas((s) => s.data)
  const { reporter, partner, gasYear } = useAtlas((s) => s.scene.comparison)
  const rows = nationalReports(gas, reporter, partner, gasYear)
  const label = countryName(data.countries, partner)
  const volume = (n?: number) => (n === undefined ? 'Sin dato' : number(n / 1000, 3))
  const jump = (key: string) => {
    compare({ reporter: key, partner, showNetwork: false, camera: null })
    requestAnimationFrame(() => {
      document.querySelector('.comparison-body')?.scrollTo(0, 0)
      document
        .querySelector<HTMLSelectElement>('[aria-label="Territorio importador"]')
        ?.focus({ preventScroll: true })
    })
  }
  function download() {
    const table = exportNationalReports(data, gas, reporter, partner, gasYear)
    asFile(
      new Blob([csv(table)], { type: 'text/csv;charset=utf-8' }),
      `geomap-importadores-${partner}-${gasYear}-${data.manifest.revision}.csv`,
    )
    notify(`${rows.length} declaraciones nacionales preparadas.`)
  }
  return (
    <details className="members-table gas-history">
      <summary>
        <ChevronDown />
        Comparar la cuota de {label} por importador
        <span>
          {reporter === 'EUH' ? 'CEE / UE al cierre' : 'UE-27 fija'} · {gasYear}
        </span>
      </summary>
      <header>
        <p className="method">
          Cada cuota usa el total nacional del mismo año con todos los socios. Los volúmenes se expresan
          en millones de m³.
        </p>
        <button className="text-button" onClick={download}>
          <Download />
          Importadores CSV
        </button>
      </header>
      <div
        className="annual-data"
        tabIndex={0}
        role="region"
        aria-label="Declaraciones nacionales de gas"
      >
        <table className="research-table">
          <thead>
            <tr>
              <th>Importador</th>
              <th>Volumen del socio</th>
              <th>Total nacional</th>
              <th>Cuota nacional</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const name = countryName(data.countries, s.key)
              return (
                <tr key={s.key} aria-selected={s.key === reporter}>
                  <td>
                    {s.canOpen ? (
                      <button onClick={() => jump(s.key)} aria-label={'Investigar ' + name}>
                        {name}
                        <ArrowUpRight />
                      </button>
                    ) : (
                      name
                    )}
                    {s.breakInSeries && <small>Ruptura de serie</small>}
                  </td>
                  <td>{volume(s.value)}</td>
                  <td>{volume(s.total)}</td>
                  <td>
                    {s.ratio == null ? (
                      s.value == null ? (
                        'Sin dato'
                      ) : (
                        'No calculable'
                      )
                    ) : (
                      <div className="national-bar">
                        <i aria-hidden>
                          <b style={{ width: Math.min(100, s.ratio) + '%' }} />
                        </i>
                        {number(s.ratio, 2)} %
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="method">
        Eurostat · nrg_ti_gas. Se conservan ceros para relaciones con alguna observación positiva durante
        la serie. «Sin dato» indica que la edición no incluye esa observación.{' '}
        {reporter === 'EUH' && gasYear < 2020
          ? 'La serie del Reino Unido termina en 2019 y se usa solo para desglosar el grupo histórico.'
          : ''}
      </p>
    </details>
  )
}
