import { Map } from '../../portable/canvas.js'
import { InteractiveMap } from './MapView'
import type { ChartProps } from './geography'
import type { Driver } from './renderer'

const driver: Driver = { id: 'canvas', Map }

export default function CanvasView(props: ChartProps) {
  return <InteractiveMap driver={driver} chart={props} />
}
