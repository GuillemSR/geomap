import { useMemo, useState } from 'react'
import { ArrowUpRight, BookOpen, Download, NotebookPen } from 'lucide-react'
import { caseTitle, italianCase } from './case'
import { spanishCase, spanishTitle } from './spanishCase'
import { batteryCase, batteryTitle } from './batteries'
import type { CaseKey } from '../lib/guides'
import { Reader } from './Reader'
import { guideChoice } from './guidedCases'
import { openView, openWorkspace, saveEntries, useAtlas } from '../lib/store'
import { exportViews } from '../lib/exports'
import { kindOf } from './workspace'

const choices = {
  'it-case': {
    label: 'Italia · gas',
    size: 8,
    title: caseTitle,
    build: italianCase,
    description:
      'Contrasta las importaciones italianas de gas de Argelia con el flujo medido en Sicilia en 2023. Compara dos respuestas a un corte de 90 días.',
  },
  'es-case': {
    label: 'España · gas',
    size: 9,
    title: spanishTitle,
    build: spanishCase,
    description:
      'Sigue la entrada de Almería y las participaciones de Medgaz. Compara dos límites de regasificación y distingue los días con caudal cero de los días sin medición.',
  },
  'li-case': {
    label: 'Litio y baterías',
    size: 10,
    title: batteryTitle,
    build: batteryCase,
    description:
      'Explora la producción minera, las ventas de Chile a China y la compra de baterías en España. Compara la cuota directa de China y su peso en la red de proveedores entre 2023 y 2024.',
  },
  'households-case': guideChoice('households-case'),
  'income-case': guideChoice('income-case'),
  'fiscal-case': guideChoice('fiscal-case'),
  'population-case': guideChoice('population-case'),
  'electric-case': guideChoice('electric-case'),
  'water-case': guideChoice('water-case'),
  'olive-case': guideChoice('olive-case'),
} as const
const keys = Object.keys(choices) as CaseKey[]

export function CaseBook() {
  const { revision, files } = useAtlas((s) => s.data.manifest)
  const available = keys.filter((k) => {
    const item = choices[k]
    return !('requires' in item) || files[item.requires]
  })
  const blocked = useAtlas((s) => s.blocked)
  const entries = useAtlas((s) => s.entries)
  const first = useAtlas((s) => s.caseKey)
  const [key, choose] = useState<CaseKey>(first && available.includes(first) ? first : 'it-case')
  const active = choices[key]
  const views = useMemo(() => active.build(revision), [active, revision])
  const [preview, read] = useState<string>()
  const [issue, fail] = useState('')
  const [busy, working] = useState(false)
  const find = (id: string) => entries.some((e) => e.id === id)
  const missing = views.filter((v) => !find(v.id))
  async function save() {
    if (busy) return
    if (missing.length) {
      working(true)
      const error = await saveEntries((all) => {
        const fresh = views.filter((v) => !all.some((e) => e.id === v.id))
        return [...fresh, ...all]
      })
      working(false)
      if (error) {
        fail(error)
        return
      }
    }
    openWorkspace(views[0].id)
  }
  if (preview)
    return (
      <Reader
        guide={{
          entries: views,
          id: preview,
          name: key,
          title: active.title,
          introduction: active.description,
          back: () => read(undefined),
        }}
      />
    )
  return (
    <div className={'case-book' + (available.length > 3 ? ' expanded' : '')}>
      <div className="case-picker" role="radiogroup" aria-label="Elegir investigación">
        {available.map((k) => (
          <label key={k}>
            <input
              type="radio"
              name="research-case"
              checked={key === k}
              disabled={busy}
              onChange={() => {
                fail('')
                choose(k)
              }}
            />
            <span>{choices[k].label}</span>
            <small>{choices[k].size} vistas</small>
          </label>
        ))}
      </div>
      <div className="case-lead" aria-live="polite">
        {available.length > 3 && (
          <span>
            Investigación {String(available.indexOf(key) + 1).padStart(2, '0')} de {available.length} ·{' '}
            {active.size} vistas
          </span>
        )}
        <h3 id="case-title">{active.title}</h3>
        <p>{active.description}</p>
      </div>
      <ol key={key} aria-labelledby="case-title">
        {views.map((item, i) => (
          <li key={item.id}>
            <button onClick={() => (item.pair && !find(item.id) ? read(item.id) : openView(item))}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <strong>{item.title}</strong>
              <small>{item.pair && !find(item.id) ? 'Comparación' : kindOf(item)}</small>
              {item.pair && !find(item.id) ? <BookOpen /> : <ArrowUpRight />}
            </button>
          </li>
        ))}
      </ol>
      <footer>
        <p>
          Puedes leer los resultados antes de guardarlos. Añadir el caso conserva tus notas y tus cambios
          en este navegador.
        </p>
        <div className="dialog-actions">
          <button className="text-button" onClick={() => read(views[0].id)}>
            <BookOpen />
            Leer caso
          </button>
          <button className="text-button" onClick={() => exportViews(views, true)}>
            <Download />
            Descargar caso · JSON
          </button>
          <button className="primary" disabled={busy || blocked} onClick={() => void save()}>
            <NotebookPen />
            {busy
              ? 'Guardando…'
              : missing.length
                ? 'Añadir caso al cuaderno'
                : 'Abrir caso en el cuaderno'}
          </button>
        </div>
        {(issue || blocked) && (
          <p role="alert">
            {issue || 'No se puede guardar en este navegador. La descarga sigue disponible.'}
          </p>
        )}
      </footer>
    </div>
  )
}
