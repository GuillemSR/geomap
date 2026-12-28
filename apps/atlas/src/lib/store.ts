import type { CaseKey } from './guides'
import { create } from 'zustand'
import { isMonthlyReporter } from './monthly'
import { member } from '../relations/config'
import { gasPair } from '../research/observations'
import { gasSeries } from '../relations/gasContrast'
import { parties } from '../relations/trade'
import type { Relations } from '../relations/config'
import {
  archive,
  decodeScene,
  encodeScene,
  fixedScene,
  initial,
  localKey,
  maxEntries,
  noFilters,
  readNotebook,
  sessionKey,
} from './scene'
import type { Comparison, Filters, Mode, SavedView, Scene, Topic } from './scene'
import { distance, isFacility, MEDGAZ, pilotIds, SINES_PLANT, SINES_PLACE } from './model'
import type { Bounds, Camera, Catalogue, Coord, Entity, Layer } from './model'

export type Panel = 'layers' | 'filters' | 'map' | 'measure' | 'table' | 'draw' | null
export type Dialog =
  | 'sources'
  | 'save'
  | 'library'
  | 'reader'
  | 'examples'
  | 'share'
  | 'help'
  | 'export'
  | 'coverage'
  | 'series'
  | 'publish'
  | 'casebook'
  | null
export type Message = {
  text: string
  action?: 'library' | 'undo'
  restore?: { item: SavedView; before?: string }
}
type Store = {
  caseKey?: CaseKey
  data: Catalogue
  scene: Scene
  panel: Panel
  dialog: Dialog
  bounds?: Bounds
  corner?: Coord
  entries: SavedView[]
  blocked: boolean
  resultIds?: string[]
  message?: Message
  editId?: string
  editFromLibrary?: boolean
  researchId?: string
  packetIds?: string[]
  tableRows?: string[]
  suppressShortcuts: boolean
}
export const useAtlas = create<Store>(() => ({
  data: null as unknown as Catalogue,
  scene: initial,
  panel: null,
  dialog: null,
  entries: [],
  blocked: false,
  suppressShortcuts: false,
}))
export const state = useAtlas.getState
export const setUI = useAtlas.setState
export const notify = (text: string, action?: Message['action']) => setUI({ message: { text, action } })
export const modal = (dialog: Dialog, editId?: string) => {
  const desk = state().scene.mode === 'book' && state().scene.workspace
  setUI({
    dialog: desk && dialog === 'save' && !editId ? 'library' : dialog,
    editId,
    caseKey: undefined,
    editFromLibrary: dialog === 'save' && state().dialog === 'library',
  })
}

export function openCase(caseKey: CaseKey) {
  setUI({ dialog: 'casebook', caseKey, editId: undefined, editFromLibrary: false })
}

const shortcutKey = 'geomap.shortcuts'
export function suppressShortcuts(suppressed: boolean) {
  setUI({ suppressShortcuts: suppressed })
  try {
    localStorage.setItem(shortcutKey, suppressed ? 'off' : 'on')
  } catch {
    /* Keep the in-memory preference. */
  }
}

export function panel(id: Panel, resultIds?: string[]) {
  const next = state().panel === id && !resultIds ? null : id
  setUI({ panel: next, resultIds, corner: undefined })
}

function remember(scene: Scene, push: boolean) {
  const revision = state().data.manifest.revision
  const url = encodeScene(scene, revision, location.href)
  if (location.href !== url) {
    if (push) history.pushState(null, '', url)
    else history.replaceState(null, '', url)
  }
  try {
    localStorage.setItem(sessionKey, url)
  } catch {
    /* an in-memory session still works */
  }
}

export function change(patch: Partial<Scene>, push = true) {
  const scene = { ...state().scene, ...(patch.mode ? { workspace: false } : {}), ...patch }
  remember(scene, push)
  setUI({ scene, ...(patch.filters || patch.mode ? { resultIds: undefined } : {}) })
}
export function cameraChanged(camera: Camera, mode: Mode) {
  const { scene } = state()
  if (mode === 'atlas') change({ camera }, false)
  if (mode === 'book') change({ storyCamera: camera }, false)
  if (mode === 'compare') change({ comparison: { ...scene.comparison, camera } }, false)
}

export function relate(patch: Partial<Relations> = {}, push = true) {
  const { scene } = state()
  if (scene.mode !== 'relations') setUI({ panel: null, dialog: null, resultIds: undefined })
  change(
    {
      ...(scene.mode !== 'relations' ? { mode: 'relations' as const } : {}),
      relations: { ...scene.relations, camera: null, ...patch },
    },
    push,
  )
}
export function compare(patch: Partial<Comparison>, push = true) {
  change({ comparison: { ...state().scene.comparison, ...patch } }, push)
}
export function filters(patch: Partial<Filters>, push = true) {
  const prior = state().scene.filters
  const reset = patch.scope !== undefined && patch.scope !== prior.scope
  change({ filters: { ...prior, ...patch }, ...(reset ? { camera: null } : {}) }, push)
}
export function go(mode: Mode, topic?: Topic) {
  const { scene } = state()
  setUI({ panel: null, dialog: null, resultIds: undefined })
  let comparison = scene.comparison
  let relations = scene.relations
  if (
    scene.mode === 'compare' &&
    mode === 'relations' &&
    ['gas', 'monthly', 'suppliers'].includes(comparison.topic)
  ) {
    const { partner, reporter, year } = gasPair(comparison)
    const monthly = comparison.topic === 'monthly'
    if (
      year >= 2022 &&
      year <= 2024 &&
      (!monthly || !comparison.monthlyPeriod) &&
      reporter !== 'EUH' &&
      (reporter !== 'EU27' || (!monthly && comparison.external && !member(partner))) &&
      /^[A-Z]{3}$/.test(partner) &&
      reporter !== partner &&
      state().data.countries[partner] &&
      state().data.manifest.files.market
    ) {
      const product =
        !monthly || comparison.monthlyMeasure === 'all'
          ? 'GAS'
          : comparison.monthlyMeasure === 'lng'
            ? '271111'
            : '271121'
      relations = {
        ...relations,
        tab: 'trade',
        market: reporter,
        peer: partner,
        product,
        year,
        side: 'imports',
        matrix: false,
        additional: [],
        camera: null,
      }
      notify(`Misma pareja y año · ${year}. Ahora se mide el valor en USD de BACI.`)
    } else notify('Sin una base comercial equivalente. Se recupera la última consulta de Relaciones.')
  }
  if (!topic && scene.mode === 'relations' && mode === 'compare') {
    const target = gasSeries(relations)
    const [partner, reporter] = parties(relations)
    if (target === 'gas' && relations.year >= 2022) {
      comparison = {
        ...comparison,
        topic: 'gas',
        reporter,
        partner,
        gasYear: relations.year,
        gasMetric: 'ratio',
        external: true,
        camera: null,
        showNetwork: false,
      }
      notify(`${relations.year} · Ahora se compara el volumen de Eurostat en millones de m³.`)
    } else if (target === 'monthly' && isMonthlyReporter(reporter)) {
      comparison = {
        ...comparison,
        topic: 'monthly',
        monthlyReporter: reporter,
        monthlyPartner: partner,
        monthlyYear: relations.year,
        monthlyPeriod: 0,
        monthlyMeasure: relations.product === '271111' ? 'lng' : 'other',
        camera: null,
      }
      notify('Mismo producto y año · Eurostat mide volumen declarado.')
    } else
      notify('Se recupera la última comparación. Las selecciones de ambas vistas son independientes.')
  }
  if (topic) {
    const previous = comparison.topic
    comparison = { ...comparison, topic, camera: null, secondCamera: null }
    if (topic === 'monthly' && (previous === 'gas' || previous === 'suppliers')) {
      const { partner, reporter, year } = gasPair(scene.comparison)
      if (isMonthlyReporter(reporter) && year >= 2019) {
        comparison = {
          ...comparison,
          monthlyReporter: reporter,
          monthlyPartner: partner,
          monthlyYear: year,
          monthlyMeasure: 'all',
          monthlyPeriod: 0,
        }
        if (reporter === 'EU27' && comparison.external)
          notify('La serie mensual de la UE incluye intercambios internos.')
      } else notify('No hay detalle mensual equivalente. Se recupera la última selección mensual.')
    }
    if (topic === 'gas' && previous === 'monthly') {
      if (comparison.monthlyYear <= 2024) {
        comparison = {
          ...comparison,
          reporter: comparison.monthlyReporter,
          partner: comparison.monthlyPartner,
          gasYear: comparison.monthlyYear,
          showNetwork: false,
          external: false,
          gasMetric: 'ratio',
        }
        if (comparison.monthlyPeriod || comparison.monthlyMeasure !== 'all')
          notify('La serie anual muestra el gas total del año, incluido el GNL.')
      } else notify('La serie anual termina en 2024. Se recupera la última selección anual.')
    }
    if (topic === 'suppliers' && previous === 'gas') {
      const end = comparison.gasYear === 2023 ? 2024 : Math.max(1991, comparison.gasYear)
      comparison = { ...comparison, gasStart: end - 1, gasEnd: end }
    }
    if (topic === 'gas' && previous === 'suppliers') {
      comparison = { ...comparison, gasYear: comparison.gasEnd, showNetwork: false }
    }
    if (topic === 'gas' && scene.mode === 'atlas' && scene.focus === MEDGAZ) {
      comparison = {
        ...comparison,
        reporter: 'ESP',
        partner: 'DZA',
        showNetwork: true,
        gasMetric: 'ratio',
      }
    }
  }
  if (mode === 'compare' && scene.mode === 'atlas' && (!topic || topic === 'power')) {
    const entity = scene.focus ? state().data.byId.get(scene.focus) : null
    const territory = entity?.kind === 'plant' ? entity.country : scene.filters.territory
    if (territory && state().data.plants.some((p) => p.country === territory)) {
      if (![comparison.a, comparison.b].includes(territory)) {
        comparison = {
          ...comparison,
          a: territory,
          topic: 'power',
          camera: null,
          fuel: '',
          list: 'all',
          marked: [],
          inView: false,
          area: null,
        }
      } else if (entity?.kind === 'plant' && comparison.topic !== 'power') {
        comparison = { ...comparison, topic: 'power', camera: null }
      }
    }
    const f = scene.filters
    if (comparison.topic === 'power' && f.area)
      comparison = { ...comparison, area: f.area, inView: false, camera: null }
    if (
      comparison.topic === 'power' &&
      (f.fuels !== null || f.dates !== 'all' || f.minimum > 0 || f.maximum < 22500)
    ) {
      comparison = { ...comparison, linked: true, camera: null }
    }
  }
  change({ mode, comparison, relations, workspace: mode === 'book' && !!state().entries.length })
}
export function resetAtlas() {
  setUI({ panel: null, dialog: null, resultIds: undefined })
  change(initial)
}
export function setReference(entity: Entity) {
  if (isFacility(entity)) change({ pinned: state().scene.pinned === entity.id ? null : entity.id })
}
export function focusEntity(entity: Entity, fromSearch = false, quick = false, withReference = false) {
  const { scene } = state()
  const current = getFocus()
  const pin =
    withReference && isFacility(entity) && !scene.pinned
      ? isFacility(current)
        ? current.id
        : entity.id
      : scene.pinned
  const layer: Layer = entity.kind === 'line' ? entity.type : entity.kind === 'plant' ? 'plant' : 'port'
  const inSines = pilotIds.includes(entity.id) || entity.id === SINES_PLACE
  const preserve = scene.mode === 'atlas' && !fromSearch
  let next = scene.filters
  if (!preserve) {
    next = inSines
      ? initial.filters
      : { ...noFilters, layers: entity.kind === 'place' ? ['port', 'plant'] : [layer] }
  } else if (
    (!inSines && next.scope === 'sines') ||
    (entity.kind !== 'place' && !next.layers.includes(layer))
  ) {
    next = { ...noFilters, layers: [...new Set([...next.layers, layer])] }
  }
  let camera = scene.camera
  if (fromSearch || !preserve || quick) {
    const [lon, lat] = entity.coord
    camera = inSines
      ? null
      : { lon, lat, zoom: entity.kind === 'line' ? networkZoom(entity) : entity.kind === 'place' ? 8 : 9 }
  }
  const keep = state().panel === 'table' && preserve && next === scene.filters
  setUI({ panel: keep ? 'table' : null, dialog: null, ...(keep ? {} : { resultIds: undefined }) })
  change({ ...(keep ? {} : { mode: 'atlas', filters: next }), focus: entity.id, camera, pinned: pin })
  if (fromSearch)
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('#inspector-title')?.focus({ preventScroll: true }),
    )
}
function networkZoom(e: Extract<Entity, { kind: 'line' }>) {
  const length = distance(e.path[0], e.path[e.path.length - 1])
  return Math.max(1.7, Math.min(7.7, Math.log2(29500 / Math.max(1, length))))
}
export function searchCountry(code: string) {
  setUI({ panel: null, resultIds: undefined, dialog: null })
  change({
    mode: 'atlas',
    filters: { ...noFilters, territory: code },
    focus: null,
    camera: null,
    profile: true,
  })
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>('#profile-title')?.focus({ preventScroll: true }),
  )
}
export function getFocus() {
  const { data, scene } = state()
  return scene.focus ? data.byId.get(scene.focus) : undefined
}
export function openLinkedPlant() {
  focusEntity(state().data.byId.get(SINES_PLANT)!, true)
}

// Re-read inside the per-origin lock. A storage event can arrive after a
// second tab has started a save. Only mutate the entries concerned by the action.
export async function saveEntries(
  update: (current: readonly SavedView[]) => SavedView[] | string,
  signal?: AbortSignal,
): Promise<string> {
  const write = () => {
    let current: SavedView[]
    try {
      current = readNotebook()
    } catch {
      setUI({ blocked: true })
      return 'No se pudo leer el cuaderno local. Se conserva sin cambios.'
    }
    const next = update(current)
    if (typeof next === 'string' || next.length > maxEntries) {
      setUI({ entries: current, blocked: false })
      return typeof next === 'string'
        ? next
        : `El cuaderno admite hasta ${maxEntries} vistas. Libera espacio o descarga una copia.`
    }
    try {
      const saved = archive(next, true)
      localStorage.setItem(localKey, JSON.stringify(saved))
      setUI({ entries: saved.entries, blocked: false })
      return ''
    } catch (e) {
      setUI({ entries: current })
      return e instanceof DOMException && e.name === 'QuotaExceededError'
        ? 'No hay espacio suficiente en el navegador para guardar estos cambios.'
        : 'No se pudieron guardar los cambios. Revisa el almacenamiento local.'
    }
  }
  // A reload between form submission and the lock callback can otherwise
  // discard a pending write. Protect only that interval, including across tabs.
  const pendingWrite = (event: BeforeUnloadEvent) => event.preventDefault()
  try {
    if (!navigator.locks) return write()
    window.addEventListener('beforeunload', pendingWrite)
    return await navigator.locks.request(localKey, { signal }, write)
  } catch {
    return signal?.aborted
      ? 'Guardado cancelado.'
      : 'No se pudo acceder al cuaderno. Vuelve a intentarlo.'
  } finally {
    window.removeEventListener('beforeunload', pendingWrite)
  }
}

export function openView(view: SavedView) {
  if (view.pair) {
    openWorkspace(view.id)
    return
  }
  const { data } = state()
  const scene = fixedScene(view.scene, view.bounds)
  if (view.revision !== data.manifest.revision) {
    location.assign(encodeScene(scene, view.revision, location.href))
    return
  }
  setUI({ dialog: null, panel: null, resultIds: undefined, editId: undefined })
  change(scene)
}
export function openWorkspace(researchId?: string) {
  setUI({ dialog: null, panel: null, editId: undefined, resultIds: undefined, researchId })
  change({ mode: 'book', workspace: true })
}
function validateFocus(data: Catalogue, scene: Scene, warning?: string) {
  if (scene.pinned && !isFacility(data.byId.get(scene.pinned))) {
    scene = { ...scene, pinned: null }
    warning = 'La referencia fijada no está disponible en esta edición.'
  }
  if (scene.focus && !data.byId.has(scene.focus)) {
    scene = { ...scene, focus: null }
    warning = 'La entidad enlazada no figura en esta edición.'
  }
  if (!warning && !data.places.slice(1).length)
    warning = 'El índice de ciudades no está disponible. Se mantienen los activos.'
  return { scene, warning }
}

// Preserve the original manifest and any changes made while the directory was loading.
export function attachAssets(data: Catalogue) {
  const prior = state()
  if (data.directoryOnly || !prior.data.directoryOnly || data.manifest !== prior.data.manifest) return
  const { scene, warning } = validateFocus(data, prior.scene)
  setUI({ data, scene, ...(warning ? { message: { text: warning } } : {}) })
  if (scene !== prior.scene) remember(scene, false)
}

export function start(data: Catalogue, scene: Scene, warning?: string) {
  let entries: SavedView[] = [],
    blocked = false
  try {
    entries = readNotebook()
  } catch {
    blocked = true
  }
  try {
    setUI({ suppressShortcuts: localStorage.getItem(shortcutKey) === 'off' })
  } catch {
    /* Default on if storage is disabled. */
  }
  if (!data.directoryOnly) {
    const checked = validateFocus(data, scene, warning)
    scene = checked.scene
    warning = checked.warning
  }
  setUI({ data, scene, entries, blocked, message: warning ? { text: warning } : undefined })
  remember(scene, false)
  const back = () => {
    try {
      const previous = decodeScene(location.href)
      if (previous.revision && previous.revision !== data.manifest.revision) {
        location.reload()
        return
      }
      setUI({ scene: previous.scene, dialog: null, panel: null, resultIds: undefined })
      remember(previous.scene, false)
    } catch {
      notify('No se ha podido abrir esta vista.')
    }
  }
  const storage = (event: StorageEvent) => {
    if (event.key === localKey || event.key === null) {
      try {
        setUI({ entries: readNotebook(), blocked: false })
      } catch {
        setUI({ blocked: true })
      }
    }
  }
  window.addEventListener('popstate', back)
  window.addEventListener('storage', storage)
  return () => {
    window.removeEventListener('popstate', back)
    window.removeEventListener('storage', storage)
  }
}
