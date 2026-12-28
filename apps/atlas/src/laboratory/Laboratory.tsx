import { lazy, Suspense, useState, useRef, useEffect, useMemo } from 'react'
import {
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  Download,
  FlaskConical,
  Globe2,
  Plus,
  Quote,
  RefreshCw,
  X,
} from 'lucide-react'
import { Boxes } from 'lucide-react'
import { startGoods } from '../goods/config'
import type { Manifest } from '../lib/model'
import { AreaPicker, Field, Layer, Choices } from '../observatory/Picker'
import { downloadNote, exportCsv } from '../observatory/download'
import { Power } from './Power'
import { Matrix } from './Table'
import { WhatIf } from './Experiment'
import type { WriteLab, LabQuery } from './config'
import { openStudy, startLab } from './config'
import { studies, powerStudy } from './studies'
import { experiments } from './simulation'
import { studyTables, canShowPower } from './reader'
import { analyze } from './analysis'
import { labEvidence, labRows } from './evidence'
import type { Dossier } from './analysis'
import '../observatory/observatory.css'
import './laboratory.css'

type Props = {
  manifest: Manifest
  query: LabQuery
  write: WriteLab
  openAtlas: (area: string) => void
  openObservatory: (area: string, id: string, period: string, peer?: string) => void
  openRelations: (area: string, peer: string, period: string) => void
}
type HeaderProps = Props & { file: Dossier }
type Tables = Awaited<ReturnType<typeof studyTables>>
type State = { manifest: Manifest; id: string; data?: Tables; error?: string }
const sections = Array.from(new Set(studies.map((s) => s.section)))
const Goods = lazy(() => import('../goods/Goods').then((m) => ({ default: m.Goods })))
function Menu({ manifest, query, write }: Props) {
  return (
    <aside className="lab-menu">
      <div>
        <FlaskConical size={18} />
        <span>Laboratorio</span>
      </div>
      {manifest.files['ob-hs22'] && (
        <button
          className="lab-goods"
          type="button"
          aria-current={query.panel === 'goods' ? 'page' : undefined}
          onClick={() => {
            if (query.panel === 'goods') {
              document.querySelector('.gd-content')?.scrollTo(0, 0)
              return
            }
            const market = query.area
            write({
              panel: 'goods',
              goods: market === query.goods.market ? query.goods : { ...startGoods, market },
            })
          }}
        >
          <Boxes size={16} /> <span>Catálogo HS22</span>
          <small>5.606</small>
        </button>
      )}
      <nav aria-label="Estudios del Laboratorio">
        {sections.map((section) => (
          <div key={section}>
            <h2>{section}</h2>
            {studies
              .filter((s) => s.section === section)
              .map((s) => (
                <button
                  type="button"
                  key={s.id}
                  aria-current={query.panel !== 'goods' && s.id === query.study ? 'page' : undefined}
                  onClick={() => write(openStudy(s.id))}
                >
                  <span>{s.title}</span>
                  {s.shock && <FlaskConical aria-label="Incluye simulación" size={13} />}
                </button>
              ))}
          </div>
        ))}
      </nav>
    </aside>
  )
}
function Header({ file, manifest, write, openAtlas, openRelations }: HeaderProps) {
  const { q, study, d, years, period, comparisons } = file
  const [dialog, open] = useState<'area' | 'peer' | 'method' | 'cite'>()
  const close = () => open(undefined)
  const names = d.catalog.areas
  const annual = years.map((row) => ({
    id: row.period,
    label: row.period + ' · ' + (q.peer ? row.pairs : row.own) + '/' + comparisons.length,
  }))
  if (q.period !== 'best' && q.period !== 'last' && !annual.some((y) => y.id === q.period))
    annual.unshift({ id: q.period, label: q.period + ' · sin dato' })
  const options = [
    { id: 'best', label: 'Mejor cobertura' },
    { id: 'last', label: 'Último año' },
    ...annual,
  ]
  const evidence = dialog === 'cite' ? labEvidence(file) : undefined
  const note = evidence
    ? [
        evidence.title,
        evidence.subtitle,
        'GeoMap 6.0 · edición ' + manifest.revision,
        '',
        ...evidence.facts,
        '',
        ...evidence.caveats,
        '',
        ...evidence.references,
      ].join('\n')
    : ''
  const host = studies.find((s) => s.id === q.study) ?? studies[0]
  const sim = host.shock ? experiments[host.shock] : null
  const items: Array<{ id: LabQuery['panel']; label: string }> = [
    { id: 'research', label: 'Comparativa' },
  ]
  if (sim) items.push({ id: 'test', label: 'Simular' })
  if (host.section === 'Energía' && canShowPower(manifest))
    items.push({ id: 'power', label: 'Balance eléctrico' })
  const count = years.find((y) => y.period === period)
  return (
    <>
      <header className="lab-top">
        <div>
          <p className="ob-cap">
            {study.section} · Estudio {String(studies.indexOf(host) + 1).padStart(2, '0')} de{' '}
            {studies.length}
          </p>
          <div className="lab-title">
            <h1>{study.title}</h1>
            <div className="ob-actions">
              <button type="button" className="ob-action" onClick={() => open('method')}>
                <BookOpen size={14} />
                Método
              </button>
              <button type="button" className="ob-action" onClick={() => open('cite')}>
                <Quote size={14} />
                Citar
              </button>
              <button
                type="button"
                className="ob-action"
                onClick={() =>
                  exportCsv(
                    'laboratorio-' + q.area + '-' + study.id + '-' + manifest.revision,
                    labRows(file, manifest.revision),
                  )
                }
              >
                <Download size={14} />
                CSV
              </button>
            </div>
          </div>
          <p className="lab-question">{study.question}</p>
        </div>
        <div className="lab-filters">
          <div className="lab-places">
            <button
              type="button"
              onClick={() => open('area')}
              aria-label={'País de estudio · ' + names[q.area]}
            >
              <i className="lab-a" />
              <span>{names[q.area]}</span>
              <ChevronDown size={15} />
            </button>
            {q.peer && (
              <button
                type="button"
                className="ob-icon"
                aria-label="Intercambiar países"
                onClick={() => write({ area: q.peer, peer: q.area })}
              >
                <ArrowLeftRight size={14} />
              </button>
            )}
            <button
              type="button"
              aria-label={'País de referencia' + (q.peer ? ' · ' + names[q.peer] : '')}
              onClick={() => open('peer')}
            >
              {q.peer ? <i className="lab-b" /> : <Plus size={14} />}
              <span>{q.peer ? names[q.peer] : 'Comparar'}</span>
              <ChevronDown size={15} />
            </button>
            {q.peer && (
              <button
                type="button"
                className="ob-icon"
                onClick={() => write({ peer: '' })}
                aria-label="Quitar país de referencia"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="lab-dates">
            <Field
              label="Año del estudio"
              value={q.period}
              options={options}
              onChange={(p) => write({ period: p })}
            />
            <b>{period || '—'}</b>
            {q.panel !== 'test' && (
              <Field
                label="Grupo de referencia"
                value={q.group}
                options={[
                  { id: 'world', label: 'Mundo' },
                  { id: 'eu', label: 'UE-27' },
                ]}
                onChange={(group) => write({ group })}
              />
            )}
          </div>
        </div>
        <div className="lab-tabbar">
          {items.length > 1 && (
            <Choices
              label="Análisis"
              items={items}
              value={q.panel}
              action={(panel) => write({ panel, focus: '' })}
            />
          )}
          <div className="lab-coverage" role="status">
            {q.panel !== 'test'
              ? ((q.peer ? count?.pairs : count?.own) ?? 0) +
                ' de ' +
                comparisons.length +
                (q.peer ? ' series en común' : ' series con dato')
              : sim?.title}
          </div>
          <div className="lab-links">
            <button type="button" className="ob-link" onClick={() => openAtlas(q.area)}>
              <Globe2 size={14} />
              Atlas de {names[q.area]}
            </button>
            <button
              type="button"
              className="ob-link"
              onClick={() => openRelations(q.area, q.peer, period)}
            >
              Flujos y relaciones
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </header>
      {(dialog === 'area' || dialog === 'peer') && (
        <AreaPicker
          d={d}
          area={dialog === 'area' ? q.area : q.peer || q.area}
          worldOnly
          omit={dialog === 'peer' ? [q.area] : []}
          close={close}
          select={(id) => {
            write(dialog === 'area' ? { area: id, peer: id === q.peer ? q.area : q.peer } : { peer: id })
            close()
          }}
        />
      )}
      {dialog === 'method' && (
        <Layer title="Cómo leer el estudio" subtitle={study.title} close={close}>
          <article className="lab-manual">
            <p>{study.guide}</p>
            <h3>Año común</h3>
            <p>
              «Mejor cobertura» elige el año con más indicadores disponibles a la vez en los dos países.
              En caso de empate, prioriza más datos del país principal y después el año más reciente. Al
              simular, favorece años con el dato de partida.
            </p>
            <p>
              «Último año» selecciona el último con algún dato del país estudiado. Al fijar una fecha las
              dos columnas conservan ese año, incluidos los huecos. Las fracciones indican cuántas series
              están disponibles.
            </p>
            <h3>Posición y distribución</h3>
            <p>
              El grupo determina la distribución y la clasificación. Incluye a los países elegidos si
              pertenecen al grupo y tienen dato. Cada territorio pesa lo mismo y se excluyen los
              agregados. La mediana y los cuartiles exigen al menos cinco valores.
            </p>
            <p>
              El intervalo central va del percentil 25 al 75 por interpolación lineal. La posición más
              alta corresponde al mayor valor de esa serie. Su interpretación depende de la pregunta.
            </p>
            <h3>Comprobación</h3>
            <p>
              En la comparativa, selecciona un indicador para consultar la evolución y su fuente. El CSV
              conserva los valores publicados, sus marcas y las columnas de cada hipótesis activa.
            </p>
            {sim && q.panel !== 'power' && (
              <>
                <h3>{sim.title}</h3>
                <p>
                  {sim.formula} {sim.limit}
                </p>
              </>
            )}
          </article>
        </Layer>
      )}
      {dialog === 'cite' && (
        <Layer title="Citar el estudio" close={close}>
          <div className="lab-cite">
            <pre>{note}</pre>
            <button
              type="button"
              className="ob-action emph"
              onClick={() => downloadNote(note, q.area, manifest.revision)}
            >
              <Download size={15} />
              Descargar cita
            </button>
          </div>
        </Layer>
      )}
    </>
  )
}
function Body({ file, ...props }: HeaderProps) {
  const { study, q, warnings } = file
  const { write, manifest, openObservatory } = props
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    body.current?.scrollTo(0, 0)
  }, [study.id, q.panel])
  return (
    <div ref={body} className="ob-content">
      <div className="ob-container lab-main">
        <Header file={file} {...props} />
        {warnings.map((text) => (
          <div key={text} className="ob-warning" role="status">
            {text}
          </div>
        ))}
        {q.panel === 'power' && <Power file={file} write={write} />}
        {q.panel === 'test' ? (
          <WhatIf file={file} write={write} />
        ) : (
          <Matrix file={file} write={write} observe={openObservatory} revision={manifest.revision} />
        )}
        <aside className="lab-note">
          <ChartNoAxesCombined size={19} />
          <p>{study.guide}</p>
        </aside>
        <footer className="ob-footer">
          <span>GeoMap 6.0 · {manifest.revision}</span>
          <span>Fuentes por indicador · {file.d.catalog.vintage}</span>
        </footer>
      </div>
    </div>
  )
}

function StudyBody(props: Props) {
  const { manifest, query, write } = props
  const [state, setState] = useState<State>()
  const [retry, again] = useState(0)
  const study = query.panel === 'power' ? powerStudy.id : query.study
  useEffect(() => {
    let current = true
    const base = { manifest, id: study }
    studyTables(manifest, study)
      .then((data) => {
        if (current) setState({ ...base, data })
      })
      .catch((e: unknown) => {
        if (current)
          setState({
            ...base,
            error: e instanceof Error ? e.message : 'No se han podido leer los datos del estudio.',
          })
      })
    return () => {
      current = false
    }
  }, [manifest, study, retry])
  const result = useMemo(() => {
    if (!state || state.id !== study || state.manifest !== manifest) return {}
    if (!state.data) return { error: state.error }
    const { d, study: s, entries } = state.data
    try {
      return { file: analyze(d, s, query, entries) }
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : 'Esta consulta no está disponible.',
      }
    }
  }, [state, manifest, query, study])
  return (
    <>
      {result.file ? (
        <Body file={result.file} {...props} />
      ) : result.error ? (
        <div className="ob-empty" role="alert">
          <p>{result.error}</p>
          <button
            type="button"
            className="ob-action"
            onClick={() => {
              setState(undefined)
              again((n) => n + 1)
            }}
          >
            <RefreshCw size={14} />
            Reintentar
          </button>
          <button type="button" className="ob-action" onClick={() => write(startLab)}>
            <Check size={14} />
            Volver al inicio
          </button>
        </div>
      ) : (
        <div className="ob-empty" role="status">
          Abriendo el estudio…
        </div>
      )}
    </>
  )
}
export function Laboratory(props: Props) {
  const { manifest, query, write } = props
  return (
    <main className="ob-theme ob-layout lab-layout" aria-label="Laboratorio de investigación">
      <Menu {...props} />
      {query.panel === 'goods' ? (
        <Suspense
          fallback={
            <div className="ob-empty" role="status">
              Abriendo el catálogo…
            </div>
          }
        >
          <Goods
            manifest={manifest}
            q={query.goods}
            update={(patch) => write({ goods: { ...query.goods, ...patch } })}
          />
        </Suspense>
      ) : (
        <StudyBody {...props} />
      )}
    </main>
  )
}
