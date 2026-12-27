import { LoaderCircle, X } from 'lucide-react'
import { go, modal, notify, saveEntries, setUI, useAtlas } from '../lib/store'
import { useEffect } from 'react'
const mark =
  (typeof document !== 'undefined' &&
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href) ||
  '/marca.webp'

export function Brand({ book = false, inert = false }: { book?: boolean; inert?: boolean }) {
  const inner = (
    <>
      <img src={book ? '/rosa.webp' : mark} alt="" />
      GeoMap
    </>
  )
  if (inert) return <span className="brand">{inner}</span>
  return (
    <button className="brand" onClick={() => go('atlas')} title="Volver a Explorar">
      {inner}
    </button>
  )
}
export function Loading({ children = 'Preparando el atlas…' }: { children?: string }) {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" />
      {children}
    </div>
  )
}
export function Close({ label = 'Cerrar', onClick }: { label?: string; onClick: () => void }) {
  return (
    <button className="icon-btn" type="button" onClick={onClick} aria-label={label} title={label}>
      <X />
    </button>
  )
}
export function Toast() {
  const message = useAtlas((s) => s.message)
  useEffect(() => {
    if (!message) return
    const handle = window.setTimeout(() => setUI({ message: undefined }), message.action ? 8500 : 5000)
    return () => window.clearTimeout(handle)
  }, [message])
  if (!message) return null
  return (
    <div className="toast" role="status">
      {message.text}
      {message.action === 'library' && (
        <button
          className="text-button"
          onClick={() => {
            setUI({ message: undefined })
            modal('library')
          }}
        >
          Ver mis vistas
        </button>
      )}
      {message.action === 'undo' && (
        <button
          className="text-button"
          onClick={async () => {
            const restore = message.restore
            if (!restore) return
            setUI({ message: undefined })
            const error = await saveEntries((current) => {
              if (current.some((entry) => entry.id === restore.item.id))
                return 'Esta vista ya está en el cuaderno.'
              const index = current.findIndex((entry) => entry.id === restore.before)
              const entries = [...current]
              entries.splice(index < 0 ? entries.length : index, 0, restore.item)
              return entries
            })
            if (error) notify(error)
          }}
        >
          Deshacer
        </button>
      )}
      <Close label="Cerrar aviso" onClick={() => setUI({ message: undefined })} />
    </div>
  )
}
