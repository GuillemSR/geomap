import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, BookMarked, Printer, Download } from 'lucide-react'
import { modal, openView, useAtlas } from '../lib/store'
import { reportPages, printReport } from '../lib/report'
import type { PageContent } from '../lib/report'
import { noteKinds, stages } from '../lib/scene'
import type { SavedView } from '../lib/scene'
import { Loading } from '../ui/common'
import { exampleNotebook } from './examples'
import { asFile, exportViews } from '../lib/exports'
import { sides } from './difference'
import './reader.css'

const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' })
const folio = (n: number) => String(n + 1).padStart(2, '0')

type PageProps = { item: SavedView; read: ReturnType<typeof reportPages>; notes: boolean; index: number }
function ReadingPage({ item, read, notes, index }: PageProps) {
  const [content, update] = useState<PageContent | 'error'>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    read(item)
      .then((page) => {
        if (active) update(page)
      })
      .catch(() => {
        if (active) update('error')
      })
    return () => {
      active = false
    }
  }, [item, read, attempt])
  return (
    <article className="reading-page" aria-label="Página del cuaderno" tabIndex={0}>
      <div className="reader-meta">
        Folio {folio(index)} <span aria-hidden>·</span> {date.format(new Date(item.date))}
      </div>
      <h3 aria-live="polite">{item.title}</h3>
      {notes && item.note && (
        <section className="reader-annotation">
          <h4>Nota privada</h4>
          <p>{item.note}</p>
        </section>
      )}
      {notes && item.study && (
        <section className="reader-annotation">
          <h4>
            {[item.study.project, stages[item.study.stage], ...item.study.tags]
              .filter(Boolean)
              .join(' · ')}
          </h4>
          {item.study.comments.map((v) => (
            <div key={v.id}>
              <h4>{noteKinds[v.kind]}</h4>
              {v.quote && <blockquote>{v.quote}</blockquote>}
              <p>{v.text}</p>
              {v.url && (
                <a href={v.url} rel="noreferrer" target="_blank">
                  {v.url}
                </a>
              )}
            </div>
          ))}
        </section>
      )}
      {!content ? (
        <Loading>Consultando la edición guardada…</Loading>
      ) : content === 'error' ? (
        <p role="status">
          No se han podido verificar los datos de esta edición.{' '}
          <button
            className="link-btn"
            onClick={() => {
              update(undefined)
              retry(attempt + 1)
            }}
          >
            Reintentar
          </button>
        </p>
      ) : (
        <>
          {content.heading !== item.title && <p className="reader-heading">{content.heading}</p>}
          <ol className="reader-facts">
            {content.findings.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
          <p className="reader-limit">{content.limit}</p>
        </>
      )}
      {notes && item.caveat && (
        <section className="reader-annotation">
          <h4>Salvedad</h4>
          <p>{item.caveat}</p>
        </section>
      )}
      <section className="reader-sources">
        <h4>
          Fuentes de la vista <span>·</span> Edición <code>{item.revision}</code>
        </h4>
        {content && content !== 'error' && content.sources.map((source) => <p key={source}>{source}</p>)}
      </section>
    </article>
  )
}

type Preview = {
  entries: SavedView[]
  id: string
  name: string
  title: string
  introduction: string
  back: () => void
}
export function Reader({ examples = false, guide }: { examples?: boolean; guide?: Preview }) {
  const data = useAtlas((s) => s.data)
  const local = useAtlas((s) => s.entries)
  const entries = useMemo(
    () => guide?.entries ?? (examples ? exampleNotebook(data.manifest) : local),
    [guide?.entries, examples, data, local],
  )
  const [selected, select] = useState(guide?.id ?? entries[0]?.id)
  const [notes, reveal] = useState(false)
  const [producing, build] = useState(false)
  const [printing, prepare] = useState(false)
  const [error, warn] = useState('')
  const active = useRef<HTMLButtonElement>(null)
  const index = Math.max(
    0,
    entries.findIndex((entry) => entry.id === selected),
  )
  const item = entries[index]
  const read = useMemo(() => reportPages(data), [data])
  const visit = (i: number) => {
    if (entries[i]) {
      select(entries[i].id)
      warn('')
    }
  }
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [item])
  async function download() {
    if (!guide || producing) return
    build(true)
    warn('')
    try {
      const { dossier } = await import('./dossier')
      // The guide is always built from its original steps. Personal edits belong to the notebook.
      const content = await dossier(data, guide.entries, true, {
        guided: true,
        title: guide.title,
        introduction: guide.introduction,
      })
      asFile(content, 'geomap-' + guide.name + '.html')
    } catch (e) {
      warn(e instanceof Error ? e.message : 'No se pudo preparar el archivo.')
    } finally {
      build(false)
    }
  }
  async function print() {
    prepare(true)
    warn('')
    try {
      await printReport(
        data,
        examples || guide ? entries : [item],
        !!guide || notes,
        false,
        guide ? { title: guide.title, introduction: guide.introduction } : undefined,
      )
    } catch {
      warn('No se pudo preparar la impresión.')
    } finally {
      prepare(false)
    }
  }
  if (!item)
    return (
      <div className="empty-library">
        No quedan vistas en este navegador.{' '}
        <button className="link-btn" onClick={() => modal('library')}>
          Volver a mis vistas
        </button>
      </div>
    )
  return (
    <div className="reader">
      <aside className="reader-index">
        <h3>Índice</h3>
        <nav aria-label="Páginas del cuaderno">
          {entries.map((entry, i) => (
            <button
              key={entry.id}
              onClick={() => visit(i)}
              ref={i === index ? active : null}
              aria-current={i === index ? 'page' : undefined}
            >
              <span>{folio(i)}</span>
              {entry.title}
            </button>
          ))}
        </nav>
        <button
          autoFocus={!!guide}
          className="text-button"
          onClick={() => (guide ? guide.back() : modal('library'))}
        >
          <BookMarked />
          {guide ? 'Volver a los casos' : examples ? 'Mis vistas' : 'Organizar vistas'}
        </button>
      </aside>
      <div
        className="reader-body"
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            visit(index + (e.key === 'ArrowLeft' ? -1 : 1))
          }
        }}
      >
        <div className="reader-toolbar">
          {guide ? (
            <button
              className="text-button"
              disabled={producing || printing}
              onClick={() => void download()}
            >
              <Download />
              {producing ? 'Preparando informe…' : 'Descargar informe · HTML'}
            </button>
          ) : examples ? (
            <button className="text-button" onClick={() => exportViews(entries, false)}>
              <Download /> Descargar ejemplo · JSON
            </button>
          ) : (
            <label className="check">
              <input type="checkbox" checked={notes} onChange={(e) => reveal(e.target.checked)} />
              Mostrar e imprimir notas privadas
            </label>
          )}
          <button className="text-button" disabled={printing || producing} onClick={() => void print()}>
            <Printer />
            {guide ? 'Imprimir caso' : examples ? 'Imprimir ejemplo' : 'Imprimir página'}
          </button>
        </div>
        {error && <p role="status">{error}</p>}
        <ReadingPage index={index} key={item.id} item={item} read={read} notes={!!guide || notes} />
        <footer>
          <button
            className="icon-btn"
            aria-label="Página anterior"
            title="Página anterior"
            disabled={!index}
            onClick={() => visit(index - 1)}
          >
            <ArrowLeft />
          </button>
          <span>
            {index + 1} de {entries.length}
          </span>
          <button
            className="icon-btn"
            aria-label="Página siguiente"
            title="Página siguiente"
            disabled={index === entries.length - 1}
            onClick={() => visit(index + 1)}
          >
            <ArrowRight />
          </button>
          {guide && item.pair ? (
            sides(item).map(
              (side, i) =>
                side && (
                  <button
                    className="text-button"
                    key={side.id}
                    onClick={() => openView(side)}
                    title={side.title}
                  >
                    Abrir {i ? 'B' : 'A'}
                    <ArrowUpRight />
                  </button>
                ),
            )
          ) : (
            <button className="text-button" onClick={() => openView(item)}>
              Abrir vista
              <ArrowUpRight />
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
