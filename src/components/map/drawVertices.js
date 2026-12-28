// Mapa: os vértices da área e das zonas de exclusão, que se seleccionam,
// arrastam, inserem (pontos intermédios) e removem.
import L from 'leaflet'
import { MIDPOINT_SIDE_PX, VERTEX_GAP_PX } from '../../mission/limits/zones.js'
import { snapWhileDragging } from './drawSnap.js'
import { shareHits } from './handleHits.js'
import { MAP_CLICK_MODES } from '../../mission/mapModes.js'
import { toLatLng } from './leaflet.js'

/** O dedo parado: a partir de quanto tempo é um toque longo, e o que pode tremer. */
const LONG_PRESS_MS = 500
const LONG_PRESS_PX = 10
/** Até quanto depois de um toque o menu de contexto é dele, e não do botão direito. */
const TOUCH_MENU_MS = 1500

/**
 * Com uma ferramenta de marcar na mão (base, ponto, régua) um gesto num vértice não o edita.
 * A de pôr a forma fica na mão com ela já posta: aí os vértices são os dela.
 */
const marking = (stateRef) => {
  const { mode } = stateRef.current
  return MAP_CLICK_MODES.has(mode) && mode !== 'anchor'
}

/** Um ponto do ecrã, no mapa. */
const pointerLonLat = (map, e) => {
  const p = map.mouseEventToLatLng(e.originalEvent)
  return [p.lng, p.lat]
}

/**
 * Os vértices que se mostram: numa zona pequena no ecrã (um círculo ao longe)
 * tapavam-se uns aos outros e ao interior dela. O seleccionado fica sempre.
 */
function spaced(points, keep) {
  let last = null
  return points.map((p, i) => {
    const show = i === keep || !last || last.distanceTo(p) >= VERTEX_GAP_PX
    if (show) last = p
    return show
  })
}

/**
 * Os vértices de um anel e os pontos intermédios dele.
 * @param {{
 *   group: any,
 *   map: any,
 *   ring: number[][],
 *   zone: number|null,
 *   n?: number,
 *   noFly: boolean,
 *   selected: number|null,
 *   title: string,
 *   dragEndRef: any,
 *   stateRef: any,
 *   handles: import('./handleHits.js').Handle[],
 * }} o `zone`: null nos da área; `n`: o número da zona; `handles`: junta-lhe as pegas desenhadas
 */
function drawRing({
  group,
  map,
  ring,
  zone,
  n = 0,
  noFly,
  selected,
  title,
  dragEndRef,
  stateRef,
  handles,
}) {
  const ofZone = zone != null
  const kind = ofZone ? ` zone-of-${n}${noFly ? ' no-fly' : ''}` : ''
  const px = ofZone ? ring.map((v) => map.latLngToLayerPoint(toLatLng(v))) : null
  const shown = px ? spaced(px, selected) : null
  ring.forEach((v, i) => {
    if (shown && !shown[i]) return
    const on = selected === i
    const name = title.replace('{i}', String(i + 1))
    const icon = L.divIcon({
      className: `${ofZone ? 'zone-vertex-handle' : 'vertex-handle'}${kind}${on ? ' vertex-selected' : ''}`,
      // a caixa, centrada no vértice; a zona sensível e o ponto são do index.css
      iconSize: [24, 24],
    })
    const m = L.marker(toLatLng(v), {
      icon,
      draggable: true,
      title: name,
      // por cima dos pontos intermédios; o escolhido, por cima de todas as pegas
      zIndexOffset: on ? 450 : 100,
    }).addTo(group)
    handles.push({ marker: m, mid: false })
    const select = () => stateRef.current.onVertexSelect({ zone, index: i })
    m.on('click', (e) => {
      // num modo de marcar (base, ponto de inspecção) o clique é do mapa
      if (marking(stateRef)) stateRef.current.onMapClick(pointerLonLat(map, e))
      else select()
    })
    // quando o dedo lhe tocou por último
    let touched = -Infinity
    snapWhileDragging({ marker: m, map, zone, stateRef })
    m.on('dragend', () => {
      dragEndRef.current = performance.now()
      const p = m.getLatLng()
      stateRef.current.onVertexDrag(zone, i, [p.lng, p.lat])
    })
    const el = m.getElement()
    if (el) {
      el.setAttribute('aria-label', name)
      el.setAttribute('aria-pressed', String(on))
      L.DomEvent.on(el, 'keydown', (/** @type {any} */ e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        L.DomEvent.stop(e)
        // já escolhido, o Enter passa às coordenadas dele (VertexBox)
        if (on && e.key === 'Enter') stateRef.current.onVertexEdit?.()
        else select()
      })
      // o dedo parado escolhe o vértice, como um toque: a caixa dele tem «Remover vértice».
      // Só ao levantar, senão o marcador refazia-se a meio e o arrasto perdia-se; o toque
      // curto é o clique
      let at = null
      const spot = (e) => [e.touches[0].clientX, e.touches[0].clientY]
      const reach = (e) => Math.hypot(spot(e)[0] - at.p[0], spot(e)[1] - at.p[1])
      L.DomEvent.on(el, 'touchstart', (/** @type {any} */ e) => {
        touched = performance.now()
        at = e.touches.length === 1 ? { p: spot(e), t: touched } : null
      })
      L.DomEvent.on(el, 'touchmove', (/** @type {any} */ e) => {
        if (at && reach(e) > LONG_PRESS_PX) at = null
      })
      L.DomEvent.on(el, 'touchcancel', () => {
        at = null
      })
      L.DomEvent.on(el, 'touchend', () => {
        touched = performance.now()
        if (at && touched - at.t >= LONG_PRESS_MS && !marking(stateRef)) select()
        at = null
      })
    }
    // clique direito remove o vértice (mínimo 3); o que o browser faz de um toque longo, não
    m.on('contextmenu', (e) => {
      e.originalEvent?.preventDefault()
      if (performance.now() - touched < TOUCH_MENU_MS || marking(stateRef)) return
      stateRef.current.onVertexDelete(zone, i)
    })
  })

  // Pontos intermédios: arrastar insere um novo vértice nessa aresta
  const midIcon = L.divIcon({
    className: `${ofZone ? 'zone-midpoint-handle' : 'midpoint-handle'}${kind}`,
    iconSize: [18, 18],
  })
  ring.forEach((v, i) => {
    const j = (i + 1) % ring.length
    if (px && px[i].distanceTo(px[j]) < MIDPOINT_SIDE_PX) return
    const next = ring[j]
    const mid = [(v[0] + next[0]) / 2, (v[1] + next[1]) / 2]
    const mm = L.marker(toLatLng(mid), { icon: midIcon, draggable: true, keyboard: false })
    mm.addTo(group)
    handles.push({ marker: mm, mid: true })
    snapWhileDragging({ marker: mm, map, zone, stateRef })
    mm.on('dragend', () => {
      dragEndRef.current = performance.now()
      const p = mm.getLatLng()
      stateRef.current.onVertexInsert(zone, i + 1, [p.lng, p.lat])
    })
  })
}

/**
 * Os vértices da área (`editable`) e os das zonas (`zonesEditable`: também com a
 * área feita de células, em que os dela não se mexem).
 * @param {{
 *   group: any,
 *   map: any,
 *   ring: number[][],
 *   holes: number[][][]|null,
 *   zoneNumbers?: number[],
 *   noFlySet: Set<number>,
 *   editable: boolean,
 *   zonesEditable: boolean,
 *   selected: {zone: number|null, index: number}|null,
 *   refocus: boolean,
 *   titles: {area: string, zone: string},
 *   dragEndRef: any,
 *   stateRef: any,
 * }} o
 */
export function drawVertices({
  group,
  map,
  ring,
  holes,
  zoneNumbers = [],
  noFlySet,
  editable,
  zonesEditable,
  selected,
  refocus,
  titles,
  dragEndRef,
  stateRef,
}) {
  const at = (zone) => (selected && selected.zone === zone ? selected.index : null)
  /** @type {import('./handleHits.js').Handle[]} */
  const handles = []
  const common = { group, map, dragEndRef, stateRef, handles }
  if (zonesEditable)
    (holes ?? []).forEach((h, k) =>
      drawRing({
        ...common,
        ring: h,
        zone: k,
        noFly: noFlySet.has(k),
        selected: at(k),
        n: zoneNumbers[k] ?? k + 1,
        title: titles.zone.replace('{n}', String(zoneNumbers[k] ?? k + 1)),
      }),
    )
  if (editable)
    drawRing({ ...common, ring, zone: null, noFly: false, selected: at(null), title: titles.area })
  shareHits(map, handles)
  // o marcador que tinha o foco foi redesenhado: o foco fica no vértice escolhido
  if (refocus && selected) {
    const all = map.getContainer().getElementsByClassName('vertex-selected')
    all[0]?.focus({ preventScroll: true })
  }
}
