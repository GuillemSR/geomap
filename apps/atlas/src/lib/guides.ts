/** Indexed without loading the notebook, its chart code or the observations. */
export const guides = {
  'households-case': {
    label: 'Vivienda y salarios',
    title: 'Vivienda, salarios y precios en España',
    detail: 'Rentas, salarios y coste de vida',
    terms: 'hogares trabajo ipc epa ine inflación vivienda alquiler madrid barcelona',
    requires: 'ob-catalog',
  },
  'income-case': {
    label: 'Poder de compra',
    title: '¿Qué compra el salario de hoy?',
    detail: 'Salarios, pensiones y cestas de precios',
    terms:
      'poder adquisitivo dinero ipc coste de vida inflación precios alquiler energía jubilación pensión paridad consumo',
    requires: 'ob-s-es-price-index',
  },
  'fiscal-case': {
    label: 'Impuestos y deuda',
    title: 'Del impuesto al presupuesto público',
    detail: 'España y Portugal · Hacienda pública',
    terms: 'deuda pib recaudacion aeat españa iva irpf gasto ingresos intereses refinanciación',
    requires: 'ob-catalog',
  },
  'population-case': {
    label: 'Envejecimiento',
    title: 'La edad de un territorio',
    detail: 'Zamora, Madrid, Japón y México',
    terms: 'poblacion pirámide provincia envejecimiento españa demografía dependencia pensiones',
    requires: 'ob-catalog',
  },
  'electric-case': {
    label: 'Electricidad ibérica',
    title: 'La electricidad entre España y Portugal',
    detail: 'Generación y flujos físicos',
    terms: 'energía electrica renovables solar península ibérica interconexión saldo españa portugal',
    requires: 'ob-s-power-net',
  },
  'water-case': {
    label: 'Agua y agricultura',
    title: '¿Dónde escasea el agua?',
    detail: 'Marruecos, España, India y Chile',
    terms: 'riego sequía recursos hídricos estrés hidrico agua agricultura embalses medio ambiente',
    requires: 'ob-catalog',
  },
  'olive-case': {
    label: 'Aceite de oliva',
    title: 'Los destinos del aceite de oliva español',
    detail: 'Exportaciones de virgen extra',
    terms: 'aceite españa italia aove usa comercio exterior concentración producto hs22 150920',
    requires: 'ob-hs22',
  },
} as const
export type GuideKey = keyof typeof guides
export type CaseKey = 'it-case' | 'es-case' | 'li-case' | GuideKey
export const guideKeys = Object.keys(guides) as GuideKey[]
export function isCaseKey(key: string): key is CaseKey {
  return key === 'it-case' || key === 'es-case' || key === 'li-case' || Object.hasOwn(guides, key)
}
