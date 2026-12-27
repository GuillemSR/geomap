import { ArrowDownLeft, ArrowUpRight, Equal, Minus, Plus } from 'lucide-react'
import { quantity } from '../observatory/analysis'
import type { Dossier } from './analysis'
import type { WriteLab } from './config'
import { balance } from './power'

export function Power({ file, write }: { file: Dossier; write: WriteLab }) {
  const { q, d } = file
  const labels = ['Fósiles', 'Nuclear', 'Renovables']
  const ids = ['fossil', 'nuclear', 'renew']
  const cards = [q.area, q.peer].filter(Boolean).map((area) => ({ area, ...balance(file, area) }))
  return (
    <section className="lab-balances" aria-label="Composición de la generación">
      {cards.map(({ area, generated, demand, net, gap, groups, residual, discrepancy }) => {
        const negative = net !== null && net < 0
        const Direction = negative ? ArrowUpRight : ArrowDownLeft
        const ready =
          generated !== null &&
          generated > 0 &&
          residual !== null &&
          Math.abs(residual) <= Math.max(0.021, generated * 0.000001) &&
          groups.every((v) => v !== null && v >= 0)
        return (
          <article className="lab-box lab-balance" key={area}>
            <div className="lab-subhead">
              <h3>{d.catalog.areas[area]}</h3>
              <span>
                {net === null ? (
                  'Saldo sin dato'
                ) : net === 0 ? (
                  'Saldo nulo'
                ) : (
                  <>
                    <Direction size={13} />
                    {negative ? 'Exportador neto' : 'Importador neto'}
                  </>
                )}
              </span>
            </div>
            <div className="lab-equation">
              <button type="button" onClick={() => write({ focus: 'power-generated' })}>
                <small>Generación</small>
                <span>{quantity(generated, 2, 'TWh')}</span>
              </button>
              {negative ? <Minus size={13} /> : <Plus size={13} />}
              <button type="button" onClick={() => write({ focus: 'power-net' })}>
                <small>{negative ? 'Exportación neta' : 'Saldo importador'}</small>
                <span>{quantity(net === null ? null : Math.abs(net), 2, 'TWh')}</span>
              </button>
              {gap !== null && !discrepancy ? <Equal size={13} /> : <span>·</span>}
              <button type="button" onClick={() => write({ focus: 'power-demand' })}>
                <small>Demanda</small>
                <span>{quantity(demand, 2, 'TWh')}</span>
              </button>
            </div>
            {ready && (
              <div className="lab-mix" aria-hidden="true">
                {groups.map((n, i) => (
                  <i key={ids[i]} style={{ flexGrow: n ?? 0 }} />
                ))}
              </div>
            )}
            <div className="lab-mix-labels">
              {groups.map((n, i) => (
                <button type="button" key={ids[i]} onClick={() => write({ focus: 'power-' + ids[i] })}>
                  <small>
                    <i />
                    {labels[i]}
                  </small>
                  <b>{quantity(n, 2, 'TWh')}</b>
                </button>
              ))}
            </div>
            {gap === null ? (
              <p>Faltan componentes para verificar el balance.</p>
            ) : discrepancy ? (
              <p className="ob-warning">
                Diferencia entre demanda y suma de entradas · {quantity(gap, 3, 'TWh', false, true)}
              </p>
            ) : (
              <p>La suma coincide con la demanda dentro del margen de redondeo.</p>
            )}
            {!ready && (
              <p>
                {residual === null
                  ? 'El desglose por fuente está incompleto.'
                  : 'Diferencia entre producción y desglose · ' +
                    quantity(residual, 3, 'TWh', false, true)}
              </p>
            )}
          </article>
        )
      })}
    </section>
  )
}
