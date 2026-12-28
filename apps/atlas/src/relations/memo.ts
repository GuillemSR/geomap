import { networkAccount, indirectNote, networkSummary, networkFields, networkRow } from './indirect'
import { corridorMemo } from '../corridors/memo'
import type { Assembly } from './assembly'
import {
  agreement,
  assemblyAvailable,
  assemblyCredit,
  assemblyUrl,
  diplomaticFields,
  diplomaticRow,
  voteRule,
} from './assembly'
import { readTable } from '../lib/data'
import { asGas, gasScenario, gasSeries, physical } from './gasContrast'
import type { MonthlyGas } from '../lib/monthly'
import type { GasData } from '../lib/model'
import type { Catalogue } from '../lib/model'
import { countryName, number } from '../lib/model'
import type { Evidence } from '../lib/evidence'
import type { Relations } from './config'
import { names, periodLabel } from './config'
import { sources, links } from './references'
import type { Market, TradeTable } from './trade'
import { historical, imports, money, parties, percent, stress, tradeAccount } from './trade'
import type { Entries } from './entries'
import { asGwh, entryAccount, entryDate, entryContext } from './entries'
import type { Grid, Voyages } from './energy'
import { cargoAccount, gridAccount, gwh, liquid, zonePair, zones } from './energy'
import { installed, labelOf, nameOf, stakeLabel, stakeInfo, statuses, trace } from './capital'
import type { Capital } from './capital'

type Cell = number | string | null | undefined
export type Memo = { items: Evidence[]; findings: string[]; rows: () => Cell[][] }
const fraction = (value: number | null | undefined) => (value == null ? null : 100 * value)
const flag = (test: boolean) => (test ? 'sí' : 'no')
export async function researchMemo(data: Catalogue, r: Relations): Promise<Memo> {
  if (r.tab === 'corridor') return corridorMemo(data, r)
  const { manifest } = data
  const label = (key: string) => (key ? countryName(data.countries, key) : 'Mundo')
  const ref = sources(r, manifest)
  const reference = ref[0]
  const finish = (header: Cell[], values: Cell[][], url: string) => [
    [...header, 'fuente', 'url', 'edicion'],
    ...values.map((row) => [...row, ref.join(' '), url, manifest.revision]),
  ]
  if (r.tab === 'trade' || r.tab === 'exposure') {
    const [table, meta] = await Promise.all([
      readTable<TradeTable>(manifest, 'trade-' + r.product),
      readTable<Market>(manifest, 'market'),
    ])
    const productDefinition =
      meta.products[r.product] ??
      (await (await import('../goods/packets')).activeProduct(manifest, meta, r.product))
    const account = tradeAccount(table, r)
    const { flow, total, counterpart, rows, hhi, top3, bloc } = account
    const other = imports(r) ? 'exportaciones' : 'importaciones',
      side = imports(r) ? 'importaciones' : 'exportaciones'
    const [e, i] = parties(r)
    const hs = historical(r.product) ? 'HS92' : 'HS22'
    const code =
      r.product === 'GAS'
        ? '271111 + 271121'
        : r.product === 'ALL'
          ? 'Todas las partidas'
          : r.product.replace(/^H/, '')
    const group = bloc ? 'UE-27 fija consolidada, sin flujos internos' : 'Economías individuales'
    const count = number(rows.length)
    const url = links.baci
    const item: Evidence = {
      title: 'Comercio internacional · BACI',
      description:
        'Se reconcilian las declaraciones de exportadores e importadores. El archivo conserva pares positivos en dólares enteros. Cada denominador suma los socios del mismo año, producto y sentido. Los datos no identifican un conducto ni una ruta marítima. ' +
        (historical(r.product)
          ? 'El extracto HS92 excluye antiguos agregados. No se empalma con HS22. '
          : '') +
        'El código S19 agrupa otras economías de Asia sin especificar. No se le asigna país o geometría. HHI y cuota de los tres primeros se omiten cuando la distribución contiene ese agregado.',
      reference,
      url,
      facts: [
        ['Partida', `${hs} · ${code} · ${r.year}`],
        ['Definición', productDefinition[2]],
        ['Ámbito', group],
        [`${label(e)} → ${label(i)}`, money(flow?.amount)],
        ['Denominador del mercado', money(total) + ' · ' + side + ' de ' + label(r.market)],
        ['Denominador del socio', money(counterpart) + ' · ' + other + ' de ' + label(r.peer)],
        ['Cuota bilateral', percent(flow?.share, 3)],
        ['Cuota recíproca', percent(flow?.otherShare, 3)],
        ['Operación inversa', money(account.reverse)],
        ['HHI · suma de cuotas al cuadrado × 10.000', hhi == null ? 's/d' : number(hhi, 2)],
        ['Tres primeros de ' + count, percent(top3, 2)],
      ],
    }
    const items = [item]
    const classification = r.product === 'ALL' ? hs : hs + ' ' + code
    const productName = (names[r.product] ?? productDefinition[0]).replace(/ · HS92$/, '')
    const findings = [
      `${productName} · ${classification}, ${r.year}. ${label(e)} → ${label(i)} · ${money(flow?.amount)}. ${group}.`,
      `Suma de ${side} de ${label(r.market)} · ${money(total)}. Cuota de ${label(r.peer)} · ${percent(flow?.share, 2)}.`,
      `Suma de ${other} de ${label(r.peer)} · ${money(counterpart)}. Cuota de ${label(r.market)} · ${percent(flow?.otherShare, 2)}.`,
      hhi == null
        ? total
          ? `${count} socios observados. Se omiten el HHI y la cuota de los tres primeros porque hay una categoría sin desglose territorial (S19).`
          : 'No hay una base publicada para calcular la concentración.'
        : `${count} socios observados · HHI por valor de ${number(hhi, 1)} sobre 10.000 · cuota de los tres primeros ${percent(top3, 2)}.`,
    ]
    const source = gasSeries(r)
    const archive = source ? await readTable<GasData | MonthlyGas>(manifest, source) : null
    const gas = archive && r.tab === 'trade' ? physical(r, archive) : null
    const volume = archive ? gasScenario(r, archive) : null
    if (source && gas) {
      const ratio = gas.quota == null ? 's/d' : number(gas.quota, 2) + ' %'
      items.push({
        title: 'Contraste de volumen · Eurostat',
        description:
          'Se compara la cuota sobre las importaciones del mismo comprador, por valor y por volumen. Las definiciones, los precios y la cobertura pueden variar. El volumen no permite identificar por sí solo el transporte físico. ' +
          gas.caution,
        facts: [
          ['Categoría', gas.unit],
          ['Comprobación', gas.detail],
          ['Volumen del socio', asGas(gas.volume)],
          ['Total importado', asGas(gas.denominator)],
          ['Cuota física', ratio],
        ],
        reference: ref[1],
        url:
          'https://ec.europa.eu/eurostat/databrowser/view/nrg_ti_gas' +
          (source === 'monthly' ? 'm' : '') +
          '/default/table',
      })
      findings.push(
        `Eurostat · ${gas.unit}. ${label(e)} → ${label(i)} · ${asGas(gas.volume)} de ${asGas(gas.denominator)}, cuota por volumen de ${ratio}. ${gas.detail}. ${gas.caution}`,
      )
    }
    if (volume) {
      const problem = volume.missing.length
        ? `Falta una observación o un denominador para ${volume.missing.map(label).join(', ')}.`
        : volume.conflict
          ? 'La suma del grupo excede el total publicado.'
          : ''
      items.push({
        title: 'Interrupción por volumen · Eurostat',
        description: `Las mismas fracciones de corte y sustitución se aplican al gas declarado. Se exige cobertura para todos los socios. ${problem} ${volume.caution}`,
        facts: [
          ['Categoría', volume.unit],
          ...volume.partners.map(({ peer, record }): [string, string] => [
            label(peer),
            asGas(record?.volume ?? null),
          ]),
          ['Volumen del grupo', asGas(volume.base)],
          ['Importaciones totales', asGas(volume.total)],
          ['Interrupción', asGas(volume.removed)],
          ['Sustitución', asGas(volume.restored)],
          ['Volumen sin cubrir', asGas(volume.gap) + ' · ' + percent(volume.lost, 3)],
        ],
        reference: ref[1],
        url:
          'https://ec.europa.eu/eurostat/databrowser/view/nrg_ti_gas' +
          (source === 'monthly' ? 'm' : '') +
          '/default/table',
      })
      findings.push(
        `Eurostat · ${volume.unit}. Con los mismos supuestos, quedarían sin cubrir ${asGas(volume.gap)} de ${asGas(volume.total)} de importaciones, el ${percent(volume.lost, 2)}. ${problem} ${volume.caution}`,
      )
    }
    const exp = r.tab === 'exposure',
      q = stress(account, r)
    if (exp) {
      const peers = q.basket.map(label).join(', ')
      const cut = `Corte del ${r.cut} % y sustitución del ${r.recovery} % del valor interrumpido.`
      items.unshift({
        title: 'Escenario de dependencia',
        facts: [
          ['Socios afectados', peers],
          ['Valor de referencia', money(q.base)],
          ['Corte simulado', r.cut + ' %'],
          ['Valor interrumpido', money(q.removed)],
          ['Sustitución', r.recovery + ' %'],
          ['Valor recuperado', money(q.restored)],
          ['Sin cubrir', money(q.gap) + ' · ' + percent(q.lost, 3)],
        ],
        description:
          'Valor sin cubrir = suma del valor bilateral de los socios × fracción interrumpida × (1 − fracción sustituida). La cuota se divide por el total del mercado. Los porcentajes son hipotéticos. Se mantienen los precios del año de referencia. Los resultados agregados se ocultan si falta algún importe.',
        reference,
        url,
      })
      findings.push(
        `Socios afectados · ${peers}. ${cut}`,
        `Base · ${money(q.base)}. Sin cubrir · ${money(q.gap)}, equivalente al ${percent(q.lost, 2)} del total de ${side}.`,
      )
    }
    const net = exp && r.indirect ? networkAccount(table, r, account) : null
    if (net) {
      items.push({
        title: 'Red de exposición indirecta',
        description:
          indirectNote +
          ' Se excluyen el mercado de referencia, los socios del grupo y S19 como intermediarios. La cobertura mide el valor de los demás socios con denominador publicado. Solo contribuyen los pares observados. El indicador residual multiplica el peso indirecto por el corte y por la fracción no sustituida.',
        facts: [
          ['Mercados intermedios observados', String(net.paths.length)],
          ['Conexiones', String(net.count)],
          ['Cobertura por valor', percent(net.coverage, 3)],
          ['Suma de productos de cuotas', percent(net.weighted, 4)],
          ['Tras aplicar el corte y la sustitución', percent(net.residual, 4)],
          ...(net.selected
            ? ([
                ['Mercado intermedio', label(net.selected.via)],
                ['Cuota del primer mercado', percent(net.selected.first.share, 4)],
                ['Cuota del grupo en el intermedio', percent(net.selected.rate, 4)],
                ['Valor del grupo', money(net.selected.amount)],
                ['Base del intermedio', money(net.selected.total)],
              ] as [string, string][])
            : []),
        ],
        reference,
        url,
      })
      findings.push(networkSummary(r, net, label), indirectNote)
    }
    const assembly = assemblyAvailable(r, manifest)
      ? await readTable<Assembly>(manifest, 'assembly')
      : null
    if (assembly) {
      const roll = agreement(assembly, r.year, r.market, r.peer, r.abstentions)
      const title = `Asamblea General · ${label(r.market)} y ${label(r.peer)}`
      const why = 'La comparación requiere dos Estados miembros con voto propio.'
      const record = roll
        ? `${roll.aligned} coincidencias en ${roll.compared} votos comparables · ${percent(roll.ratio, 2)}`
        : why
      const rule = voteRule(r.abstentions)
      items.push({
        title,
        description:
          'Cálculos de GeoMap sobre resoluciones adoptadas por votación registrada, por año natural. Se excluyen casos sin voto de alguno de los dos. Con abstenciones se cuenta la abstención conjunta como coincidencia. El modo binario exige dos votos de sí o no. Todos los asuntos pesan igual. La coincidencia no demuestra alianza política ni causalidad comercial.',
        facts: [
          ['Año', String(r.year)],
          ['Criterio', rule],
          ['Resultado', record],
          ...(roll
            ? ([
                ['Resoluciones registradas', String(roll.total)],
                ['Sí conjunto / no conjunto', `${roll.yes} / ${roll.no}`],
                ['Votos opuestos', String(roll.opposed)],
                ['Se abstienen ambos / uno', `${roll.bothAbstain} / ${roll.oneAbstains}`],
                ['Sin voto de alguno', String(roll.unrecorded)],
              ] as [string, string][])
            : []),
        ],
        reference: assemblyCredit,
        url: assemblyUrl,
      })
      findings.push(
        `${title} en ${r.year}. ${rule}. ${record}. El recuento no mide alianzas ni influencia política.`,
      )
    }
    return {
      items,
      findings,
      rows: () => {
        const header = [
          'ano',
          'clasificacion',
          'partida',
          'producto',
          'ambito',
          'perspectiva',
          'mercado',
          'socio',
          'valor_usd',
          'total_mercado_usd',
          'cuota_pct',
          'total_socio_usd',
          'reciproca_pct',
          'inverso_usd',
          'hhi_mercado',
          'escala_hhi_valor',
          'cr3_pct',
          'seleccionado',
          'provisional',
        ]
        const details = exp
          ? [
              'socios_escenario',
              'corte_pct',
              'sustitucion_pct',
              'base_grupo_usd',
              'interrupcion_usd',
              'recuperado_usd',
              'sin_cubrir_usd',
              'sin_cubrir_pct',
            ]
          : []
        return finish(
          [
            ...header,
            ...details,
            ...(assembly ? diplomaticFields : []),
            ...(net ? networkFields : []),
            ...(volume
              ? [
                  'fuente_volumen',
                  'volumen_socio_escenario_miles_m3',
                  'base_grupo_miles_m3',
                  'total_miles_m3',
                  'interrupcion_miles_m3',
                  'recuperado_miles_m3',
                  'sin_cubrir_miles_m3',
                  'sin_cubrir_volumen_pct',
                ]
              : []),
            ...(gas
              ? ['contraste_seleccion_eurostat', 'socio_miles_m3', 'total_miles_m3', 'cuota_volumen_pct']
              : []),
          ],
          rows.map((v) => [
            r.year,
            hs,
            code,
            names[r.product] ?? productDefinition[0],
            group,
            side,
            r.market,
            v.country,
            v.amount,
            total,
            fraction(v.share),
            v.otherTotal,
            fraction(v.otherShare),
            v.reverse,
            hhi,
            '0–10000',
            fraction(top3),
            flag(r.peer === v.country),
            flag(r.year === 2024),
            ...(exp
              ? [
                  q.basket.join('|'),
                  r.cut,
                  r.recovery,
                  q.base,
                  q.removed,
                  q.restored,
                  q.gap,
                  fraction(q.lost),
                ]
              : []),
            ...(assembly ? diplomaticRow(assembly, r, v.country) : []),
            ...(net ? networkRow(net, v.country) : []),
            ...(volume
              ? [
                  source === 'gas' ? 'nrg_ti_gas' : 'nrg_ti_gasm',
                  volume.partners.find((p) => p.peer === v.country)?.record?.volume,
                  volume.base,
                  volume.total,
                  volume.removed,
                  volume.restored,
                  volume.gap,
                  fraction(volume.lost),
                ]
              : []),
            ...(gas
              ? r.peer === v.country
                ? [gas.unit, gas.volume, gas.denominator, gas.quota]
                : [null, null, null, null]
              : []),
          ]),
          url,
        )
      },
    }
  }
  if (r.tab === 'energy' && r.energy === 'entries') {
    const { points } = await readTable<Entries>(manifest, 'entries')
    const p = points[r.meter]
    const a = entryAccount(p, r)
    const coverage = `${a.days}/${a.expected} días · ${a.partial ? 'parcial' : 'completa'}`
    const dates = `${entryDate(a.first)} a ${entryDate(a.last)}`
    const context = entryContext(r.meter)
    const item: Evidence = {
      title: 'Entradas de gas · ENTSOG TP',
      url: links.entries,
      reference,
      facts: [
        ['Punto', `${p.name} · ${r.meter} · ${label(p.country)}`],
        ['Conexión', context],
        ['Operador de red', p.operator],
        ['Período', a.period],
        ['Primera y última medida', dates],
        ['Cobertura', coverage],
        ['Días con cero observado', number(a.zeros, 0)],
        ['Días con valores contradictorios', number(a.conflicts, 0)],
        ['Entrada en la red', asGwh(a.kwh, 6)],
        ['Cambio interanual', a.change === null ? a.reason : percent(a.change, 2)],
        ['Referencia geográfica de GEM', p.asset],
        ...(a.commonText ? [['Meses comunes', a.commonText] as [string, string]] : []),
      ],
      description:
        'Archivo de enero de 2016 a marzo de 2023. Se suma el flujo diario de entrada publicado en kWh y se divide entre un millón para expresarlo en GWh. Una medida repetida cuenta una vez. Los días vacíos o contradictorios quedan fuera. Solo se calcula variación entre dos períodos completos con base positiva. La conexión no acredita el país de producción ni el proveedor. En una terminal se observa la inyección tras regasificar. Las coordenadas de GEM son orientativas y la ficha de propiedad es posterior al período.',
    }
    return {
      items: [item],
      findings: [
        `${p.name} · ${r.meter} · ${a.period}. ${context}. Entrada registrada de ${asGwh(a.kwh)}. Cobertura ${coverage}.`,
        `Observaciones de ${dates}. Días a cero · ${a.zeros}. Días contradictorios excluidos · ${a.conflicts}. ${a.change === null ? 'Sin variación calculable (' + a.reason.toLowerCase() + ').' : 'Variación interanual de ' + percent(a.change, 2) + '.'} Sin extrapolar días ausentes.`,
        ...(a.commonText ? [a.commonText] : []),
      ],
      rows: () =>
        finish(
          [
            'punto',
            'nombre',
            'pais_red',
            'operador_red',
            'sentido',
            'conexion',
            'referencia_gem',
            'mes',
            'primera_medida',
            'ultima_medida',
            'dias_validos',
            'dias_mes',
            'dias_cero',
            'dias_conflicto',
            'mes_parcial',
            'entrada_kwh',
            'entrada_gwh',
            'dias_periodo_elegido',
            'dias_esperados_periodo',
            'variacion_periodo_interanual_pct',
            'meses_completos_comunes',
            'gwh_comunes',
            'gwh_comunes_previos',
            'cambio_media_diaria_comun_pct',
            'archivo',
          ],
          a.rows.map((v) => [
            r.meter,
            p.name,
            p.country,
            p.operator,
            'entry',
            context,
            p.asset,
            `${r.meterYear}-${String(v.month).padStart(2, '0')}`,
            v.first,
            v.last,
            v.days,
            v.expected,
            v.zeros,
            v.conflicts,
            flag(v.partial),
            v.kwh,
            v.kwh === null ? null : v.kwh / 1e6,
            a.days,
            a.expected,
            fraction(a.change),
            a.common?.months.join('|'),
            a.common ? a.common.kwh / 1e6 : null,
            a.common ? a.common.before / 1e6 : null,
            fraction(a.delta),
            links.bruegel,
          ]),
          links.entries,
        ),
    }
  }
  if (r.tab === 'energy' && r.energy === 'grid') {
    const account = gridAccount(await readTable<Grid>(manifest, 'grid'), r)
    const pair = zonePair(r.border).map(label).join(' → ')
    const period = periodLabel(r.gridYear, r.gridMonth, r.gridDay)
    const coverage = `${account.covered} de ${account.expected} días · ${number(account.hours)} h`
    const item: Evidence = {
      title: 'Intercambio físico · ENTSO-E',
      url: links.grid,
      reference,
      facts: [
        ['Interconexión', pair],
        ['Zonas', zones(r.border)],
        ['Período', period],
        ['Cobertura', coverage],
        ['Salida', gwh(account.forward)],
        ['Entrada', gwh(account.backward)],
        ['Saldo de salida', gwh(account.net)],
      ],
      description:
        'Se multiplica la potencia media diaria publicada en MW enteros por 23, 24 o 25 horas locales de Bruselas. Se comprueba la resolución y el último intervalo de cada día. Solo se suman días completos en ambos sentidos. El saldo es la salida menos la entrada. Los flujos físicos no identifican el contrato ni el origen de la generación.',
    }
    return {
      items: [item],
      findings: [
        `${pair} · ${zones(r.border)} · ${period}. Cobertura de ${coverage}.`,
        `Salida · ${gwh(account.forward)}. Entrada · ${gwh(account.backward)}. Saldo · ${gwh(account.net)}. Serie de medias diarias × horas locales, sin imputar días ausentes.`,
      ],
      rows: () =>
        finish(
          [
            'fecha_local',
            'zona_horaria',
            'sentido',
            'zonas',
            'horas_dia',
            'par_completo',
            'salida_mw_medios',
            'resolucion_salida_min',
            'entrada_mw_medios',
            'resolucion_entrada_min',
            'salida_mwh',
            'entrada_mwh',
            'saldo_mwh',
          ],
          account.days.map((v) => [
            v.date,
            'Europe/Brussels',
            pair,
            zones(r.border),
            v.hours,
            flag(!!v.values),
            ...(v.values ?? [null, null, null, null]),
            v.forward,
            v.backward,
            v.net,
          ]),
          links.grid,
        ),
    }
  }
  if (r.tab === 'energy') {
    const data = await readTable<Voyages>(manifest, 'voyages')
    const { stations: p } = data
    const { legs, amount, active, ports, drawn, drawnPercent, routes } = cargoAccount(data, r)
    const from = p[r.sailing]?.name ?? label(r.origin),
      to = p[r.landing]?.name ?? label(r.destination)
    const period = periodLabel(r.voyageYear, r.voyageMonth)
    const item: Evidence = {
      title: 'Viajes internacionales · LNG-T3',
      reference,
      url: links.lng,
      description:
        'Viajes de exportación con volumen positivo, entre países distintos. Se filtra por año y mes de descarga y confianza mínima del extracto. Los arcos no representan derrotas marítimas. Las terminales se vinculan a GEM solo por país y nombre idénticos, a 3 km o menos y con un único proyecto compatible. No se atribuye el viaje a una unidad concreta.',
      facts: [
        ['Terminal o país de carga', from],
        ['Terminal o país de descarga', to],
        ['Llegadas', period],
        ['Confianza mínima', r.confidence + ' / 5'],
        ['Viajes observados', number(legs.length)],
        ['Volumen líquido estimado', liquid(amount)],
        ['Terminales', number(ports)],
        [
          'Mapa esquemático',
          `${drawn.length} de ${routes.length} pares · ${drawnPercent == null ? 'sin volumen' : number(drawnPercent, 2) + ' % del volumen'}`,
        ],
      ],
    }
    const findings = [
      `${from} → ${to} · ${period}. ${number(legs.length)} viajes observados con confianza mínima ${r.confidence}/5. Volumen líquido estimado · ${liquid(amount)}. En el mapa se representan ${drawn.length} de ${routes.length} pares de terminales${drawnPercent == null ? '' : ' (' + number(drawnPercent, 2) + ' % del volumen)'}.`,
    ]
    if (active) {
      item.facts.push(
        ['Viaje seleccionado', active[0]],
        ['Carga', p[active[3]].name],
        ['Descarga', p[active[4]].name],
        ['Volumen de este viaje', liquid(active[5])],
      )
      findings.push(
        `${active[0]} · ${p[active[3]].name} (${active[1]}) → ${p[active[4]].name} (${active[2]}). ${liquid(active[5])} · confianza ${active[6]}/5.`,
      )
    }
    return {
      items: [item],
      findings,
      rows: () =>
        finish(
          [
            'viaje',
            'salida',
            'llegada',
            'pais_carga',
            'terminal_carga',
            'pais_descarga',
            'terminal_descarga',
            'm3_gnl_estimados',
            'confianza_1_5',
            'confianza_minima',
            'par_dibujado',
            'pares_dibujados',
            'pares_totales',
            'volumen_mapa_pct',
            'seleccionado',
          ],
          legs.map(([id, start, end, a, b, v, score]) => [
            id,
            start,
            end,
            p[a].country,
            p[a].name,
            p[b].country,
            p[b].name,
            v,
            score,
            r.confidence,
            flag(drawn.some((w) => w.from === a && w.to === b)),
            drawn.length,
            routes.length,
            drawnPercent,
            flag(id === r.voyage),
          ]),
          links.lng,
        ),
    }
  }
  return capitalMemo(data, r, await readTable<Capital>(manifest, 'capital'), finish)
}

function capitalMemo(
  data: Catalogue,
  r: Relations,
  c: Capital,
  finish: (header: Cell[], values: Cell[][], url: string) => Cell[][],
): Memo {
  const ref = sources(r)
  const reference = ref[0]
  if (r.sector === 'plant') {
    const plant = data.byId.get(r.asset)
    if (plant?.kind !== 'plant') throw Error('Central ausente en la edición.')
    const link = data.links[plant.id]
    const owner = c.labels[plant.id]
    const list = owner ? data.plants.filter((p) => c.labels[p.id] === owner) : [plant]
    const capacity = owner
      ? number(
          list.reduce((s, p) => s + p.mw, 0),
          2,
        ) + ' MW'
      : 's/d'
    return {
      items: [
        {
          title: plant.name,
          reference,
          url: links.plant,
          description:
            'Agrupación por coincidencia literal del campo owner de WRI. La suma de potencia no pondera porcentajes ni supone una entidad corporativa consolidada. Las centrales sin titular no se agrupan.',
          facts: [
            ['Referencia', plant.id],
            ['Salida según PyPSA', link?.end ? String(link.end) : 'Sin fecha de salida'],
            ['Titular publicado', owner || 's/d'],
            ['Fichas con el mismo literal', owner ? number(list.length) : 's/d'],
            ['Potencia de las fichas', capacity],
          ],
        },
      ],
      findings: [
        `${plant.name} · ${plant.id}. Titular según WRI · ${owner || 's/d'}. Potencia registrada · ${number(plant.mw, 2)} MW. ${link?.end ? 'Salida en ' + link.end + ' según PyPSA.' : 'Inventario histórico, sin verificar su vigencia.'}`,
        ...(owner
          ? [
              `${number(list.length)} fichas con la misma etiqueta, ${capacity} sin ponderar por participación.`,
            ]
          : []),
      ],
      rows: () =>
        finish(
          [
            'id_wri',
            'central',
            'pais',
            'propietario_literal',
            'tecnologia',
            'potencia_mw',
            'salida_PyPSA',
            'inventario_wri',
            'seleccionada',
          ],
          list.map((v) => [
            v.id,
            v.name,
            v.country,
            owner,
            v.fuel,
            v.mw,
            data.links[v.id]?.end,
            2021,
            flag(v.id === plant.id),
          ]),
          links.plant,
        ),
    }
  }
  const item = c.assets[r.asset]
  if (!item || item.kind !== r.sector) throw Error('No se pudo reconstruir el activo de esta edición.')
  const path = trace(c, r.asset, r.trail)
  if (!path.valid) throw Error('La cadena guardada no existe íntegramente en esta edición.')
  const direct = c.graph[r.asset] ?? []
  const url = item.kind === 'oil' ? links.oil : links.gas
  const line = labelOf(item)
  const inventory: Evidence = {
    title: line,
    reference,
    url,
    description:
      'La ficha de inventario corresponde al tramo o unidad seleccionados. Las líneas simplificadas se vinculan por identificador y nombre. Ni la suma de capacidades ni la continuidad se presuponen a partir de un nombre compartido.',
    facts: [
      ['Código GEM', r.asset],
      ['Fila de inventario', String(item.row)],
      ['Países', item.countries.join(' · ') || 's/d'],
      ['Estado', statuses[item.status ?? ''] ?? 's/d'],
      ['Revisión de la ficha', item.checked ?? 's/d'],
      ['Capacidad', installed(item)],
      ['Operador', item.operator ?? 's/d'],
      ['Propiedad en la ficha', item.owner ?? 's/d'],
    ],
  }
  const levels = [r.asset, ...path.chain.map((v) => v[1]!)]
  const issues = levels.filter((k) => stakeInfo(c, k).excess)
  const review = issues.length
    ? 'Suma superior al 100,5 % en ' +
      issues.join(', ') +
      '. Se omite todo producto que atraviese esos niveles.'
    : 'Sin sumas superiores al umbral de revisión en los niveles de esta ruta.'
  const chain = path.chain
    .map((e) => nameOf(c, e) + ' · ' + stakeLabel(e[2]) + (e[3] ? ' (imputada)' : ''))
    .join(' → ')
  const shareInfo: Evidence = {
    title: 'Propiedad y participaciones',
    reference: ref[1],
    url: links.stakes,
    description:
      'Los tramos se enlazan mediante el código GEM de activo. En GNL se conserva el literal de la unidad y se verifica el identificador de entidad junto con el nombre y la cuota. D indica fila en Asset Ownership, E en Entity Ownership y L en LNG Terminals. Se rechazan ciclos y no se suman rutas indirectas ni se normalizan porcentajes.',
    facts: [
      ['Relaciones directas', String(direct.length)],
      ['Participaciones imputadas', String(direct.filter((e) => e[3]).length)],
      ['Ruta seleccionada', chain || 'Solo activo'],
      ['Producto de las cuotas conocidas', stakeLabel(path.product)],
      ['Coherencia de las cuotas', review],
      ['Filas de la ruta', r.trail.join(' → ') || 'Ninguna'],
      ['Filas en el nivel visible', path.level.rows.map((e) => e[0]).join(', ') || 'Sin desglose'],
    ],
  }
  const findings = [
    `${line} · ${r.asset} · ${item.countries.join(' / ')}. Capacidad registrada · ${installed(item)}. Revisión · ${item.checked ?? 's/d'}.`,
    direct.length
      ? `Titulares directos · ${direct
          .slice(0, 6)
          .map((e) => nameOf(c, e) + ' ' + stakeLabel(e[2]) + (e[3] ? ' (imputada)' : ''))
          .join(', ')}${direct.length > 6 ? ' y ' + (direct.length - 6) + ' más' : ''}.`
      : 'Sin desglose directo en el registro.',
    ...(issues.length ? [review] : []),
    ...(chain
      ? [
          `Ruta elegida · ${chain}. ${path.product == null ? 'Sin producto verificable.' : 'Producto de la ruta · ' + stakeLabel(path.product) + '.'}`,
        ]
      : []),
  ]
  return {
    items: [inventory, shareInfo],
    findings,
    rows: () => {
      const base = [
        r.asset,
        line,
        item.kind,
        item.project,
        item.countries.join('|'),
        item.status,
        item.checked,
        item.capacity,
        item.unit,
        item.length,
        item.operator,
        item.owner,
        item.row,
        item.wiki,
      ]
      const values: Cell[][] = []
      for (const [index, key] of levels.entries()) {
        const { rows, total, excess, missing, guesses } = stakeInfo(c, key)
        const checks = rows.length ? [total, flag(excess), missing, guesses] : [null, null, null, null]
        if (!rows.length)
          values.push([
            ...base,
            index,
            key,
            c.entities[key]?.[0] ?? line,
            ...Array(11).fill(null),
            ...checks,
          ])
        for (const edge of rows) {
          const [ref, id, percent, estimate, , citation] = edge,
            e = id ? c.entities[id] : null
          values.push([
            ...base,
            index,
            key,
            c.entities[key]?.[0] ?? line,
            ref,
            id,
            nameOf(c, edge),
            percent,
            flag(estimate),
            e?.[2],
            e?.[3],
            citation,
            flag(r.trail.includes(ref)),
            r.trail.join('|'),
            path.product,
            ...checks,
          ])
        }
      }
      return finish(
        [
          'activo',
          'nombre',
          'tipo',
          'proyecto',
          'paises',
          'estado_original',
          'fecha_revision',
          'capacidad',
          'unidad',
          'longitud_km',
          'operador',
          'titular_inventario',
          'fila_inventario',
          'ficha',
          'nivel',
          'sujeto',
          'nombre_sujeto',
          'fila_participacion',
          'id_titular',
          'titular',
          'cuota_pct',
          'imputada',
          'registro',
          'sede',
          'referencia_documental',
          'en_ruta',
          'ruta',
          'producto_ruta_pct',
          'suma_nivel_pct',
          'excede_100_5',
          'sin_cuota',
          'imputadas',
        ],
        values,
        url,
      )
    },
  }
}
