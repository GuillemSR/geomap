import { useRef, useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import type { EditionView } from './reader'
import { citation } from './evidence'
import { Layer } from './Picker'
import { downloadNote } from './download'

export function Citation({
  view,
  revision,
  close,
}: {
  view: EditionView
  revision: string
  close: () => void
}) {
  const [state, setState] = useState<'ready' | 'copied' | 'select'>('ready')
  const box = useRef<HTMLTextAreaElement>(null)
  const content = citation(view, revision)
  const Label = state === 'copied' ? Check : Copy
  async function copy() {
    try {
      await navigator.clipboard.writeText(content)
      setState('copied')
    } catch {
      box.current?.focus()
      box.current?.select()
      setState('select')
    }
  }
  return (
    <Layer title="Citar esta vista" subtitle="Observatorio nacional" close={close}>
      <p className="ob-citation-help">
        El texto recoge la selección, su fecha y las fuentes de la edición abierta.
      </p>
      <textarea
        ref={box}
        readOnly
        aria-label="Texto de la cita"
        className="ob-citation"
        value={content}
      />
      <div className="ob-row ob-citation-actions">
        <small role="status">
          {state === 'copied'
            ? 'Cita copiada.'
            : state === 'select'
              ? 'Texto seleccionado. Pulsa Ctrl+C o ⌘C para copiar.'
              : ''}
        </small>
        <div className="ob-actions">
          <button
            type="button"
            className="ob-action"
            onClick={() => downloadNote(content, view.q.area, revision)}
          >
            <Download size={15} />
            TXT
          </button>
          <button type="button" className="ob-action emph" onClick={() => void copy()}>
            <Label size={15} />
            Copiar cita
          </button>
        </div>
      </div>
    </Layer>
  )
}
