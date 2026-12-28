import { change, state, useAtlas } from '../lib/store'
import { observe, openLatest, toAtlas, toTrade } from '../lib/statistics'
import { StatisticsHeader } from '../ui/Statistics'
import { Laboratory } from './Laboratory'
export function LaboratoryDesk() {
  const manifest = useAtlas((s) => s.data.manifest)
  const query = useAtlas((s) => s.scene.lab)
  return (
    <>
      <StatisticsHeader />
      {manifest.files['ob-catalog'] ? (
        <Laboratory
          manifest={manifest}
          query={query}
          write={(patch) =>
            change(
              { lab: { ...state().scene.lab, ...patch } },
              (!patch.goods || patch.goods.filter === state().scene.lab.goods.filter) &&
                ((patch.change === undefined && patch.offset === undefined) || !!patch.study),
            )
          }
          openAtlas={toAtlas}
          openObservatory={observe}
          openRelations={(area, peer, year) => void toTrade(area, peer, year)}
        />
      ) : (
        <main className="startup">
          <p>Esta edición es anterior al Laboratorio.</p>
          <button className="primary" onClick={openLatest}>
            Abrir el Observatorio actual
          </button>
        </main>
      )}
    </>
  )
}
