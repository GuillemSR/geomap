import { Recovery } from './recovery'
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Alternative } from './Alternative'
import type { BaseMap, Driver } from './renderer'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import { baseStyle } from './style'
import type { ChartProps } from './geography'
import { initialCamera } from './geography'
import { featureIndex, lookup, paint } from './paint'
import type { Hit } from './paint'
import { attach, cameraOf, duration, zoom, mirror, mapCanvas } from './control'
import type { Camera, Coord } from '../lib/model'
import { number, technologies } from '../lib/model'
import './map.css'

const same = (a: Camera, b: Camera) =>
  Math.abs(a.lon - b.lon) < 0.00003 &&
  Math.abs(a.lat - b.lat) < 0.00003 &&
  Math.abs(a.zoom - b.zoom) < 0.0005

function sync(map: BaseMap, p: ChartProps) {
  const layers = {
    roads: ['roads', 'streets', 'road-inset'],
    depth: ['bathymetry', 'depth-lines', 'shelf', 'coastal-ink'],
    relief: ['global', 'relief', 'litoral', 'contours'],
  }
  for (const [key, ids] of Object.entries(layers)) {
    const value = p.options?.[key as keyof typeof layers] === false ? 'none' : 'visible'
    for (const id of ids) {
      if (map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== value)
        map.setLayoutProperty(id, 'visibility', value)
    }
  }
  if (map.getLayer('cohort')) map.setFilter('cohort', ['in', ['get', 'id'], ['literal', p.cohort ?? []]])
  if (map.getLayer('highlights'))
    map.setFilter('highlights', ['in', ['get', 'id'], ['literal', p.countries ?? []]])
}
function ScaleBar({
  scale,
  palette,
}: {
  scale: { km: number; width: number }
  palette: ChartProps['palette']
}) {
  const metres = scale.km < 1,
    length = metres ? scale.km * 1000 : scale.km
  const n =
    scale.width < 124
      ? 1
      : palette === 'atlas' && scale.width >= 163 && Number.isInteger((length * 10) / 3)
        ? 3
        : 2
  const unit = metres ? ' m' : ' km'
  return (
    <div
      className="map-scale"
      style={{ width: scale.width }}
      aria-label={`Escala, ${number(length, 2)}${unit}`}
    >
      {Array.from({ length: n + 1 }, (_, i) => (
        <span key={i}>
          {number((i * length) / n, 2)}
          {i === n ? unit : ''}
        </span>
      ))}
    </div>
  )
}

export function InteractiveMap({ driver, chart: props }: { driver: Driver; chart: ChartProps }) {
  const recovery = useContext(Recovery)
  const container = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const latest = useRef(props)
  const refresh = useRef<() => void>(() => {})
  const [unavailable, fail] = useState(false)
  const [warning, warn] = useState('')
  const [retry, reload] = useState(0)
  const [hint, tooltip] = useState<{ left: number; top: number; label: string }>()
  const [scale, resizeScale] = useState({ km: 75, width: 200 })
  const [credits, setCredits] = useState('Natural Earth')
  const palette = props.palette
  const slot = props.slot ?? 'primary'

  useLayoutEffect(() => {
    latest.current = props
    refresh.current()
  }, [props])
  useEffect(() => {
    const el = container.current!,
      canvas = overlay.current!
    let alive = true,
      hover: string | undefined,
      pointer: Coord | undefined
    if (retry) driver.retry?.()
    const target = () => initialCamera(latest.current.target, el.clientWidth, el.clientHeight)
    const cam = latest.current.camera ?? target()
    let map: BaseMap
    const lost = () => {
      if (alive) {
        fail(true)
        latest.current.onFallback?.()
      }
    }
    try {
      map = new driver.Map({
        container: el,
        style: baseStyle(palette),
        center: [cam.lon, cam.lat],
        zoom: cam.zoom,
        minZoom: 0.25,
        maxZoom: 14,
        dragRotate: false,
        touchPitch: false,
        attributionControl: false,
        pitchWithRotate: false,
        renderWorldCopies: true,
        // The style already smooths line edges and the marker canvas is
        // antialiased separately. Avoid multisampling the entire terrain.
        canvasContextAttributes: { preserveDrawingBuffer: true, antialias: false },
        fadeDuration: 0,
        trackResize: false,
      })
    } catch {
      lost()
      return
    }
    const screen = map.getCanvas()
    screen.setAttribute(
      'aria-label',
      'Mapa interactivo. Usa las flechas para desplazarte y los signos más y menos para ampliar o reducir.',
    )
    recovery?.restore(screen)
    map.keyboard.disableRotation()
    map.touchZoomRotate.disableRotation()
    let tree: ReturnType<typeof featureIndex> | null = null
    let indexed: ChartProps['features'] | undefined
    let level = -1
    let propsCache: ChartProps | undefined
    let hits: Hit[] = []
    let initialized = false
    let glLoaded = false
    let programmatic = false
    const report = (manual: boolean) => {
      if (!alive) return
      const c = cameraOf(map),
        b = map.getBounds()
      const mpx = (40075.01669 * Math.cos((c.lat * Math.PI) / 180)) / (512 * 2 ** c.zoom)
      const wanted = mpx * Math.min(palette === 'atlas' ? 210 : 166, el.clientWidth * 0.22)
      const factor = 10 ** Math.floor(Math.log10(wanted))
      const n =
        (palette === 'atlas'
          ? [1, 1.5, 2, 3, 4.5, 6, 7.5, 9, 10]
          : [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
        ).find((n) => n * factor >= wanted * 0.79) ?? 10
      const km = n * factor
      resizeScale({ km, width: km / mpx })
      const intersects = (l: number, s: number, r: number, n: number) =>
        b.getWest() < r && b.getEast() > l && b.getSouth() < n && b.getNorth() > s
      const dem =
        c.zoom >= 4 && latest.current.options?.relief !== false && intersects(-10, 35.65, 4.7, 44.1)
      const local = c.zoom >= 9 && intersects(-9.12, 37.73, -8.63, 38.13)
      const portugal = c.zoom >= 6 && intersects(-10, 36.73, -7.76, 39.46)
      setCredits(
        ['Natural Earth', dem && 'Copernicus DEM', portugal && 'DGT', local && '© OpenStreetMap']
          .filter(Boolean)
          .join(' · '),
      )
      latest.current.onMove?.(c, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], manual)
    }
    const draw = () => {
      if (!alive || !initialized) return
      const features = latest.current.features
      const next = Math.floor(map.getZoom())
      if (features !== indexed || level !== next) {
        indexed = features
        level = next
        tree = palette === 'atlas' && features.length > 16 ? featureIndex(features, level) : null
      }
      hits = paint(canvas, map, latest.current, tree, hover, pointer)
    }
    const jump = (c: Camera) => {
      const wasProgrammatic = programmatic
      programmatic = true
      map.jumpTo({ center: [c.lon, c.lat], zoom: c.zoom })
      programmatic = wasProgrammatic
    }
    const update = () => {
      const p = latest.current
      const countriesChanged =
        JSON.stringify(propsCache?.symbolLabels) !== JSON.stringify(p.symbolLabels) ||
        JSON.stringify(propsCache?.countries) !== JSON.stringify(p.countries) ||
        JSON.stringify(propsCache?.cohort) !== JSON.stringify(p.cohort)
      if (glLoaded && (propsCache?.options !== p.options || countriesChanged)) {
        sync(map, p)
        if (propsCache?.options?.relief !== p.options?.relief) report(false)
      }
      if (
        propsCache &&
        (p.camera !== propsCache.camera || JSON.stringify(p.target) !== JSON.stringify(propsCache.target))
      ) {
        const desired = p.camera ?? target()
        if (!same(cameraOf(map), desired)) jump(desired)
      }
      const changed =
        propsCache?.features !== p.features ||
        propsCache?.routes !== p.routes ||
        propsCache?.active !== p.active ||
        propsCache?.reference !== p.reference ||
        propsCache?.options !== p.options ||
        propsCache?.ruler !== p.ruler ||
        propsCache?.area !== p.area ||
        propsCache?.corner !== p.corner ||
        propsCache?.selecting !== p.selecting ||
        countriesChanged
      propsCache = p
      if (changed) {
        clear()
        draw()
      }
    }
    refresh.current = update
    const reset = () => {
      const c = target()
      map.easeTo({ center: [c.lon, c.lat], zoom: c.zoom, duration: duration() }, { manual: true })
    }
    const detach = attach({ map, canvas, reset, jump }, slot)
    const warningMessage =
      palette === 'atlas'
        ? 'Puedes consultar los datos en la tabla.'
        : palette === 'book'
          ? 'La historia y las fuentes siguen disponibles.'
          : 'Puedes consultar las cifras y la tabla.'
    const slow = window.setTimeout(() => {
      if (alive && !screen.dataset.ready) warn('El mapa está tardando en responder. ' + warningMessage)
    }, 15000)
    map.on('error', () => {
      if (alive) warn('Cartografía incompleta. ' + warningMessage)
    })
    map.on('webglcontextlost', lost)
    map.on('style.load', () => {
      glLoaded = true
      sync(map, latest.current)
    })
    map.on('load', () => {
      clearTimeout(slow)
      warn((text) => (text.startsWith('El mapa está tardando') ? '' : text))
      screen.dataset.ready = 'true'
      draw()
    })
    map.on('move', () => {
      draw()
      // The mirrored move is programmatic. Only the original gesture writes
      // history, and only at moveend, even for long wheel gestures.
      if (initialized && !programmatic && latest.current.linked) mirror(slot, cameraOf(map))
    })
    map.on('movestart', () => tooltip(undefined))
    map.on('moveend', () => report(!programmatic && initialized))
    const clear = () => {
      if (hover !== undefined || pointer) {
        hover = undefined
        pointer = undefined
        draw()
      }
      tooltip(undefined)
      screen.style.cursor = latest.current.ruler || latest.current.selecting ? 'crosshair' : ''
    }
    map.on('mouseout', clear)
    map.on('mousemove', (e) => {
      if (!alive || map.isMoving()) return
      if (latest.current.selecting) {
        screen.style.cursor = 'crosshair'
        if (latest.current.corner) {
          pointer = e.lngLat.toArray()
          draw()
        }
        return
      }
      if (latest.current.ruler) {
        screen.style.cursor = 'crosshair'
        return
      }
      const { x, y } = e.point
      const hit = lookup(canvas.getContext('2d')!, hits, x, y)
      if (!hit) {
        if (hover !== undefined) clear()
        return
      }
      screen.style.cursor = 'pointer'
      const next = hit.ids[0] ?? String(hit.group)
      if (hover !== next) {
        hover = next
        draw()
        const asset = palette === 'atlas' ? latest.current.catalogue.byId.get(hit.ids[0]) : undefined
        const label =
          asset?.kind === 'plant'
            ? `${hit.label} · ${technologies[asset.fuel]} · ${number(asset.mw, 2)} MW`
            : hit.label
        tooltip({
          label,
          left: Math.min(Math.max(10, x + 14), Math.max(14, el.clientWidth - 228)),
          top: y > 75 ? y - 57 : y + 20,
        })
      }
    })
    map.on('click', (e) => {
      const p = latest.current
      const at = e.lngLat.wrap().toArray()
      if (p.selecting) {
        p.onCorner?.(e.lngLat.toArray())
        return
      }
      if (p.ruler) {
        p.onCoord?.(at)
        return
      }
      const hit = lookup(canvas.getContext('2d')!, hits, e.point.x, e.point.y)
      clear()
      if (hit) {
        if (hit.group !== undefined && tree)
          hit.ids = tree.getLeaves(hit.group, Infinity).map((i) => i.properties.id)
        else if (p.palette === 'atlas' && !hit.path) {
          const samePos = hits.filter(
            (item) =>
              item !== hit && item.ids.length === 1 && Math.hypot(item.x - hit.x, item.y - hit.y) < 4,
          )
          if (samePos.length)
            hit.ids = [...new Set([...hit.ids, ...samePos.flatMap((entry) => entry.ids)])]
        }
        p.onPick?.({ ...hit, withReference: e.originalEvent.shiftKey })
      } else if (p.onRegion && glLoaded) {
        const id = map.queryRenderedFeatures(e.point, { layers: ['land'] })[0]?.properties?.id
        if (id && Object.hasOwn(p.catalogue.countries, id)) p.onRegion(id)
      }
    })
    const observer = new ResizeObserver(() => {
      if (!alive || !el.clientHeight || !el.clientWidth) return
      programmatic = true
      map.resize()
      if (!latest.current.camera) jump(target())
      programmatic = false
      draw()
      report(false)
    })
    observer.observe(el)
    update()
    initialized = true
    draw()
    report(false)
    document.fonts.ready.then(draw)
    return () => {
      alive = false
      clearTimeout(slow)
      observer.disconnect()
      refresh.current = () => {}
      detach()
      map.remove()
    }
  }, [driver, palette, retry, slot, recovery])
  const resetMap = () => {
    recovery?.request()
    fail(false)
    warn('')
    reload((n) => n + 1)
  }
  return (
    <div
      data-engine={driver.id}
      className={`map-view palette-${palette} ${props.ruler ? 'ruling' : ''} ${props.className || ''}`}
    >
      <div ref={container} className="gl-stage" inert={unavailable} />
      <canvas ref={overlay} className="geography" aria-hidden="true" />
      {!unavailable && (
        <>
          {hint && (
            <div className="map-hint" style={{ left: hint.left, top: hint.top }}>
              {hint.label}
            </div>
          )}
          <ScaleBar scale={scale} palette={palette} />
          <div className="zoom-controls">
            <button type="button" aria-label="Acercar" title="Acercar" onClick={() => zoom(1, slot)}>
              <Plus />
            </button>
            <button type="button" aria-label="Alejar" title="Alejar" onClick={() => zoom(-1, slot)}>
              <Minus />
            </button>
            <button
              type="button"
              aria-label="Encuadrar mapa"
              title="Encuadrar mapa"
              onClick={() => mapCanvas(slot)?.reset()}
            >
              <RotateCcw />
            </button>
          </div>
          <span className="map-credits">{credits}</span>
        </>
      )}
      {unavailable ? (
        <div className="map-error" role="status">
          <strong>Mapa no disponible</strong>
          <span>
            {driver.id === 'canvas'
              ? 'No se ha podido iniciar el mapa 2D.'
              : 'El navegador no ha podido iniciar WebGL.'}{' '}
            {palette === 'book'
              ? 'Puedes leer la historia y consultar sus fuentes.'
              : 'Puedes seguir investigando desde la tabla.'}
          </span>
          <div className="map-recovery">
            <Alternative />
            <button type="button" onClick={resetMap}>
              Volver a intentar
            </button>
          </div>
        </div>
      ) : warning ? (
        <button className="map-notice" onClick={resetMap}>
          {warning} Reintentar
        </button>
      ) : null}
    </div>
  )
}
