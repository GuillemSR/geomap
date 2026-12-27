import type { Driver } from '../src/map/renderer'

// The same Canvas adapter powers the standalone HTML and the 2D option
// in the local server. Their archive readers are selected in tiles.js.
export const Map: Driver['Map']
