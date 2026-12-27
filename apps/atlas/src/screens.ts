import type { Mode } from './lib/scene'
import { prepared } from './lib/prepared'

// Start the requested screen while reading its catalogue, without downloading
// the other workspaces during an Atlas session.
export const screens = {
  observatory: prepared<object>(() =>
    import('./observatory/Desk').then((m) => ({ default: m.ObservatoryDesk })),
  ),
  laboratory: prepared<object>(() =>
    import('./laboratory/Desk').then((m) => ({ default: m.LaboratoryDesk })),
  ),
  book: prepared<object>(() => import('./notebook/Notebook').then((m) => ({ default: m.Notebook }))),
  relations: prepared<object>(() =>
    import('./relations/RelationsDesk').then((m) => ({ default: m.RelationsDesk })),
  ),
  compare: prepared<object>(() => import('./compare/Compare').then((m) => ({ default: m.Compare }))),
}
export function prepareScreen(mode: Mode) {
  if (mode !== 'atlas') void screens[mode].preload().catch(() => undefined)
}
