import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent, WheelEvent } from 'react'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import type { Manifest } from '../lib/model'
import { readTable } from '../lib/data'
import type { Watch } from './config'
import type { Box, DeskData, Indicator, Maps, Observation, Shapes } from './model'
import {
  decimal,
  deltaDigits,
  metricUnit,
  readScale,
  formatDelta,
  level,
  nameOf,
  quantity,
} from './analysis'
import { scaleColors } from './geometry'
import { gridIndex } from './spatial'

type Geometry = {
  shapes: Shapes
  box: Box
  country: boolean
  insets?: Record<string, Box>
  missing?: string[]
}
type Move = { x: number; y: number; k: number }
type Props = {
  manifest: Manifest
  d: DeskData
  q: Watch
  m: Indicator
  rows: Observation[]
  select: (id: string) => void
  compact?: boolean
}
const original = { x: 0, y: 0, k: 1 }
function extent(shapes: Shapes, ids: string[]): Box {
  const bounds = ids.flatMap((a) => (shapes[a] ? [shapes[a][1]] : []))
  if (!bounds.length) return [0, 0, 1100, 760]
  const x = Math.min(...bounds.map((b) => b[0])),
    y = Math.min(...bounds.map((b) => b[1]))
  return [
    x,
    y,
    Math.max(1, Math.max(...bounds.map((b) => b[2])) - x),
    Math.max(1, Math.max(...bounds.map((b) => b[3])) - y),
  ]
}
async function geography(manifest: Manifest, ids: string[], scope: string): Promise<Geometry> {
  if (scope === 'world' || scope === 'aggregate') {
    const world = await readTable<{ world: Shapes; box: Box }>(manifest, 'ob-map-world')
    return {
      shapes: world.world,
      box: ids.length === 27 ? [483, 36, 224, 152] : world.box,
      country: true,
    }
  }
  const map = await readTable<Maps>(manifest, 'ob-map')
  if (scope === 'town') {
    const provinces = [...new Set(ids.map((a) => 'p' + a.slice(1, 3)))]
    const records = await Promise.all(provinces.map((p) => readTable<Shapes>(manifest, 'ob-map-' + p)))
    const shapes = Object.assign({}, ...records) as Shapes
    const all = provinces.length === 52
    return {
      shapes,
      box: all ? map.box : extent(shapes, ids),
      country: false,
      ...(all ? { insets: map.insets } : {}),
      missing: map.missing.filter((a) => ids.includes(a)),
    }
  }
  const shapes = map[scope as 'region' | 'province' | 'county']
  const all = scope !== 'county' && ids.length === Object.keys(shapes).length
  return {
    shapes,
    box: all ? map.box : extent(shapes, ids),
    country: false,
    ...(all ? { insets: map.insets } : {}),
  }
}
function tooltipValue(row: Observation | undefined, field: 'value' | 'delta', m: Indicator) {
  return field === 'delta'
    ? formatDelta(row?.delta ?? null, m)
    : quantity(row?.value ?? null, m.digits, m.unit, true)
}
function clamp(u: number, max: number) {
  return Math.max(-max, Math.min(max, u))
}

export function ThematicMap(props: Props) {
  const { manifest, q, rows } = props
  const [state, setState] = useState<{ key: string; geometry?: Geometry; error?: string }>()
  const [retry, again] = useState(0)
  const scope = level(q.area)
  const key = manifest.revision + ':' + scope + ':' + rows.map((r) => r.area).join(',')
  useEffect(() => {
    let live = true
    const ids = key.split(':')[2].split(',')
    geography(manifest, ids, scope)
      .then((geometry) => {
        if (live) setState({ key, geometry })
      })
      .catch(() => {
        if (live) setState({ key, error: 'No se han podido leer los límites territoriales.' })
      })
    return () => {
      live = false
    }
  }, [key, manifest, scope, retry])
  if (state?.key === key && state.error)
    return (
      <div role="alert" className="ob-empty">
        {state.error}
        <button
          type="button"
          className="ob-quiet"
          onClick={() => {
            setState(undefined)
            again((n) => n + 1)
          }}
        >
          Reintentar
        </button>
      </div>
    )
  if (state?.key !== key || !state.geometry)
    return (
      <div role="status" className="ob-empty">
        Preparando el mapa…
      </div>
    )
  return <CanvasMap key={key} {...props} geometry={state.geometry} />
}

function CanvasMap({ d, q, m, rows, geometry, select, compact = false }: Props & { geometry: Geometry }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const buffer = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{
    id: number
    startX: number
    startY: number
    init: Move
    distance: number
  } | null>(null)
  const [size, resize] = useState([0, 0])
  const [view, setView] = useState(original)
  const [hover, setHover] = useState('')
  const field = q.surface === 'change' ? 'delta' : 'value'
  const { shapes, box } = geometry
  const cells = useMemo(() => new Map(rows.map((r) => [r.area, r])), [rows])
  const scale = useMemo(
    () =>
      scaleColors(
        rows.flatMap((r) => (r[field] === null ? [] : [r[field]])),
        field === 'delta',
      ),
    [rows, field],
  )
  const paths = useMemo(
    () => Object.entries(shapes).map(([id, [p, box]]) => ({ id, box, path: new Path2D(p) })),
    [shapes],
  )
  const nearby = useMemo(() => gridIndex(paths), [paths])
  const pathById = useMemo(() => new Map(paths.map(({ id, path }) => [id, path])), [paths])
  const [width, height] = size
  const [west, north, w, h] = box
  const ratio = Math.max(0.001, Math.min((width - 18) / w, (height - 18) / h)) * view.k
  const tx = width / 2 + view.x - (west + w / 2) * ratio,
    ty = height / 2 + view.y - (north + h / 2) * ratio
  useEffect(() => {
    const target = canvas.current
    if (!target) return
    const ro = new ResizeObserver(([entry]) =>
      resize([Math.round(entry.contentRect.width), Math.round(entry.contentRect.height)]),
    )
    ro.observe(target)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!canvas.current || !width || !height) return
    const c = buffer.current ?? document.createElement('canvas')
    buffer.current = c
    const ctx = c.getContext('2d')
    if (!ctx) return
    const dpi = Math.min(window.devicePixelRatio || 1, 2)
    c.width = width * dpi
    c.height = height * dpi
    ctx.setTransform(dpi * ratio, 0, 0, dpi * ratio, dpi * tx, dpi * ty)
    ctx.lineJoin = 'round'
    ctx.lineWidth = (level(q.area) === 'town' ? 0.45 : 0.72) / ratio
    ctx.strokeStyle = '#fbfcfa'
    for (const { id, box: b, path } of paths) {
      if (
        b[0] * ratio + tx > width ||
        b[1] * ratio + ty > height ||
        b[2] * ratio + tx < 0 ||
        b[3] * ratio + ty < 0
      )
        continue
      const val = cells.get(id)?.[field] ?? null
      ctx.fillStyle =
        val === null ? (cells.has(id) ? '#d5dfe0' : '#e5e9e9') : (scale.color(val) ?? '#d5dfe0')
      ctx.fill(path, 'evenodd')
      ctx.stroke(path)
    }
    for (const b of Object.values(geometry.insets ?? {})) {
      ctx.strokeStyle = '#95aeb1'
      ctx.setLineDash([3 / ratio, 3 / ratio])
      ctx.lineWidth = 0.85 / ratio
      ctx.strokeRect(...b)
    }
    ctx.resetTransform()
  }, [width, height, ratio, tx, ty, scale, cells, field, paths, q.area, geometry])
  useEffect(() => {
    // Reuse the raster when moving across the map instead of refilling thousands of paths.
    const c = canvas.current
    const base = buffer.current
    if (!c || !base || !width || !height) return
    if (c.width !== base.width) c.width = base.width
    if (c.height !== base.height) c.height = base.height
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(base, 0, 0)
    const dpi = Math.min(window.devicePixelRatio || 1, 2)
    ctx.setTransform(dpi * ratio, 0, 0, dpi * ratio, dpi * tx, dpi * ty)
    ctx.lineJoin = 'round'
    for (const id of new Set([q.area, hover]))
      if (id && cells.has(id)) {
        const path = pathById.get(id)
        if (path) {
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 3.5 / ratio
          ctx.stroke(path)
          ctx.strokeStyle = hover === id ? '#8a350c' : '#152f37'
          ctx.lineWidth = 1.8 / ratio
          ctx.stroke(path)
        }
      }
    ctx.resetTransform()
  }, [width, height, ratio, tx, ty, scale, cells, field, pathById, hover, q.area, geometry])
  function pick(e: PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget,
      ctx = c.getContext('2d'),
      rect = c.getBoundingClientRect()
    if (!ctx) return ''
    const x = (e.clientX - rect.left - tx) / ratio,
      y = (e.clientY - rect.top - ty) / ratio
    for (const { id, box: b, path } of nearby(x, y)) {
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3] || !cells.has(id)) continue
      if (ctx.isPointInPath(path, x, y, 'evenodd')) return id
    }
    return ''
  }
  function zoom(factor: number, x = 0, y = 0) {
    setView((prev) => {
      const k = Math.max(1, Math.min(14, prev.k * factor))
      if (k === 1) return original
      const mul = k / prev.k
      return {
        k,
        x: clamp(x + (prev.x - x) * mul, (width * k) / 2),
        y: clamp(y + (prev.y - y) * mul, (height * k) / 2),
      }
    })
  }
  function wheel(e: WheelEvent<HTMLCanvasElement>) {
    if (compact || !e.shiftKey) return
    const r = e.currentTarget.getBoundingClientRect()
    zoom(e.deltaY < 0 ? 1.18 : 0.84, e.clientX - r.left - width / 2, e.clientY - r.top - height / 2)
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const origin = drag.current
    if (!origin) {
      setHover(pick(e))
      return
    }
    const dx = e.clientX - origin.startX,
      dy = e.clientY - origin.startY
    origin.distance = Math.max(origin.distance, Math.hypot(dx, dy))
    if (origin.distance > 3 && view.k > 1)
      setView({
        k: view.k,
        x: clamp(origin.init.x + dx, (width * view.k) / 2),
        y: clamp(origin.init.y + dy, (height * view.k) / 2),
      })
  }
  const current = cells.get(hover || q.area)
  return (
    <div className={'ob-thematic' + (compact ? ' compact' : '')}>
      <div className="ob-map-stage">
        <canvas
          ref={canvas}
          aria-label={'Mapa de ' + m.title + '. Selección equivalente en la tabla territorial.'}
          role="img"
          style={{ cursor: hover ? 'pointer' : view.k > 1 ? 'grab' : 'default' }}
          onPointerMove={move}
          onPointerLeave={() => setHover('')}
          onWheel={wheel}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = {
              id: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              init: view,
              distance: 0,
            }
          }}
          onPointerCancel={() => (drag.current = null)}
          onPointerUp={(e) => {
            if (drag.current?.id !== e.pointerId) return
            const click = drag.current.distance <= 3
            drag.current = null
            const a = pick(e)
            if (click && a) select(a)
          }}
        />
        {!compact && (
          <div className="ob-map-tools">
            <button
              type="button"
              className="ob-icon"
              aria-label="Acercar mapa"
              onClick={() => zoom(1.5)}
              disabled={view.k >= 14}
            >
              <Plus size={15} />
            </button>
            <button
              type="button"
              className="ob-icon"
              aria-label="Alejar mapa"
              onClick={() => zoom(1 / 1.5)}
              disabled={view.k === 1}
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              className="ob-icon"
              aria-label="Centrar mapa"
              onClick={() => setView(original)}
            >
              <LocateFixed size={15} />
            </button>
          </div>
        )}
      </div>
      <div className="ob-map-value">
        <strong>{current ? nameOf(d, current.area) : 'Explora el mapa'}</strong>
        <b>{current ? tooltipValue(current, field, m) : ''}</b>
      </div>
      <div className="ob-scale">
        {scale.swatches.map((color, i) => (
          <span
            key={color}
            title={
              i === 0 ? 'Valores inferiores' : 'A partir de ' + decimal(scale.stops[i - 1], m.digits)
            }
          >
            <i style={{ background: color }} />
            {i === 0
              ? scale.stops.length
                ? 'Menor'
                : 'Valor'
              : '≥ ' +
                readScale(
                  scale.stops[i - 1],
                  field === 'delta' ? deltaDigits(m) : m.digits,
                  field === 'delta' ? metricUnit(m) : m.unit,
                )}
          </span>
        ))}
        <span>
          <i style={{ background: '#d5dfe0' }} />
          Sin dato
        </span>
      </div>
      {!compact && (
        <p className="ob-map-note">
          {geometry.country ? 'Natural Earth · Equal Earth' : 'IGN e ICGC · límites simplificados'}
          {geometry.insets ? ' · Canarias, Ceuta y Melilla en recuadros' : ''}
          {geometry.missing?.length ? ' · ' + geometry.missing.length + ' localidades sin contorno' : ''}
        </p>
      )}
    </div>
  )
}
