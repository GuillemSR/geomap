import type { Asset, Bounds, Catalogue, GasData, MineralData } from './model'
import { assetLabel, entityKind, originName, pilotIds, technologies, countryName } from './model'
import { gasAccount, gasHistory, nationalReports, mineralAccount, queryAssets } from './queries'
import { caution, context, credits, demAttribution, sceneTitle, sourcesFor, urls } from './evidence'
import { archive, fixedScene, newViewId } from './scene'
import type { SavedView, Scene } from './scene'
import { readTable } from './data'
import { powerDataset } from '../compare/compareData'
import { reportFindings } from './report'
import { inventory, connections, resources, gasPeriod, productionPeriod } from './territory'
import { balanceSnapshot, isBalance } from '../corridors/snapshot'
import { mapSnapshot } from './snapshot'
import { supplierComparison } from './suppliers'
import { savedContrast, contrastNote } from '../research/observations'
import { monthlyAccount } from './monthly'
import type { MonthlyGas } from './monthly'

type Cell = number | string | null | undefined
export function csvCell(value: Cell) {
  let s = value == null ? '' : String(value)
  if (typeof value === 'string' && /^[\s]*[=+@\-\t\r]/.test(s)) s = "'" + s
  return '"' + s.replaceAll('"', '""') + '"'
}
export function csv(rows: Cell[][]) {
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function asFile(blob: Blob, name: string) {
  const u = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = u
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 5000)
}

export function exportViews(entries: SavedView[], withNotes: boolean) {
  const content = archive(entries, withNotes)
  asFile(
    new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }),
    'geomap-cuaderno.json',
  )
}

export function exportProfile(data: Catalogue, code: string, gas: GasData, minerals: MineralData) {
  const name = countryName(data.countries, code)
  const stock = inventory(data, code)
  const { origins, destinations } = connections(gas, code)
  const rows: Cell[][] = [
    [
      'territorio',
      'codigo',
      'indicador',
      'desglose',
      'periodo',
      'valor',
      'unidad',
      'denominador',
      'cuota_pct',
      'fuente',
      'url',
      'edicion',
    ],
  ]
  const add = (
    label: string,
    category: string,
    period: number | string,
    value: number,
    unit: string,
    total: number | undefined,
    ratio: number | null,
    kind: 'wri' | 'ne' | 'gas' | 'minerals',
    url = urls[kind],
  ) => {
    rows.push([
      name,
      code,
      label,
      category,
      period,
      value,
      unit,
      total,
      ratio,
      credits[kind],
      url,
      data.manifest.revision,
    ])
  }
  add('Inventario', 'Centrales', 2021, stock.plants, 'registros', undefined, null, 'wri')
  add('Inventario', 'Puertos', 'Natural Earth', stock.ports, 'registros', undefined, null, 'ne')
  for (const item of stock.mix)
    add('Potencia histórica', item.label, 2021, item.mw, 'MW', stock.capacity, item.ratio, 'wri')
  for (const item of resources(minerals, code)) {
    add(
      'Extracción estimada',
      item.title,
      productionPeriod,
      item.value,
      item.unit,
      item.world,
      item.ratio,
      'minerals',
      urls.minerals + 'mcs2026-' + item.mineral + '.pdf',
    )
  }
  for (const row of [...origins, ...destinations]) {
    const label = row.reporter === code ? 'Gas · origen' : 'Gas · importador'
    add(
      label,
      countryName(data.countries, row.key),
      gasPeriod,
      row.value / 1000,
      'MIO_M3',
      row.total === undefined ? undefined : row.total / 1000,
      row.ratio,
      'gas',
    )
  }
  return rows
}

export function exportGasHistory(
  data: Catalogue,
  gas: GasData,
  reporter: string,
  partner: string,
  external: boolean,
) {
  const name = (key: string) => countryName(data.countries, key)
  const amount = (n?: number) => (n === undefined ? null : n / 1000)
  const lines: Cell[][] = [
    [
      'importador',
      'codigo_importador',
      'origen',
      'codigo_origen',
      'año',
      'producto',
      'serie',
      'unidad',
      'volumen',
      'total_publicado',
      'intra_UE_excluido',
      'denominador',
      'cuota_pct',
      'ruptura_serie',
      'observacion',
      'hhi_0_1',
      'fuente',
      'url',
      'edicion',
      'miembros_iso3',
      'cambio_composicion',
      'diferencia_socios_total',
      'ambito',
    ],
  ]
  for (const s of gasHistory(gas, reporter, partner, external)) {
    lines.push([
      name(reporter),
      gas.codes[reporter],
      name(partner),
      gas.codes[partner],
      s.year,
      'G3000',
      'nrg_ti_gas',
      'MIO_M3',
      amount(s.value),
      amount(s.original),
      amount(s.internal),
      amount(s.total),
      s.ratio,
      s.breakInSeries ? 'sí' : 'no',
      s.excluded
        ? 'socio interno'
        : s.value == null
          ? 'sin dato'
          : s.value === 0
            ? 'cero publicado'
            : reporter === 'EUH'
              ? 'calculado'
              : 'publicado',
      s.hhi,
      credits.gas,
      urls.gas,
      data.manifest.revision,
      s.members.join(' '),
      s.membershipChange ? 'sí' : 'no',
      amount(s.gap),
      s.members.length && external ? 'extra UE' : 'todos los socios',
    ])
  }
  return lines
}

export function exportNationalReports(
  data: Catalogue,
  gas: GasData,
  reporter: string,
  partner: string,
  year: number,
) {
  const name = (key: string) => countryName(data.countries, key)
  const amount = (n?: number) => (n === undefined ? null : n / 1000)
  const lines: Cell[][] = [
    [
      'importador',
      'codigo_importador',
      'origen',
      'codigo_origen',
      'año',
      'grupo',
      'volumen',
      'total_nacional',
      'cuota_nacional_pct',
      'unidad',
      'serie',
      'producto',
      'ruptura_serie',
      'observacion',
      'fuente',
      'url',
      'edicion',
    ],
  ]
  for (const s of nationalReports(gas, reporter, partner, year)) {
    lines.push([
      name(s.key),
      gas.codes[s.key],
      name(partner),
      gas.codes[partner],
      year,
      reporter === 'EUH' ? 'CEE / UE al 31 de diciembre' : 'UE-27 fija',
      amount(s.value),
      amount(s.total),
      s.ratio,
      'MIO_M3',
      'nrg_ti_gas',
      'G3000',
      s.breakInSeries ? 'sí' : 'no',
      s.value == null ? 'sin dato en la edición' : s.value === 0 ? 'cero publicado' : 'publicado',
      credits.gas,
      urls.gas,
      data.manifest.revision,
    ])
  }
  return lines
}

export async function exportRows(data: Catalogue, scene: Scene, bounds?: Bounds, only?: string[]) {
  if (scene.mode === 'relations')
    return (await (await import('../relations/memo')).researchMemo(data, scene.relations)).rows()
  const c = context(scene)
  const id = data.manifest.revision
  const rows: Cell[][] = []
  const name = (key: string) => countryName(data.countries, key)
  if (scene.mode === 'atlas' || c.topic === 'power') {
    let results: Asset[] = []
    if (scene.mode === 'atlas')
      results = queryAssets(data, scene.filters, scene.filters.visible ? bounds : undefined)
    else if (scene.mode === 'book') results = data.assets.filter((a) => pilotIds.includes(a.id))
    else results = powerDataset(data, c, scene.filters, bounds, scene.focus).sorted
    if (only) {
      const byId = new Map(results.map((a) => [a.id, a]))
      results = only.map((key) => byId.get(key)).filter((row): row is Asset => !!row)
    }
    rows.push([
      'id',
      'nombre',
      'tipo',
      'pais',
      'longitud',
      'latitud',
      'tecnologia',
      'potencia_historica_MW',
      'inicio_WRI',
      'inicio_PyPSA',
      'salida_PyPSA',
      'estado_documentado',
      'año_inventario_WRI',
      'asignacion',
      'fuente',
      'referencia',
      'limite',
      'edicion',
    ])
    for (const a of results) {
      const plant = a.kind === 'plant' ? a : null,
        link = data.links[a.id]
      const source = a.kind === 'line' ? credits.route : plant ? credits.wri : credits.ne
      rows.push([
        a.id,
        assetLabel(a),
        entityKind(a),
        a.kind === 'line' ? '' : name(a.country),
        a.kind !== 'line' ? a.coord[0] : null,
        a.kind !== 'line' ? a.coord[1] : null,
        plant ? technologies[plant.fuel] : null,
        plant?.mw,
        plant?.year,
        link?.start,
        link?.end,
        plant ? (link?.end ? 'Salida en ' + link.end + ' según PyPSA' : 'Sin verificar') : '',
        plant ? 2021 : null,
        a.kind === 'port' ? a.origin : '',
        originName(a),
        source + (link ? ' ' + credits.pypsa : ''),
        a.kind === 'line'
          ? 'Esquema sin medición operativa'
          : plant
            ? 'Inventario histórico, estado actual sin verificar'
            : 'Posición generalizada',
        id,
      ])
    }
  } else if (c.topic === 'monthly') {
    const dataSet = await readTable<MonthlyGas>(data.manifest, 'monthly')
    const monthly = monthlyAccount(dataSet, c)
    const { partner, reporter, chosen, year } = monthly
    const toVolume = (n: number | null) => (n === null ? null : n / 1000)
    const status = (flags: number) => ['', 'G3000', 'G3200', 'G3000 y G3200'][flags]
    rows.push([
      'declarante',
      'codigo_declarante',
      'socio',
      'codigo_socio',
      'mes',
      'seleccion',
      'serie',
      'unidad',
      'gas_G3000',
      'GNL_G3200',
      'gas_menos_GNL',
      'total_G3000',
      'total_G3200',
      'total_menos_GNL',
      'categoria',
      'cuota_pct',
      'provisional_socio',
      'provisional_total',
      'incoherencia',
      'fuente',
      'url',
      'edicion',
    ])
    for (const r of monthly.rows) {
      rows.push([
        name(reporter),
        dataSet.codes[reporter],
        name(partner),
        dataSet.codes[partner],
        year + '-' + String(r.month).padStart(2, '0'),
        monthly.index === 0 || r.month === monthly.index ? 'sí' : 'no',
        'nrg_ti_gasm',
        'MIO_M3',
        toVolume(r.amount.all),
        toVolume(r.amount.lng),
        toVolume(r.amount.other),
        toVolume(r.total.all),
        toVolume(r.total.lng),
        toVolume(r.total.other),
        chosen.title,
        r.quota,
        status(r.amount.flags),
        status(r.total.flags),
        r.conflict ? 'GNL > gas total' : '',
        credits.monthly,
        urls.monthly,
        id,
      ])
    }
  } else if (c.topic === 'suppliers') {
    const gas = await readTable<GasData>(data.manifest, 'gas')
    const { rows: origins, start, end } = supplierComparison(gas, c)
    rows.push([
      'importador',
      'codigo_importador',
      'origen',
      'codigo_origen',
      'destacado',
      'inicio',
      'estado_inicial',
      'volumen_inicial',
      'total_inicial',
      'cuota_inicial_pct',
      'fin',
      'estado_final',
      'volumen_final',
      'total_final',
      'cuota_final_pct',
      'cambio_pp',
      'limite',
      'excluye_internos',
      'miembros_inicio',
      'miembros_fin',
      'total_bruto_inicio',
      'internos_inicio',
      'total_bruto_fin',
      'internos_fin',
      'serie',
      'producto',
      'unidad',
      'fuente',
      'referencia',
      'edicion',
    ])
    const units = (n?: number) => (n === undefined ? null : n / 1000)
    const union = start.historic || c.reporter === 'EU27'
    for (const { key, a, b, difference, reason } of origins) {
      rows.push([
        name(c.reporter),
        gas.codes[c.reporter],
        name(key),
        gas.codes[key],
        key === c.partner ? 'sí' : 'no',
        c.gasStart,
        a.status,
        units(a.value),
        units(start.total),
        a.ratio,
        c.gasEnd,
        b.status,
        units(b.value),
        units(end.total),
        b.ratio,
        difference,
        reason,
        start.useExternal ? 'sí' : 'no',
        union ? start.members.join(' ') : '',
        union ? end.members.join(' ') : '',
        units(start.original),
        start.useExternal ? units(start.internal) : null,
        units(end.original),
        end.useExternal ? units(end.internal) : null,
        'nrg_ti_gas',
        'G3000',
        'MIO_M3',
        credits.gas,
        urls.gas,
        id,
      ])
    }
  } else if (c.topic === 'gas') {
    const gas = await readTable<GasData>(data.manifest, 'gas')
    const {
      partners,
      total,
      internal,
      original,
      useExternal,
      breakInSeries,
      hhi,
      historic,
      members,
      membershipChange,
      gap,
      fixedDifference,
    } = gasAccount(gas, c.reporter, c.gasYear, c.external)
    rows.push([
      'importador',
      'codigo_importador',
      'socio',
      'codigo_socio',
      'periodo',
      'producto',
      'serie',
      'unidad',
      'volumen',
      'total_publicado',
      'intra_UE_excluido',
      'denominador',
      'cuota_pct',
      'ambito',
      'ruptura_serie',
      'hhi_0_1',
      'fuente',
      'url',
      'edicion',
      'miembros_iso3',
      'cambio_composicion',
      'diferencia_socios_total',
      'diferencia_UE27',
    ])
    for (const p of partners)
      rows.push([
        name(c.reporter),
        gas.codes[c.reporter],
        name(p.key),
        gas.codes[p.key],
        c.gasYear,
        'G3000',
        'nrg_ti_gas',
        'MIO_M3',
        p.value / 1000,
        original === undefined ? null : original / 1000,
        internal / 1000,
        total === undefined ? null : total / 1000,
        p.ratio,
        useExternal ? (historic ? 'extra UE al 31 de diciembre' : 'extra UE-27') : 'todos los socios',
        breakInSeries ? 'sí' : 'no',
        hhi,
        credits.gas,
        urls.gas,
        id,
        historic || c.reporter === 'EU27' ? members.join(' ') : '',
        membershipChange ? 'sí' : 'no',
        gap === undefined ? null : gap / 1000,
        fixedDifference === undefined ? null : fixedDifference / 1000,
      ])
  } else {
    const minerals = await readTable<MineralData>(data.manifest, 'minerals')
    const { title, refining, unit, rows: production, world } = mineralAccount(minerals, c)
    rows.push([
      'pais',
      'mineral',
      'proceso',
      'unidad',
      '2024',
      '2025_estimacion',
      'periodo_cuota',
      'total_mundial_redondeado',
      'cuota_pct',
      'fuente',
      'url',
      'edicion',
    ])
    for (const p of production)
      rows.push([
        name(p.key),
        title,
        refining ? 'Refino' : 'Extracción',
        unit,
        p.prev,
        p.next,
        c.mineralYear,
        world,
        p.ratio,
        credits.minerals,
        urls.minerals + 'mcs2026-' + c.mineral + '.pdf',
        id,
      ])
  }
  if (scene.mode === 'compare' && (c.topic === 'monthly' || c.topic === 'gas')) {
    const check = await savedContrast(data, c)
    if (check) {
      rows[0].push(
        'anual_G3000_MIO_M3',
        'base_anual_G3000_MIO_M3',
        'mensual_G3000_MIO_M3',
        'base_mensual_G3000_MIO_M3',
        'mensual_menos_anual_pp',
        'meses_socio',
        'meses_total',
        'contraste',
        'series_contraste',
      )
      const asVolume = (n: number | null) => (n == null ? null : n / 1000)
      for (const row of rows.slice(1)) {
        if (c.topic === 'monthly' || row[2] === name(c.partner))
          row.push(
            asVolume(check.annual),
            asVolume(check.annualBase),
            asVolume(check.total.value),
            asVolume(check.total.total),
            check.delta,
            check.total.coverage,
            check.total.denominators,
            contrastNote(check),
            'Eurostat nrg_ti_gas y nrg_ti_gasm · CC BY 4.0',
          )
        else row.push(...Array(9).fill(null))
      }
    }
  }
  return rows
}

export function makeEntry(
  title: string,
  scene: Scene,
  revision: string,
  note = '',
  caveat = '',
  bounds?: Bounds,
): SavedView {
  const id = newViewId()
  const area =
    scene.mode === 'atlas'
      ? scene.filters.visible
      : scene.mode === 'compare' && scene.comparison.topic === 'power' && scene.comparison.inView
  return {
    id,
    title: title.trim(),
    date: new Date().toISOString(),
    note,
    caveat,
    revision,
    scene: fixedScene(scene, bounds),
    ...(area && bounds ? { bounds } : {}),
  }
}

function wrap(
  ctx: CanvasRenderingContext2D,
  value: string,
  start: number,
  y: number,
  width: number,
  line: number,
  draw: boolean,
) {
  let out = ''
  for (const word of value.split(' ')) {
    if (out && ctx.measureText(out + ' ' + word).width > width) {
      if (draw) ctx.fillText(out, start, y)
      y += line
      out = word
    } else out = out ? out + ' ' + word : word
  }
  if (draw) ctx.fillText(out, start, y)
  return y + line
}

export async function renderMap(data: Catalogue, scene: Scene, bounds?: Bounds) {
  const balance = isBalance(scene)
  const capture = balance
    ? await balanceSnapshot(data, scene)
    : mapSnapshot(scene, data.manifest.revision)
  if (balance && !capture) throw new Error('Selecciona un período completo para generar el balance.')
  if (!capture) throw new Error('El mapa aún no está listo. Espera a que termine de cargar.')
  const { image, scale } = capture
  const { width, height } = image
  const target = document.createElement('canvas')
  target.width = width
  const ctx = target.getContext('2d')!
  const font = Math.max(12, Math.round(width / scale / 85)) * scale
  const padding = 22 * scale
  const findings = await reportFindings(data, scene, bounds)
  const foot = [
    ...findings,
    caution(scene),
    ...sourcesFor(data, scene),
    ...(balance ? [] : [demAttribution]),
  ]
  const size = width - padding * 2
  const top = padding * 2 + font * 2.2
  ctx.font = `${font}px Inter,Arial,sans-serif`
  const extra = foot.reduce(
    (y, text) => wrap(ctx, text, padding, y, size, font * 1.42, false),
    padding * 2,
  )
  target.height = Math.ceil(top + height + extra)
  ctx.fillStyle = '#fffcf6'
  ctx.fillRect(0, 0, width, target.height)
  ctx.fillStyle = '#10231e'
  ctx.textBaseline = 'top'
  ctx.font = `650 ${font * 1.7}px Inter,Arial,sans-serif`
  ctx.fillText('GeoMap · ' + sceneTitle(data, scene), padding, padding, size)
  ctx.drawImage(image, 0, top)
  ctx.font = `${font}px Inter,Arial,sans-serif`
  let y = top + height + padding
  for (const note of foot) y = wrap(ctx, note, padding, y, size, font * 1.42, true)
  const blob = await new Promise<Blob>((resolve, reject) =>
    target.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen.'))),
      'image/png',
    ),
  )
  return blob
}

export { printReport } from './report'
