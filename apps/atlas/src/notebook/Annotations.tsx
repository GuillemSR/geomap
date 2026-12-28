import { useState, useRef, useEffect } from 'react'
import { Check, ExternalLink, MessageSquarePlus, Pencil, Trash2, X } from 'lucide-react'
import type { Annotation, SavedView } from '../lib/scene'
import { newViewId, validLink, noteKinds } from '../lib/scene'
import { modal } from '../lib/store'
import { studyOf, revise, displayDate } from './workspace'
export type Draft = Partial<Annotation>
export function Annotations({
  item,
  draft,
  compose,
}: {
  item: SavedView
  draft?: Draft
  compose: (v?: Draft) => void
}) {
  const study = studyOf(item)
  const [error, fail] = useState('')
  const [deleting, confirm] = useState('')
  const [busy, working] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const id = draft?.id
  const editing = draft != null
  useEffect(() => {
    if (editing) input.current?.focus()
  }, [id, editing, draft?.quote])
  async function commit(remove?: Annotation) {
    if (busy) return
    const url = draft?.url?.trim()
    if (!remove && url && !validLink(url)) {
      fail('Escribe una dirección web HTTP o HTTPS sin credenciales.')
      return
    }
    if (!remove && !draft?.text?.trim()) return
    const comment: Annotation = {
      id: id ?? newViewId(),
      date: new Date().toISOString(),
      kind: draft?.kind ?? 'fact',
      text: draft?.text?.trim() ?? '',
      ...(draft?.quote ? { quote: draft.quote } : {}),
      ...(url ? { url } : {}),
    }
    fail('')
    working(true)
    const issue = await revise(item, (s) => {
      const target = remove ?? draft
      if (target?.id) {
        const current = s.comments.find((v) => v.id === target.id)
        if (!current || current.date !== target.date)
          return 'Otra pestaña ha editado esta nota. Se mantiene la última versión.'
      } else if (s.comments.length >= 80)
        return 'Hay 80 anotaciones en esta vista. Guarda una copia antes de reducirlas.'
      const comments = remove
        ? s.comments.filter((c) => c.id !== remove.id)
        : id
          ? s.comments.map((c) => (c.id === id ? comment : c))
          : [comment, ...s.comments]
      return { ...s, comments }
    })
    working(false)
    if (issue) {
      fail(issue)
      return
    }
    confirm('')
    if (!remove || id === remove.id) compose()
  }
  return (
    <aside className="wb-notes" aria-label="Notas privadas">
      <header>
        <h2>
          Anotaciones <small>{study.comments.length}</small>
        </h2>
        <button
          aria-label="Añadir anotación"
          title="Añadir anotación"
          disabled={editing}
          onClick={() => {
            fail('')
            compose({ kind: 'fact' })
          }}
        >
          <MessageSquarePlus />
        </button>
      </header>
      {draft && (
        <form
          className="wb-editor"
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault()
            void commit()
          }}
        >
          <div>
            <select
              aria-label="Clase de anotación"
              disabled={busy}
              value={draft.kind ?? 'fact'}
              onChange={(e) => compose({ ...draft, kind: e.target.value as Annotation['kind'] })}
            >
              {Object.entries(noteKinds).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Descartar borrador"
              disabled={busy}
              onClick={() => {
                compose()
                fail('')
              }}
            >
              <X />
            </button>
          </div>
          {draft.quote && <blockquote>{draft.quote}</blockquote>}
          <textarea
            ref={input}
            rows={5}
            aria-label="Texto de la anotación"
            readOnly={busy}
            maxLength={2400}
            placeholder="Escribe una observación o pregunta…"
            value={draft.text ?? ''}
            onChange={(e) => compose({ ...draft, text: e.target.value })}
          />
          <input
            type="url"
            aria-label="Fuente de la anotación"
            readOnly={busy}
            maxLength={1400}
            placeholder="Enlace a la fuente (opcional)"
            value={draft.url ?? ''}
            onChange={(e) => compose({ ...draft, url: e.target.value })}
          />
          <button className="wb-solid" type="submit" disabled={!draft.text?.trim() || busy}>
            <Check />
            {busy ? 'Guardando…' : 'Guardar anotación'}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="wb-issue">
          {error}
        </p>
      )}
      {item.note && (
        <section>
          <b>Nota inicial</b>
          <p>{item.note}</p>
        </section>
      )}
      {item.caveat && (
        <section>
          <b>Pregunta pendiente</b>
          <p>{item.caveat}</p>
        </section>
      )}
      {study.comments.map((c) => (
        <section key={c.id}>
          <header>
            <b>{noteKinds[c.kind]}</b>
            <span>{displayDate(c.date)}</span>
          </header>
          {c.quote && <blockquote>{c.quote}</blockquote>}
          <p>{c.text}</p>
          {c.url && (
            <a href={c.url} target="_blank" rel="noreferrer">
              {new URL(c.url).hostname}
              <ExternalLink />
            </a>
          )}
          <footer>
            {deleting === c.id ? (
              <>
                <button disabled={busy} onClick={() => void commit(c)}>
                  Confirmar borrado
                </button>
                <button onClick={() => confirm('')}>Cancelar</button>
              </>
            ) : (
              <>
                <button disabled={editing} onClick={() => compose(c)}>
                  <Pencil />
                  Editar
                </button>
                <button aria-label="Eliminar anotación" disabled={busy} onClick={() => confirm(c.id)}>
                  <Trash2 />
                </button>
              </>
            )}
          </footer>
        </section>
      ))}
      {!item.note && !item.caveat && !study.comments.length && !draft && (
        <p className="wb-hint">
          Usa el lápiz de un resultado para vincular una anotación a esa cifra. También puedes registrar
          una pregunta o añadir una referencia externa.
        </p>
      )}
      <footer>
        <p>Privadas en este navegador. Las exportaciones solo las incluyen si lo indicas.</p>
        <button onClick={() => modal('save', item.id)}>
          <Pencil />
          Editar ficha y etiquetas
        </button>
      </footer>
    </aside>
  )
}
