import { Bookmark, FlaskConical, Landmark, LibraryBig, Share2 } from 'lucide-react'
import { Brand } from './common'
import { SectionButton } from './SectionButton'
import { go, modal, useAtlas } from '../lib/store'

export function StatisticsLinks({ atlas = false }: { atlas?: boolean }) {
  const available = useAtlas((s) => Boolean(s.data.manifest.files['ob-catalog']))
  if (!available) return null
  return (
    <>
      <SectionButton
        section="observatory"
        className={atlas ? 'action' : undefined}
        aria-label="Observatorio"
        title="Observatorio nacional y territorial"
      >
        {atlas && <Landmark />}
        <span>Observatorio</span>
      </SectionButton>
      <SectionButton
        section="laboratory"
        className={atlas ? 'action' : undefined}
        aria-label="Laboratorio"
        title="Laboratorio de investigación"
      >
        {atlas && <FlaskConical />}
        <span>Laboratorio</span>
      </SectionButton>
    </>
  )
}

export function StatisticsHeader() {
  const current = useAtlas((s) => s.scene.mode)
  function top() {
    document.querySelector('.ob-content')?.scrollTo(0, 0)
  }
  return (
    <header className="topbar analysis-header stats-header">
      <Brand />
      <span className="separator" />
      <nav aria-label="Secciones">
        <button type="button" onClick={() => go('atlas')}>
          Explorar
        </button>
        <SectionButton section="compare">Comparar</SectionButton>
        <SectionButton section="relations">Relaciones</SectionButton>
        {current === 'observatory' ? (
          <button type="button" aria-current="page" onClick={top}>
            Observatorio
          </button>
        ) : (
          <SectionButton section="observatory">Observatorio</SectionButton>
        )}
        {current === 'laboratory' ? (
          <button type="button" aria-current="page" onClick={top}>
            Laboratorio
          </button>
        ) : (
          <SectionButton section="laboratory">Laboratorio</SectionButton>
        )}
        <SectionButton section="book">Cuaderno</SectionButton>
      </nav>
      <span className="spacer" />
      <button
        type="button"
        className="icon-btn"
        title="Mis vistas"
        aria-label="Mis vistas"
        onClick={() => modal('library')}
      >
        <LibraryBig />
      </button>
      <button
        type="button"
        className="icon-btn"
        title="Compartir vista"
        aria-label="Compartir vista"
        onClick={() => modal('share')}
      >
        <Share2 />
      </button>
      <button
        type="button"
        className="action"
        title="Guardar vista"
        aria-label="Guardar vista"
        onClick={() => modal('save')}
      >
        <Bookmark />
        <span>Guardar vista</span>
      </button>
    </header>
  )
}
