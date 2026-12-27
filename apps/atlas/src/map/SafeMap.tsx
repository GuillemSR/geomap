import { Component, Suspense, useEffect, useRef, useState } from 'react'
import { Loading } from '../ui/common'
import { engines } from './engine'
import { useRenderer } from './renderer'
import { Alternative } from './Alternative'
import { createRecovery, Recovery } from './recovery'
import type { ChartProps } from './geography'

function Unavailable({ palette, onFallback }: ChartProps) {
  const report = useRef(onFallback)
  useEffect(() => report.current?.(), [])
  const help =
    palette === 'book'
      ? 'La historia y sus referencias siguen disponibles.'
      : 'La tabla y las fuentes siguen disponibles.'
  return (
    <section className="map-download-error" role="status">
      <strong>No se pudo abrir la cartografía</strong>
      <p>{help}</p>
      <div className="map-recovery">
        <Alternative />
        <button className="secondary" type="button" onClick={() => location.reload()}>
          Volver a cargar
        </button>
      </div>
    </section>
  )
}

const views = {
  webgl: engines.webgl.view(Unavailable),
  canvas: engines.canvas.view(Unavailable),
}

// Map assets are optional for the data desk. Keep an unexpected render
// failure inside the map region and offer the same route as a chunk failure.
class MapBoundary extends Component<
  { chart: ChartProps; renderer: keyof typeof views },
  { unavailable: boolean }
> {
  state = { unavailable: false }
  static getDerivedStateFromError() {
    return { unavailable: true }
  }
  render() {
    const { chart, renderer } = this.props
    const Engine = views[renderer]
    return this.state.unavailable ? (
      <Unavailable {...chart} />
    ) : (
      <Suspense fallback={<Loading>Preparando el mapa…</Loading>}>
        <Engine {...chart} />
      </Suspense>
    )
  }
}
export function MapView(props: ChartProps) {
  const renderer = useRenderer()
  const [recovery] = useState(createRecovery)
  return (
    <Recovery.Provider value={recovery}>
      <MapBoundary key={renderer} chart={props} renderer={renderer} />
    </Recovery.Provider>
  )
}
