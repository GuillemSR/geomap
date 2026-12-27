import { StatisticsLinks } from '../ui/Statistics'
import { SectionButton } from '../ui/SectionButton'
import {
  Bookmark,
  Waypoints,
  Download,
  LibraryBig,
  BookOpenText,
  ArrowLeftRight,
  GitFork,
  Gauge,
  ChevronRight,
  Zap,
  History,
  Share2,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Brand } from '../ui/common'
import { go, modal, relate, useAtlas } from '../lib/store'
import { encodeScene } from '../lib/scene'
import { titles, entryEdition, startRelations } from './config'
import type { Tab } from './config'
import { Corridor } from '../corridors/Corridor'
import { switchRelationTab } from './launch'
import { Trade } from './Trade'
import { Energy } from './Energy'
import { Ownership } from './Ownership'
import './relations.css'

const icons = {
  trade: ArrowLeftRight,
  energy: Zap,
  ownership: GitFork,
  exposure: Gauge,
  corridor: Waypoints,
}
export function RelationsDesk() {
  const scene = useAtlas((s) => (s.data.manifest.files.market ? null : s.scene))
  const current = useAtlas((s) => s.data.manifest)
  const tab = useAtlas((s) => s.scene.relations.tab)
  const energy = useAtlas((s) => s.scene.relations.energy)
  const simulation = useAtlas((s) => s.scene.relations.simulation)
  const viewport = useRef<HTMLElement>(null)
  useEffect(() => {
    viewport.current?.scrollTo(0, 0)
  }, [tab, energy, simulation])
  return (
    <>
      <header className="topbar analysis-header relations-header">
        <Brand />
        <span className="separator" />
        <nav aria-label="Secciones">
          <button onClick={() => go('atlas')}>Explorar</button>
          <SectionButton section="compare">Comparar</SectionButton>
          <button aria-current="page" onClick={() => viewport.current?.scrollTo(0, 0)}>
            Relaciones
          </button>
          <StatisticsLinks />
          <SectionButton section="book">Cuaderno</SectionButton>
        </nav>
        <span className="spacer" />
        <button className="action" aria-label="Fuentes y método" onClick={() => modal('sources')}>
          <BookOpenText />
          <span>Fuentes</span>
        </button>
        <button
          className="icon-btn"
          title="Mis vistas"
          aria-label="Mis vistas"
          onClick={() => modal('library')}
        >
          <LibraryBig />
        </button>
        <button
          className="icon-btn"
          title="Compartir vista"
          aria-label="Compartir vista"
          onClick={() => modal('share')}
        >
          <Share2 />
        </button>
        <button
          className="icon-btn"
          title="Guardar vista"
          aria-label="Guardar vista"
          onClick={() => modal('save')}
        >
          <Bookmark />
        </button>
        <button className="action" onClick={() => modal('export')}>
          <Download />
          Exportar
        </button>
      </header>
      {!scene ? (
        <>
          <nav className="rd-tabs" aria-label="Análisis de relaciones">
            {(Object.keys(titles) as Tab[])
              .filter((t) => t !== 'corridor' || current.files.corridors)
              .map((id) => {
                const Icon = icons[id]
                return (
                  <button
                    key={id}
                    onClick={() => switchRelationTab(id)}
                    aria-current={tab === id ? 'page' : undefined}
                  >
                    <Icon />
                    {titles[id]}
                  </button>
                )
              })}
            <span className="spacer" />
            <button onClick={() => relate(startRelations)} title="Restablecer las vistas de Relaciones">
              <History />
              Restablecer
            </button>
          </nav>
          <main ref={viewport} className="rd-main">
            <h1 className="sr-only">Relaciones · {titles[tab]}</h1>
            {tab === 'corridor' ? (
              <Corridor />
            ) : tab === 'energy' ? (
              <Energy />
            ) : tab === 'ownership' ? (
              <Ownership />
            ) : (
              <Trade />
            )}
          </main>
        </>
      ) : (
        <main className="rd-prior">
          <h1>Relaciones requiere una edición más reciente</h1>
          <p>La edición {current.revision} se conserva para poder reproducir tus análisis anteriores.</p>
          <a href={encodeScene(scene, entryEdition, location.href)}>
            Abrir la edición con Relaciones <ChevronRight />
          </a>
        </main>
      )}
    </>
  )
}
