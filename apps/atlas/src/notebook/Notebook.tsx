import { Workbench } from './Workbench'
import { useMemo } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, BookMarked, ExternalLink, Share2 } from 'lucide-react'
import { Brand, Loading } from '../ui/common'
import { Choice } from '../ui/Choice'
import { cameraChanged, change, focusEntity, modal, useAtlas } from '../lib/store'
import { initial } from '../lib/scene'
import { useTable } from '../lib/data'
import type { GasData, MineralData } from '../lib/model'
import { stories, storyContent } from './stories'
import './notebook.css'

import { MapView } from '../map/SafeMap'

export function Notebook() {
  const desk = useAtlas((s) => s.scene.workspace)
  return desk ? <Workbench /> : <Story />
}
function Story() {
  const data = useAtlas((s) => s.data)
  const { story: index, event, storyCamera } = useAtlas((s) => s.scene)
  const entries = useAtlas((s) => s.entries)
  const gas = useTable<GasData>(data.manifest, 'gas', index === 1)
  const minerals = useTable<MineralData>(data.manifest, 'minerals', index === 2)
  const { story, chart, dates, detail } = useMemo(
    () => storyContent(data, gas.data, minerals.data, index, event),
    [data, gas.data, minerals.data, index, event],
  )
  const active = index === 1 ? gas : index === 2 ? minerals : null
  const choose = (i: number) => {
    const story = (i + stories.length) % stories.length
    change({ story, event: story === 0 ? 1 : 0, storyCamera: null })
  }
  const compareStory = () =>
    change({
      mode: 'compare',
      comparison: {
        ...initial.comparison,
        topic: story.topic,
        gasYear: index === 1 ? 2023 + event : 2023,
        showNetwork: index === 1,
        process: index === 2 && event ? 'refinery' : 'mine',
      },
    })
  return (
    <>
      <header className="topbar editorial-header">
        <Brand book />
        <span className="separator" />
        <nav className="crumbs" aria-label="Historias">
          <button onClick={() => modal('library')}>Cuaderno</button>
          <span>/</span>
          <Choice
            label="Historia del cuaderno"
            options={stories.map((s, i) => ({ key: String(i), label: s.name }))}
            value={String(index)}
            onChange={(k) => choose(+k)}
          />
        </nav>
        <span className="spacer" />
        {entries.length > 0 && (
          <button className="action" onClick={() => change({ workspace: true })}>
            Mis investigaciones
          </button>
        )}
        <button className="action" onClick={() => modal('library')}>
          <BookMarked />
          Mis vistas{entries.length > 0 && ` (${entries.length})`}
        </button>
        <button
          className="icon-btn"
          onClick={() => modal('save')}
          aria-label="Guardar vista"
          title="Guardar vista"
        >
          <Bookmark />
        </button>
        <button className="secondary share-story" onClick={() => modal('share')}>
          <Share2 />
          Compartir
        </button>
      </header>
      <main className="book-space">
        <article className="story" key={index}>
          <section>
            <div className="story-eyebrow">
              {story.eyebrow}
              <span>/</span>
              {story.subject}
            </div>
            <h1 className={index === 2 ? 'long-title' : ''}>
              {story.lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </h1>
            <p className="intro">{story.intro}</p>
            <section aria-label="Cronología" className="timeline">
              {story.events.map((eventLabel, i) => (
                <button
                  key={i}
                  aria-pressed={i === event}
                  onClick={() => change({ event: i === 0 ? 0 : 1 })}
                >
                  <span>
                    <b>{dates[i]}</b>
                  </span>
                  <span>{eventLabel}</span>
                </button>
              ))}
            </section>
            <div className="story-detail" aria-live="polite">
              {active?.error ? (
                <button className="link-btn" onClick={active.retry}>
                  Reintentar consulta de datos
                </button>
              ) : (
                detail || <Loading>Leyendo la edición…</Loading>
              )}
            </div>
            <div className="story-links">
              <button className="link-btn" onClick={() => modal('sources')}>
                Consultar las fuentes
              </button>
              <button className="text-button" onClick={compareStory}>
                Comparar <ExternalLink />
              </button>
            </div>
          </section>
          <footer>
            <button onClick={() => choose(index - 1)}>
              <ArrowLeft />
              Historia anterior
            </button>
            <button onClick={() => choose(index + 1)}>
              Siguiente historia
              <ArrowRight />
            </button>
          </footer>
        </article>
        <div className="page-map">
          <MapView
            key={index}
            palette="book"
            catalogue={data}
            camera={storyCamera}
            {...chart}
            onMove={(camera, _, manual) => {
              if (manual) cameraChanged(camera, 'book')
            }}
            onPick={(hit) => {
              const asset = data.byId.get(hit.ids[0])
              if (asset) focusEntity(asset, true)
              else compareStory()
            }}
          />

          <div className="compass" aria-hidden="true">
            <span>N</span>
            <span>O</span>
            <img src="/rosa.webp" alt="" />
            <span>E</span>
            <span>S</span>
          </div>
          <span className="map-footnote">{chart.note}</span>
        </div>
      </main>
    </>
  )
}
