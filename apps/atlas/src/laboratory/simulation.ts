import type { Shock } from './studies'
import type { Cell } from '../observatory/model'

type Parameter = {
  label: string
  unit: string
  default: number
  max: number
  step: number
}
export type Experiment = {
  title: string
  base: string
  result: string
  unit: string
  formula: string
  limit: string
  change: Parameter
  offset: Parameter
}
export type Outcome = {
  initial: number
  absorbed: number
  residual: number
}
function percent(label: string, value: number): Parameter {
  return { label, unit: '%', default: value, max: 100, step: 5 }
}

export const experiments: Record<Shock, Experiment> = {
  supply: {
    title: 'Interrupción de suministro',
    base: 'energy-dependence',
    result: 'Demanda anual sin cubrir',
    unit: '% del uso de energía',
    formula: 'Importaciones netas sobre uso × fracción interrumpida × fracción sin sustituir.',
    limit:
      'Ejercicio anual con demanda constante. Solo admite saldos importadores entre 0 y 100 %. Una cifra negativa describe un exportador neto. Las rutas, los inventarios y la estacionalidad pueden alterar el resultado.',
    change: percent('Importaciones netas interrumpidas', 30),
    offset: percent('Sustitución del flujo interrumpido', 50),
  },
  price: {
    title: 'Encarecimiento de los combustibles',
    base: 'fuel-imports',
    result: 'Gasto adicional en importaciones',
    unit: '% de la factura inicial',
    formula:
      'Combustibles sobre las importaciones de mercancías × subida del precio × fracción sin cobertura.',
    limit:
      'Volumen, tipo de cambio y precios del resto de mercancías constantes. La cobertura protege al precio de partida. La cifra se refiere a compras de bienes, sin servicios ni ventas al exterior.',
    change: { ...percent('Subida del precio', 25), max: 200 },
    offset: percent('Compras a precio protegido', 20),
  },
  interest: {
    title: 'Refinanciación de deuda',
    base: 'debt',
    result: 'Coste anual adicional',
    unit: '% del PIB de partida',
    formula: 'Deuda bruta sobre PIB × subida en puntos básicos ÷ 10 000 × fracción refinanciada.',
    limit:
      'La nueva tasa rige doce meses para la parte refinanciada. El PIB y el principal permanecen fijos. Se excluyen amortizaciones, cambios de divisa y nuevas emisiones netas. Cien puntos básicos equivalen a un punto porcentual.',
    change: {
      label: 'Subida del tipo de interés',
      unit: 'pb',
      default: 200,
      max: 1000,
      step: 25,
    },
    offset: percent('Deuda que conserva el tipo anterior', 80),
  },
  sales: {
    title: 'Caída de la demanda exterior',
    base: 'exports',
    result: 'Ventas brutas sin recolocar',
    unit: '% del PIB de partida',
    formula: 'Exportaciones sobre PIB × caída de pedidos × parte sin comprador alternativo.',
    limit:
      'Los precios se mantienen y los pedidos recuperados conservan su importe. Mide ventas brutas expuestas. Una estimación del efecto sobre el PIB exigiría descontar insumos importados y modelizar las respuestas de producción y empleo.',
    change: percent('Pedidos perdidos', 15),
    offset: percent('Ventas recolocadas', 30),
  },
  remit: {
    title: 'Descenso de remesas',
    base: 'remittances',
    result: 'Transferencias sin compensar',
    unit: '% del PIB de partida',
    formula: 'Remesas recibidas sobre PIB × reducción del flujo × fracción sin compensar.',
    limit:
      'El escenario mantiene fijos el tipo de cambio y el PIB. Los receptores pueden ajustar ahorro y consumo de forma distinta. Para estimar pobreza se necesitaría información de cada hogar.',
    change: percent('Reducción de remesas', 20),
    offset: percent('Transferencias alternativas', 10),
  },
}

export function simulate(shock: Shock, base: Cell, change: number, offset: number): Outcome | null {
  const experiment = experiments[shock]
  if (
    base === null ||
    !Number.isFinite(base) ||
    base < 0 ||
    ((shock === 'supply' || shock === 'price') && base > 100)
  )
    return null
  if (
    !Number.isFinite(change) ||
    !Number.isFinite(offset) ||
    change < 0 ||
    offset < 0 ||
    change > experiment.change.max ||
    offset > experiment.offset.max
  )
    return null
  const initial = base * (change / (shock === 'interest' ? 10000 : 100))
  const absorbed = initial * (offset / 100)
  if (!Number.isFinite(initial)) return null
  return { initial, absorbed, residual: initial - absorbed }
}
