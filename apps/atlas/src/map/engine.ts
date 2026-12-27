import { useRenderer } from './renderer'
import { prepared } from '../lib/prepared'
import type { ChartProps } from './geography'

// Keep the two renderers in independent chunks. A failed WebGL import must
// not prevent the user from opening the map in Canvas, or vice versa.
// Keep a separate loader per entry. A conditional between two import()
// calls can be reduced to a single Vite preload with the wrong dependencies.
export const engines = {
  canvas: prepared<ChartProps>(() => import('./CanvasView')),
  webgl: prepared<ChartProps>(() => import('./WebGLView')),
}
export function loadEngine(renderer = useRenderer.getState()) {
  return engines[renderer].preload()
}
