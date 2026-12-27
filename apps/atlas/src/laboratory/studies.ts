/** Each study aligns annual series within a single calendar year. */
export type Shock = 'supply' | 'price' | 'sales' | 'interest' | 'remit'
export type Study = {
  id: string
  title: string
  section: 'Energía' | 'Recursos' | 'Comercio' | 'Economía' | 'Sociedad'
  question: string
  metrics: string[]
  guide: string
  shock?: Shock
}
export const studies: Study[] = [
  {
    id: 'supply',
    title: 'Dependencia energética',
    section: 'Energía',
    question: '¿Cuánta energía procede del exterior y qué margen hay para sustituirla?',
    metrics: ['energy-dependence', 'fuel-imports', 'primary-use', 'energy-intensity', 'clean-final'],
    guide:
      'El saldo físico descuenta exportaciones. La proporción de combustibles en las compras se mide en dinero y se refiere al comercio de mercancías. Para identificar rutas y países de origen, consulta los flujos del atlas.',
    shock: 'supply',
  },
  {
    id: 'gas',
    title: 'Gas y hogares europeos',
    section: 'Energía',
    question: '¿Dónde coinciden la dependencia del gas y las dificultades para calentar la vivienda?',
    metrics: ['eu-gas', 'eu-dependence', 'eu-heat', 'eu-fuel-dec', 'eu-renewable'],
    guide:
      'La dependencia energética puede superar el 100 % al acumular existencias. La variación interanual de diciembre combina fuentes de energía. La encuesta a hogares mide una dificultad percibida.',
  },
  {
    id: 'carbon',
    title: 'Industria y emisiones',
    section: 'Energía',
    question: '¿Cómo conviven el consumo eléctrico y las emisiones de una economía?',
    metrics: ['power-use', 'greenhouse-pc', 'power-carbon', 'industry-carbon', 'industrial-process'],
    guide:
      'La electricidad y las emisiones por persona permiten comparar países de distinto tamaño. Las cifras sectoriales en megatoneladas son totales nacionales y excluyen parte de los gases de efecto invernadero.',
  },
  {
    id: 'fuels',
    title: 'Petróleo y gas',
    section: 'Energía',
    question: '¿Cuánto pesan los combustibles en el comercio y en las rentas nacionales?',
    metrics: ['fuel-imports', 'fuel-exports', 'oil-rents', 'gas-rents', 'rents'],
    guide:
      'Las rentas miden el valor de la producción menos el coste de extracción. Los porcentajes de comercio bruto incluyen reexportaciones y tienen denominadores distintos en cada dirección.',
    shock: 'price',
  },
  {
    id: 'minerals',
    title: 'Minería y transformación',
    section: 'Recursos',
    question: '¿Qué economías exportan minerales y cuáles disponen de una base manufacturera amplia?',
    metrics: ['metal-exports', 'mineral-rents', 'manufacturing', 'work-industry', 'investment'],
    guide:
      'Una cuota alta de exportaciones de minerales puede coexistir con poca extracción local. El empleo industrial abarca más actividades que la manufactura. Revisa los yacimientos y las plantas en el atlas.',
  },
  {
    id: 'water',
    title: 'Agua y territorio',
    section: 'Recursos',
    question: '¿Qué presión soportan los recursos hídricos y cómo se distribuye su uso?',
    metrics: ['stress', 'water-farming', 'water-resource', 'farmland', 'water-access'],
    guide:
      'El estrés compara extracciones y recursos disponibles. El agua renovable interna por persona excluye los aportes que nacen en otro país. Una media nacional puede ocultar cuencas deficitarias.',
  },
  {
    id: 'food',
    title: 'Seguridad alimentaria',
    section: 'Recursos',
    question: '¿Qué lugar ocupan los alimentos en las compras y el empleo del país?',
    metrics: ['food-imports', 'agriculture', 'work-farm', 'water-farming', 'farmland'],
    guide:
      'El peso en las compras cambia con los precios relativos. Para medir autosuficiencia alimentaria se necesitan además balances físicos de consumo, producción y reservas por producto.',
  },
  {
    id: 'trade',
    title: 'Exposición comercial',
    section: 'Comercio',
    question: '¿Hasta qué punto depende la economía de las ventas al exterior?',
    metrics: ['exports', 'imports', 'balance', 'trade', 'exports-change'],
    guide:
      'Los flujos brutos pueden superar el PIB en economías abiertas. Una venta al exterior puede incorporar bienes previamente importados y valor creado por terceros.',
    shock: 'sales',
  },
  {
    id: 'tech',
    title: 'Capacidad tecnológica',
    section: 'Comercio',
    question: '¿Coinciden las exportaciones tecnológicas con la inversión en conocimiento?',
    metrics: ['tech-exports', 'research', 'manufacturing', 'internet', 'higher'],
    guide:
      'La alta tecnología se expresa sobre exportaciones de manufacturas. Puede incluir montaje de equipos importados. La matrícula bruta incluye estudiantes fuera de la edad teórica.',
  },
  {
    id: 'external',
    title: 'Financiación exterior',
    section: 'Comercio',
    question: '¿Qué recursos externos sostienen la economía y qué colchón de reservas tiene?',
    metrics: ['remittances', 'current', 'inward', 'reserves', 'balance'],
    guide:
      'Las remesas ya inciden en la cuenta corriente. La inversión directa pertenece a la cuenta financiera. Sumarlas como ingresos independientes introduciría duplicidades.',
    shock: 'remit',
  },
  {
    id: 'debt',
    title: 'Deuda y presupuesto',
    section: 'Economía',
    question: '¿Qué margen presupuestario queda si se encarece la financiación?',
    metrics: ['debt', 'primary-balance', 'gov-balance', 'gov-income', 'gov-expense'],
    guide:
      'Las cinco magnitudes proceden del mismo marco del FMI. El saldo primario excluye intereses netos. El tratamiento de pensiones y empresas públicas varía entre países.',
    shock: 'interest',
  },
  {
    id: 'taxation',
    title: 'Composición fiscal',
    section: 'Economía',
    question: '¿Qué fuentes de recaudación tienen más peso sobre el PIB?',
    metrics: ['tax-oecd-income', 'tax-oecd-social', 'tax-oecd-property', 'tax-oecd-products'],
    guide:
      'La OCDE clasifica los ingresos por base imponible. Solo se incluyen cuatro familias. La recaudación efectiva también depende de la actividad, las exenciones y el cumplimiento.',
  },
  {
    id: 'prices',
    title: 'Precios y actividad',
    section: 'Economía',
    question: '¿Cómo varían los precios que pagan los hogares y el volumen de producción?',
    metrics: ['inflation', 'deflator', 'growth', 'per-capita-growth', 'real-person'],
    guide:
      'Los precios de consumo incluyen importaciones. El deflactor cubre la producción interior. El crecimiento real por persona ya descuenta los cambios de precios y población.',
  },
  {
    id: 'jobs',
    title: 'Mercado laboral',
    section: 'Sociedad',
    question: '¿Quién participa en el mercado laboral y quién consigue empleo?',
    metrics: ['unemployment', 'youth', 'participation-f', 'participation-m', 'employment'],
    guide:
      'Las tasas de paro utilizan población activa como denominador. La actividad y el empleo utilizan población en edad de trabajar. Las estimaciones armonizadas pueden diferir de las encuestas nacionales.',
  },
  {
    id: 'population',
    title: 'Relevo generacional',
    section: 'Sociedad',
    question: '¿Qué presión demográfica afrontará la población en edad de trabajar?',
    metrics: ['senior-dependency', 'working-age', 'fertility', 'life', 'migration'],
    guide:
      'La dependencia demográfica se basa en edades. La relación entre pensionistas y cotizantes exige datos administrativos. La pirámide del Observatorio permite revisar la estructura por edad y sexo.',
  },
  {
    id: 'habitat',
    title: 'Vivienda en Europa',
    section: 'Sociedad',
    question: '¿Cómo evolucionan el coste de compra y las condiciones de vivienda?',
    metrics: ['eu-hpi-q4', 'eu-cpi-dec', 'eu-crowding', 'eu-heat', 'eu-median-pps'],
    guide:
      'Compara la tasa interanual de compraventa del cuarto trimestre con el IPCA de diciembre. La renta se obtiene por encuesta. La mediana en paridad de poder de compra sirve para comparar niveles entre países en el mismo año.',
  },
]
export function studyById(key: string): Study {
  return studies.find((s) => s.id === key) ?? studies[0]
}

export const powerStudy: Study = {
  id: 'electricity',
  title: 'Balance eléctrico',
  section: 'Energía',
  question: '¿Cómo se cubre la demanda de electricidad y qué saldo queda con el exterior?',
  metrics: [
    'power-generated',
    'power-net',
    'power-demand',
    'power-fossil',
    'power-nuclear',
    'power-renew',
    'power-wind',
    'power-solar',
    'power-hydro',
    'power-intensity',
  ],
  guide:
    'La producción es una magnitud eléctrica anual. La eólica, la hidráulica y la solar ya están incluidas en las renovables. Los intercambios se muestran en saldo neto y pueden cambiar de dirección dentro del año.',
}
