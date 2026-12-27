import { sourceReferences } from './references'
import { Drivers } from './Drivers'
import { NetworkChange } from './NetworkChange'
import { useState, useEffect } from 'react'
import { ArrowUpRight, ChevronDown, PencilLine, RotateCcw } from 'lucide-react'
import type { SavedView } from '../lib/scene'
import { openView, useAtlas } from '../lib/store'
import { loadCatalogue } from '../lib/data'
import { reportPages } from '../lib/report'
import type { PageContent } from '../lib/report'
import { CopyText } from '../research/Contrast'
import { balanceSnapshot, isBalance } from '../corridors/snapshot'
import { citation, displayDate } from './workspace'
import { difference, formatValue } from './difference'
import type { Difference } from './difference'

export function Reading({
  item,
  tag,
  annotate,
}: {
  item: SavedView
  tag?: string
  annotate?: (q: string) => void
}) {
  const data = useAtlas((s) => s.data)
  const [page, set] = useState<{ item: SavedView; record?: PageContent; picture?: string }>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let live = true
    async function read() {
      const base = item.revision === data.manifest.revision ? data : await loadCatalogue(item.revision)
      const record = await reportPages(base)(item)
      const graph = isBalance(item.scene) ? await balanceSnapshot(base, item.scene) : null
      if (live) set({ item, record, picture: graph?.image.toDataURL('image/png') })
    }
    read().catch(() => {
      if (live) set({ item })
    })
    return () => {
      live = false
    }
  }, [data, item, attempt])
  const p = page?.item === item ? page : undefined
  const record = p?.record
  return (
    <article className="wb-reading">
      {tag && (
        <h3>
          <span>{tag}</span>
          {item.title}
        </h3>
      )}
      <header>
        <span>
          {displayDate(item.date, true)} · <code>{item.revision}</code>
        </span>
        <button onClick={() => openView(item)}>
          Abrir {tag ?? 'vista'}
          <ArrowUpRight />
        </button>
      </header>
      {!p ? (
        <p role="status">Comprobando la edición…</p>
      ) : !record ? (
        <div className="wb-issue">
          <p>
            La edición o alguna tabla no está disponible. Se conserva la consulta sin sustituir sus
            cifras.
          </p>
          <button onClick={() => retry(attempt + 1)}>
            <RotateCcw />
            Reintentar
          </button>
        </div>
      ) : (
        <>
          {record.heading !== item.title && <h4>{record.heading}</h4>}
          {p.picture && (
            <img
              className="wb-graph"
              alt="Interrupción simulada y desglose de compensaciones por día"
              src={p.picture}
            />
          )}
          <ol>
            {record.findings.map((line, i) => (
              <li key={i}>
                <p>{line}</p>
                {annotate && (
                  <button
                    title="Anotar esta evidencia"
                    aria-label={'Anotar resultado ' + (i + 1) + (tag ? ' de ' + tag : '')}
                    onClick={() => annotate((tag ? tag + ' · ' : '') + line)}
                  >
                    <PencilLine />
                  </button>
                )}
              </li>
            ))}
          </ol>
          <p className="wb-limit">{record.limit}</p>
          <div className="wb-citation">
            <CopyText value={citation(item, record)} label={tag ? 'Copiar cita ' + tag : 'Copiar cita'} />
            <details>
              <summary>
                Fuentes ({record.sources.length}) <ChevronDown />
              </summary>
              {record.sources.map((v, i) => (
                <p key={i}>
                  {v}{' '}
                  {sourceReferences(v).map(([label, href]) => (
                    <a key={href} href={href} target="_blank" rel="noopener noreferrer">
                      {label} ↗
                    </a>
                  ))}
                </p>
              ))}
            </details>
          </div>
        </>
      )}
    </article>
  )
}

export function Differences({ left, right }: { left: SavedView; right: SavedView }) {
  const data = useAtlas((s) => s.data)
  const [result, display] = useState<{ a: SavedView; b: SavedView; diff?: Difference }>()
  useEffect(() => {
    let live = true
    async function read() {
      const base = left.revision === data.manifest.revision ? data : await loadCatalogue(left.revision)
      const diff = await difference(base, left, right)
      if (live) display({ a: left, b: right, diff })
    }
    read().catch(() => {
      if (live) display({ a: left, b: right })
    })
    return () => {
      live = false
    }
  }, [data, left, right])
  if (!result || result.a !== left || result.b !== right)
    return <p role="status">Verificando unidades y cobertura…</p>
  const d = result.diff
  return (
    <>
      <section className="wb-difference" tabIndex={0} aria-label="Diferencias entre las vistas">
        {d?.metrics.length ? (
          <table>
            <thead>
              <tr>
                <th>Indicador</th>
                <th>A</th>
                <th>B</th>
                <th>B − A</th>
              </tr>
            </thead>
            <tbody>
              {d.metrics.map((row) => (
                <tr key={row.name}>
                  <th>{row.name}</th>
                  <td>{formatValue(row, 'left')}</td>
                  <td>{formatValue(row, 'right')}</td>
                  <td>{formatValue(row, 'delta')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <p>{d?.reason ?? 'No se ha podido verificar la comparación de las dos ediciones.'}</p>
      </section>
      {d?.breakdown && <Drivers group={d.breakdown} base={left} />}
      {d?.network && <NetworkChange group={d.network} left={left} right={right} />}
    </>
  )
}
