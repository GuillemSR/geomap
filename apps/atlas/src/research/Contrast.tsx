import { jumpPoint, observationFor } from '../corridors/launch'
import { pointLabels } from '../corridors/config'
import { useState, useMemo } from 'react'
import { ArrowUpRight, Copy, Download, ScanSearch, ChevronRight, Check } from 'lucide-react'
import { compare, modal, useAtlas } from '../lib/store'
import { useTable } from '../lib/data'
import { countryName, normalize, number } from '../lib/model'
import type { GasData } from '../lib/model'
import { percent, volume, isMonthlyReporter } from '../lib/monthly'
import type { MonthlyGas } from '../lib/monthly'
import { Loading } from '../ui/common'
import { csv, asFile } from '../lib/exports'
import {
  gasPair,
  reconcile,
  reconcileSet,
  differenceLabel,
  contrastNote,
  contrastSentence,
  contrastRows,
} from './observations'
import type { Contrast, Pair } from './observations'
import './contrast.css'

export function CopyText({ value, label = 'Copiar cita' }: { value: string; label?: string }) {
  const [copied, result] = useState<{ value: string; state: 'ok' | 'manual' }>()
  const current = copied?.value === value ? copied.state : undefined
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      result({ value, state: 'ok' })
    } catch {
      result({ value, state: 'manual' })
    }
  }
  return (
    <span className="cite-copy">
      <button type="button" onClick={copy} className="cite-btn" title={label}>
        {current === 'ok' ? <Check /> : <Copy />}
        <span aria-live="polite">{current === 'ok' ? 'Copiado' : label}</span>
      </button>
      {current === 'manual' && (
        <textarea
          aria-label="Texto para copiar"
          onFocus={(e) => e.target.select()}
          readOnly
          rows={3}
          value={value}
        />
      )}
    </span>
  )
}
function useSeries(ask: boolean) {
  const m = useAtlas((s) => s.data.manifest)
  const a = useTable<GasData>(m, 'gas', ask)
  const b = useTable<MonthlyGas>(m, 'monthly', ask)
  return {
    a: a.data,
    m: b.data,
    error: a.error || b.error,
    retry: () => {
      a.retry()
      b.retry()
    },
  }
}
function open(v: Pair, monthly: boolean) {
  if (!isMonthlyReporter(v.reporter)) return
  modal(null)
  compare({
    topic: monthly ? 'monthly' : 'gas',
    partner: v.partner,
    reporter: v.reporter,
    gasYear: v.year,
    gasMetric: 'ratio',
    external: false,
    monthlyPartner: v.partner,
    monthlyReporter: v.reporter,
    monthlyYear: v.year,
    monthlyPeriod: 0,
    monthlyMeasure: 'all',
    showNetwork: false,
    camera: null,
  })
  document.querySelector('.comparison-body')?.scrollTo(0, 0)
}
export function BasisStrip() {
  const c = useAtlas((s) => s.scene.comparison)
  const available = useAtlas((s) => !!s.data.manifest.files.monthly)
  const v = gasPair(c)
  const corridors = useAtlas((s) => !!s.data.manifest.files.corridors)
  const point =
    corridors &&
    v.year >= 2021 &&
    (c.topic !== 'monthly' || c.monthlyMeasure !== 'lng') &&
    observationFor(v.reporter, v.partner)
  const scope = available && isMonthlyReporter(v.reporter) && v.year >= 2019 && v.year <= 2024
  const { a, m, error, retry } = useSeries(scope)
  if (!scope) return null
  if (error)
    return (
      <div className="basis-strip">
        No ha sido posible comprobar las dos series.{' '}
        <button className="text-button" onClick={retry}>
          Reintentar contraste
        </button>
      </div>
    )
  const row = a && m && reconcile(a, m, v)
  if (!row)
    return (
      <div className="basis-strip" role="status">
        Comprobando las bases de Eurostat…
      </div>
    )
  const single = c.topic === 'monthly' && !!c.monthlyPeriod
  const different = c.topic === 'monthly' && c.monthlyMeasure !== 'all'
  const external = c.topic === 'gas' && v.reporter === 'EU27' && c.external
  const label = external
    ? 'El dato anual excluye compras internas. La serie mensual las incluye.'
    : single
      ? 'Un solo mes no se compara con el total anual.'
      : different
        ? 'La comparación anual requiere gas total, incluido el GNL.'
        : null
  return (
    <section
      className={'basis-strip' + (row.review && !label ? ' review' : '')}
      aria-label="Contraste de Eurostat"
    >
      {label ? (
        <>
          <span className="basis-summary">{label}</span>
          <button className="text-button" onClick={() => open(v, true)}>
            Ver bases completas <ArrowUpRight />
          </button>
        </>
      ) : (
        <>
          <div className="basis-stat">
            <span>Gas total · anual</span>
            <strong>{percent(row.a)}</strong>
          </div>
          <div className="basis-stat">
            <span>
              {row.total.coverage}/12 meses{row.total.provisional ? ' · prov.' : ''}
            </span>
            <strong>{percent(row.m)}</strong>
          </div>
          <div className="basis-stat delta" role="status">
            <span>Mensual − anual</span>
            <strong>{differenceLabel(row.delta)}</strong>
          </div>
          <span className="basis-summary">
            {row.review
              ? 'Verifica el socio declarado. El último expedidor puede diferir del origen.'
              : row.delta == null
                ? 'Se requieren doce meses del socio y del declarante.'
                : 'Dos registros de Eurostat en volumen. Pueden diferir por atribución y revisiones.'}
          </span>
        </>
      )}
      <button type="button" onClick={() => modal('series')} className="cite-btn">
        <ScanSearch />
        Contrastar series
      </button>
      {point && (
        <button
          type="button"
          className="cite-btn"
          title="Contrastar la estadística comercial con un punto de la red"
          onClick={() => jumpPoint(point, v.year, c.topic === 'monthly' ? c.monthlyPeriod : 0)}
        >
          {pointLabels[point]}
          <ArrowUpRight />
        </button>
      )}
    </section>
  )
}

function Details({ v }: { v: Contrast }) {
  const { countries, manifest } = useAtlas((s) => s.data)
  const name = (k: string) => countryName(countries, k)
  const line = (label: string, val: number | null, base: number | null, rate: number | null) => (
    <div className="diag-fraction">
      <span>{label}</span>
      <strong>{percent(rate)}</strong>
      <i>
        <b style={{ width: (rate ?? 0) + '%' }} />
      </i>
      <small>
        {volume(val)} / {volume(base)} mill. m³
      </small>
    </div>
  )
  return (
    <article className="diag-detail">
      <span className="diag-kicker">Eurostat · {v.year} · origen declarado</span>
      <h3>
        {name(v.partner)} → {name(v.reporter)}
      </h3>
      {line('Anual · gas total', v.annual, v.annualBase, v.a)}
      {line('12 meses · gas total', v.total.value, v.total.total, v.m)}
      <p className={v.review ? 'diag-issue' : 'diag-note'}>
        <b>{differenceLabel(v.delta)}</b> {contrastNote(v)}
      </p>
      {line('Dentro del total · GNL', v.lng.value, v.lng.total, v.lng.quota)}
      <p className="diag-source">
        G3000 incluye G3200. Cada cuota usa su propia base.{' '}
        {v.total.provisional ? 'Hay datos mensuales provisionales. ' : ''}
        {v.conflict ? 'El GNL supera al total en algún mes. ' : ''}
        {v.reporter === 'EU27' ? 'Se incluyen las compras internas. ' : ''}Series nrg_ti_gas y nrg_ti_gasm
        · CC BY 4.0 · {manifest.revision}.
      </p>
      <div className="diag-go">
        <button className="cite-btn" onClick={() => open(v, false)}>
          Abrir anual
        </button>
        <button className="cite-btn" onClick={() => open(v, true)}>
          Abrir mensual
        </button>
      </div>
      <CopyText
        value={contrastSentence(v, countries) + ' CC BY 4.0 · GeoMap ' + manifest.revision + '.'}
      />
    </article>
  )
}
export function ContrastBrowser() {
  const { countries, manifest } = useAtlas((s) => s.data)
  const c = useAtlas((s) => s.scene.comparison)
  const { a, m, error, retry } = useSeries(true)
  const [filter, search] = useState('')
  const [limit, threshold] = useState(0)
  const [year, period] = useState(0)
  const [choice, select] = useState<Contrast>()
  const rows = useMemo(() => (a && m ? reconcileSet(a, m, countries) : []), [a, m, countries])
  if (error)
    return (
      <button className="text-button" onClick={retry}>
        Reintentar la consulta
      </button>
    )
  if (!a || !m) return <Loading />
  const named = (row: Contrast) =>
    countryName(countries, row.partner) + ' → ' + countryName(countries, row.reporter)
  const terms = normalize(filter).match(/[\p{L}\p{N}]+/gu) ?? []
  const subset = rows.filter((v) => {
    if ((year && year !== v.year) || Math.abs(v.delta!) < limit) return false
    if (!terms.length) return true
    const haystack = normalize([named(v), v.partner, v.reporter, v.year].join(' '))
    return terms.every((t) => haystack.includes(t))
  })
  const active =
    choice ?? (terms.length || year || limit ? subset[0] : (reconcile(a, m, gasPair(c)) ?? subset[0]))
  return (
    <div className="diag-layout">
      <div className="diag-set">
        <div className="diag-query">
          <input
            type="search"
            aria-label="Filtrar por país o socio"
            placeholder="Filtrar por país o socio"
            value={filter}
            onChange={(e) => {
              search(e.target.value)
              select(undefined)
            }}
          />
          <select
            aria-label="Año del contraste"
            value={year}
            onChange={(e) => {
              period(Number(e.target.value))
              select(undefined)
            }}
          >
            <option value="0">Todos los años</option>
            {[2024, 2023, 2022, 2021, 2020, 2019].map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
          <select
            aria-label="Diferencia absoluta mínima"
            value={limit}
            onChange={(e) => {
              threshold(Number(e.target.value))
              select(undefined)
            }}
          >
            {[0, 2, 5, 10, 20].map((t) => (
              <option key={t} value={t}>
                {t ? '≥ ' + t + ' pp' : 'Toda diferencia'}
              </option>
            ))}
          </select>
        </div>
        <div className="diag-sub">
          <b role="status">
            {number(subset.length)} de {number(rows.length)} cruces
          </b>
          <button
            className="text-button"
            disabled={!subset.length}
            onClick={() =>
              asFile(
                new Blob([csv(contrastRows(subset, manifest.revision))], {
                  type: 'text/csv;charset=utf-8',
                }),
                'geomap-contraste.csv',
              )
            }
          >
            <Download />
            Descargar CSV
          </button>
        </div>
        <div className="diag-row diag-head">
          <span>Socio → declarante</span>
          <span>Año</span>
          <span>Anual</span>
          <span>Meses</span>
          <span>Δ en pp</span>
        </div>
        <div className="diag-list" aria-label="Cruces por diferencia absoluta" role="group">
          {subset.map((row) => (
            <button
              key={row.reporter + row.partner + row.year}
              className="diag-row"
              onClick={() => select(row)}
              aria-pressed={
                active?.year === row.year &&
                active.reporter === row.reporter &&
                active.partner === row.partner
              }
            >
              <span>{named(row)}</span>
              <span>{row.year}</span>
              <span>{percent(row.a)}</span>
              <span>{percent(row.m)}</span>
              <b>{number(row.delta!, 2)}</b>
              <ChevronRight />
            </button>
          ))}
          {!subset.length && <p>No hay cruces con estos filtros.</p>}
        </div>
        <p className="diag-source">
          Cinco declarantes nacionales, 2019–2024. Misma pareja y año, con doce meses válidos, registro
          anual y algún volumen positivo. Cinco puntos es un umbral de revisión. Una diferencia no
          demuestra un error.
        </p>
      </div>
      {active && <Details v={active} />}
    </div>
  )
}
