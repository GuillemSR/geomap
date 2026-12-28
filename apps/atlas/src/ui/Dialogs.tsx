import '../notebook/workbench.css'
import { Component, lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { PanelLeft, PanelRight } from 'lucide-react'
import { modal, useAtlas } from '../lib/store'
import { Close, Loading } from './common'
import './dialogs.css'

const DialogContent = lazy(() => import('./DialogContent').then((m) => ({ default: m.DialogContent })))

class Body extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <p role="alert" className="notice">
        No se pudo abrir esta herramienta. Puedes cerrar la ventana y conservar la consulta. Si falta un
        archivo, vuelve a cargar la aplicación.
      </p>
    ) : (
      <Suspense fallback={<Loading>Preparando la herramienta…</Loading>}>{this.props.children}</Suspense>
    )
  }
}

export function Dialogs({ pending }: { pending?: ReactNode }) {
  const kind = useAtlas((s) => s.dialog)
  const editId = useAtlas((s) => s.editId)
  const ref = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const [flip, move] = useState(false)
  const left = useAtlas((s) => s.scene.mode !== 'relations') !== flip
  const titles = {
    casebook: 'Casos de investigación',
    publish: 'Preparar informe',
    coverage: 'Cobertura de la red de gas',
    series: 'Cruce de series de gas',
    sources: 'Fuentes y método',
    save: editId ? 'Editar vista' : 'Guardar vista',
    library: 'Mis vistas',
    reader: 'Cuaderno de investigación',
    examples: 'Cuaderno de ejemplo',
    export: 'Exportar',
    share: 'Compartir vista',
    help: 'Cómo usar el atlas',
  }
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog || !kind) {
      const source = trigger.current
      trigger.current = null
      if (source) {
        const target = source.isConnected
          ? source
          : document.querySelector<HTMLElement>('nav [aria-current="page"]')
        target?.focus({ preventScroll: true })
      }
      return
    }
    if (!trigger.current && document.activeElement instanceof HTMLElement)
      trigger.current = document.activeElement
    dialog.showModal()
    return () => dialog.close()
  }, [kind])
  if (!kind) return null
  return (
    <dialog
      ref={ref}
      data-placement={kind === 'sources' ? (left ? 'left' : 'right') : undefined}
      aria-labelledby="modal-heading"
      className={`dialog dialog-${kind === 'examples' ? 'reader' : kind}`}
      onCancel={(e) => {
        e.preventDefault()
        modal(null)
      }}
      onClick={(e) => {
        if (e.currentTarget === e.target) {
          const b = e.currentTarget.getBoundingClientRect()
          if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
            modal(null)
        }
      }}
    >
      <header className="closeable">
        <h2 id="modal-heading">{titles[kind]}</h2>
        <Close label="Cerrar diálogo" onClick={() => modal(null)} />
        {kind === 'sources' && (
          <button className="source-side" onClick={() => move(!flip)} title="Mover al otro lado">
            {left ? <PanelRight /> : <PanelLeft />}Mover a la {left ? 'derecha' : 'izquierda'}
          </button>
        )}
      </header>
      <div className="dialog-body" key={kind}>
        {pending ?? (
          <Body>
            <DialogContent kind={kind} />
          </Body>
        )}
      </div>
    </dialog>
  )
}
