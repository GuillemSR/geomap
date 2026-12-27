import { StatisticsLinks } from '../ui/Statistics'
import { SectionButton } from '../ui/SectionButton'
import { useMemo, useState, useSyncExternalStore } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Check,
  ChevronRight,
  Columns2,
  Download,
  FileText,
  FolderOpen,
  Layers3,
  MessageSquare,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Star,
  X,
} from 'lucide-react'
import { change, go, modal, notify, saveEntries, setUI, useAtlas } from '../lib/store'
import { stages, studySchema } from '../lib/scene'
import type { SavedView } from '../lib/scene'
import { Brand } from '../ui/common'
import { Reading, Differences } from './Reading'
import { Annotations } from './Annotations'
import type { Draft } from './Annotations'
import { kindOf, displayDate, studyOf, revise, matchesText } from './workspace'
import { pairViews, sides } from './difference'
import { stories } from './stories'

const compactDesk = () => window.matchMedia('(max-width: 930px)').matches
function onResize(callback: () => void) {
  const size = window.matchMedia('(max-width: 930px)')
  size.addEventListener('change', callback)
  return () => size.removeEventListener('change', callback)
}

function publish(ids: string[]) {
  setUI({ dialog: 'publish', packetIds: ids })
}
function ShelfRow({
  item,
  current,
  checked,
  toggle,
  choose,
}: {
  item: SavedView
  current: boolean
  checked: boolean
  toggle: () => void
  choose: () => void
}) {
  const study = studyOf(item)
  return (
    <li className="wb-row" aria-current={current || undefined}>
      <label>
        <input
          type="checkbox"
          aria-label={'Incluir en informe · ' + item.title}
          checked={checked}
          onChange={toggle}
        />
      </label>
      <button onClick={choose} aria-current={current || undefined}>
        <span>
          {kindOf(item)}
          {study.starred && <Star fill="currentColor" />}
        </span>
        <strong>{item.title}</strong>
        <small>
          {displayDate(item.date)}
          <i /> {stages[study.stage]}{' '}
          {!!study.comments.length && (
            <>
              <MessageSquare />
              {study.comments.length}
            </>
          )}
        </small>
      </button>
    </li>
  )
}

function ResearchPage({
  item,
  draft,
  compose,
  choose,
}: {
  item: SavedView
  draft?: Draft
  compose: (v?: Draft) => void
  choose: (id: string) => void
}) {
  const entries = useAtlas((s) => s.entries)
  const [other, compare] = useState('')
  const [title, name] = useState('')
  const [error, fail] = useState('')
  const [busy, working] = useState(false)
  const [notes, toggle] = useState(!item.pair)
  const [a, b] = useMemo(() => sides(item), [item])
  const candidates = entries.filter((e) => e.id !== item.id && !e.pair)
  const right = b ?? candidates.find((e) => e.id === other)
  const study = studyOf(item)
  const active = !!other && !b
  const pair = !!right
  function start(id: string) {
    compare(id)
    const lookup = candidates.find((p) => p.id === id)
    if (lookup) name([item.title, lookup.title].map((v) => v.slice(0, 44)).join(' / '))
    toggle(!id)
  }
  async function preserve() {
    if (!right || busy || !title.trim()) return
    working(true)
    const view = pairViews(item, right, title)
    if (study.project) view.study = studySchema.parse({ project: study.project })
    const issue = await saveEntries((entries) => [view, ...entries])
    working(false)
    if (issue) {
      fail(issue)
      return
    }
    choose(view.id)
    notify('Comparación guardada con copias de las dos consultas.')
  }
  function write(q: string) {
    if (draft?.id || draft?.text?.trim()) {
      toggle(true)
      fail('Guarda o descarta el borrador antes de anotar otra cifra.')
      return
    }
    compose({ kind: 'fact', quote: q.slice(0, 2400) })
    toggle(true)
    fail('')
  }
  const changeStar = async () => {
    const issue = await revise(item, (s) => ({ ...s, starred: !s.starred }))
    fail(issue)
  }
  const showNotes = notes && !active
  return (
    <div className={'wb-sheet' + (showNotes ? ' wb-with-notes' : '') + (pair ? ' wb-paired' : '')}>
      <div className="wb-paper">
        <div className="wb-tools">
          <span className="wb-path">
            {study.project || 'Sin proyecto'}
            <ChevronRight />
            {kindOf(item)}
          </span>
          <button
            aria-pressed={study.starred}
            aria-label="Destacar vista"
            title="Destacar vista"
            onClick={() => void changeStar()}
          >
            <Star fill={study.starred ? 'currentColor' : 'none'} />
          </button>
          <button title="Editar ficha" aria-label="Editar ficha" onClick={() => modal('save', item.id)}>
            <Pencil />
          </button>
          <button aria-pressed={showNotes} disabled={active} onClick={() => toggle(!notes)}>
            <NotebookPen />
            Notas
          </button>
          {!item.pair && (
            <button
              aria-pressed={active}
              disabled={!candidates.length}
              title={candidates.length ? 'Comparar dos consultas' : 'Guarda otra vista para comparar'}
              onClick={() => start(active ? '' : candidates[0].id)}
            >
              <Columns2 />
              {active ? 'Cerrar comparación' : 'Comparar vistas'}
            </button>
          )}
        </div>
        <div className="wb-title">
          <div>
            <span className={'wb-stage ' + study.stage}>{stages[study.stage]}</span>
            {study.tags.map((t) => (
              <span className="wb-tag" key={t}>
                #{t}
              </span>
            ))}
          </div>
          <h1 tabIndex={-1}>{active ? 'Comparar dos vistas' : item.title}</h1>
        </div>
        {active && (
          <div className="wb-choose">
            <label>
              Vista B
              <select aria-label="Segunda vista" value={other} onChange={(e) => start(e.target.value)}>
                {!right && <option value="">Elige otra consulta</option>}
                {candidates.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Título de la comparación
              <input
                aria-label="Título de la comparación"
                maxLength={96}
                required
                value={title}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <button
              className="wb-solid"
              onClick={() => void preserve()}
              disabled={!right || busy || !title.trim()}
            >
              <Check />
              Guardar comparación
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="wb-issue">
            {error}
          </p>
        )}
        {right && (
          <div className="wb-pair-label">
            <div>
              <b>A</b> {a.title}
            </div>
            <div>
              <b>B</b> {right.title}
            </div>
          </div>
        )}
        {right && <Differences left={a} right={right} />}
        <div className={pair ? 'wb-panes' : 'wb-single'}>
          <Reading item={a} tag={pair ? 'A' : undefined} annotate={active ? undefined : write} />
          {right && <Reading item={right} tag="B" annotate={active ? undefined : write} />}
        </div>
      </div>
      {showNotes && (
        <Annotations
          item={item}
          draft={draft}
          compose={(v) => {
            fail('')
            compose(v)
          }}
        />
      )}
    </div>
  )
}

export function Workbench() {
  const entries = useAtlas((s) => s.entries)
  const researchId = useAtlas((s) => s.researchId)
  const idx = useAtlas((s) => s.scene.story)
  const [query, filter] = useState('')
  const [folder, chooseFolder] = useState('')
  const [category, chooseCategory] = useState('')
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({})
  const [ids, selectIds] = useState<string[]>([])
  const [reversed, order] = useState(false)
  const compact = useSyncExternalStore(onResize, compactDesk)
  const [visibility, switchIndex] = useState({ normal: true, narrow: false })
  const indexKey = compact ? 'narrow' : 'normal'
  const expanded = visibility[indexKey]
  const setExpanded = (value: boolean) => switchIndex((v) => ({ ...v, [indexKey]: value }))
  const projects = [
    ...new Set(entries.map((v) => v.study?.project).filter((v): v is string => !!v)),
  ].sort((a, b) => a.localeCompare(b, 'es'))
  const found = entries.filter((v) => {
    const study = studyOf(v)
    return (
      (!folder || folder === study.project) &&
      (!category ||
        (category === 'favorite' && study.starred) ||
        (category === 'pairs' && v.pair) ||
        category === study.stage) &&
      (!query || matchesText(v, query))
    )
  })
  if (reversed) found.reverse()
  const live = found.find((e) => e.id === researchId) ?? found[0]
  const selected = ids.filter((id) => entries.some((e) => e.id === id))
  const reportCaption = 'Preparar informe' + (selected.length ? ' (' + selected.length + ')' : '')
  const viewsCaption = 'Mis vistas' + (entries.length ? ' (' + entries.length + ')' : '')
  const all = found.length > 0 && found.every((v) => selected.includes(v.id))
  const clear = () => {
    filter('')
    chooseCategory('')
    chooseFolder('')
  }
  const choose = (researchId: string) => {
    if (!found.some((v) => v.id === researchId)) clear()
    setUI({ researchId })
    if (compact) {
      setExpanded(false)
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('.wb-paper h1')?.focus({ preventScroll: true }),
      )
    }
  }
  const next = (idx + 1) % stories.length
  return (
    <>
      <header className="topbar editorial-header wb-header">
        <Brand book />
        <span className="separator" />
        <nav aria-label="Secciones">
          <button onClick={() => go('atlas')}>Explorar</button>
          <SectionButton section="compare">Comparar</SectionButton>
          <SectionButton section="relations">Relaciones</SectionButton>
          <StatisticsLinks />
          <button aria-current="page" onClick={clear}>
            Cuaderno
          </button>
        </nav>
        <span className="spacer" />
        <button
          className="wb-index-toggle"
          aria-controls="wb-index"
          aria-expanded={expanded}
          aria-label={expanded ? 'Ocultar índice' : 'Mostrar índice'}
          title={expanded ? 'Ocultar índice' : 'Mostrar índice'}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <PanelLeftClose /> : <PanelLeftOpen />}
          {compact && <span>Índice</span>}
        </button>
        <button
          className="action"
          title="Historias"
          aria-label="Historias"
          onClick={() => change({ workspace: false })}
        >
          <BookOpen />
          <span>Historias</span>
        </button>
        <button
          className="action"
          title={viewsCaption}
          aria-label={viewsCaption}
          onClick={() => modal('library')}
        >
          <BookMarked />
          <span>{viewsCaption}</span>
        </button>
        <button
          className="wb-solid"
          aria-label={reportCaption}
          disabled={!selected.length && !live}
          onClick={() => publish(selected.length ? selected : [live!.id])}
        >
          <FileText />
          {compact ? reportCaption.replace('Preparar informe', 'Informe') : reportCaption}
        </button>
      </header>
      <main
        className={'wb' + (expanded ? ' wb-expanded' : ' wb-collapsed')}
        aria-label="Cuaderno de investigación"
      >
        <aside id="wb-index" className="wb-index" aria-label="Índice de investigaciones">
          <div className="wb-search">
            <h2>Mis investigaciones</h2>
            <div>
              <Search />
              <input
                aria-label="Buscar en el cuaderno"
                value={query}
                onChange={(e) => filter(e.target.value)}
                placeholder="Buscar notas, etiquetas o vistas"
              />
              {query && (
                <button aria-label="Borrar búsqueda del cuaderno" onClick={() => filter('')}>
                  <X />
                </button>
              )}
            </div>
            <div className="wb-filters">
              <label>
                <FolderOpen />
                <select
                  aria-label="Filtrar por proyecto"
                  value={folder}
                  onChange={(e) => chooseFolder(e.target.value)}
                >
                  <option value="">Proyectos</option>
                  {projects.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <Layers3 />
                <select
                  aria-label="Filtrar por estado"
                  value={category}
                  onChange={(e) => chooseCategory(e.target.value)}
                >
                  <option value="">Todas</option>
                  <option value="favorite">Destacadas</option>
                  <option value="pairs">Comparaciones</option>
                  {Object.entries(stages).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="wb-count">
            <label>
              <input
                type="checkbox"
                aria-label="Seleccionar todas las vistas filtradas"
                checked={all}
                disabled={!found.length}
                onChange={() =>
                  selectIds(
                    all
                      ? selected.filter((id) => !found.some((v) => v.id === id))
                      : [...new Set([...selected, ...found.map((t) => t.id)])],
                  )
                }
              />
              {found.length} {found.length === 1 ? 'vista' : 'vistas'}
            </label>
            <button onClick={() => order(!reversed)}>
              {reversed ? 'Orden inverso ↑' : 'Orden del cuaderno ↓'}
            </button>
          </div>
          <ol className="wb-rows">
            {found.map((v) => (
              <ShelfRow
                key={v.id}
                item={v}
                current={v === live}
                checked={selected.includes(v.id)}
                choose={() => choose(v.id)}
                toggle={() =>
                  selectIds(
                    selected.includes(v.id) ? selected.filter((id) => id !== v.id) : [...selected, v.id],
                  )
                }
              />
            ))}
          </ol>
          {selected.length > 0 && (
            <div className="wb-selection">
              <button onClick={() => publish(selected)}>
                <Download />
                {selected.length} en el informe
              </button>
              <button onClick={() => selectIds([])} aria-label="Limpiar selección">
                <X />
              </button>
            </div>
          )}
          <div className="wb-story">
            <span>Historias del atlas</span>
            <button onClick={() => change({ story: idx, workspace: false })}>
              {stories[idx].name}
              <ArrowUpRight />
            </button>
            <button
              onClick={() =>
                change({ story: next, event: next === 0 ? 1 : 0, storyCamera: null, workspace: false })
              }
            >
              Siguiente historia <ArrowRight />
            </button>
          </div>
        </aside>
        {live ? (
          <ResearchPage
            key={live.id}
            item={live}
            draft={drafts[live.id]}
            compose={(d) => setDrafts((prev) => ({ ...prev, [live.id]: d }))}
            choose={choose}
          />
        ) : (
          <div className="wb-empty">
            <BookMarked />
            <h1>{entries.length ? 'No hay coincidencias' : 'Un cuaderno para tu investigación'}</h1>
            {entries.length ? (
              <button onClick={clear}>Quitar filtros</button>
            ) : (
              <>
                <p>
                  Guarda una consulta desde cualquier pantalla para anotar sus resultados y compararlos.
                </p>
                <button className="wb-solid" onClick={() => go('atlas')}>
                  Explorar el atlas <ArrowRight />
                </button>
                <button onClick={() => modal('library')}>Importar vistas</button>
              </>
            )}
          </div>
        )}
      </main>
    </>
  )
}
