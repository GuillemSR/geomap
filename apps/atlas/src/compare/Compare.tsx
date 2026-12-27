import { StatisticsLinks } from '../ui/Statistics'
import { SectionButton } from '../ui/SectionButton'
import { Bookmark, CalendarDays, Download, History } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { go, modal, useAtlas } from '../lib/store'
import { Brand } from '../ui/common'
import { Choice } from '../ui/Choice'
import { publications, topicOptions } from './compareData'
import { PowerCompare } from './Power'
import { GasCompare } from './Gas'
import { MonthlyCompare } from './Monthly'
import { MineralsCompare } from './Minerals'
import './compare.css'

export function TopicSelect() {
  const topic = useAtlas((s) => s.scene.comparison.topic)
  const monthly = useAtlas((s) => s.data.manifest.files.monthly)
  return (
    <Choice
      label="Tema de comparación"
      options={monthly ? topicOptions : topicOptions.filter((o) => o.key !== 'monthly')}
      value={topic}
      onChange={(value) => go('compare', value as typeof topic)}
      className="comparison-topic"
    />
  )
}
export function Compare() {
  const c = useAtlas((s) => s.scene.comparison)
  const viewport = useRef<HTMLElement>(null)
  useEffect(() => {
    viewport.current?.scrollTo(0, 0)
  }, [c.topic])
  return (
    <>
      <header className="topbar analysis-header">
        <Brand />
        <span className="separator" />
        <nav aria-label="Secciones">
          <button onClick={() => go('atlas')}>Explorar</button>
          <button aria-current="page" onClick={() => viewport.current?.scrollTo(0, 0)}>
            Comparar
          </button>
          <SectionButton section="relations">Relaciones</SectionButton>
          <StatisticsLinks />
          <SectionButton section="book">Cuaderno</SectionButton>
        </nav>
        <span className="spacer" />
        <span className="today">
          <CalendarDays />
          {new Date().toLocaleDateString('sv-SE')}
        </span>
        <button className="action" onClick={() => modal('sources')}>
          <History />
          {publications[c.topic]}
        </button>
        <span className="separator" />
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
      <main className="comparison-body" ref={viewport}>
        {c.topic === 'power' ? (
          <PowerCompare />
        ) : c.topic === 'gas' || c.topic === 'suppliers' ? (
          <GasCompare />
        ) : c.topic === 'monthly' ? (
          <MonthlyCompare />
        ) : (
          <MineralsCompare />
        )}
      </main>
    </>
  )
}
