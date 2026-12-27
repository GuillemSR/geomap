import { useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'

type Direction = 'vertical' | 'horizontal'
type Size = { min: number; max: number; current: number }

// The preferred desk layout belongs to this browser, never to a shared scene.
export function PanelDivider({ direction }: { direction: Direction }) {
  const vertical = direction === 'vertical'
  const drag = useRef<{ start: number; size: number; id: number } | null>(null)
  const [values, setValues] = useState<Size>({ min: 0, max: 0, current: 0 })
  const target = vertical ? 'atlas-inspector' : 'atlas-results'
  const label = vertical ? 'Ancho de la ficha' : 'Alto de la tabla'
  const key = 'geomap.desk.' + direction
  const adjust = useRef<(value: number | null, save?: boolean) => void>(() => {})

  useLayoutEffect(() => {
    const panel = document.getElementById(target)!
    const parent = panel.parentElement!
    let preferred: number | null = null
    try {
      const cached = Number(localStorage.getItem(key))
      if (Number.isFinite(cached) && cached > 0) preferred = cached
    } catch {
      /* The current session can still use the divider. */
    }
    const limit = () => {
      const min = vertical ? 316 : 184
      const max = vertical
        ? Math.max(min, Math.min(parent.clientWidth - 620, 600))
        : Math.max(min, Math.min(parent.clientHeight - 245, parent.clientHeight * 0.76))
      return { min, max: Math.round(max) }
    }
    const sync = () => {
      const { min, max } = limit()
      const current = Math.round(vertical ? panel.offsetWidth : panel.offsetHeight)
      setValues((prev) =>
        prev.current === current && prev.min === min && prev.max === max ? prev : { min, max, current },
      )
    }
    const apply = (value: number | null, save = false) => {
      const { min, max } = limit()
      if (value === null) panel.style.removeProperty('--custom-panel-size')
      else
        panel.style.setProperty(
          '--custom-panel-size',
          Math.round(Math.min(max, Math.max(min, value))) + 'px',
        )
      if (save) {
        preferred = value === null ? null : Math.round(Math.min(max, Math.max(min, value)))
        try {
          if (preferred === null) localStorage.removeItem(key)
          else localStorage.setItem(key, String(preferred))
        } catch {
          /* Optional layout preferences can be kept in memory. */
        }
      }
    }
    adjust.current = apply
    apply(preferred)
    const container = new ResizeObserver(() => apply(preferred))
    const content = new ResizeObserver(sync)
    container.observe(parent)
    content.observe(panel)
    return () => {
      container.disconnect()
      content.disconnect()
      panel.style.removeProperty('--custom-panel-size')
    }
  }, [key, target, vertical])

  function position(e: PointerEvent<HTMLDivElement>) {
    return vertical ? e.clientX : e.clientY
  }
  function move(e: PointerEvent<HTMLDivElement>, save = false) {
    const from = drag.current
    if (from?.id === e.pointerId) adjust.current(from.size + from.start - position(e), save)
  }
  return (
    <div
      className={`panel-divider ${direction}`}
      role="separator"
      aria-controls={target}
      aria-orientation={direction}
      aria-label={label}
      tabIndex={0}
      title={label + ' · Arrastra o usa las flechas. Doble clic para restablecer.'}
      aria-valuenow={values.current}
      aria-valuetext={values.current + ' píxeles'}
      aria-valuemin={values.min}
      aria-valuemax={values.max}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        drag.current = { id: e.pointerId, start: position(e), size: values.current }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={move}
      onPointerUp={(e) => {
        move(e, true)
        drag.current = null
      }}
      onLostPointerCapture={() => {
        if (drag.current) {
          adjust.current(drag.current.size)
          drag.current = null
        }
      }}
      onDoubleClick={() => adjust.current(null, true)}
      onKeyDown={(e) => {
        const delta = e.shiftKey ? 48 : 12
        if (e.key === 'Home') adjust.current(values.min, true)
        else if (e.key === 'End') adjust.current(values.max, true)
        else if (e.key === 'Enter') adjust.current(null, true)
        else if (e.key === (vertical ? 'ArrowLeft' : 'ArrowUp'))
          adjust.current(values.current + delta, true)
        else if (e.key === (vertical ? 'ArrowRight' : 'ArrowDown'))
          adjust.current(values.current - delta, true)
        else return
        e.preventDefault()
      }}
    />
  )
}
