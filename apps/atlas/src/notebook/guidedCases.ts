import type { BoardQuery, IncomeQuery, Watch } from '../observatory/config'
import type { LabQuery } from '../laboratory/config'
import type { Relations } from '../relations/config'
import { guides, type GuideKey } from '../lib/guides'
import { initial, type Scene, type Annotation } from '../lib/scene'
import { recorder } from './case'
import { pairViews } from './difference'

function observe(id: string, patch: Partial<Watch> = {}): Scene {
  return { ...initial, mode: 'observatory', watch: { ...initial.watch, id, section: 'series', ...patch } }
}
function monitor(
  series: string[],
  cut: string,
  area = 'ESP',
  peer = '',
  preset: BoardQuery['preset'] = 'custom',
) {
  return observe(series[0] ?? 'es-growth', {
    section: 'monitor',
    area,
    board: { series, preset, peer, cut, policy: 'common' },
  })
}
function lab(study: string, period: string, patch: Partial<LabQuery> = {}): Scene {
  return { ...initial, mode: 'laboratory', lab: { ...initial.lab, study, period, ...patch } }
}
function route(patch: Partial<Relations>): Scene {
  return { ...initial, mode: 'relations', relations: { ...initial.relations, ...patch } }
}
type Step = {
  title: string
  scene: Scene
  tags: string[]
  text: string
  kind: Annotation['kind']
  pair?: [number, number]
}
function step(
  title: string,
  scene: Scene,
  tags: string[],
  text: string,
  kind: Step['kind'] = 'question',
): Step {
  return { title, scene, tags, text, kind }
}
function compare(
  left: number,
  right: number,
  title: string,
  text: string,
  kind: Step['kind'] = 'question',
): Step {
  return { title, scene: initial, tags: ['Comparación'], text, kind, pair: [left, right] }
}

const household = ['es-earnings', 'es-wages', 'es-cpi', 'es-core', 'es-hpi', 'es-effort', 'es-saving']
function purchasing(id: string, patch: Partial<IncomeQuery> = {}) {
  return observe(id, {
    section: 'purchasing',
    income: { ...initial.watch.income, basis: 'es-earnings', start: '2019-Q4', end: '2025-Q4', ...patch },
  })
}
const taxes = [
  'es-tax',
  'es-tax-direct',
  'es-tax-indirect',
  'es-tax-fees',
  'es-tax-irpf',
  'es-tax-vat',
  'es-tax-profits',
]
const debt = (offset: number) => lab('debt', '2025', { panel: 'test', change: 200, offset })
const grid = (year: number) => route({ tab: 'energy', energy: 'grid', border: 'ESPT', gridYear: year })
const exportsOfOil = (year: number, market = 'ESP') =>
  lab('trade', String(year), {
    panel: 'goods',
    goods: { ...initial.lab.goods, market, side: 'exports', filter: '150920', product: '150920', year },
  })
const oil = (patch: Partial<Relations>) =>
  route({
    tab: 'trade',
    market: 'ESP',
    product: '150920',
    side: 'exports',
    peer: 'ITA',
    year: 2024,
    ...patch,
  })

/** Step numbers in comparisons are the same ones that the reader sees in the index. */
const itinerary = {
  'households-case': {
    description:
      'Compara dos cierres en España. Revisa las diferencias autonómicas y contrasta el alquiler con la renta de los hogares de Barcelona y Madrid.',
    steps: [
      step(
        'Antes de la pandemia · diciembre de 2019',
        monitor(household, '2019-12'),
        ['España', 'Hogares'],
        'Usa el cuarto trimestre para las magnitudes salariales y diciembre para los precios. Cada tasa ya contiene su propio periodo de comparación.',
        'fact',
      ),
      step(
        'El mismo panel a finales de 2025',
        monitor(household, '2025-12'),
        ['Salarios', 'Vivienda'],
        'El coste salarial medio por trabajador y mes alcanza 2.531,22 € en el cuarto trimestre. La distribución de pagas extraordinarias aconseja comparar trimestres equivalentes.',
        'fact',
      ),
      compare(
        1,
        2,
        'Qué cambió en seis años',
        '¿Qué parte del cambio está expresada en euros y cuál en puntos porcentuales? La diferencia entre dos tasas interanuales de inflación no mide el aumento acumulado de precios.',
      ),
      step(
        'La energía dentro del IPC',
        observe('es-cpi', { section: 'cross', against: 'es-cpi-energy', crossAt: '2025-12', span: '10' }),
        ['IPC', 'Energía'],
        'La energía forma parte del índice general. La correlación puede recoger ese vínculo mecánico. ¿Se mantiene si eliges la inflación subyacente y cambias la ventana a cinco años?',
      ),
      step(
        'El empleo en Cataluña y Madrid',
        observe('epa-unemployment', { area: 'A09', peers: ['A13'], at: '2025-Q4' }),
        ['EPA', 'Paro'],
        'Compara la tasa sobre la población activa. Cambia a la vista territorial para situar las dos comunidades entre las 19 unidades publicadas. ¿Qué ocurre si consultas la tasa de empleo?',
      ),
      step(
        'Precio de compra por comunidad',
        observe('es-hpi', { area: 'A09', section: 'territory', at: '2025-Q4' }),
        ['IPV', 'Autonomías'],
        'El IPV muestra aquí el crecimiento interanual del precio de compra. Una comunidad con un aumento mayor puede partir de precios inferiores por metro cuadrado.',
        'fact',
      ),
      step(
        'Barcelona y Madrid · el alquiler en 2024',
        monitor(
          ['town-rent', 'town-house-income', 'town-rent-income', 'town-income'],
          '2024-12',
          'M08019',
          'M28079',
        ),
        ['Alquiler', 'Municipios'],
        'Anualiza la mediana de 900 € en Barcelona y divídela por los 49.915 € de renta media por hogar. El 21,64 % combina dos distribuciones. Para estimar el esfuerzo familiar se necesita emparejar ingreso y alquiler del mismo hogar.',
        'fact',
      ),
      step(
        'La perspectiva europea',
        lab('habitat', '2024', { group: 'eu' }),
        ['Eurostat', 'Portugal'],
        '¿Coinciden los países donde más sube la vivienda con aquellos en que más personas declaran dificultades para calentarla? Revisa el año y la población de referencia de cada encuesta.',
      ),
    ],
  },
  'income-case': {
    description:
      'Sigue seis años de costes salariales en España. Cambia la cesta de precios, examina una pensión y compara la evolución del consumo en Europa.',
    steps: [
      step(
        'El salario y el IPC general',
        purchasing('es-earnings'),
        ['España', 'Coste salarial'],
        'Entre los cuartos trimestres de 2019 y 2025, el coste salarial mensual medio subió de 2.075,43 a 2.531,22 €. En euros de 2025 la diferencia fue de 0,77 €. La media refleja también cambios en la composición del empleo.',
        'fact',
      ),
      step(
        'El mismo salario frente al IPC subyacente',
        purchasing('es-earnings', { deflator: 'es-price-core' }),
        ['IPC', 'Subyacente'],
        'El IPC subyacente excluye productos energéticos y alimentos sin elaborar. ¿Qué cambio real se obtiene al mantener las mismas fechas y el mismo coste salarial?',
      ),
      compare(
        1,
        2,
        'Cuánto influye la cesta elegida',
        'La variación real se obtiene dividiendo dos índices. Al pasar del IPC general al subyacente cambia el poder de compra medido. El importe nominal de ambas consultas coincide.',
        'fact',
      ),
      step(
        'Cien euros para energía',
        purchasing('es-price-energy', {
          basis: 'money',
          deflator: 'es-price-energy',
          start: '2019-12',
          end: '2025-12',
        }),
        ['Energía', 'IPC'],
        '¿Qué cantidad de diciembre de 2025 habría permitido mantener una compra energética de 100 € de diciembre de 2019? Ajusta el importe en la calculadora. Los informes solo conservan la base de 100.',
      ),
      step(
        'Trabajador y hora efectiva',
        purchasing('es-earnings-hour', { basis: 'es-earnings-hour' }),
        ['Salario', 'Horas'],
        'Contrasta el coste por hora con la primera ficha. Las horas efectivas cambian con el calendario laboral, el tipo de jornada y las ausencias.',
      ),
      step(
        'Una pensión de jubilación media',
        purchasing('es-retirement-year', { basis: 'es-retirement-year', start: '2019', end: '2025' }),
        ['Jubilación', 'Pensiones'],
        'Cada extremo combina una pensión mensual media del año con doce meses de IPC. Las altas y las bajas afectan a la media. La trayectoria de una pensión individual puede ser distinta.',
        'fact',
      ),
      step(
        'Precios en España y Portugal',
        purchasing('consumer-prices', { basis: 'world', start: '2019', end: '2024', peer: 'PRT' }),
        ['Precios', 'Portugal'],
        'Usa una misma fuente anual para 2019–2024. Las curvas comparan la evolución de los precios dentro de cada país. ¿Se puede deducir de ellas en qué país cuesta más vivir?',
      ),
      step(
        'Consumo por habitante en paridad de compra',
        observe('consumption-ppp-pc', { at: '2023', peers: ['PRT', 'FRA', 'DEU'] }),
        ['Consumo', 'Paridad'],
        'La paridad de poder adquisitivo ajusta las diferencias de nivel de precios. En 2023 se comparan dólares internacionales de 2021 por persona, incluidos los gastos de instituciones sin fines de lucro al servicio de los hogares.',
        'fact',
      ),
    ],
  },
  'fiscal-case': {
    description:
      'Reconstruye la recaudación de la AEAT y consulta el presupuesto del conjunto de las administraciones. Simula dos ritmos de refinanciación de deuda.',
    steps: [
      step(
        'Recaudación en 2024',
        monitor(taxes, '2024-12'),
        ['AEAT', 'Caja'],
        'Suma impuestos directos, indirectos y tasas y otros ingresos. El IRPF y el IVA ya pertenecen a los dos primeros capítulos.',
        'fact',
      ),
      step(
        'Recaudación en 2025',
        monitor(taxes, '2025-12'),
        ['AEAT', 'Impuestos'],
        'El total alcanza 325.355,829 millones de euros corrientes. Abre la fuente para comprobar el criterio de caja y el ámbito de gestión antes de interpretar el crecimiento.',
        'fact',
      ),
      compare(
        1,
        2,
        'Qué capítulos explican el cambio',
        '¿Cuánto del incremento de 30.622,102 millones de euros procede de los impuestos directos? Una variación en caja puede reflejar cambios en bases, tipos, devoluciones o calendario.',
      ),
      step(
        'Las cuentas públicas completas',
        monitor([], '2025-12', 'ESP', '', 'state'),
        ['Sector público', 'PIB'],
        'El saldo de las administraciones incluye más operaciones que los impuestos gestionados por la AEAT. Localiza las cotizaciones y comprueba el periodo que acompaña a cada importe.',
        'fact',
      ),
      step(
        'Impuestos en España y Portugal',
        lab('taxation', '2023', { group: 'eu' }),
        ['OCDE', 'Fiscalidad'],
        '¿Qué peso tienen las cotizaciones en ambos países? Las cuatro familias se expresan en porcentaje del PIB y la clasificación tiene más partidas.',
      ),
      step(
        'La deuda sobre una base común',
        lab('debt', '2025', { group: 'eu' }),
        ['FMI', 'Deuda'],
        'Usa una misma edición del FMI para ambos países. Contrasta el saldo primario y el saldo total. La deuda se mide en una fecha y el saldo durante un ejercicio.',
        'fact',
      ),
      step(
        'Escenario A · refinanciar el 20 %',
        debt(80),
        ['Tipos', 'Escenario'],
        'El coste aumenta 200 puntos básicos en la quinta parte de la deuda. Se mantiene el tipo del 80 % restante. El cálculo fija el PIB de partida durante doce meses.',
        'hypothesis',
      ),
      step(
        'Escenario B · refinanciar el 40 %',
        debt(60),
        ['Tipos', 'Escenario'],
        'Duplica la parte refinanciada sin cambiar el aumento del tipo. La composición por vencimientos de la cartera real puede ser distinta.',
        'hypothesis',
      ),
      compare(
        7,
        8,
        'Sensibilidad al calendario de vencimientos',
        'La diferencia adicional es deuda sobre PIB por 0,02 por 0,20. El resultado representa un coste anual teórico en relación con el PIB de partida.',
        'hypothesis',
      ),
    ],
  },
  'population-case': {
    description:
      'Compara las pirámides de dos provincias y el cambio en España. Cambia después a una fuente común para estudiar Japón y México.',
    steps: [
      step(
        'España · pirámide de 1990',
        observe('es-pop', { section: 'age', ageYear: '1990' }),
        ['INE', 'Edades'],
        'Mira la anchura de las barras entre 20 y 34 años. ¿Dónde aparecerán esas cohortes 35 años después si descontamos mortalidad y movimientos migratorios?',
      ),
      step(
        'España · pirámide de 2025',
        observe('es-pop', { section: 'age', ageYear: '2025' }),
        ['INE', 'Cohortes'],
        'Sigue esas edades hasta el intervalo de 55 a 69 años. Alterna los porcentajes y las personas para distinguir el peso de una generación de su tamaño.',
      ),
      step(
        'Las provincias a 1 de enero de 2026',
        observe('es-seniors', { area: 'P49', section: 'territory', at: '2026' }),
        ['Provincias', 'INE'],
        '¿Dónde se concentra la proporción más alta de población de 65 años o más? Prueba a ordenar por nombre y vuelve a localizar la provincia elegida.',
      ),
      step(
        'Madrid · proporción de mayores',
        observe('es-seniors', { area: 'P28', at: '2026' }),
        ['Madrid', 'INE'],
        'El denominador es toda la población residente de la provincia de Madrid en esa fecha. La copia provincial contiene un único corte.',
        'fact',
      ),
      step(
        'Zamora · proporción de mayores',
        observe('es-seniors', { area: 'P49', at: '2026' }),
        ['Zamora', 'INE'],
        'En Zamora, la proporción ronda el 32,94 %. Abre la pirámide y contrasta sus grupos de edad con los de Madrid.',
        'fact',
      ),
      compare(
        4,
        5,
        'Cómo interpretar la brecha provincial',
        'Zamora supera a Madrid en unos 13,71 puntos porcentuales. ¿Se mantiene el orden si comparas el número absoluto de mayores?',
      ),
      step(
        'Japón y México en 2024',
        lab('population', '2024', { area: 'JPN', peer: 'MEX' }),
        ['Demografía', 'Banco Mundial'],
        'Compara la población mayor por cada cien personas de 15 a 64 años. Para calcular la relación entre pensionistas y cotizantes harían falta datos administrativos.',
        'fact',
      ),
      step(
        'La pirámide mundial de Japón',
        observe('population', { area: 'JPN', section: 'age', ageSource: 'world', ageYear: '2024' }),
        ['Japón', 'Banco Mundial'],
        'La última franja mundial agrupa todas las edades desde los 80 años. Cambia el país a México y conserva fecha, fuente y unidad. ¿Cómo se transforma la base?',
      ),
    ],
  },
  'electric-case': {
    description:
      'Sigue la electricidad ibérica desde el balance nacional hasta la interconexión. Cambia la escala del año al mes y distingue la electricidad del conjunto de la energía.',
    steps: [
      step(
        'Balance eléctrico ibérico en 2023',
        lab('supply', '2023', { panel: 'power' }),
        ['Electricidad', 'España'],
        'La producción española de 279,11 TWh junto con unas importaciones netas de −13,96 TWh da una demanda de 265,15 TWh. Repite la cuenta para Portugal.',
        'fact',
      ),
      step(
        'Balance eléctrico ibérico en 2024',
        lab('supply', '2024', { panel: 'power' }),
        ['Electricidad', 'Portugal'],
        'España registra importaciones netas de −10,23 TWh y Portugal de 10,47 TWh. El saldo nacional considera el conjunto de las conexiones con el exterior.',
        'fact',
      ),
      compare(
        1,
        2,
        'Qué cambió en la generación española',
        '¿Cómo varió la aportación solar frente a la hidráulica? La eólica, la hidráulica y la solar están incluidas en la generación renovable.',
      ),
      step(
        'Los dos sentidos de la frontera en 2024',
        grid(2024),
        ['ENTSO-E', 'Interconexión'],
        'En esta consulta el saldo positivo indica salida desde España. Convierte GWh en TWh dividiendo por mil y comprueba la cobertura en los 366 días del año antes de contrastar el balance.',
        'fact',
      ),
      step(
        'Enero de 2024 · días con flujos en ambos sentidos',
        route({ tab: 'energy', energy: 'grid', border: 'ESPT', gridYear: 2024, gridMonth: 1 }),
        ['ENTSO-E', 'Calendario'],
        '¿Puede haber flujos en ambos sentidos en un mismo día? El registro agrega intervalos y un saldo diario pequeño puede ocultar intercambios brutos importantes.',
      ),
      step(
        'Fotovoltaica y ciclo combinado',
        observe('es-gen-solar', {
          section: 'cross',
          against: 'es-gen-combined',
          crossAt: '2024-12',
          span: '5',
        }),
        ['REData', 'Generación'],
        'Elige meses con generación solar parecida y localiza las diferencias de ciclo combinado. ¿Qué información adicional necesitarías sobre la demanda, el viento y el agua?',
      ),
      step(
        'Importación de energía en 2023',
        lab('supply', '2023'),
        ['Energía', 'Dependencia'],
        'Un país exportador neto de electricidad puede necesitar importar combustibles. Compara los usos de energía con el peso de los combustibles en las compras de mercancías.',
        'fact',
      ),
      step(
        'Escenario · un corte y una sustitución parcial',
        lab('supply', '2023', { panel: 'test', change: 30, offset: 50 }),
        ['Suministro', 'Escenario'],
        'Supón que se interrumpe el 30 % de las importaciones netas de energía y se sustituye la mitad. El cálculo anual mantiene la demanda fija y omite restricciones de red y almacenamiento.',
        'hypothesis',
      ),
    ],
  },
  'water-case': {
    description:
      'Contrasta estrés hídrico, riego y acceso al agua en cuatro países. Acércate a España para explorar la reserva embalsada y la generación hidráulica.',
    steps: [
      step(
        'Mapa mundial del estrés hídrico',
        observe('stress', { area: 'MAR', section: 'territory', at: '2022' }),
        ['Agua', 'Banco Mundial'],
        'Los recursos disponibles descuentan las necesidades ambientales. El cociente puede superar el 100 %. Localiza Marruecos y Egipto y examina la cobertura del mapa.',
        'fact',
      ),
      step(
        'España y Marruecos',
        lab('water', '2022', { peer: 'MAR' }),
        ['Mediterráneo', 'Agricultura'],
        'En 2022 la agricultura concentró cerca del 65,33 % de las extracciones de agua dulce en España y el 87,78 % en Marruecos. ¿Cómo difiere el agua renovable interna por persona?',
      ),
      step(
        'India y Chile',
        lab('water', '2022', { area: 'IND', peer: 'CHL' }),
        ['India', 'Chile'],
        'La proporción destinada a agricultura supera el 90 % en ambos países. Sus niveles de estrés hídrico difieren. Examina el denominador de cada indicador antes de interpretar el contraste.',
        'fact',
      ),
      compare(
        2,
        3,
        'España e India en las mismas cinco series',
        'Se comparan los países principales de cada consulta. ¿Qué interpretación darías al agua disponible por habitante si además conocieras la variabilidad entre cuencas?',
      ),
      step(
        'Extracciones agrícolas y estrés hídrico',
        observe('water-farming', {
          area: 'CHL',
          section: 'cross',
          sample: 'places',
          against: 'stress',
          crossAt: '2022',
        }),
        ['Dispersión', 'Cobertura'],
        'Cada país con los dos valores aporta un punto, independientemente de su población. Busca excepciones a la tendencia y comprueba cuántos territorios carecen de alguna medición.',
        'fact',
      ),
      step(
        'Reservas españolas a final de cada mes',
        observe('es-water', { at: '2025-12', span: '10' }),
        ['España', 'Embalses'],
        'El último parte de diciembre de 2025 sitúa la reserva en el 56,3 % de capacidad. Compara el mismo mes de años distintos para reducir el efecto estacional.',
        'fact',
      ),
      step(
        'Reserva y generación hidráulica',
        observe('es-water', {
          section: 'cross',
          against: 'es-gen-hydro',
          crossAt: '2025-12',
          span: '10',
        }),
        ['Generación', 'Hidráulica'],
        'La reserva es una lectura de fin de mes y la producción acumula energía durante el mes. ¿Cómo pueden influir las entradas de agua, el riego o las decisiones de desembalse?',
      ),
    ],
  },
  'olive-case': {
    description:
      'Sigue el aceite de oliva virgen extra desde la partida HS22 hasta sus compradores. Compara dos años y simula una caída de pedidos de Italia.',
    steps: [
      step(
        'Virgen extra · exportaciones de 2023',
        exportsOfOil(2023),
        ['AOVE', 'BACI'],
        'El código 150920 identifica aceite de oliva virgen extra. Quedan fuera otros aceites de la partida 1509. Compara el primer destino y su cuota con los del año siguiente.',
        'fact',
      ),
      step(
        'Virgen extra · exportaciones de 2024',
        exportsOfOil(2024),
        ['HS22', 'BACI'],
        'En la edición provisional para 2024, las ventas de España suman 4.986.595.676 USD corrientes. Italia encabeza los destinos. Las cifras se refieren al valor comercial.',
        'fact',
      ),
      compare(
        1,
        2,
        'Precio, cantidad y concentración',
        '¿Cambian en la misma dirección el valor de las ventas y la concentración? Para separar el efecto de los precios del volumen se necesitan también cantidades físicas.',
      ),
      step(
        'Los compradores de España',
        oil({}),
        ['Destinos', 'Italia'],
        'El arco une dos socios comerciales. El recorrido de una carga, su uso final y una posible reexportación exigen evidencia logística adicional.',
        'fact',
      ),
      step(
        'Escenario A · reducción de pedidos italianos',
        oil({ tab: 'exposure', cut: 40, recovery: 0 }),
        ['Italia', 'Escenario'],
        'Supón un descenso del 40 % de los pedidos italianos sin recolocar las ventas. El ejercicio mantiene la valoración inicial.',
        'hypothesis',
      ),
      step(
        'Escenario B · recuperar la mitad',
        oil({ tab: 'exposure', cut: 40, recovery: 50 }),
        ['Sustitución', 'Escenario'],
        'Mantén la misma caída y recoloca el 50 % de las ventas perdidas al mismo precio unitario. Quedan fuera los costes de entrada a otros mercados.',
        'hypothesis',
      ),
      compare(
        5,
        6,
        'Cómo cambia el importe expuesto',
        'La diferencia es el efecto contable de la sustitución. Los dos escenarios usan la misma cuota directa de Italia en las ventas españolas de 2024.',
        'hypothesis',
      ),
      step(
        'La UE como un único mercado',
        exportsOfOil(2024, 'EU27'),
        ['UE-27', 'BACI'],
        'La consolidación elimina las ventas entre miembros, incluida la conexión de España con Italia. ¿Qué destino lidera ahora y qué proporción representa?',
      ),
      step(
        'El cliente estadounidense',
        oil({ market: 'EU27', peer: 'USA' }),
        ['Estados Unidos', 'UE-27'],
        'Compara el peso de Estados Unidos sobre las ventas extraeuropeas de la UE con su peso sobre todas las ventas españolas. Cambian tanto el numerador como el denominador.',
      ),
    ],
  },
} satisfies Record<GuideKey, { description: string; steps: Step[] }>

export function guidedCase(key: GuideKey, revision: string) {
  const { steps } = itinerary[key]
  const stars = steps.flatMap((step, i) => (!i || step.pair ? [i + 1] : []))
  const record = recorder(
    revision,
    guides[key].title,
    key + '-' + revision + '-',
    '2026-12-28T00:00:00.000Z',
    stars,
  )
  const views = steps.map(({ title, scene, tags, text, kind, pair }, i) =>
    record(
      i + 1,
      title,
      pair ? steps[pair[0] - 1].scene : scene,
      kind === 'fact' ? 'reviewed' : kind === 'hypothesis' ? 'draft' : 'check',
      tags,
      text,
      kind,
    ),
  )
  steps.forEach(({ pair }, i) => {
    if (!pair) return
    const [a, b] = pair
    views[i].pair = pairViews(views[a - 1], views[b - 1], views[i].title).pair
  })
  return views
}

export function guideChoice(key: GuideKey) {
  return {
    ...guides[key],
    size: itinerary[key].steps.length,
    description: itinerary[key].description,
    build: (revision: string) => guidedCase(key, revision),
  }
}
