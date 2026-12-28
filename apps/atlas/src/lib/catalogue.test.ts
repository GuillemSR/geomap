import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { decodeCatalogue, parseCatalogue } from './catalogue'
import Supercluster from 'supercluster'
import { worldGroups, type FeatureIndex } from '../map/worldGroups'
import type { Manifest, GasData, MineralData, PlaceRow, WireCatalogue, PlantDetail, Coord } from './model'
import {
  SINES_PLACE,
  matchesTerm,
  SINES_PLANT,
  SINES_PORT,
  crossesBounds,
  inBounds,
  distance,
  number,
  coordLabel,
} from './model'
import { buildIndex, search, suggestions } from './search'
import { changeLabel, supplierComparison } from './suppliers'
import { supplierEvidence } from './evidence'
import {
  concentration,
  nationalReports,
  gasAccount,
  gasHistory,
  mineralAccount,
  powerSummary,
  queryAssets,
  selectAssets,
  share,
} from './queries'
import { initial, noFilters } from './scene'
import { atlasEvidence, gasEvidence, mineralEvidence } from './evidence'
import { monthlyAccount } from './monthly'
import type { MonthlyGas } from './monthly'
import { connections, inventory, resources } from './territory'
import { exportRows, exportNationalReports, exportGasHistory, exportProfile } from './exports'
import { powerDataset, displayRange } from '../compare/compareData'
import { featureIndex } from '../map/paint'
import { markersFor } from '../atlas/markers'
import type { Filters } from './scene'
import { narrowBounds, initialCamera, tradeArc } from '../map/geography'
import type { Mark } from '../map/geography'
import type { Bounds } from './model'

const dir = new URL('../../public/editions/', import.meta.url)
const manifest: Manifest = JSON.parse(readFileSync(new URL('current.json', dir), 'utf8'))
function table<T>(key: string, version = manifest.revision): T {
  return JSON.parse(gunzipSync(readFileSync(new URL(`${version}/${key}.bin`, dir))).toString())
}
const data = decodeCatalogue(manifest, table<WireCatalogue>('catalogue'), table<PlaceRow[]>('places'))
const gas = table<GasData>('gas')
const minerals = table<MineralData>('minerals')
const index = buildIndex(data)
const c = initial.comparison

describe('Catálogo e identidad', () => {
  it('resuelve primero el puerto, la central y la localidad con las capas apagadas', () => {
    expect(queryAssets(data, { ...noFilters, layers: [] })).toEqual([])
    expect(
      search(index, ' SÍNES ')
        .slice(0, 3)
        .map((t) => t.id),
    ).toEqual([SINES_PORT, SINES_PLANT, SINES_PLACE])
    expect(search(index, 'gas de Argelia')[0].id).toBe('gas')
    expect(search(index, 'medgaz').some((v) => v.type === 'asset')).toBe(true)
    expect(search(index, 'cobre')[0].type).toBe('metal')
    expect(search(index, 'Espana')[0].id).toBe('ESP')
  })
  it('busca Sines sin incluir Business y preserva códigos y topónimos sin espacios', () => {
    const global = search(index, 'sines', 100)
    expect(global.some((r) => /business/i.test(r.title))).toBe(false)
    expect(search(index, '1023227').map((r) => r.id)).toContain(SINES_PLANT)
    expect(matchesTerm('business', 'sines')).toBe(false)
    expect(matchesTerm('business, sines', 'sines')).toBe(true)
    expect(matchesTerm('porto-sines', 'sines')).toBe(true)
    expect(matchesTerm('東京都新宿区', '新宿')).toBe(true)
  })
  it('las fichas conservan los dos criterios de año y una sola potencia', () => {
    const [port, plant] = queryAssets(data, initial.filters)
    expect([port.id, plant.id]).toEqual([SINES_PORT, SINES_PLANT])
    expect(distance(port.coord, plant.coord)).toBeCloseTo(5.67, 1)
    expect(plant).toMatchObject({ mw: 1296, year: 1986, fuel: 'Coal' })
    expect(data.links[plant.id]).toMatchObject({ start: 1985, end: 2021 })
    const detail = atlasEvidence(data, initial)
    expect(detail.map((e) => e.title).join(' ')).toMatch(/Natural Earth.*WRI.*PyPSA/)
    expect(
      powerSummary(
        data.plants.filter((p) => p.id === plant.id),
        'ESP',
        'PRT',
      )[0].values,
    ).toEqual([0, 1296])
  })
  it('cuenta las centrales sin año dentro del área y del filtro de potencia, incluso al excluirlas', () => {
    expect(selectAssets(data, initial.filters).missingYears).toBe(0)
    const f = {
      ...noFilters,
      layers: ['plant'] as 'plant'[],
      minimum: 50,
      area: [-11, 36, 3, 44] as [number, number, number, number],
    }
    const unknown = queryAssets(data, { ...f, dates: 'unknown' })
    expect(unknown.length).toBeGreaterThan(0)
    expect(unknown.length).toBeLessThan(17489)
    expect(selectAssets(data, { ...f, dates: 'range', from: 2018 }).missingYears).toBe(unknown.length)
    expect(selectAssets(data, { ...f, area: null }, f.area).missingYears).toBe(unknown.length)
  })
  it('resuelve los identificadores de los fragmentos de generación por orden estable', () => {
    const p = data.plants.find((p) => p.id === SINES_PLANT)!
    const details = table<Record<string, PlantDetail>>('power-' + (p.index % data.shards))
    expect(details[p.id][5]).toHaveLength(7)
    expect(details[p.id][6]).toHaveLength(5)
  })
  it('no inventa países para los casos costeros sin resolver ni suma extremos de redes', () => {
    expect(queryAssets(data, { ...noFilters, territory: 'unknown' })).toHaveLength(36)
    const networks = queryAssets(data, {
      ...noFilters,
      layers: ['gas_pipeline', 'oil_pipeline', 'shipping_route'],
    })
    expect(networks).toHaveLength(56)
    expect(new Set(networks.map((line) => line.id)).size).toBe(56)
    expect(new Set(data.assets.map((a) => a.id)).size).toBe(data.assets.length)
    for (const town of ['Sines', 'Lisboa', 'Barcelona', 'Bilbao'])
      expect(data.ports.find((p) => p.name === town && p.origin === 'reviewed')?.country).toBe(
        ['Sines', 'Lisboa'].includes(town) ? 'PRT' : 'ESP',
      )
  })
})

describe('Filtros y coherencia de los resultados', () => {
  it('separa sin fecha de fechas conocidas y admite la central de mayor potencia', () => {
    const all = { ...noFilters, layers: ['plant' as const] }
    expect(queryAssets(data, { ...all, dates: 'range', from: 2019, to: 2019 })).toHaveLength(585)
    expect(queryAssets(data, { ...all, dates: 'unknown' })).toHaveLength(17489)
    expect(queryAssets(data, { ...all, minimum: 22500 })).toHaveLength(1)
    expect(queryAssets(data, { ...all, fuels: [] })).toHaveLength(0)
    expect(queryAssets(data, { ...all, fuels: null })).toHaveLength(34936)
    expect(queryAssets(data, { ...all, region: 'Europa', territory: 'CHL' })).toHaveLength(0)
  })
  it('conserva tanto el orden como el subconjunto de filas al exportar el atlas', async () => {
    const rows = await exportRows(data, initial, undefined, [SINES_PLANT, SINES_PORT, 'unknown'])
    expect(rows.slice(1).map((r) => r[0])).toEqual([SINES_PLANT, SINES_PORT])
    expect(rows[1].slice(7, 11)).toEqual([1296, 1986, 1985, 2021])
    expect(await exportRows(data, initial, undefined, [])).toHaveLength(1)
  })
  it('mapa, selección, filtros y archivo usan la misma población de centrales', async () => {
    const a = powerDataset(data, c, noFilters, undefined, SINES_PORT)
    expect(a.sorted[0].id).toBe(SINES_PLANT)
    expect(a.base).toHaveLength(1298)
    expect(a.summary.find((x) => x.key === 'Gas')?.values.map(Math.round)).toEqual([26159, 3829])
    const selected = { ...c, marked: [SINES_PLANT], list: 'selection' as const }
    const subset = powerDataset(data, selected, noFilters)
    expect(subset.summary[0].values).toEqual([0, 1296])
    expect(subset.visible).toEqual(subset.sorted)
    const rows = await exportRows(data, { ...initial, mode: 'compare', comparison: selected })
    expect(rows).toHaveLength(2)
    expect(rows[1][0]).toBe(SINES_PLANT)
    const box = [-9, 37.9, -8.7, 38] as [number, number, number, number]
    expect(powerDataset(data, { ...c, inView: true }, noFilters, box).base.length).toBeLessThan(
      a.base.length,
    )
    expect(powerDataset(data, c, noFilters, box).base.length).toBe(a.base.length)
    expect(
      powerDataset(data, { ...c, linked: true }, { ...noFilters, fuels: ['Wind'] }).base.every(
        (p) => p.fuel === 'Wind',
      ),
    ).toBe(true)
    expect(displayRange(26159)).toEqual({ step: 5000, max: 30000 })
  })
})

describe('Gas y minerales', () => {
  it('no divide entre el total mundial duplicado, ni entre cero', () => {
    expect(share(30, 100)).toBe(30)
    expect(share(0, 100)).toBe(0)
    expect(share(5, 0)).toBeNull()
    expect(share(undefined, 80)).toBeNull()
    const result = gasAccount(gas, 'ESP', 2023, false)
    expect(result.total).toBe(35261253)
    expect(result.partners.some((p) => p.key === 'TOTAL')).toBe(false)
    expect(result.observations('DZA')?.ratio).toBeCloseTo(29.32, 2)
    expect(result.observations('TOTAL')).toBeUndefined()
    expect(
      gasEvidence(gas, data, { ...initial, mode: 'compare', comparison: { ...c, topic: 'gas' } }).facts,
    ).toContainEqual(['Cuota', '29,32 %'])
  })
  it('excluye las compras internas tanto del numerador como del denominador de la UE', () => {
    const all = gasAccount(gas, 'EU27', 2023, false)
    const external = gasAccount(gas, 'EU27', 2023, true)
    const internal = all.partners
      .filter((p) => gas.members.includes(p.key))
      .reduce((sum, p) => sum + p.value, 0)
    expect(external.total).toBe(all.total! - internal)
    expect(external.internal).toBeGreaterThan(0)
    expect(external.partners.every((p) => !gas.members.includes(p.key))).toBe(true)
    expect(external.observations('FRA')).toBeUndefined()
    expect(gasAccount(gas, 'ESP', 2023, true).useExternal).toBe(false)
  })
  it('rastrea ceros, datos ausentes, cambios de metodología y la edición anterior', () => {
    const samples = gasHistory(gas, 'BEL', 'NOR', false)
    expect(samples).toHaveLength(35)
    expect(samples.filter((s) => s.breakInSeries).map((s) => s.year)).toEqual([2017])
    const zero = Object.entries(gas.series.ESP[2023]).find(([, v]) => v === 0)![0]
    expect(gasAccount(gas, 'ESP', 2023, false).observations(zero)?.ratio).toBe(0)
    const baseline = table<GasData>('gas', 'df88b09058db')
    expect(gasAccount(baseline, 'ESP', 2023, false).observations(zero)).toBeUndefined()
    expect(gasAccount(baseline, 'BEL', 2017, false).breakInSeries).toBe(true)
    const output = exportGasHistory(data, gas, 'BEL', 'NOR', false)
    expect(output).toHaveLength(36)
    expect(output.find((row) => row[4] === 2017)?.[13]).toBe('sí')
    expect(gasAccount(gas, 'CYP', 2024, false).partners).toEqual([])
  })
  it('solo calcula concentración para un reparto completo e identificado', () => {
    const known = [
      { key: 'ESP', value: 50 },
      { key: 'PRT', value: 50 },
    ]
    expect(concentration(known, 100)).toBe(0.5)
    expect(concentration([known[0]], 50)).toBe(1)
    expect(concentration(known, 101)).toBeNull()
    expect(concentration([known[0], known[0]], 100)).toBeNull()
    expect(concentration([{ key: 'NSP', value: 1 }], 1)).toBeNull()
    expect(concentration([{ key: 'AFR_OTH', value: 1 }], 1)).toBeNull()
    expect(gasAccount(gas, 'ESP', 2024, false).hhi).toBeCloseTo(0.2331, 4)
    expect(gasAccount(gas, 'EU27', 2024, true).hhi).toBeNull()
  })
  it('distingue extracción, refino, estimaciones y unidades', () => {
    const mine = mineralAccount(minerals, c)
    const refinery = mineralAccount(minerals, { ...c, process: 'refinery' })
    expect(mine.world).toBe(23000)
    expect(refinery.world).toBe(29000)
    expect(mine.rows.find((p) => p.key === 'CHL')?.value).toBe(5300)
    expect(refinery.rows.find((p) => p.key === 'PER')?.value).toBe(340)
    expect(mineralAccount(minerals, { ...c, mineral: 'rare-earths' }).unit).toBe('t REO')
    expect(mineralEvidence(minerals, data, initial).facts).toContainEqual([
      'Periodo',
      '2025 · Estimación',
    ])
    expect(number(1234.56, 2)).toBe('1.234,56')
  })
})

describe('Geometría y grupos', () => {
  it('atraviesa el antimeridiano y considera las copias del mundo', () => {
    const path: Coord[] = [
      [170, 10],
      [-170, 20],
    ]
    expect(narrowBounds(path)).toEqual([170, 10, 190, 20])
    expect(inBounds([-175, 15], [165, 0, 195, 30])).toBe(true)
    expect(inBounds([185, 15], [165, 0, -165, 30])).toBe(true)
    expect(inBounds([0, 15], [165, 0, -165, 30])).toBe(false)
    expect(crossesBounds(path, [175, 12, 185, 18])).toBe(true)
    expect(crossesBounds(path, [-10, 0, 10, 30])).toBe(false)
    expect(tradeArc(path[0], path[1]).at(-1)?.[0]).toBe(190)
    expect(coordLabel([237.58, 37.77])).toContain('122,42° O')
    expect(initialCamera({ bounds: narrowBounds(path) }, 900, 440).lon).toBe(-180)
    const pacific = data.lines.find((r) => r.id === 'shipping_route-2')!
    expect(crossesBounds(pacific.path, [120, 30, 125, 35])).toBe(true)
    expect(crossesBounds(pacific.path, [-123, 37, -120, 38])).toBe(true)
  })
  it.each([5, 29])('un grupo de %i puntos coincidentes conserva todos los identificadores', (n) => {
    const marks: Mark[] = Array.from({ length: n }, (_, i) => ({
      id: String(i),
      label: 'Puerto ' + i,
      shape: 'port',
      coord: [-9, 38],
    }))
    const tree = featureIndex(marks, 8)
    const cluster = tree.getClusters([-10, 37, -8, 39], 8)[0].properties
    if (!('cluster' in cluster)) throw new Error('Agrupación ausente')
    expect(cluster.point_count).toBe(n)
    expect(new Set(tree.getLeaves(cluster.cluster_id, Infinity).map((i) => i.properties.id)).size).toBe(n)
  })
})

describe('Ficha de territorio y cobertura', () => {
  it('asigna MW una sola vez por central y mantiene aparte los puertos', () => {
    const result = inventory(data, 'DZA')
    expect(result).toMatchObject({ plants: 59, ports: 4 })
    expect(result.capacity).toBeCloseTo(15873.8)
    expect(result.mix.reduce((sum, row) => sum + row.mw, 0)).toBeCloseTo(result.capacity)
    expect(result.mix.reduce((sum, row) => sum + (row.ratio ?? 0), 0)).toBeCloseTo(100)
  })
  it('la misma relación conserva denominador vista desde comprador o proveedor', () => {
    const supplier = connections(gas, 'DZA')
    const buyer = connections(gas, 'ESP')
    expect(supplier.destinations.map((r) => r.key)).not.toContain('EU27')
    const out = supplier.destinations.find((r) => r.key === 'ESP')!
    expect(out).toEqual({ ...buyer.origins.find((r) => r.key === 'DZA'), key: 'ESP' })
    expect(out).toMatchObject({ value: 11669922, total: 30166274, partner: 'DZA', reporter: 'ESP' })
    expect(out.ratio).toBeCloseTo(38.69)
  })
  it('la ficha selecciona solo países desglosados, sin incluir residuales en la comparación', () => {
    expect(resources(minerals, 'CHL').find((r) => r.mineral === 'copper')).toMatchObject({
      value: 5300,
      reference: 'PER',
      world: 23000,
    })
    expect(resources(minerals, 'DZA')).toEqual([])
    for (const code of Object.keys(data.countries))
      for (const r of resources(minerals, code)) {
        expect(r.reference).not.toBe('OTHER')
        expect(r.reference).not.toBe(code)
      }
    const report = exportProfile(data, 'CHL', gas, minerals)
    expect(report.find((row) => row[3] === 'Cobre')?.slice(4, 8)).toEqual([
      2025,
      5300,
      'miles de t',
      23000,
    ])
  })
})

describe('Gas natural y GNL mensuales', () => {
  const monthly = table<MonthlyGas>('monthly')
  const base = { ...initial.comparison, topic: 'monthly' } as const
  it('separa categorías y divide sumas compatibles, sin promediar cuotas', () => {
    const result = monthlyAccount(monthly, base)
    const [all, lng, other] = result.values
    expect(all).toMatchObject({ value: 10418157, total: 35262751 })
    expect(lng).toMatchObject({ value: 1983733, total: 24647517, coverage: 12, denominators: 12 })
    expect(other).toMatchObject({ value: 8434424, total: 10615234 })
    expect(all.quota).toBeCloseTo(29.54)
    expect(lng.quota).toBeCloseTo(8.05)
    expect(other.quota).toBeCloseTo(79.46)
    expect(all.quota).not.toBeCloseTo(gasAccount(gas, 'ESP', 2023, false).observations('DZA')!.ratio!)
    expect(result.rows[0].quota).toBe(0)
    expect(search(index, 'GNL')[0].id).toBe('monthly')
  })
  it('no rellena cinco meses faltantes de gas licuado con ceros', () => {
    const result = monthlyAccount(monthly, { ...base, monthlyYear: 2020 })
    expect(result.chosen).toMatchObject({ value: null, total: 20369000, quota: null, coverage: 7 })
    expect(result.values[0].value).toBe(5819000)
    expect(result.values[2].value).toBeNull()
  })
  it('mantiene una incoherencia de redondeo sin asignar gas negativo', () => {
    const result = monthlyAccount(monthly, {
      ...base,
      monthlyReporter: 'EU27',
      monthlyPartner: 'USA',
      monthlyYear: 2025,
      monthlyPeriod: 7,
      monthlyMeasure: 'other',
    })
    expect(result.conflict).toBe(true)
    expect(result.values[0].value).toBe(5026057)
    expect(result.values[1].value).toBe(5026058)
    expect(result.chosen.value).toBeNull()
    expect(result.chosen.quota).toBeNull()
  })
  it('señala observaciones provisionales en Francia', () => {
    const result = monthlyAccount(monthly, {
      ...base,
      monthlyReporter: 'FRA',
      monthlyYear: 2019,
      monthlyPeriod: 9,
    })
    expect(result.chosen).toMatchObject({ provisional: true, value: 317000 })
    expect(result.values[2]).toMatchObject({ provisional: true, value: 0 })
  })
})

describe('Composición europea al 31 de diciembre', () => {
  it('representa las ampliaciones y corta la comparación al cambiar el grupo', () => {
    const entries = gasHistory(gas, 'EUH', 'DZA', true)
    expect(entries.filter((s) => s.membershipChange).map((s) => [s.year, s.members.length])).toEqual([
      [1995, 15],
      [2004, 25],
      [2007, 27],
      [2013, 28],
      [2020, 27],
    ])
    expect(entries.filter((s) => s.breakInSeries && !s.membershipChange).map((s) => s.year)).toEqual([
      2017,
    ])
    const after = gasAccount(gas, 'EUH', 2020, true)
    expect(after.joined).toEqual([])
    expect(after.left).toEqual(['GBR'])
    expect(after.members).toHaveLength(27)
    expect(after.observations('DZA')?.ratio).toBeCloseTo(9.024538, 5)
    expect(after.observations('GBR')?.value).toBe(7267381)
    expect(gasAccount(gas, 'EUH', 2019, true).observations('GBR')).toBeUndefined()
    expect(gasAccount(gas, 'EUH', 2019, false).observations('GBR')?.value).toBe(6114864)
    expect(gasAccount(gas, 'EU27', 2019, true).observations('GBR')?.value).toBeGreaterThan(0)
    expect(gasAccount(gas, 'EUH', 2013, false).joined).toEqual(['HRV'])
    expect(gasAccount(gas, 'EUH', 2022, true).fixedDifference).toBe(1)
    expect(gasAccount(gas, 'EUH', 2024, true).gap).toBe(3)
  })
  it('reconstruye el numerador y el denominador con la composición efectiva', () => {
    const rows = nationalReports(gas, 'EUH', 'DZA', 2019)
    expect(rows).toHaveLength(28)
    expect(rows.find((s) => s.key === 'GBR')?.canOpen).toBe(false)
    expect(rows.reduce((total, row) => total + (row.value ?? 0), 0)).toEqual(31457243)
    expect(rows.reduce((total, row) => total + (row.total ?? 0), 0)).toEqual(452519008)
    const account = gasAccount(gas, 'EUH', 2019, true)
    expect(account.internal).toBe(38512132)
    expect(account.total).toBe(414006876)
    expect(account.partners.some((p) => account.members.includes(p.key))).toBe(false)
    expect(exportNationalReports(data, gas, 'EUH', 'DZA', 2019)).toHaveLength(29)
    const citation = gasEvidence(gas, data, {
      ...initial,
      mode: 'compare',
      comparison: { ...c, topic: 'gas', reporter: 'EUH', gasYear: 2020 },
    })
    expect(citation.facts).toContainEqual(['Salidas', 'Reino Unido'])
    const old = table<GasData>('gas', '21de7a577ada')
    expect(old.membership).toBeUndefined()
    expect(old.series.EU27).toEqual(gas.series.EU27)
    expect(search(index, 'Brexit')[0].id).toBe('union')
  })
})

describe('Comparación temporal de proveedores de gas', () => {
  const c = {
    ...initial.comparison,
    topic: 'suppliers' as const,
    reporter: 'EU27',
    partner: 'RUS',
    external: true,
  }
  it('contrasta cuotas de dos años antes del redondeo sin sumar totales ni borrar orígenes sin posición', () => {
    const pair = supplierComparison(gas, c)
    expect(search(index, 'gas ruso en la UE')[0].id).toBe('suppliers')
    expect(pair.start.total).toBe(347832200)
    expect(pair.end.total).toBe(277943530)
    expect(pair.selected.a.value).toBe(153225519)
    expect(pair.selected.b.value).toBe(37843285)
    expect(pair.selected.a.label).toBe('44,05 %')
    expect(pair.selected.b.label).toBe('13,62 %')
    expect(changeLabel(pair.selected.difference)).toBe('-30,44 pp')
    expect(pair.rows.some((row) => row.key === 'TOTAL')).toBe(false)
    expect(pair.rows.some((row) => row.key === 'NSP')).toBe(true)
    const evidence = supplierEvidence(gas, data, { ...initial, mode: 'compare', comparison: c })
    expect(evidence).toHaveLength(3)
    expect(evidence[0].facts.at(-1)).toEqual(['Cambio de cuota', '-30,44 pp'])
  })
  it('el Brexit modifica el agregado histórico y conserva el socio interno como excluido', () => {
    const pair = supplierComparison(gas, {
      ...c,
      reporter: 'EUH',
      partner: 'GBR',
      gasStart: 2019,
      gasEnd: 2020,
    })
    expect(pair.start.members).toHaveLength(28)
    expect(pair.end.members).toHaveLength(27)
    expect(pair.selected.a.status).toBe('Socio interno')
    expect(pair.selected.b.value).toBe(7267381)
    expect(pair.limits.join('')).toContain('2020')
    expect(pair.rows.every((r) => r.difference === null)).toBe(true)
  })
  it('localiza rupturas intermedias, aunque ambos extremos tengan observaciones', () => {
    const view = supplierComparison(gas, {
      ...c,
      reporter: 'BEL',
      partner: 'NLD',
      gasStart: 2014,
      gasEnd: 2019,
    })
    expect(view.limits.join('')).toContain('2017')
    expect(view.rows.every((r) => r.difference === null)).toBe(true)
  })
  it('una ausencia no se convierte en cero y un cero real admite cuota', () => {
    const sample = {
      ...gas,
      series: { ESP: { 2021: { TOTAL: 10, DZA: 0 }, 2024: { TOTAL: 20, DZA: 10, NOR: 10 } } },
    }
    const pair = supplierComparison(sample, { ...c, reporter: 'ESP', partner: 'DZA' })
    expect(pair.selected.difference).toBe(50)
    expect(pair.rows.find((r) => r.key === 'NOR')?.difference).toBeNull()
    expect(pair.rows.find((r) => r.key === 'NOR')?.a.status).toBe('Sin dato')
  })
})

describe('Arranque del Atlas', () => {
  it('las propuestas inmediatas son idénticas a una búsqueda vacía de cada edición', () => {
    for (const version of [manifest.revision, '3af5cc1b85d1', 'df88b09058db']) {
      const current: Manifest = JSON.parse(readFileSync(new URL(version + '/manifest.json', dir), 'utf8'))
      // There is no need to read or index entities to offer the first cases.
      const minimal = { ...data, manifest: current, byId: new Map() }
      expect(suggestions(minimal)).toEqual(search(buildIndex(minimal), ''))
      if (current.files.corridors) {
        expect(suggestions(minimal).map((entry) => entry.id)).toEqual([
          'gas',
          'power',
          'minerals',
          'it-case',
        ])
        const queries = buildIndex(minimal)
        if (current.files['ob-s-consumer-prices'])
          expect(search(queries, 'poder de compra')[0].id).toBe('buying-desk')
      }
    }
    expect(suggestions(data)).toEqual(search(index, ''))
  })
  it('mantiene identificables ambos territorios de San Martín en el atlas y en la búsqueda', () => {
    expect(search(index, 'Sint Maarten').find((e) => e.id === 'SXM')?.title).toBe(
      'San Martín (Países Bajos)',
    )
    expect(search(index, 'Saint Martin').find((e) => e.id === 'MAF')?.title).toBe('San Martín (Francia)')
  })
  it('el índice en segundo plano resuelve los mismos identificadores del catálogo verificado', () => {
    const text = (name: string) =>
      gunzipSync(readFileSync(new URL(manifest.revision + '/' + name + '.bin', dir))).toString()
    const worker = buildIndex(
      parseCatalogue(manifest, { catalogue: text('catalogue'), places: text('places') }),
    )
    expect(worker.length).toBe(index.length)
    for (const query of [
      'sines',
      'WRI1023227',
      'Almería',
      'Barcelona puerto',
      'Italia',
      'Cobre',
      'argelia españa',
      'Medgaz',
      'São Paulo',
      'Mazara',
      '\u65e5\u672c',
    ]) {
      expect(search(worker, query)).toEqual(search(index, query))
    }
  })
})

function checkGroups(items: Mark[], zoom: number, views: Bounds[]) {
  const control = new Supercluster<Mark>({ radius: 57, minPoints: 2, minZoom: zoom, maxZoom: zoom })
  control.load(
    items.map((properties) => ({
      type: 'Feature' as const,
      geometry: { coordinates: properties.coord, type: 'Point' as const },
      properties,
    })),
  )
  const fast = worldGroups(items, zoom)
  const members = (tree: FeatureIndex, area: Bounds) =>
    tree
      .getClusters(area, zoom)
      .map(({ geometry, properties }) => {
        const list =
          'cluster' in properties
            ? tree
                .getLeaves(properties.cluster_id, Infinity)
                .map((i) => i.properties.id)
                .sort()
            : [properties.id]
        return [
          list.join(','),
          geometry.coordinates.map((q) => q.toFixed(5)).join('/'),
          'cluster' in properties ? properties.point_count : 1,
        ].join(':')
      })
      .sort()
  for (const view of views) expect(members(fast, view)).toEqual(members(control, view))
}

describe('Agrupación de la vista mundial', () => {
  const globe: Bounds = [-180, -90, 180, 90]
  it('conserva los miembros y las posiciones del algoritmo de referencia al filtrar', () => {
    for (const level of [0, 1, 2, 3, 4]) {
      const group = [...data.ports, ...data.plants.filter((p) => p.mw >= level * 5)]
      const items = markersFor(data, group, false)
      checkGroups(items, level, [globe, [-12, 23, 55, 60], [123, -66, 206, 68], [-380, -82, -120, 82]])
    }
  }, 15000)
  it('reutiliza cada proyección solo dentro de su catálogo y mantiene aparte los símbolos de Sines', () => {
    const plant = data.plants[0]
    const port = data.ports[0]
    const clone = { ...plant, id: 'moved', coord: [-5, 37] as Coord }
    const other = { ...data, plants: [clone], assets: [clone] }
    const [regular, ordinary] = markersFor(data, [plant, port], false)
    expect(markersFor(data, [plant], false)[0]).toBe(regular)
    expect(markersFor(data, [port], false)[0]).toBe(ordinary)
    expect(markersFor(data, [plant], true)[0]).toMatchObject({ size: 8.1, id: plant.id })
    expect(regular.size).toBe(6.4)
    const [fresh] = markersFor(other, [clone], false)
    expect(fresh).toMatchObject({ coord: clone.coord, id: clone.id })
    expect(fresh.worldX).not.toEqual(regular.worldX)
    expect(markersFor(data, [plant], false)[0]).toBe(regular)
  })
  it('mantiene el orden, la selección territorial y los años desconocidos con límites de potencia', () => {
    for (const patch of [
      { layers: ['plant'], region: 'Europa' },
      { layers: ['gas_pipeline', 'plant', 'port'], territory: 'unknown' },
      { layers: ['shipping_route', 'port', 'oil_pipeline', 'plant'], area: [-11, 34, 10, 57] },
      { layers: ['plant', 'port'], fuels: [data.plants[0].fuel] },
      { layers: ['plant', 'port'], territory: 'USA' },
      { layers: ['port', 'plant'], area: [165, -70, 210, 88] },
      {},
    ] satisfies Partial<Filters>[]) {
      const root = { ...noFilters, ...patch, minimum: 0, maximum: 22500, dates: 'all' as const }
      const outside = selectAssets(data, root).results
      for (const [minimum, maximum] of [
        [0, 0],
        [12, 1200],
        [1000, 100],
        [85, 22500],
      ]) {
        const eligible = outside.filter((p) => p.kind !== 'plant' || (p.mw >= minimum && p.mw <= maximum))
        const missingYears = eligible.filter((p) => p.kind === 'plant' && p.year === null).length
        for (const dates of ['all', 'range', 'unknown'] as const) {
          const expected = eligible.filter(
            (p) =>
              p.kind !== 'plant' ||
              dates === 'all' ||
              (dates === 'unknown'
                ? p.year === null
                : p.year !== null && p.year >= 1980 && p.year <= 2000),
          )
          const actual = selectAssets(data, { ...root, minimum, maximum, dates, from: 1980, to: 2000 })
          expect(actual.missingYears).toEqual(missingYears)
          expect(actual.results.length).toBe(expected.length)
          expect(actual.results.every((a, i) => a === expected[i])).toBe(true)
        }
      }
    }
  })
  it('mantiene grupos con coordenadas repetidas, polos y cruce del antimeridiano', () => {
    const items: Mark[] = Array.from({ length: 930 }, (_, i) => ({
      id: String(i),
      label: 'Punto ' + i,
      shape: 'plant',
      coord: [(i % 2 === 0 ? -1 : 1) * (180 - (i % 10)), i % 3 === 0 ? 90 : i % 3 === 1 ? -90 : 0],
    }))
    for (const level of [0, 1, 4])
      checkGroups(items, level, [globe, [160, -50, 182, 50], [-220, -30, -173, 85], [160, -90, -170, 90]])
    // A subpixel sliver at the edge can fall between a projected position
    // and its stored integer coordinate. Keep the viewport itself fractional.
    const edge = [items[0], { ...items[1], coord: [7.23, -12.06] as [number, number] }]
    checkGroups(edge, 4, [
      [7.23, -15, 25, 30],
      [-20, -12.06, 25, 30],
      [-20, -15, 7.23, 30],
      [-20, -15, 25, -12.06],
    ])
    expect(() => worldGroups(items, 30)).toThrow('escala mundial')
  })
})
