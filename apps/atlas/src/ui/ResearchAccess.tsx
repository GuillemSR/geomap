import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, Database, RefreshCw } from 'lucide-react'
import { loadManifest } from '../lib/data'
import { encodeScene, publicScene, type Scene } from '../lib/scene'
import { go, useAtlas } from '../lib/store'
import { portable } from '../lib/embedded'
import './research-access.css'

type Check = 'checking' | 'missing' | 'failed' | 'same' | { target: string }

// Opening a statistical link against an older snapshot must not silently change its edition.
// Only offer the switch when a different, compatible default is actually installed.
export function ResearchAccess() {
  const revision = useAtlas((s) => s.data.manifest.revision)
  const scene = useAtlas((s) => s.scene)
  return <AccessSheet scene={scene} revision={revision} leave={() => go('atlas')} />
}

type AccessProps = {
  scene: Scene
  revision: string
  leave: () => void
  retry?: () => void
}

export function AccessSheet({ scene, revision, leave, retry }: AccessProps) {
  const lab = scene.mode === 'laboratory'
  const goods = lab && scene.lab.panel === 'goods'
  const label = lab ? 'el Laboratorio' : 'el Observatorio'
  const [check, setCheck] = useState<Check>('checking')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    loadManifest().then(
      (current) => {
        if (!live) return
        const has = (key: string) => /^[a-f0-9]{64}$/.test(current.files[key] ?? '')
        if (!has('ob-catalog') || (goods && !has('ob-hs22'))) setCheck('missing')
        else if (current.revision === revision) setCheck('same')
        else setCheck({ target: current.revision })
      },
      () => {
        if (live) setCheck('failed')
      },
    )
    return () => {
      live = false
    }
  }, [revision, goods, attempt])

  const match = typeof check === 'object' ? check.target : undefined
  return (
    <main className="research-access" aria-labelledby="access-title">
      <section>
        <div className="access-kicker">
          <Database aria-hidden="true" size={16} /> Edición de investigación
        </div>
        <h1 id="access-title">{lab ? 'Laboratorio' : 'Observatorio nacional'}</h1>
        <p>
          {retry ? (
            <>
              No se pudo abrir la edición <code>{revision}</code>. Las vistas guardadas permanecen en este
              dispositivo.
            </>
          ) : (
            <>
              La edición <code>{revision}</code> no incluye las tablas de esta consulta.
            </>
          )}
        </p>
        <div aria-live="polite" aria-atomic="true">
          {check === 'checking' && <p>Comprobando la edición instalada…</p>}
          {check === 'same' && (
            <p>Es la edición instalada. Comprueba los archivos y reintenta la lectura.</p>
          )}
          {check === 'failed' && (
            <p role="alert">
              No se pudo leer la edición instalada. Puedes volver a intentarlo sin salir de la consulta.
            </p>
          )}
          {match && (
            <div className="access-found">
              <strong>
                Consulta disponible en <code>{match}</code>
              </strong>
              <p>
                Se conservarán los filtros de la consulta. Las cifras y las fuentes corresponderán a la
                edición que abras.
              </p>
            </div>
          )}
          {check === 'missing' && (
            <div className="access-help">
              <h2>
                <BookOpen aria-hidden="true" size={17} /> Cómo activar los datos
              </h2>
              <p>
                Para consultar {label}, extrae el ZIP de escritorio de GeoMap 6 con los datos de
                investigación. Sigue los pasos de <code>LEEME.txt</code>.
              </p>
              {!portable && (
                <details open={import.meta.env.DEV}>
                  <summary>Si trabajas con el código fuente</summary>
                  <p>En la raíz del proyecto, indica la ruta de tu ZIP de escritorio.</p>
                  <pre>npm run restore:research -- /ruta/GeoMap.zip --all</pre>
                  <p>También puedes generar la edición con Python 3.12 y acceso a Internet.</p>
                  <pre>npm run setup:research</pre>
                  <p>
                    Al terminar, pulsa «Comprobar edición». Si usas un sitio compilado, primero ejecuta{' '}
                    <code>npm run build</code>.
                  </p>
                </details>
              )}
            </div>
          )}
        </div>
        <div className="access-actions">
          {match ? (
            <a
              className="primary"
              href={encodeScene(publicScene(scene), match, location.href)}
              onClick={(event) => {
                if (!portable || !retry || event.ctrlKey || event.metaKey || event.shiftKey) return
                event.preventDefault()
                history.pushState(null, '', event.currentTarget.href)
                retry()
              }}
            >
              Abrir {label} <ArrowRight size={16} aria-hidden="true" />
            </a>
          ) : check === 'same' ? (
            <button type="button" className="primary" onClick={retry ?? (() => location.reload())}>
              Reintentar
            </button>
          ) : !portable || check === 'failed' ? (
            <button
              type="button"
              className="primary"
              disabled={check === 'checking'}
              onClick={() => {
                setCheck('checking')
                setAttempt((n) => n + 1)
              }}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Comprobar edición
            </button>
          ) : null}
          {retry && check !== 'same' && (
            <button type="button" className="secondary" onClick={retry}>
              Reintentar
            </button>
          )}
          <button type="button" className="secondary" onClick={leave}>
            Volver al atlas
          </button>
        </div>
      </section>
    </main>
  )
}
