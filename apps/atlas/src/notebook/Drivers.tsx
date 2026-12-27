import { useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import type { SavedView } from '../lib/scene'
import { openView } from '../lib/store'
import { energyText } from '../corridors/model'
import { attributionMethod, signedEnergy } from '../corridors/drivers'
import type { Attribution } from '../corridors/drivers'

export function Drivers({ group, base }: { group: Attribution; base: SavedView }) {
  const [mask, set] = useState(group.all)
  const uncovered = group.values[mask]
  const max = Math.max(...group.drivers.map((d) => Math.abs(d.amount)))
  const open = () => openView({ ...base, scene: { ...base.scene, relations: group.scenario(mask) } })
  const total = group.drivers.length
  const count = group.drivers.filter((d) => mask & d.bit).length
  return (
    <details className="wb-drivers">
      <summary>
        <ChevronDown />
        <span>¿Qué explica la diferencia?</span>
        <small>
          {total} {total === 1 ? 'cambio' : 'cambios'} · {group.values.length} combinaciones
        </small>
      </summary>
      <div className="wb-attribution">
        <p>
          Parte de A y activa los cambios de B que quieras probar. La columna «Aporte» reparte el cambio
          completo entre A y B y permanece fija.
        </p>
        <div className="wb-driver-report">
          <table>
            <thead>
              <tr>
                <th>Usar en la prueba</th>
                <th>A → B</th>
                <th>Solo</th>
                <th>Aporte</th>
              </tr>
            </thead>
            <tbody>
              {group.drivers.map((d) => (
                <tr key={d.key}>
                  <th scope="row">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!(mask & d.bit)}
                        onChange={() => set(mask ^ d.bit)}
                      />
                      {d.name}
                    </label>
                  </th>
                  <td>
                    {d.before} → {d.after}
                  </td>
                  <td>{signedEnergy(d.isolated)}</td>
                  <td>
                    <span className={d.amount > 0 ? 'adverse' : ''}>{signedEnergy(d.amount)}</span>
                    <i className={d.amount > 0 ? 'adverse' : ''} aria-hidden="true">
                      <b style={{ width: (max ? (100 * Math.abs(d.amount)) / max : 0) + '%' }} />
                    </i>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="wb-try">
          <div>
            <button onClick={() => set(0)} disabled={mask === 0}>
              Partir de A
            </button>
            <button onClick={() => set(group.all)} disabled={mask === group.all}>
              Aplicar todo B
            </button>
          </div>
          <output aria-live="polite">
            <small>
              {count} de {total} · Sin cubrir
            </small>
            <strong>{energyText(uncovered)}</strong>
            <span>{signedEnergy(uncovered - group.values[0])} frente a A</span>
          </output>
          <button onClick={open}>
            Abrir prueba <ArrowUpRight />
          </button>
        </div>
        <p>{attributionMethod} Las casillas de prueba no modifican las vistas guardadas ni su informe.</p>
      </div>
    </details>
  )
}
