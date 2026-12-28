import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Download,
  FileUp,
  GripVertical,
  NotebookPen,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react'
import { modal, notify, openWorkspace, openView, saveEntries, setUI, state, useAtlas } from '../lib/store'
import { maxArchiveBytes, newViewId, notebookSchema, studySchema, stages } from '../lib/scene'
import type { SavedView } from '../lib/scene'
import { statistical } from '../lib/statisticalNotes'
import { reportPages } from '../lib/report'
import { caution, sceneTitle, sourcesFor } from '../lib/evidence'
import { exportViews, makeEntry, printReport } from '../lib/exports'

const unchanged = (a: SavedView | undefined, b: SavedView) => JSON.stringify(a) === JSON.stringify(b)

export function SaveView() {
  const data = useAtlas((s) => s.data)
  const scene = useAtlas((s) => s.scene)
  const returnToLibrary = useAtlas((s) => s.editFromLibrary)
  const current = useAtlas((s) => s.entries.find((v) => s.editId === v.id))
  // Keep the original query even if another tab edits or removes this entry.
  const [existing] = useState(current)
  const conflict = existing && !unchanged(current, existing)
  const [error, fail] = useState('')
  const [saving, busy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => pending.current?.abort(), [])
  function cancel() {
    if (!pending.current) {
      modal(returnToLibrary ? 'library' : null)
      return
    }
    pending.current.abort()
    pending.current = null
    busy(false)
  }
  const blocked = useAtlas((s) => s.blocked)
  const snapshot = existing?.scene ?? scene
  const [title, name] = useState(existing?.title ?? sceneTitle(data, snapshot).slice(0, 96))
  const [note, write] = useState(existing?.note ?? '')
  const [caveat, setCaveat] = useState(existing?.caveat ?? '')
  const [project, setProject] = useState(existing?.study?.project ?? '')
  const [stage, setStage] = useState(existing?.study?.stage ?? 'draft')
  const [tags, setTags] = useState(existing?.study?.tags.join(', ') ?? '')
  const entries = useAtlas((s) => s.entries)
  const tagList = [
    ...new Set(
      tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ]
  const invalid = tagList.length > 12 || tagList.some((v) => v.length > 28)
  function draft() {
    const study =
      existing?.study || project.trim() || stage !== 'draft' || tagList.length
        ? studySchema.parse({
            ...existing?.study,
            project,
            stage,
            tags: tagList,
            updated: new Date().toISOString(),
          })
        : undefined
    if (!existing)
      return {
        ...makeEntry(title, snapshot, data.manifest.revision, note, caveat, state().bounds),
        study,
      }
    return {
      ...existing,
      study,
      title: title.trim(),
      note,
      caveat,
      ...(conflict ? { id: newViewId(), date: new Date().toISOString() } : {}),
    }
  }
  async function save() {
    if (saving || pending.current || !title.trim() || invalid) return
    const item = draft()
    if (blocked) {
      exportViews([item], true)
      return
    }
    busy(true)
    fail('')
    const controller = new AbortController()
    pending.current = controller
    const issue = await saveEntries((entries) => {
      if (!existing || conflict) return [item, ...entries]
      if (
        !unchanged(
          entries.find((v) => v.id === existing.id),
          existing,
        )
      ) {
        return 'Se conservan tus cambios en este formulario.'
      }
      return entries.map((e) => (e.id === existing.id ? item : e))
    }, controller.signal)
    if (controller.signal.aborted) return
    pending.current = null
    busy(false)
    if (issue) {
      fail(issue)
      return
    }
    if (state().dialog === 'save' && state().editId === existing?.id)
      modal(returnToLibrary ? 'library' : null)
    if (!existing) notify('Vista guardada en el cuaderno.', 'library')
  }
  return (
    <form
      aria-busy={saving}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="save-fields">
        <p className="dialog-intro">
          La vista conserva el mapa, la consulta y las fuentes de la edición{' '}
          <code>{existing?.revision ?? data.manifest.revision}</code>. Se guarda en este navegador para
          esta dirección. Para llevarla a otro ordenador, descarga un JSON en «Mis vistas».
        </p>
        <label className="form-row">
          Título
          <input
            required
            maxLength={96}
            value={title}
            readOnly={saving}
            onChange={(e) => name(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <label className="form-row">
          Nota privada
          <textarea
            rows={4}
            maxLength={5000}
            value={note}
            readOnly={saving}
            onChange={(e) => write(e.target.value)}
            placeholder="¿Qué has descubierto?"
          />
        </label>
        <label className="form-row">
          Salvedad o pregunta pendiente
          <textarea
            rows={2}
            maxLength={1000}
            value={caveat}
            readOnly={saving}
            onChange={(e) => setCaveat(e.target.value)}
            placeholder="Qué hace falta comprobar"
          />
        </label>
        <details className="save-study" open={!!existing?.study}>
          <summary>Proyecto, etiquetas y estado</summary>
          <div>
            <label className="form-row">
              Proyecto
              <input
                maxLength={64}
                list="existing-projects"
                value={project}
                readOnly={saving}
                onChange={(e) => setProject(e.target.value)}
                placeholder="Mediterráneo"
              />
            </label>
            <datalist id="existing-projects">
              {[...new Set(entries.map((v) => v.study?.project).filter(Boolean))].map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <label className="form-row">
              Estado
              <select
                value={stage}
                disabled={saving}
                onChange={(e) => setStage(e.target.value as typeof stage)}
              >
                {Object.entries(stages).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="form-row">
            Etiquetas separadas por comas
            <input
              value={tags}
              readOnly={saving}
              maxLength={360}
              placeholder="gas, Italia, riesgo"
              onChange={(e) => setTags(e.target.value)}
            />
          </label>
          {invalid && <small role="alert">Máximo 12 etiquetas de 28 caracteres.</small>}
          <small>Estos campos son privados. Los títulos se incluyen en las exportaciones.</small>
        </details>
        <div className="fact-note">{caution(snapshot)}</div>
      </div>
      <footer className="save-footer">
        {blocked ? (
          <p className="warn-text">
            No se puede utilizar el almacenamiento de este navegador. La copia descargada incluirá tus
            notas.
          </p>
        ) : !saving && !error && !conflict ? (
          <small className="privacy">
            Las notas se guardan en este navegador y quedan fuera de los enlaces.
          </small>
        ) : null}
        {conflict && (
          <p role="alert" className="warn-text">
            Esta vista se {current ? 'modificó' : 'eliminó'} en otra pestaña. Puedes guardar tu borrador
            en una copia independiente.
          </p>
        )}
        {error && !blocked && (
          <p role="alert" className="warn-text">
            {error} Puedes descargar una copia privada con tus notas.
          </p>
        )}
        {saving && (
          <p role="status" className="privacy">
            Esperando al cuaderno. Puedes descargar una copia privada o cancelar el guardado para seguir
            editando.
          </p>
        )}
        <div className="dialog-actions">
          {(error || saving) && !blocked && (
            <button
              type="button"
              className="secondary"
              disabled={!title.trim()}
              onClick={() => exportViews([draft()], true)}
            >
              <Download /> Descargar copia
            </button>
          )}
          <button type="button" className="secondary" onClick={cancel}>
            {saving ? 'Cancelar guardado' : 'Cancelar'}
          </button>
          <button className="primary" type="submit" disabled={saving || !title.trim() || invalid}>
            <Bookmark />
            {saving
              ? 'Guardando…'
              : blocked
                ? 'Descargar copia'
                : conflict
                  ? 'Guardar como copia'
                  : existing
                    ? 'Guardar cambios'
                    : 'Guardar en el cuaderno'}
          </button>
        </div>
      </footer>
    </form>
  )
}

export function IncludeNotes({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Incluir notas privadas y salvedades
    </label>
  )
}

function SavedSources({ item }: { item: SavedView }) {
  const data = useAtlas((s) => s.data)
  const [references, setReferences] = useState<string[] | null>(null)
  const [error, failed] = useState(false)
  const [busy, reading] = useState(false)
  const needsEdition = statistical(item.scene) || item.pair || item.revision !== data.manifest.revision
  async function load() {
    if (!needsEdition || references || busy) return
    reading(true)
    failed(false)
    try {
      const page = await reportPages(data)(item)
      setReferences(page.sources)
    } catch {
      failed(true)
    } finally {
      reading(false)
    }
  }
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open) void load()
      }}
    >
      <summary>Fuentes de la vista</summary>
      {busy && <small role="status">Leyendo la edición {item.revision}…</small>}
      {error && (
        <small role="alert">
          No se pudieron leer las fuentes de la edición {item.revision}.{' '}
          <button onClick={() => void load()}>Reintentar</button>
        </small>
      )}
      {(needsEdition ? references : sourcesFor(data, item.scene))?.map((s, i) => (
        <small key={i}>{s}</small>
      ))}
    </details>
  )
}
export function Library() {
  const desk = useAtlas((s) => s.scene.mode === 'book' && s.scene.workspace)
  const hasCase = useAtlas((s) => !!s.data.manifest.files.corridors)
  const data = useAtlas((s) => s.data)
  const entries = useAtlas((s) => s.entries)
  const blocked = useAtlas((s) => s.blocked)
  const [withNotes, include] = useState(false)
  const [error, setError] = useState('')
  const [drag, dragging] = useState<string>()
  const [printing, prepare] = useState(false)
  const [confirm, removing] = useState<SavedView>()
  const file = useRef<HTMLInputElement>(null)
  async function move(i: number, j: number) {
    if (!entries[i] || !entries[j] || i === j) return
    const issue = await saveEntries((current) => {
      const from = current.findIndex((v) => v.id === entries[i].id)
      const to = current.findIndex((v) => v.id === entries[j].id)
      if (from < 0 || to < 0) return 'El cuaderno ha cambiado. Revisa el orden de las vistas.'
      const updated = [...current]
      updated.splice(to, 0, ...updated.splice(from, 1))
      return updated
    })
    setError(issue)
  }
  async function remove(item: SavedView) {
    let before: string | undefined
    const issue = await saveEntries((current) => {
      const index = current.findIndex((v) => v.id === item.id)
      if (!unchanged(current[index], item)) return 'La vista ha cambiado. Revísala antes de eliminarla.'
      before = current[index + 1]?.id
      return current.filter((v) => v.id !== item.id)
    })
    removing(undefined)
    if (issue) {
      setError(issue)
      return
    }
    if (state().dialog === 'library') modal(null)
    setUI({ message: { text: 'Vista eliminada.', action: 'undo', restore: { item, before } } })
  }
  async function restore(f: File) {
    try {
      setError('')
      if (f.size > maxArchiveBytes) throw new Error('size')
      const list = notebookSchema.parse(JSON.parse(await f.text())).entries
      const extra: SavedView[] = []
      const issue = await saveEntries((current) => {
        const existing = new Map(current.map((v) => [v.id, v]))
        for (const row of list) {
          const copy = existing.get(row.id)
          if (copy) {
            if (
              copy.revision === row.revision &&
              copy.title === row.title &&
              JSON.stringify(copy.scene) === JSON.stringify(row.scene) &&
              JSON.stringify(copy.bounds) === JSON.stringify(row.bounds) &&
              (!row.note || row.note === copy.note) &&
              (!row.caveat || row.caveat === copy.caveat) &&
              JSON.stringify(row.pair) === JSON.stringify(copy.pair) &&
              (!row.study || JSON.stringify(row.study) === JSON.stringify(copy.study))
            )
              continue
            row.id = newViewId()
          }
          existing.set(row.id, row)
          extra.push(row)
        }
        if (!extra.length) return 'El archivo no contiene vistas nuevas.'
        return [...extra, ...current]
      })
      setError(
        issue ||
          `${extra.length === 1 ? 'Se ha importado una vista' : 'Se han importado ' + extra.length + ' vistas'}. Se han conservado las que ya tenías.`,
      )
    } catch {
      setError(
        `Archivo no compatible. Selecciona un cuaderno JSON de GeoMap de hasta ${maxArchiveBytes / 1e6} MB.`,
      )
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  return (
    <>
      <p className="dialog-intro">
        Ordena tus vistas con las flechas o arrastrándolas. Se guardan en este navegador. Descarga una
        copia para trasladarlas a otro equipo.
      </p>
      {blocked && (
        <div className="notice">
          No se puede leer el cuaderno local. Los datos de este navegador se han conservado sin cambios.
        </div>
      )}
      <div className="library-toolbar">
        {!desk && (
          <button className="primary" onClick={() => modal('save')}>
            <Plus />
            Guardar vista actual
          </button>
        )}
        {!!entries.length && (
          <button
            className={desk ? 'primary' : 'secondary'}
            onClick={() => (desk ? modal(null) : openWorkspace())}
          >
            <NotebookPen />
            {desk ? 'Volver a la investigación' : 'Mis investigaciones'}
          </button>
        )}
        {!!entries.length && (
          <button className="secondary" onClick={() => modal('reader')}>
            <BookOpen />
            Leer cuaderno
          </button>
        )}
        <button className="secondary" onClick={() => file.current?.click()} disabled={blocked}>
          <FileUp />
          Importar JSON
        </button>
        <button className="text-button" onClick={() => modal('examples')}>
          <BookOpen /> Ver ejemplos
        </button>
        {hasCase && (
          <button className="text-button" onClick={() => modal('casebook')}>
            Casos de investigación
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Importar cuaderno"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void restore(f)
          }}
        />
      </div>
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
      {!entries.length ? (
        <div className="empty-library">
          <NotebookPen />
          <strong>Tu primera investigación</strong>
          <p>Guarda un mapa, una comparación o una historia para volver a ella con tus notas.</p>
        </div>
      ) : (
        <ol className="saved-list">
          {entries.map((item, i) => (
            <li
              key={item.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', item.id)
                dragging(item.id)
              }}
              onDragOver={(e) => {
                if (drag !== undefined) e.preventDefault()
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (drag !== undefined)
                  void move(
                    entries.findIndex((v) => v.id === drag),
                    i,
                  )
                dragging(undefined)
              }}
              onDragEnd={() => dragging(undefined)}
            >
              <GripVertical />
              <div className="entry-copy">
                <button className="entry-title" onClick={() => openView(item)}>
                  {item.title}
                  <ArrowUpRight />
                </button>
                <small>
                  {sceneTitle(data, item.scene)} · {new Date(item.date).toLocaleDateString('es-ES')}
                </small>
                {item.revision !== data.manifest.revision && (
                  <div className="notice">Esta vista necesita la edición {item.revision}.</div>
                )}
                {item.note && <p>{item.note}</p>}
                {item.caveat && <p className="entry-caveat">{item.caveat}</p>}
                <SavedSources key={JSON.stringify([item.scene, item.revision, item.pair])} item={item} />
                {confirm && unchanged(confirm, item) && (
                  <div className="remove-entry">
                    <button onClick={() => removing(undefined)}>Cancelar</button>
                    <button onClick={() => void remove(item)}>Eliminar esta vista</button>
                  </div>
                )}
              </div>
              <div className="entry-controls">
                <button
                  className="icon-btn"
                  disabled={i === 0}
                  aria-label={`Subir ${item.title}`}
                  title="Subir"
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  className="icon-btn"
                  disabled={i === entries.length - 1}
                  aria-label={`Bajar ${item.title}`}
                  title="Bajar"
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Editar ${item.title}`}
                  title="Editar"
                  onClick={() => modal('save', item.id)}
                >
                  <Pencil />
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Eliminar ${item.title}`}
                  title="Eliminar"
                  onClick={() => removing(item)}
                >
                  <Trash2 />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {entries.length > 0 && (
        <div className="library-export">
          <IncludeNotes checked={withNotes} onChange={include} />
          <div className="dialog-actions">
            <button
              className="secondary"
              disabled={printing}
              onClick={async () => {
                prepare(true)
                try {
                  await printReport(data, entries, withNotes)
                } catch {
                  setError('No se pudo preparar el informe. Puedes descargar el cuaderno en JSON.')
                } finally {
                  prepare(false)
                }
              }}
            >
              <Printer />
              {printing ? 'Preparando…' : 'Imprimir informe'}
            </button>
            <button className="secondary" onClick={() => exportViews(entries, withNotes)}>
              <Download />
              Descargar JSON
            </button>
          </div>
        </div>
      )}
    </>
  )
}
