import type { Catalogue } from '../lib/model'
import { countryName } from '../lib/model'
import { readTable } from '../lib/data'
import type { Relations } from '../relations/config'
import { links, caveat, sources } from '../relations/references'
import type { Memo } from '../relations/memo'
import type { Evidence } from '../lib/evidence'
import type { Corridors, FlowAccount, Simulation } from './model'
import {
  flowAccount,
  calendarNote,
  gasDate,
  daysByState,
  flowObservation,
  simulate,
  dateOf,
  energyText,
  rateText,
  shareText,
  yearOf,
} from './model'
import {
  corridorCredit,
  stockCredit,
  stockFile,
  demandFile,
  consumptionCredit,
  consumptionUrl,
  bulletinCredit,
  bulletinArchive,
} from './config'
import { observationText } from '../research/observations'

function bulletinFacts(a: FlowAccount, r: Relations) {
  const b = a.national.bulletin
  if (!b) return []
  const net = r.point === 'ITP-00048' ? b.almeria : r.point === 'ITP-00082' ? b.tarifa : null
  return [
    (net !== null
      ? 'Saldo de Enagás en ' +
        a.station.name +
        ' de ' +
        energyText(net) +
        ' en el boletín. Un saldo y una entrada bruta son magnitudes diferentes. '
      : '') +
      'Regasificación en el TVB español, ' +
      energyText(b.contracted) +
      ' contratados y ' +
      energyText(b.available) +
      ' disponibles sobre ' +
      energyText(b.total) +
      '. Transcripción automática que requiere confirmar el original.',
  ]
}
export function scenarioFacts(r: Relations, a: FlowAccount, s: Simulation) {
  const { result: v, alt } = s
  return [
    `En ${a.station.name}, un corte del ${r.loss} % durante ${r.duration} días sobre la media de ${a.period.toLowerCase()} (${rateText(a.ref.mean)}) interrumpiría ${energyText(v.lost)}.`,
    `La reducción de demanda compensaría ${energyText(v.saved)}, las otras entradas ${energyText(v.rerouted)} y las reservas ${energyText(v.withdrawn)}. Quedarían ${energyText(v.uncovered)} sin cubrir${v.first ? ' desde el día ' + v.first : ''}.`,
    `Hipótesis de sustitución del ${r.reroute} % del margen simultáneo (${rateText(alt.margin)}), ${r.ramp} días de rampa, ${r.firmLimit == null ? 'sin tope adicional' : 'límite de ' + rateText(r.firmLimit)} y ${rateText(r.demand)} de ahorro. ${alt.store ? 'Reserva asignada del ' + r.stock + ' % de ' + energyText(alt.store.stock) + ', con un máximo adicional de ' + rateText(alt.store.margin) + '.' : 'Sin existencias observadas en la muestra.'}`,
    v.consumption
      ? 'El saldo equivale al ' +
        shareText(v.fraction) +
        ' del consumo interior medio proyectado sobre el mismo horizonte (' +
        energyText(v.consumption) +
        '). Es una referencia de escala. No predice demanda desatendida.'
      : a.national.reason,
    ...(v.constraint
      ? [
          'Acceso hipotético al ' +
            v.constraint.access +
            ' % de la disponibilidad agregada del TVB. Límite para el incremento conjunto de GNL de ' +
            rateText(v.constraint.allowed) +
            '. El límite final de sustitución tras la rampa es ' +
            rateText(v.limit) +
            '.',
        ]
      : []),
    ...bulletinFacts(a, r),
    `Otras entradas incluidas (${alt.active.length} de ${alt.routes.length}) · ${alt.active.map((p) => p.point.name).join(', ') || 'ninguna'}.`,
  ]
}
export function flowCitation(a: FlowAccount, r: Relations, edition: string, s: Simulation | null) {
  if (!r.simulation || !s)
    return [
      observationText(flowObservation(a, r, edition)),
      calendarNote(a),
      ...bulletinFacts(a, r),
      a.national.bulletin ? bulletinCredit : '',
    ]
      .filter(Boolean)
      .join(' ')
  return (
    [...scenarioFacts(r, a, s), caveat(r)].join(' ') +
    ' ' +
    corridorCredit +
    (s.alt.store ? ' ' + stockCredit : '') +
    (a.national.mean !== null ? ' ' + consumptionCredit : '') +
    (a.national.bulletin ? ' ' + bulletinCredit : '') +
    ' · GeoMap ' +
    edition +
    '.'
  )
}
export async function corridorMemo(data: Catalogue, r: Relations): Promise<Memo> {
  const { manifest } = data
  const d = await readTable<Corridors>(manifest, 'corridors')
  const a = flowAccount(d, r),
    { station: p, period, ref } = a
  const sim = r.simulation ? simulate(d, r, a) : null
  const zone = countryName(data.countries, p.country)
  const side = r.direction === 'entry' ? 'Entrada' : 'Salida'
  const obs = flowObservation(a, r, manifest.revision)
  const findings = [
    `${side} · ${p.name}, ${zone} · ${period}. ${energyText(ref.value, 3)}. ${a.coverage}. Media de ${rateText(ref.mean)}.`,
    a.share === null
      ? 'No hay base completa de cuota para el punto.'
      : `${shareText(a.share)} de ${energyText(a.base)} en los ${a.covered.length} puntos completos de la muestra de ${zone}.`,
    ...(!sim && calendarNote(a) ? [calendarNote(a)] : []),
    ...(sim
      ? scenarioFacts(r, a, sim)
      : r.simulation
        ? ['Simulación suspendida por falta de un período completo de entrada.']
        : bulletinFacts(a, r)),
  ]
  const items: Evidence[] = [
    {
      title: p.name + ' · ' + period,
      description:
        'Flujo físico diario de ENTSOG. Se conserva el máximo de cada punto, declarante, sentido y fecha inicial del día de gas según el archivo intermediario. El corte de octubre de 2026 es parcial. Los huecos quedan vacíos.',
      facts: [
        ['Identificador', r.point + ' · ' + p.label],
        ['Declarante', p.operatorName + ' · ' + p.operator],
        [side, energyText(ref.value, 3)],
        ['Cobertura', a.coverage],
        ['Media de los días observados', rateText(ref.mean)],
        ['Máxima media de siete días', rateText(ref.peak)],
        ...(ref.peakWindow ? [['Intervalo del máximo', ref.peakWindow] as [string, string]] : []),
        ['Neto con ambas series completas', energyText(a.net)],
      ],
      reference: corridorCredit,
      url: links.entries,
    },
    {
      title: 'Cobertura y geografía de la muestra',
      description:
        'La cuota compara puntos del mismo país y sentido con todos los días presentes. Se excluyen los incompletos. No mide la cuota del consumo nacional. Los símbolos se sitúan en coordenadas aproximadas. El activo vinculado es una referencia geográfica posterior.',
      facts: [
        ['País', zone],
        ['Puntos completos', a.covered.length + ' de ' + a.peers.length],
        ['Base de la muestra', energyText(a.base)],
        ['Cuota del punto', shareText(a.share)],
        ['Activo de contexto', p.asset ?? 'Sin enlace verificado'],
      ],
      reference: sources(r).slice(-3).join(' '),
      url: links.gas,
    },
  ]
  const { national } = a
  const b = national.bulletin
  if (p.country !== 'PRT')
    items.push({
      title: 'Consumo interior de ' + zone,
      description:
        'Eurostat IC_OBS, gas natural, poder calorífico superior. El archivo convierte TJ a TWh y redondea a cuatro decimales. Se multiplica por 1.000 para pasar a GWh. Para el escenario se prolonga la media del período. ' +
        national.reason,
      facts: [
        ['Período', period],
        [
          'Observaciones válidas',
          national.consumption.filter((v) => v != null && v > 0).length + ' de ' + ref.months.length,
        ],
        ['Consumo interior', energyText(national.value, 1)],
        ['Media de referencia', rateText(national.mean)],
        ...(sim?.result.consumption
          ? ([
              ['Consumo en el horizonte', energyText(sim.result.consumption)],
              ['Saldo / referencia', shareText(sim.result.fraction)],
            ] as [string, string][])
          : []),
        ['Archivo de cálculo', demandFile],
      ],
      reference: consumptionCredit,
      url: consumptionUrl,
    })
  if (b)
    items.push({
      title: 'Enagás · Boletín Estadístico del Gas',
      description:
        'Saldos de conexión de la página 11. La entrada bruta de ENTSOG y el saldo no son intercambiables. Regasificación contratada y disponible del TVB en las páginas ' +
        b.pages +
        '. El escenario solo aplica un límite de acceso cuando se activa. El agregado no es capacidad firme en el punto.',
      facts: [
        ['Almería · saldo', energyText(b.almeria)],
        ['Tarifa · saldo', energyText(b.tarifa)],
        ['Total del TVB', energyText(b.total)],
        ['Contratada', energyText(b.contracted)],
        ['Disponible', energyText(b.available)],
        [
          'Acceso de GNL supuesto',
          sim?.result.constraint
            ? sim.result.constraint.access + ' % · ' + rateText(sim.result.constraint.allowed)
            : 'Sin aplicar',
        ],
      ],
      reference: bulletinCredit,
      url: bulletinArchive,
    })
  if (sim) {
    const { alt, result } = sim
    items.push({
      title: 'Corte y rutas alternativas',
      description:
        'Balance diario a flujo medio constante. Primero se descuenta el ahorro, luego la sustitución con rampa lineal y por último las extracciones. La referencia de otras entradas es su máximo mensual conjunto menos su flujo medio base, en GWh/día. Solo se usan meses íntegros dentro de los doce que terminan en la referencia.',
      facts: [
        ['Interrupción', r.loss + ' % · ' + r.duration + ' días'],
        ['Otras entradas', alt.active.length + ' de ' + alt.routes.length],
        ['Meses comunes', String(alt.history.length)],
        [
          'Máximo simultáneo',
          alt.peak ? dateOf(alt.peak.i) + ' · ' + rateText(alt.peak.mean) : 'Sin referencia',
        ],
        ['Margen observado', rateText(alt.margin)],
        ['Aporte tras la rampa', rateText(result.limit)],
        ['Saldo sin cubrir', energyText(result.uncovered)],
      ],
      reference: 'Cálculos hipotéticos de GeoMap. ' + corridorCredit,
      url: links.corridorArchive,
    })
    if (alt.store)
      items.push({
        title: 'Existencias de ' + zone,
        description:
          'Mediana mensual del gas almacenado. En años completos se toma la mediana de las doce medianas. Al máximo promedio de siete días consecutivos dentro de cada mes del período se le resta la media de extracción del período. No se asignan derechos sobre el gas nacional ni se simulan recargas.',
        facts: [
          ['Referencia', energyText(alt.store.stock)],
          ['Presupuesto de uso', r.stock + ' % · ' + energyText(result.stock)],
          ['Máxima media semanal', rateText(alt.store.peak)],
          ['Extracción habitual', rateText(alt.store.mean)],
          ['Máximo adicional', rateText(result.draw)],
        ],
        reference: stockCredit,
        url: links.storage,
      })
  }
  const rows = () => {
    const header = [
      'punto',
      'nombre',
      'pais',
      'red_vecina',
      'operador_declarante',
      'sentido',
      'periodo_base',
      'serie',
      'unidad',
      'gwh_periodo',
      'dias_con_dato',
      'dias_calendario',
      'dias_cero',
      'fuente',
      'edicion',
      'advertencia',
      'consumo_interior_pcs_periodo_gwh',
      'consumo_interior_pcs_gwh_dia',
      'consumo_exclusion',
      'tvb_total_gwh_periodo',
      'tvb_contratada_gwh_periodo',
      'tvb_disponible_gwh_periodo',
      'saldo_enagas_almeria_gwh',
      'saldo_enagas_tarifa_gwh',
      'archivo_consumo',
      'archivo_boletin',
    ]
    const context = [
      r.point,
      p.name,
      p.country,
      p.neighbor,
      p.operator,
      side,
      period,
      sim ? 'escenario' : r.simulation ? 'simulacion_no_disponible' : 'observacion',
      'GWh',
      ref.value,
      ref.days,
      ref.calendar,
      ref.zeros,
      [
        obs.source,
        sim?.alt.store ? stockCredit : '',
        p.country !== 'PRT' ? consumptionCredit : '',
        b ? bulletinCredit : '',
      ]
        .filter(Boolean)
        .join(' '),
      manifest.revision,
      caveat(r),
      national.value,
      national.mean,
      national.reason,
      b?.total,
      b?.contracted,
      b?.available,
      b?.almeria,
      b?.tarifa,
      p.country !== 'PRT' ? demandFile : null,
      b ? bulletinArchive : null,
    ]
    if (!sim)
      return [
        [
          ...header,
          'mes',
          'primer_dia',
          'ultimo_dia',
          'consumo_interior_pcs_mes_gwh',
          'gwh_mes',
          'dias_observados_mes',
          'dias_del_mes',
          'ceros_mes',
          'media_gwh_dia',
          'max_7d_gwh_dia',
          'inicio_max_7d',
          'fin_max_7d',
          'fechas_sin_medida',
          'fechas_flujo_cero',
          'cuota_muestra_pct',
          'base_muestra_gwh',
          'activo_contexto',
          'archivo',
        ],
        ...ref.months
          .filter((m) => m.available)
          .map((m) => [
            ...context,
            yearOf(m.i) + '-' + String(1 + (m.i % 12)).padStart(2, '0'),
            m.first,
            m.last,
            d.demand?.[p.country]?.[m.i],
            m.value,
            m.days,
            m.calendar,
            m.zeros,
            m.mean,
            m.peak,
            m.peakStart ? gasDate(m.i, m.peakStart) : null,
            m.peakStart ? gasDate(m.i, m.peakStart + 6) : null,
            daysByState(m, 'missing')
              .map((day) => gasDate(m.i, day))
              .join('|'),
            daysByState(m, 'zero')
              .map((day) => gasDate(m.i, day))
              .join('|'),
            a.share == null ? null : a.share * 100,
            a.base,
            p.asset,
            links.corridorArchive,
          ]),
      ]
    const { result: v, alt } = sim
    const params = [
      r.duration,
      r.loss,
      r.reroute,
      r.ramp,
      r.firmLimit,
      r.demand,
      alt.store ? r.stock : null,
      alt.store?.stock,
      alt.store?.margin,
      alt.baseline,
      alt.peak?.mean,
      alt.peak ? dateOf(alt.peak.i) : null,
      alt.margin,
      alt.active.map((p) => p.key).join('|'),
      r.restricted.join('|'),
      links.corridorArchive,
      alt.store ? stockFile : null,
      v.consumption,
      v.fraction == null ? null : v.fraction * 100,
      v.constraint?.access,
      v.constraint?.allowed,
      v.constraint?.margin,
      v.limit,
    ]
    return [
      [
        ...header,
        'duracion_dias',
        'corte_pct',
        'sustitucion_pct',
        'rampa_dias',
        'limite_manual_gwh_dia',
        'ahorro_objetivo_gwh_dia',
        'reserva_pct',
        'stock_base_gwh',
        'extraccion_extra_gwh_dia',
        'otras_base_gwh_dia',
        'max_conjunto_gwh_dia',
        'mes_maximo',
        'margen_gwh_dia',
        'puntos_incluidos',
        'puntos_excluidos_usuario',
        'archivo_flujo',
        'archivo_reservas',
        'consumo_referencia_horizonte_gwh',
        'saldo_sobre_consumo_referencia_pct',
        'tvb_acceso_pct',
        'tvb_incremento_maximo_gnl_gwh_dia',
        'margen_con_tvb_gwh_dia',
        'limite_final_gwh_dia',
        'semana',
        'sin_cubrir_dia_con_sustitucion_100_gwh',
        'sin_cubrir_dia_con_sustitucion_0_gwh',
        'dia',
        'interrumpido_gwh',
        'ahorro_gwh',
        'sustitucion_gwh',
        'extraccion_gwh',
        'sin_cubrir_gwh',
        'reserva_asignada_restante_gwh',
      ],
      ...v.days.map((d) => [
        ...context,
        ...params,
        Math.ceil(d.day / 7),
        sim.sensitivity.at(-1)?.result.days[d.day - 1].uncovered,
        sim.sensitivity[0].result.days[d.day - 1].uncovered,
        d.day,
        d.lost,
        d.saved,
        d.rerouted,
        d.withdrawn,
        d.uncovered,
        alt.store ? d.remaining : null,
      ]),
    ]
  }
  return { items, findings, rows }
}
