import { change, state, useAtlas } from '../lib/store'
import { toAtlas, toLab } from '../lib/statistics'
import { StatisticsHeader } from '../ui/Statistics'
import { ResearchAccess } from '../ui/ResearchAccess'
import { Observatory } from './Observatory'
export function ObservatoryDesk() {
  const manifest = useAtlas((s) => s.data.manifest)
  const query = useAtlas((s) => s.scene.watch)
  return (
    <>
      <StatisticsHeader />
      {manifest.files['ob-catalog'] ? (
        <Observatory
          manifest={manifest}
          query={query}
          write={(patch) =>
            change({ watch: { ...state().scene.watch, ...patch } }, patch.filter === undefined)
          }
          openAtlas={toAtlas}
          openLab={toLab}
        />
      ) : (
        <ResearchAccess />
      )}
    </>
  )
}
