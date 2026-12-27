import type { Dialog } from '../lib/store'
import { CoverageBrowser } from '../corridors/Inventory'
import { CaseBook } from '../notebook/CaseBook'
import { Publish } from '../notebook/Publish'
import { portable } from '../lib/embedded'
import { useRef, useState } from 'react'
import { ContrastBrowser } from '../research/Contrast'
import {
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Download,
  FileJson,
  Image,
  Printer,
  Sheet,
} from 'lucide-react'
import { modal, state, useAtlas } from '../lib/store'
import { encodeScene, publicScene, fixedScene } from '../lib/scene'
import { sceneTitle } from '../lib/evidence'
import { isBalance } from '../corridors/snapshot'
import { asFile, csv, exportRows, exportViews, makeEntry, printReport, renderMap } from '../lib/exports'
import { number } from '../lib/model'
import { Sources } from './Sources'
import { Reader } from '../notebook/Reader'
import { SaveView, Library } from '../notebook/Library'

function Share() {
  const data = useAtlas((s) => s.data)
  const scene = useAtlas((s) => s.scene)
  const bounds = useAtlas((s) => s.bounds)
  const value = encodeScene(publicScene(fixedScene(scene, bounds)), data.manifest.revision, location.href)
  const [copied, result] = useState('')
  const input = useRef<HTMLInputElement>(null)
  if (portable)
    return (
      <>
        <p className="dialog-intro">
          La vista está en tu copia local de GeoMap. Guarda un archivo JSON para abrirla en otra copia que
          incluya esta edición. Las notas privadas permanecen en tu cuaderno.
        </p>
        <div className="dialog-actions">
          <button className="secondary" onClick={() => modal('save')}>
            <Bookmark />
            Guardar vista
          </button>
          <button
            className="primary"
            onClick={() => {
              exportViews(
                [
                  makeEntry(
                    sceneTitle(data, scene).slice(0, 96),
                    scene,
                    data.manifest.revision,
                    '',
                    '',
                    bounds,
                  ),
                ],
                false,
              )
              result('Vista descargada.')
            }}
          >
            <Download />
            Descargar vista · JSON
          </button>
        </div>
        <p role="status" className="share-status">
          {copied}
        </p>
      </>
    )
  return (
    <>
      <p className="dialog-intro">
        El enlace abre esta vista con su edición, filtros y encuadre. Las notas privadas permanecen en el
        cuaderno local.
      </p>
      <div className="share-field">
        <input
          ref={input}
          className="field"
          readOnly
          aria-label="Enlace a la vista"
          value={value}
          onFocus={(e) => e.target.select()}
        />
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              result('Enlace copiado.')
            } catch {
              input.current?.focus()
              input.current?.select()
              result('Usa Ctrl+C o ⌘C para copiar el enlace seleccionado.')
            }
          }}
        >
          {copied === 'Enlace copiado.' ? <Check /> : <Copy />}Copiar enlace
        </button>
      </div>
      <p role="status" className="share-status">
        {copied}
      </p>
      <p className="privacy">
        Quien lo reciba necesitará acceso a esta instalación de GeoMap. Copiar el enlace no publica nada.
      </p>
      <div className="dialog-actions">
        <button className="secondary" onClick={() => modal('save')}>
          <Bookmark />
          Guardar vista
        </button>
        <button className="secondary" onClick={() => modal('export')}>
          Exportar archivos
          <ArrowRight />
        </button>
      </div>
    </>
  )
}

function Export() {
  const data = useAtlas((s) => s.data),
    scene = useAtlas((s) => s.scene)
  const [busy, working] = useState(false)
  const [message, tell] = useState('')
  const title = sceneTitle(data, scene)
  const row = makeEntry(title.slice(0, 96), scene, data.manifest.revision, '', '', state().bounds)
  const group = useAtlas((s) =>
    s.panel === 'table' && s.scene.mode === 'atlas' ? s.tableRows : undefined,
  )
  const act = async (kind: string) => {
    working(true)
    tell('')
    try {
      const prefix = `geomap-${scene.mode}-${data.manifest.revision}`
      if (kind === 'csv') {
        const rows = await exportRows(data, scene, state().bounds, group)
        if (rows.length < 2) {
          tell('Esta consulta no contiene filas para exportar.')
          return
        }
        asFile(new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' }), prefix + '.csv')
        tell(`CSV preparado con ${number(rows.length - 1)} ${rows.length === 2 ? 'fila' : 'filas'}.`)
      } else if (kind === 'json') {
        exportViews([row], false)
        tell('Vista preparada para importar en otro cuaderno.')
      } else if (kind === 'png') {
        asFile(await renderMap(data, scene, state().bounds), prefix + '.png')
        tell(
          isBalance(scene)
            ? 'Balance diario preparado con supuestos y fuentes.'
            : 'Imagen preparada con escala y atribución.',
        )
      } else await printReport(data, [row], false, true)
    } catch (error) {
      tell(error instanceof Error ? error.message : 'No se ha podido generar este archivo.')
    } finally {
      working(false)
    }
  }
  const options = [
    {
      key: 'csv',
      icon: Sheet,
      title: 'Datos · CSV',
      note: group
        ? `${number(group.length)} filas de la tabla, en el orden actual`
        : 'Resultados de la consulta con unidades y fuentes',
    },
    {
      key: 'png',
      icon: Image,
      title: isBalance(scene) ? 'Balance diario · PNG' : 'Mapa · PNG',
      note: isBalance(scene)
        ? 'Gráfico con totales, supuestos, balance y fuentes'
        : 'Encuadre actual con símbolos, escala y créditos',
    },
    {
      key: 'json',
      icon: FileJson,
      title: 'Vista · JSON',
      note: 'Copia de esta consulta sin notas privadas',
    },
    {
      key: 'print',
      icon: Printer,
      title: 'Imprimir o guardar en PDF',
      note: 'Resumen con fecha, fuentes y enlace a la vista',
    },
  ]
  return (
    <>
      <p className="dialog-intro">{title}</p>
      <div className="export-options">
        {options.map((o) => (
          <button key={o.key} disabled={busy} onClick={() => void act(o.key)}>
            <o.icon />
            <span>
              {o.title}
              <small>{o.note}</small>
            </span>
            <ArrowRight />
          </button>
        ))}
      </div>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <div className="dialog-actions">
        <button className="text-button" onClick={() => modal('share')}>
          {portable ? 'Compartir vista' : 'Compartir enlace'}
          <ArrowRight />
        </button>
      </div>
    </>
  )
}

function Help() {
  return (
    <>
      <p className="dialog-intro">
        Busca puertos, centrales, países, gas o minerales aunque las capas estén desactivadas. Para
        empezar, prueba «Sines», «cobre» o «gas de Argelia».
      </p>
      <dl className="shortcut-list">
        {[
          ['Ctrl K / ⌘ K', 'Ir al buscador global'],
          ['/', 'Buscar desde el atlas'],
          ['↑ / ↓', 'Recorrer las sugerencias'],
          ['Enter', 'Abrir el resultado'],
          ['Mayús + clic', 'Fijar un puerto o central y contrastarlo con otro'],
          ['T', 'Abrir o cerrar la tabla'],
          ['Ctrl S / ⌘ S', 'Guardar la vista'],
          ['Esc', 'Cerrar el último panel'],
          ['?', 'Mostrar la ayuda'],
        ].map(([key, label]) => (
          <div key={key}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
      <p className="dialog-intro">
        Usa la rueda para acercar, arrastra para desplazarte y pulsa en un grupo de puntos para consultar
        sus filas. Con el mapa enfocado funcionan las flechas y las teclas + y −.
      </p>
      <p className="dialog-intro">
        Arrastra el borde de la ficha o de la tabla para cambiar su tamaño. Con el borde enfocado, usa las
        flechas. Pulsa Intro o haz doble clic para recuperar el tamaño inicial.
      </p>
      <div className="fact-note">
        En el caso Sines se aíslan dos registros. En «Capas» puedes pasar al inventario completo. Los
        filtros de tecnología, potencia y año solo afectan a las centrales.
      </div>
    </>
  )
}

export function DialogContent({ kind }: { kind: NonNullable<Dialog> }) {
  return (
    <>
      {' '}
      {kind === 'casebook' ? (
        <CaseBook />
      ) : kind === 'publish' ? (
        <Publish />
      ) : kind === 'coverage' ? (
        <CoverageBrowser />
      ) : kind === 'series' ? (
        <ContrastBrowser />
      ) : kind === 'sources' ? (
        <Sources />
      ) : kind === 'save' ? (
        <SaveView />
      ) : kind === 'library' ? (
        <Library />
      ) : kind === 'reader' || kind === 'examples' ? (
        <Reader examples={kind === 'examples'} />
      ) : kind === 'help' ? (
        <Help />
      ) : kind === 'share' ? (
        <Share />
      ) : (
        <Export />
      )}
    </>
  )
}
