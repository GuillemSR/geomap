import { portable, localDownloads } from './lib/embedded'
import { createRoot } from 'react-dom/client'
import { loadCatalogue } from './lib/data'
import { readStart, sessionKey } from './lib/scene'
import { start } from './lib/store'
import { prepareSearch, startIndex } from './lib/searchClient'
import { gasSeries } from './relations/gasContrast'
import { ownershipTables } from './relations/launch'
import { App } from './App'
import { prepareScreen } from './screens'
import { loadEngine } from './map/engine'
import { Brand, Loading } from './ui/common'
import './base.css'

if (portable) localDownloads()
const root = createRoot(document.getElementById('root')!)
function openDefault() {
  try {
    localStorage.removeItem(sessionKey)
  } catch {
    /* storage can be unavailable */
  }
  if (portable) {
    history.replaceState(null, '', location.href.split('#')[0])
    void boot()
  } else location.replace('/')
}

async function boot() {
  const entry = readStart()
  if (entry.scene.mode === 'atlas') prepareSearch()
  root.render(
    <main className="startup">
      <Brand inert />
      <Loading />
    </main>,
  )
  try {
    const { mode, relations } = entry.scene
    const tables: string[] = []
    if (mode === 'relations' && (relations.tab === 'trade' || relations.tab === 'exposure')) {
      tables.push('market', 'trade-' + relations.product)
      const gas = gasSeries(relations)
      if (gas) tables.push(gas)
      if (relations.tab === 'exposure' && relations.year >= 2022) tables.push('assembly')
    }
    if (mode === 'relations' && relations.tab === 'ownership')
      tables.push(...ownershipTables(relations.sector))
    const statistics = mode === 'laboratory' || mode === 'observatory'
    if (statistics) {
      const { watch, lab } = entry.scene
      if (mode === 'laboratory' && lab.panel === 'goods') {
        tables.push('ob-hs22', 'ob-hs-m-' + lab.goods.market.toLowerCase())
      } else {
        tables.push('ob-catalog', 'ob-latest-country', 'ob-towns')
        if (mode === 'observatory') {
          tables.push('ob-s-' + watch.id)
          if (watch.area.startsWith('M') && watch.area.length === 6) tables.push('ob-latest-town')
          if (watch.section === 'cross' && watch.against) tables.push('ob-s-' + watch.against)
          if (watch.section === 'age') {
            const world =
              watch.area === 'ESP' ? watch.ageSource === 'world' : /^[A-Z]{3}$/.test(watch.area)
            tables.push(world ? 'ob-pyramid-world' : 'ob-pyramid-spain')
          }
        }
      }
    }
    const catalogue = loadCatalogue(
      entry.revision,
      tables,
      mode === 'atlas' ? startIndex : undefined,
      statistics,
    )
    if (!statistics) void loadEngine().catch(() => undefined)
    prepareScreen(mode)
    const data = await catalogue
    start(data, entry.scene, 'error' in entry ? entry.error : undefined)
    root.render(<App />)
  } catch {
    if (entry.revision && (entry.scene.mode === 'observatory' || entry.scene.mode === 'laboratory')) {
      const recovery = await import('./ui/ResearchAccess').catch(() => undefined)
      if (recovery) {
        const { AccessSheet } = recovery
        root.render(
          <div className={'app ' + entry.scene.mode}>
            <header className="topbar">
              <Brand inert />
            </header>
            <AccessSheet
              scene={entry.scene}
              revision={entry.revision}
              leave={openDefault}
              retry={() => void boot()}
            />
          </div>,
        )
        return
      }
    }
    root.render(
      <main className="startup">
        <Brand inert />
        <h1>La edición no está disponible</h1>
        <p>
          {entry.revision
            ? `No se ha podido abrir la edición ${entry.revision}.`
            : 'No se han podido verificar los datos.'}{' '}
          Las vistas guardadas permanecen en este dispositivo.
        </p>
        <button className="primary" onClick={() => void boot()}>
          Reintentar
        </button>
        {entry.revision && (
          <button className="secondary" onClick={openDefault}>
            Abrir la edición disponible
          </button>
        )}
      </main>,
    )
  }
}
void boot()
