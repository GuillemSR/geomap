import { useLayoutEffect, useRef, useState } from 'react'
import { GripVertical } from 'lucide-react'
import './divider.css'

// Desk preferences never enter links, data keys or shared investigations.
export function Divider({
  desk = 'relations',
}: {
  desk?: 'compare' | 'relations' | 'corridor' | 'exposure'
}) {
  const el = useRef<HTMLDivElement>(null)
  const key = 'geomap.desk.split.' + desk
  const base = { compare: 55, corridor: 58, exposure: 49, relations: 52 }[desk]
  const [size, measure] = useState(1300)
  const [desired, set] = useState(() => {
    try {
      const x = Number(localStorage.getItem(key))
      if (x >= 30 && x <= 74) return x
    } catch {
      /* per-window fallback */
    }
    return base
  })
  const min = Math.max(34, Math.min(49, Math.ceil(46000 / size)))
  const max = Math.max(base, Math.min(66, Math.floor(100 - 46000 / size)))
  const width = Math.max(min, Math.min(max, desired))
  useLayoutEffect(() => {
    const box = el.current!.parentElement!
    const resize = new ResizeObserver(([e]) => measure(Math.max(e.contentRect.width, 1)))
    resize.observe(box)
    return () => resize.disconnect()
  }, [])
  useLayoutEffect(() => {
    const parent = el.current!.parentElement!
    parent.style.setProperty('--split', width + '%')
    return () => {
      parent.style.removeProperty('--split')
    }
  }, [width])
  function update(value: number) {
    const next = Math.max(min, Math.min(max, Math.round(value)))
    set(next)
    try {
      localStorage.setItem(key, String(next))
    } catch {
      /* optional */
    }
  }
  const label = 'Ancho del panel izquierdo'
  return (
    <div
      ref={el}
      className="desk-divider"
      tabIndex={0}
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuetext={width + ' %'}
      aria-valuemin={min}
      aria-valuemax={max}
      title="Arrastra o usa las flechas. Doble clic para restablecer."
      onPointerDown={(e) => {
        if (e.button === 0) {
          e.currentTarget.setPointerCapture(e.pointerId)
          e.currentTarget.focus({ preventScroll: true })
        }
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          const box = e.currentTarget.parentElement!.getBoundingClientRect()
          update((100 * (e.clientX - box.left)) / box.width)
        }
      }}
      onDoubleClick={() => update(base)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 5 : 1
        const target = (
          {
            ArrowLeft: width - step,
            ArrowRight: width + step,
            Home: min,
            End: max,
            Enter: base,
          } as Record<string, number>
        )[e.key]
        if (target != null) {
          e.preventDefault()
          update(target)
        }
      }}
    >
      <GripVertical aria-hidden />
    </div>
  )
}
