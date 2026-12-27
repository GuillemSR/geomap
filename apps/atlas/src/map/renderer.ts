import { create } from 'zustand'
import { prefersCanvas, rendererKey } from '../lib/opening'
import { portable } from '../lib/embedded'
import type { Map as GLMap, MapOptions } from 'maplibre-gl'

// Public operations used by both renderers. Only the base map is exchanged.
// Markers, data, selection, zoom, camera and exported legends stay in the app.
export type BaseMap = Pick<
  GLMap,
  | 'getContainer'
  | 'getCanvas'
  | 'getCenter'
  | 'getBounds'
  | 'getZoom'
  | 'on'
  | 'resize'
  | 'isMoving'
  | 'loaded'
  | 'remove'
  | 'getLayer'
  | 'getLayoutProperty'
  | 'setLayoutProperty'
  | 'setFilter'
  | 'queryRenderedFeatures'
  | 'jumpTo'
  | 'easeTo'
  | 'zoomTo'
> & {
  keyboard: Pick<GLMap['keyboard'], 'disableRotation'>
  touchZoomRotate: Pick<GLMap['touchZoomRotate'], 'disableRotation'>
}

type Renderer = 'canvas' | 'webgl'
export type Driver = {
  id: Renderer
  Map: new (options: MapOptions) => BaseMap
  retry?: () => void
}

// A display preference belongs to this browser, never to the saved analysis.
export const useRenderer = create<Renderer>(() => (portable || prefersCanvas() ? 'canvas' : 'webgl'))
export function setRenderer(id: Renderer) {
  if (portable || id === useRenderer.getState()) return
  useRenderer.setState(id, true)
  try {
    localStorage.setItem(rendererKey, id)
  } catch {
    // Switching the renderer still works for the life of this tab.
  }
}
