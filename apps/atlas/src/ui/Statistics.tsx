import { BookOpen, Bookmark, FlaskConical, Landmark, LibraryBig, Share2 } from 'lucide-react'
import { Brand } from './common'
import { SectionButton } from './SectionButton'
import { go, modal, openCase, useAtlas } from '../lib/store'

export function StatisticsLinks({ atlas = false }: { atlas?: boolean }) {
  const available = useAtlas((s) => Boolean(s.data.manifest.files['ob-catalog']))
  if (!available)
    return atlas ? (
      <SectionButton
        section="observatory"
        className="action"
        aria-label="Observatorio"
        title="Cómo acceder al Observatorio y al Laboratorio"
      >
        <Landmark />
        <span>Observatorio</span>
      </SectionButton>
    ) : null
  return (
    <>
      <SectionButton
        section="observatory"
        className={atlas ? 'action' : 'stats-entry'}
        aria-label="Observatorio"
        title="Observatorio nacional y territorial"
      >
        <Landmark />
        <span>Observatorio</span>
      </SectionButton>
      <SectionButton
        section="laboratory"
        className={atlas ? 'action' : 'stats-entry'}
        aria-label="Laboratorio"
        title="Laboratorio de investigación"
      >
        <FlaskConical />
        <span>Laboratorio</span>
      </SectionButton>
    </>
  )
}

export function StatisticsHeader() {
  const current = useAtlas((s) => s.scene.mode)
  const available = useAtlas((s) => Boolean(s.data.manifest.files['ob-catalog']))
  const guide = useAtlas((s) => {
    if (s.scene.mode === 'laboratory') {
      const { panel, study } = s.scene.lab
      if (panel === 'goods') return 'olive-case'
      if (study === 'water' || study === 'food') return 'water-case'
      if (study === 'taxation' || study === 'debt') return 'fiscal-case'
      if (study === 'population') return 'population-case'
      return 'electric-case'
    }
    const { id, section } = s.scene.watch
    if (
      s.data.manifest.files['ob-s-es-price-index'] &&
      (section === 'purchasing' ||
        id.startsWith('es-price-') ||
        id === 'consumer-prices' ||
        id.startsWith('consumption-') ||
        id.startsWith('es-real-'))
    )
      return 'income-case'
    if (section === 'age' || id.includes('pop') || id.includes('senior')) return 'population-case'
    if (id.includes('tax') || id.includes('debt')) return 'fiscal-case'
    if (id.startsWith('power-') || id.startsWith('es-gen-')) return 'electric-case'
    if (id.includes('water') || id === 'stress') return 'water-case'
    return 'households-case'
  })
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
      {available ? (
        <>
          <button
            type="button"
            className="icon-btn"
            title="Investigaciones guiadas"
            aria-label="Investigaciones guiadas"
            onClick={() => openCase(guide)}
          >
            <BookOpen />
          </button>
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
        </>
      ) : (
        <span className="access-edition">Atlas base</span>
      )}
    </header>
  )
}
