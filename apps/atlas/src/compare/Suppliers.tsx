import { useMemo } from 'react'
import { ArrowRight, ArrowUpRight, Info, Link2, Unlink2 } from 'lucide-react'
import type { Camera, GasData, Coord } from '../lib/model'
import { countryName, number } from '../lib/model'
import { isUnion } from '../lib/queries'
import { compare, modal, useAtlas } from '../lib/store'
import { changeLabel, supplierComparison } from '../lib/suppliers'
import type { SupplierPair } from '../lib/suppliers'
import type { Mark, ViewTarget } from '../map/geography'
import { narrowBounds } from '../map/geography'
import { MapView } from '../map/SafeMap'
import { Choice } from '../ui/Choice'
import { countriesOptions } from './compareData'
import { TopicSelect } from './Compare'
import './suppliers.css'

const amount = (n?: number) => (n === undefined ? 'Sin dato' : number(n / 1000, 3))
function yearOptions(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const key = String(to - i)
    return { key, label: key }
  })
}

function SupplierMap({
  pair,
  target,
  second,
}: {
  pair: SupplierPair
  target: ViewTarget
  second?: boolean
}) {
  const data = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const side = second ? 'b' : 'a'
  const account = second ? pair.end : pair.start
  const year = second ? c.gasEnd : c.gasStart
  const highlight = pair.selected[side]
  const points = useMemo(() => {
    const items: Mark[] = []
    for (const row of pair.rows) {
      const country = data.countries[row.key]
      const observation = row[side]
      if (!country || !observation.ratio || row.key === c.reporter) continue
      items.push({
        id: row.key,
        label: `${country.name} · ${observation.label} · ${amount(observation.value)} millones de m³`,
        coord: [country.lon, country.lat],
        shape: 'node',
        size: 38 * Math.sqrt(observation.ratio / 100),
        color: row.key === c.partner ? '#ea5947ed' : '#154be3cd',
      })
    }
    return items.sort((a, b) => b.size! - a.size!)
  }, [data, c.partner, c.reporter, pair, side])
  const missing = account.partners.length - points.length
  const names = [
    c.partner,
    c.reporter,
    ...pair.rows.filter((row) => Math.max(row.a.ratio ?? 0, row.b.ratio ?? 0) >= 3).map((row) => row.key),
  ]
  const move = (camera: Camera) => {
    if (second && !c.synced) compare({ secondCamera: camera }, false)
    else compare({ camera }, false)
  }
  return (
    <section className="supplier-side" aria-label={`Mapa de ${year}`}>
      <div className="supplier-year">
        <h2>
          <Choice
            options={second ? yearOptions(c.gasStart + 1, 2024) : yearOptions(1990, c.gasEnd - 1)}
            value={String(year)}
            onChange={(v) => compare(second ? { gasEnd: +v } : { gasStart: +v })}
            label={second ? 'Año final' : 'Año inicial'}
          />
        </h2>
        <span className="supplier-figure">{highlight.label}</span>
        <span className="supplier-detail">
          {highlight.value !== undefined
            ? `${amount(highlight.value)} de ${amount(account.total)}`
            : `Total · ${amount(account.total)}`}{' '}
          millones de m³
        </span>
      </div>
      <div className="supplier-cartography">
        <MapView
          palette="compare"
          slot={second ? 'secondary' : 'primary'}
          linked={c.synced}
          catalogue={data}
          features={points}
          target={target}
          active={c.partner}
          countries={[c.partner, c.reporter]}
          symbolLabels={names}
          cohort={isUnion(c.reporter) ? account.members : undefined}
          camera={second && !c.synced ? c.secondCamera : c.camera}
          onMove={(camera, _, manual) => {
            if (manual) move(camera)
          }}
          onPick={(hit) => compare({ partner: hit.ids[0] })}
        />
      </div>
      <div className="supplier-foot">
        <span>
          {points.length === 1 ? '1 origen en el mapa' : `${points.length} orígenes en el mapa`}
          {missing ? ` · ${missing} solo en tabla` : ''}
        </span>
        {isUnion(c.reporter) && <span className="cohort-key">{account.members.length} miembros</span>}
        <button
          className="text-button"
          onClick={() =>
            compare({ topic: 'gas', gasYear: year, camera: null, secondCamera: null, showNetwork: false })
          }
        >
          Abrir {year}
          <ArrowUpRight />
        </button>
      </div>
    </section>
  )
}

export function Suppliers({ gas }: { gas: GasData }) {
  const data = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const reg = data.countries
  const { gasStart, gasEnd, external, reporter, partner } = c
  const pair = useMemo(
    () => supplierComparison(gas, { gasStart, gasEnd, external, reporter, partner }),
    [gas, gasStart, gasEnd, external, reporter, partner],
  )
  const { selected, rows, limits } = pair
  const label = (code: string) => countryName(reg, code)
  const target = useMemo<ViewTarget>(() => {
    const codes = [...pair.start.partners, ...pair.end.partners].map((p) => p.key)
    if (isUnion(reporter)) codes.push(...pair.start.members, ...pair.end.members)
    else codes.push(reporter)
    const coords: Coord[] = []
    for (const key of new Set(codes)) {
      const place = reg[key]
      if (place) coords.push([place.lon, place.lat])
    }
    return coords.length > 1 ? { bounds: narrowBounds(coords), padding: 64 } : 'world'
  }, [pair, reg, reporter])
  const reporters = countriesOptions(reg, Object.keys(gas.series)).map((o) =>
    o.key === 'EU27'
      ? { ...o, label: 'Unión Europea · 27 fijos' }
      : o.key === 'EUH'
        ? { ...o, label: 'UE histórica · miembros al cierre' }
        : o,
  )
  const changeReporter = (reporter: string) => compare({ reporter, camera: null, secondCamera: null })
  const choices = countriesOptions(
    reg,
    rows.map((r) => r.key),
  )
  const region = reporter === 'EU27' ? 'UE-27 fija' : label(reporter)
  return (
    <>
      <div className="comparison-title supplier-title">
        <h1 className="duo-title">
          <Choice
            label="Origen destacado"
            value={partner}
            options={choices}
            onChange={(partner) => compare({ partner })}
          >
            {label(partner)}
          </Choice>
          <ArrowRight />
          <Choice
            label="Territorio importador"
            value={reporter}
            options={reporters}
            onChange={changeReporter}
          >
            {region}
          </Choice>
        </h1>
        <span className="separator" />
        <TopicSelect />
        <button
          className="sync-button"
          aria-pressed={c.synced}
          onClick={() => compare({ synced: !c.synced, secondCamera: c.synced ? c.camera : null })}
        >
          {c.synced ? <Link2 /> : <Unlink2 />} Sincronizar mapas
        </button>
      </div>
      <div className="supplier-key">
        <span>
          <i />
          Cuota de {label(partner)}
        </span>
        <span>
          <i className="other-dot" />
          Otros orígenes
        </span>
        <span>Área proporcional a la cuota en ambos mapas</span>
        {isUnion(reporter) && (
          <label className="check">
            <input type="checkbox" checked={external} onChange={() => compare({ external: !external })} />
            Excluir intercambios internos
          </label>
        )}
      </div>
      <div className="supplier-maps">
        <SupplierMap pair={pair} target={target} />
        <SupplierMap pair={pair} target={target} second />
      </div>
      <section className="supplier-analysis">
        <div className="supplier-conclusion">
          <h2>Cambio de cuota</h2>
          <strong aria-live="polite">{changeLabel(selected.difference)}</strong>
          <span>
            {selected.reason ||
              `${label(partner)} · ${selected.a.label} en ${gasStart} y ${selected.b.label} en ${gasEnd}. Diferencia en puntos porcentuales (pp).`}
          </span>
          <button className="text-button" onClick={() => modal('sources')}>
            Ver cálculo
            <Info />
          </button>
        </div>
        <div className="supplier-table" tabIndex={0} role="region" aria-label="Comparativa de orígenes">
          <table className="research-table">
            <thead>
              <tr>
                <th scope="col">Origen</th>
                <th scope="col">{gasStart} · millones de m³</th>
                <th scope="col">{gasStart} · cuota</th>
                <th scope="col">{gasEnd} · millones de m³</th>
                <th scope="col">{gasEnd} · cuota</th>
                <th scope="col">Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  aria-selected={row.key === partner}
                  onClick={() => compare({ partner: row.key })}
                >
                  <td>
                    <button aria-pressed={row.key === partner}>{label(row.key)}</button>
                  </td>
                  <td>{row.a.value === undefined ? row.a.status : amount(row.a.value)}</td>
                  <td>{row.a.label}</td>
                  <td>{row.b.value === undefined ? row.b.status : amount(row.b.value)}</td>
                  <td>{row.b.label}</td>
                  <td title={row.reason || undefined}>
                    {row.difference == null ? '—' : changeLabel(row.difference)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="method">
          Eurostat · Gas natural, incluido el GNL. Se conservan el origen elegido y los socios con volumen
          positivo en alguno de los dos años. La tabla incluye categorías sin posición en el mapa. Un
          guion indica que falta una cuota comparable.{limits.length > 0 && ' ' + limits.join(' ')} Los
          porcentajes se restan antes de redondear. El origen declarado no acredita una ruta física.
        </p>
      </section>
    </>
  )
}
