import 'maplibre-gl/dist/maplibre-gl.css'
import { Map, addProtocol } from 'maplibre-gl'
import { Protocol } from 'pmtiles'
import { InteractiveMap } from './MapView'
import type { ChartProps } from './geography'
import type { Driver } from './renderer'

// Replace a rejected header promise on retry. One header is shared across
// visible tiles and across both maps of a year-on-year comparison.
function installProtocol() {
  addProtocol('pmtiles', new Protocol().tile)
}
installProtocol()

const driver: Driver = { id: 'webgl', Map, retry: installProtocol }

export default function WebGLView(props: ChartProps) {
  return <InteractiveMap driver={driver} chart={props} />
}
