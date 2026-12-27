import type { GasData } from '../lib/model'
import type { MonthlyGas } from '../lib/monthly'
import { isMonthlyReporter } from '../lib/monthly'
import { countryName, number } from '../lib/model'
import { useTable } from '../lib/data'
import { change, useAtlas } from '../lib/store'
import { Block, Jump, Pending } from './components'
import type { Account } from './trade'
import { imports, parties, money, percent, stress } from './trade'
import { asGas, gasSeries, gasScenario, physical } from './gasContrast'

export function GasContrast({ account }: { account: Account }) {
  const { manifest, countries } = useAtlas((s) => s.data)
  const scene = useAtlas((s) => s.scene)
  const r = scene.relations
  const source = gasSeries(r)
  const table = useTable<GasData | MonthlyGas>(manifest, source ?? 'gas', !!source)
  if (!source) return null
  if (!table.data) return <Pending {...table} />
  const scenario = gasScenario(r, table.data)
  if (scenario) {
    const value = stress(account, r)
    const name = (k: string) => countryName(countries, k)
    return (
      <Block
        className="rd-products rd-contrast rd-volume-stress"
        title="Interrupción por valor y por volumen"
        subtitle={`${name(r.market)} · ${scenario.unit} · ${r.year} · parte de las importaciones que quedaría sin cubrir`}
      >
        <div className="rd-contrast-line">
          <span>Valor · BACI</span>
          <strong>{percent(value.lost, 2)}</strong>
          <div>
            <i style={{ width: `${100 * (value.lost ?? 0)}%` }} />
          </div>
          <span>
            {money(value.gap)} de {money(account.total)}
          </span>
        </div>
        <div className="rd-contrast-line">
          <span>Volumen · Eurostat</span>
          <strong>{percent(scenario.lost, 2)}</strong>
          <div>
            <i style={{ width: `${100 * (scenario.lost ?? 0)}%` }} />
          </div>
          <span>
            {asGas(scenario.gap)} de {asGas(scenario.total)}
          </span>
        </div>
        <div className="rd-volume-parts">
          {scenario.partners.map(({ peer, record }) => (
            <span key={peer}>
              {name(peer)} <b>{asGas(record?.volume ?? null)}</b>
            </span>
          ))}
        </div>
        <p className="rd-note">
          {scenario.missing.length
            ? `Falta una observación o un denominador válido para ${scenario.missing.map(name).join(', ')}. Se omite el cálculo de volumen.`
            : scenario.conflict
              ? 'Los volúmenes del grupo exceden el total publicado. Se omite el cálculo.'
              : `El corte del ${r.cut} % afectaría a ${asGas(scenario.removed)}. Sustituir un ${r.recovery} % de esa cantidad recuperaría ${asGas(scenario.restored)}.`}{' '}
          {scenario.caution} Cada serie usa su propia base. El volumen procede del gas declarado a
          Eurostat, sin convertir dólares en m³ ni asignar una ruta física.
        </p>
      </Block>
    )
  }
  const record = physical(r, table.data)
  if (!record) return null
  const [origin, buyer] = parties(r)
  const part = imports(r) ? account.flow?.share : account.flow?.otherShare
  const denominator = imports(r) ? account.total : account.counterpart
  const originName = countryName(countries, origin)
  const open = () => {
    const base = { ...scene.comparison, camera: null, showNetwork: false }
    if (source === 'monthly' && isMonthlyReporter(buyer)) {
      change({
        mode: 'compare',
        comparison: {
          ...base,
          topic: 'monthly',
          monthlyReporter: buyer,
          monthlyPartner: origin,
          monthlyYear: r.year,
          monthlyPeriod: 0,
          monthlyMeasure: r.product === '271111' ? 'lng' : 'other',
        },
      })
    } else
      change({
        mode: 'compare',
        comparison: {
          ...base,
          topic: 'gas',
          reporter: buyer,
          partner: origin,
          gasYear: r.year,
          external: buyer === 'EU27',
        },
      })
  }
  return (
    <Block
      className="rd-products rd-contrast"
      title={`Peso de ${originName} en las compras de ${countryName(countries, buyer)}`}
      subtitle={`${record.unit} · ${r.year} · cuota sobre las importaciones`}
      extra={
        <Jump onClick={open}>{source === 'gas' ? 'Abrir Eurostat' : 'Abrir el detalle mensual'}</Jump>
      }
    >
      <div className="rd-contrast-line">
        <span>Valor · BACI</span>
        <strong>{percent(part, 2)}</strong>
        <div>
          <i style={{ width: `${100 * (part ?? 0)}%` }} />
        </div>
        <span>
          {money(account.flow?.amount)} de {money(denominator)}
        </span>
      </div>
      <div className="rd-contrast-line">
        <span>Volumen · Eurostat</span>
        <strong>{record.quota == null ? 's/d' : number(record.quota, 2) + ' %'}</strong>
        <div>
          <i style={{ width: `${record.quota ?? 0}%` }} />
        </div>
        <span>
          {asGas(record.volume)} de {asGas(record.denominator)}
        </span>
      </div>
      <p className="rd-note">
        {record.detail}. {record.caution} BACI reconcilia partes comerciales y Eurostat registra entradas
        de gas. Las cuotas pueden diferir por precios, cobertura y clasificación. Ninguna permite deducir
        la utilización de un gasoducto.
      </p>
    </Block>
  )
}
