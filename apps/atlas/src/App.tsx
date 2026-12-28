import './ui/analysis.css'
import { Dialogs } from './ui/Dialogs'
import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { loadAssets } from './lib/data'
import type { ReactNode } from 'react'
import { screens } from './screens'
import { Loading } from './ui/common'
import { Atlas } from './atlas/Atlas'
import { Toast } from './ui/common'
import { attachAssets, change, go, modal, panel, state, useAtlas } from './lib/store'

const ObservatoryDesk = screens.observatory.view()
const LaboratoryDesk = screens.laboratory.view()
const Notebook = screens.book.view()
const RelationsDesk = screens.relations.view()
const Compare = screens.compare.view()
class Screen extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed)
      return (
        <main className="startup" role="alert">
          <h1>Esta sección no se ha podido abrir</h1>
          <p>La consulta se conserva en la dirección. Vuelve a cargarla o explora el atlas.</p>
          <button className="primary" onClick={() => location.reload()}>
            Volver a cargar
          </button>
          <button className="text-button" onClick={() => go('atlas')}>
            Volver al atlas
          </button>
        </main>
      )
    return this.props.children
  }
}
/** Statistics need only the country directory. Defer the full atlas until the first map
 * or notebook, even when resuming an old tab. Closing the destination cancels the transition. */
function LoadAtlas({ inline = false }: { inline?: boolean }) {
  const manifest = useAtlas((s) => s.data.manifest)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (failed) return
    let current = true
    loadAssets(manifest).then(
      (data) => {
        if (current) attachAssets(data)
      },
      () => {
        if (current) setFailed(true)
      },
    )
    return () => {
      current = false
    }
  }, [manifest, failed])
  const content = failed ? (
    <div role="alert">
      <p className="notice">
        No se pudo verificar el inventario del atlas. La consulta estadística sigue disponible.
      </p>
      <button className="primary" type="button" onClick={() => setFailed(false)}>
        Reintentar
      </button>
      {!inline && (
        <button className="secondary" type="button" onClick={() => go('observatory')}>
          Volver al Observatorio
        </button>
      )}
    </div>
  ) : (
    <Loading>Abriendo el inventario del atlas…</Loading>
  )
  return inline ? content : <main className="startup">{content}</main>
}

export function App() {
  const mode = useAtlas((s) => s.scene.mode)
  const deferred = useAtlas((s) => s.data.directoryOnly)
  const needsAssets = deferred && mode !== 'observatory' && mode !== 'laboratory'
  const showInventory = useAtlas((s) => !!s.dialog && !['help', 'save', 'share'].includes(s.dialog))
  const search = useRef(false)
  useLayoutEffect(() => {
    if (needsAssets) return
    if (mode === 'atlas') {
      if (search.current) document.querySelector<HTMLInputElement>('#atlas-search')?.focus()
      else if (state().scene.profile)
        document.querySelector<HTMLElement>('#profile-title')?.focus({ preventScroll: true })
    }
    search.current = false
  }, [needsAssets, mode])
  useEffect(() => {
    document.title = `GeoMap · ${mode === 'atlas' ? 'Atlas de campo' : mode === 'compare' ? 'Comparar' : mode === 'relations' ? 'Relaciones' : mode === 'observatory' ? 'Observatorio nacional' : mode === 'laboratory' ? 'Laboratorio' : 'Cuaderno'}`
  }, [mode])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        state().dialog ||
        e.altKey ||
        e.repeat ||
        document.querySelector('.ob-dialog [role="dialog"],.ob-dialog[role="dialog"]')
      )
        return
      const editing =
        e.target instanceof HTMLElement &&
        e.target.matches(
          'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]),select,textarea,[contenteditable="true"]',
        )
      const cmd = e.ctrlKey || e.metaKey
      const plain = !state().suppressShortcuts && !editing && !cmd
      if ((cmd && e.key.toLowerCase() === 'k') || (plain && e.key === '/')) {
        e.preventDefault()
        if (state().scene.mode !== 'atlas' || state().data.directoryOnly) {
          search.current = true
          go('atlas')
        } else document.querySelector<HTMLInputElement>('#atlas-search')?.focus()
      }
      if (cmd && e.key.toLowerCase() === 's') {
        e.preventDefault()
        modal('save')
      }
      if (plain && e.key === '?') modal('help')
      if (plain && e.key.toLowerCase() === 't' && state().scene.mode === 'atlas') panel('table')
      if (e.key === 'Escape') {
        if (editing) {
          ;(e.target as HTMLElement).blur()
          return
        }
        if (state().panel) panel(null)
        else if (state().scene.mode === 'atlas' && state().scene.focus) change({ focus: null })
        else if (state().scene.mode === 'atlas' && state().scene.profile) change({ profile: false })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <div className={`app ${mode}`}>
      <Screen key={mode}>
        <Suspense
          fallback={
            <main className="startup">
              <Loading>Abriendo sección…</Loading>
            </main>
          }
        >
          {needsAssets ? (
            <LoadAtlas />
          ) : mode === 'observatory' ? (
            <ObservatoryDesk />
          ) : mode === 'laboratory' ? (
            <LaboratoryDesk />
          ) : mode === 'relations' ? (
            <RelationsDesk />
          ) : mode === 'compare' ? (
            <Compare />
          ) : mode === 'book' ? (
            <Notebook />
          ) : (
            <Atlas />
          )}
        </Suspense>
      </Screen>
      <Dialogs pending={deferred && showInventory ? <LoadAtlas inline /> : undefined} />
      <Toast />
    </div>
  )
}
