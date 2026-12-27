import { useState } from 'react'
import { ArrowRight, FileJson, FileText, Printer } from 'lucide-react'
import { portable } from '../lib/embedded'
import { useAtlas } from '../lib/store'
import { asFile, exportViews } from '../lib/exports'
import { printReport } from '../lib/report'

export function Publish() {
  const data = useAtlas((s) => s.data)
  const all = useAtlas((s) => s.entries)
  const ids = useAtlas((s) => s.packetIds)
  const collection = (ids ?? []).flatMap((id) => all.filter((t) => t.id === id))
  const [title, setTitle] = useState('')
  const [introduction, describe] = useState('')
  const [includeLinks, links] = useState(false)
  const [notes, include] = useState(false)
  const [busy, working] = useState(false)
  const [status, tell] = useState('')
  const write = async (kind: string) => {
    working(true)
    tell('Comprobando las ediciones guardadas…')
    try {
      const cover = { title: title.trim(), introduction: introduction.trim(), includeLinks }
      if (kind === 'json') exportViews(collection, notes)
      else if (kind === 'print') await printReport(data, collection, notes, false, cover)
      else {
        const { dossier } = await import('./dossier')
        const report = await dossier(data, collection, notes, cover)
        asFile(report, 'geomap-informe' + (notes ? '-privado' : '') + '.html')
      }
      tell(
        kind === 'print'
          ? 'Documento preparado para imprimir.'
          : 'Archivo preparado con ' +
              collection.length +
              ' ' +
              (collection.length === 1 ? 'vista.' : 'vistas.'),
      )
    } catch (e) {
      tell(e instanceof Error ? e.message : 'No se pudo preparar el archivo.')
    } finally {
      working(false)
    }
  }
  const options = [
    {
      id: 'web',
      name: 'Informe navegable · HTML',
      Icon: FileText,
      note: 'Se abre sin conexión. Incluye fuentes y consultas recuperables en JSON.',
    },
    {
      id: 'print',
      name: 'Imprimir o guardar en PDF',
      Icon: Printer,
      note: 'Un apartado por vista, con edición, resultados y referencias.',
    },
    {
      id: 'json',
      name: 'Trasladar consultas · JSON',
      Icon: FileJson,
      note: 'Una copia para importar en Mis vistas de GeoMap.',
    },
  ]
  const incomplete = collection.length !== (ids?.length ?? 0) || !collection.length
  return (
    <>
      <p className="dialog-intro">Se incluyen los títulos y las consultas en el orden de selección.</p>
      <ol className="pub-items" tabIndex={0} aria-label="Vistas incluidas en el informe">
        {collection.map((v) => (
          <li key={v.id}>{v.title}</li>
        ))}
      </ol>
      <details className="pub-cover">
        <summary>Personalizar informe · HTML y PDF</summary>
        <label className="form-row">
          Título del informe
          <input
            disabled={busy}
            maxLength={96}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={collection.length === 1 ? collection[0].title : 'Cuaderno de investigación'}
          />
        </label>
        <label className="form-row">
          Introducción pública
          <textarea
            disabled={busy}
            rows={3}
            maxLength={500}
            value={introduction}
            placeholder="Explica la pregunta, el alcance y las conclusiones."
            onChange={(e) => describe(e.target.value)}
          />
        </label>
        {!portable && (
          <label className="check">
            <input
              type="checkbox"
              checked={includeLinks}
              onChange={(e) => links(e.target.checked)}
              disabled={busy}
            />
            Incluir enlaces a esta instalación
          </label>
        )}
        <p className="privacy">
          La portada se publica aunque excluyas las notas. El JSON solo conserva las vistas.
          {includeLinks && ' Los enlaces incluyen la dirección de este servidor.'}
        </p>
      </details>
      <label className="check">
        <input
          type="checkbox"
          checked={notes}
          onChange={(e) => include(e.target.checked)}
          disabled={busy}
        />
        Incluir contenido privado
      </label>
      <p className="privacy">
        {notes
          ? 'Incluye notas, salvedades, proyectos, etiquetas, estado y anotaciones.'
          : 'Se excluyen notas, anotaciones, etiquetas y demás campos privados.'}
      </p>
      {incomplete ? (
        <p className="notice" role="alert">
          La selección ha cambiado. Vuelve a elegir las vistas del informe.
        </p>
      ) : (
        <div className="export-options">
          {options.map(({ id, name, Icon, note }) => (
            <button key={id} onClick={() => void write(id)} disabled={busy}>
              <Icon />
              <span>
                {name}
                <small>{note}</small>
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
      )}
      {status && (
        <p role="status" className="notice">
          {status}
        </p>
      )}
    </>
  )
}
