import { useContext } from 'react'
import { Recovery } from './recovery'
import { portable } from '../lib/embedded'
import { useRenderer, setRenderer } from './renderer'

export function Alternative() {
  const renderer = useRenderer()
  const recovery = useContext(Recovery)
  if (portable) return null
  const gl = renderer === 'webgl'
  return (
    <button
      ref={recovery?.restore}
      className="try-map"
      type="button"
      onClick={() => {
        recovery?.request()
        setRenderer(gl ? 'canvas' : 'webgl')
      }}
    >
      {gl ? 'Usar mapa 2D' : 'Usar WebGL'}
    </button>
  )
}
