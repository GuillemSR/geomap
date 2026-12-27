import { render, norm, clamp, latOf, yOf } from './tiles.js'
// PMTiles archives live inside the portable document.
export function addProtocol() {}
const pair = (lng, lat) => ({
  lng,
  lat,
  wrap() {
    return pair(norm(lng), lat)
  },
  toArray() {
    return [lng, lat]
  },
})
class CanvasMap {
  constructor({ container, center, zoom, style, minZoom, maxZoom }) {
    this.el = container
    this.style = style
    this.listeners = new Map()
    this.min = minZoom
    this.max = maxZoom
    this.lon = center[0]
    this.lat = center[1]
    this.z = zoom
    this.keyboard = this.touchZoomRotate = { disableRotation() {} }
    this.version = 0
    this.dead = false
    const c = (this.canvas = document.createElement('canvas'))
    c.tabIndex = 0
    c.setAttribute('role', 'region')
    c.className = 'maplibregl-canvas'
    c.style.cssText =
      'display:block;width:100%;height:100%;touch-action:none;cursor:grab;outline-offset:-3px'
    this.ctx = c.getContext('2d', { alpha: false })
    this.buffer = document.createElement('canvas')
    this.off = this.buffer.getContext('2d', { alpha: false })
    container.replaceChildren(c)
    this.resize()
    this.events()
    queueMicrotask(() => {
      this.send('style.load')
      this.frame()
    })
  }
  getCanvas() {
    return this.canvas
  }
  getContainer() {
    return this.el
  }
  getZoom() {
    return this.z
  }
  getCenter() {
    return pair(this.lon, this.lat)
  }
  loaded() {
    return this.ready && !this.dead
  }
  isMoving() {
    return !!(this.drag?.moved || this.wheeling)
  }
  on(key, fn) {
    const group = this.listeners.get(key) ?? []
    group.push(fn)
    this.listeners.set(key, group)
    return this
  }
  send(key, e) {
    if (!this.dead) for (const cb of this.listeners.get(key) ?? []) cb(e)
  }
  getLayer(id) {
    return this.style.layers.find((l) => l.id === id)
  }
  getLayoutProperty(id, key) {
    return this.getLayer(id)?.layout?.[key]
  }
  setLayoutProperty(id, key, val) {
    const layer = this.getLayer(id)
    layer.layout = { ...layer.layout, [key]: val }
    this.frame()
  }
  setFilter(id, filter) {
    this.getLayer(id).filter = filter
    this.frame()
  }
  get span() {
    return 512 * 2 ** this.z
  }
  loc(x, y) {
    return pair(
      this.lon + (360 * (x - this.w / 2)) / this.span,
      latOf(yOf(this.lat) + (y - this.h / 2) / this.span),
    )
  }
  getBounds() {
    const a = this.loc(0, 0),
      b = this.loc(this.w, this.h)
    return { getWest: () => a.lng, getEast: () => b.lng, getSouth: () => b.lat, getNorth: () => a.lat }
  }
  queryRenderedFeatures({ x, y }) {
    for (const area of this.regions ?? []) {
      const dx = x - area.x,
        dy = y - area.y
      if (dx < 0 || dy < 0 || dx > area.size || dy > area.size) continue
      for (const f of area.features)
        if (this.ctx.isPointInPath(f.path, dx / area.scale, dy / area.scale, 'evenodd'))
          return [{ properties: f.p }]
    }
    return []
  }
  resize() {
    this.w = this.el.clientWidth
    this.h = this.el.clientHeight
    this.ratio = Math.min(2, window.devicePixelRatio)
    const w = Math.round(this.w * this.ratio),
      h = Math.round(this.h * this.ratio)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = this.buffer.width = w
      this.canvas.height = this.buffer.height = h
    }
    this.frame()
  }
  frame() {
    if (this.dead) return
    this.ready = false
    this.version++
    if (this.scheduled) return
    this.scheduled = requestAnimationFrame(async () => {
      this.scheduled = 0
      if (this.dead || !this.w || !this.h) return
      const id = this.version,
        valid = () => !this.dead && this.version === id
      const cam = { w: this.w, h: this.h, ratio: this.ratio, zoom: this.z, lon: this.lon, lat: this.lat }
      try {
        const shapes = await render(this.off, this.style, cam, valid)
        if (!valid()) return
        this.regions = shapes
        this.ctx.drawImage(this.buffer, 0, 0)
        this.ready = true
        if (!this.hasLoaded) {
          this.hasLoaded = true
          this.send('load')
        }
      } catch (e) {
        if (valid()) {
          console.warn('Cartografía 2D', e)
          this.send('error', e)
        }
      }
    })
  }
  move(lon, lat, z) {
    this.z = clamp(z, this.min, this.max)
    this.lon = norm(lon)
    this.lat = clamp(lat, -85, 85)
    this.frame()
    this.send('move')
  }
  jumpTo({ center = [this.lon, this.lat], zoom = this.z }) {
    this.send('movestart')
    this.move(center[0], center[1], zoom)
    this.send('moveend')
  }
  easeTo(o) {
    this.jumpTo(o)
  }
  zoomTo(zoom) {
    this.jumpTo({ zoom })
  }
  focus(x, y, zoom) {
    const current = this.loc(x, y)
    const z = clamp(zoom, this.min, this.max),
      scale = 512 * 2 ** z
    this.move(
      current.lng - (360 * (x - this.w / 2)) / scale,
      latOf(yOf(current.lat) - (y - this.h / 2) / scale),
      z,
    )
  }
  events() {
    const c = this.canvas
    const payload = (e) => {
      const b = c.getBoundingClientRect(),
        x = e.clientX - b.left,
        y = e.clientY - b.top
      return { point: { x, y }, lngLat: this.loc(x, y), originalEvent: e }
    }
    c.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      const key = e.key,
        distance = e.shiftKey ? 220 : 88
      const delta = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key]
      if (delta)
        this.jumpTo({
          center: this.loc(this.w / 2 + delta[0] * distance, this.h / 2 + delta[1] * distance).toArray(),
        })
      else if (['+', '=', '-', '_'].includes(key)) this.zoomTo(this.z + ('+=.'.includes(key) ? 1 : -1))
      else return
      e.preventDefault()
      e.stopPropagation()
    })
    c.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return
      this.drag = { x: e.clientX, y: e.clientY, lon: this.lon, y0: yOf(this.lat), moved: false }
      c.setPointerCapture(e.pointerId)
    })
    c.addEventListener('pointermove', (e) => {
      if (!e.isPrimary) return
      const d = this.drag
      if (!d) {
        this.send('mousemove', payload(e))
        return
      }
      const dx = e.clientX - d.x,
        dy = e.clientY - d.y
      if (!d.moved && Math.hypot(dx, dy) < 4) return
      if (!d.moved) {
        this.send('mouseout')
        this.send('movestart')
        c.style.cursor = 'grabbing'
        d.moved = true
      }
      this.move(d.lon - (360 * dx) / this.span, latOf(d.y0 - dy / this.span), this.z)
    })
    const release = (e) => {
      if (!this.drag || !e.isPrimary) return
      this.suppress = this.drag.moved
      this.drag = null
      if (this.suppress) {
        c.style.cursor = 'grab'
        this.send('moveend')
      }
    }
    c.addEventListener('pointerup', release)
    c.addEventListener('pointercancel', release)
    c.addEventListener('lostpointercapture', release)
    c.addEventListener('click', (e) => {
      if (!this.suppress) this.send('click', payload(e))
      this.suppress = false
    })
    c.addEventListener('pointerleave', () => {
      if (!this.drag) this.send('mouseout')
    })
    c.addEventListener('dblclick', (e) => {
      const { x, y } = payload(e).point
      this.send('movestart')
      this.focus(x, y, this.z + (e.shiftKey ? -1 : 1))
      this.send('moveend')
    })
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (!this.wheeling) {
          this.send('mouseout')
          this.send('movestart')
          this.wheeling = true
        }
        const { x, y } = payload(e).point
        this.focus(
          x,
          y,
          this.z - clamp(((e.deltaMode === 1 ? 32 : 1) * e.deltaY) / (e.ctrlKey ? 70 : 320), -1, 1),
        )
        clearTimeout(this.timer)
        this.timer = setTimeout(() => {
          this.wheeling = false
          this.send('moveend')
        }, 125)
      },
      { passive: false },
    )
  }
  remove() {
    this.dead = true
    this.listeners.clear()
    clearTimeout(this.timer)
    cancelAnimationFrame(this.scheduled)
    this.canvas.remove()
  }
}
export { CanvasMap as Map }
