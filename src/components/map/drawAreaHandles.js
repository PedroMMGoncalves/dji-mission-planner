// Mapa: as pegas da área inteira (mover, no centro; rodar, por cima dela) e o lado
// a âmbar: o de alinhar as linhas ou o do vértice seleccionado (#274).
import L from 'leaflet'
import { turnOf } from '../../mission/angles.js'
import { areaPivot, moveShape, mover } from '../../mission/areaTransform.js'
import {
  AREA_TURN_BIG_DEG,
  AREA_TURN_DEG,
  HANDLE_HIT_MIN_PX,
  ROTATE_STEM_PX,
  SIDE_PICK_PX,
  VERTEX_STEP_BIG_M,
  VERTEX_STEP_M,
} from '../../mission/limits/zones.js'
import { freeSpot, shareAreaHit } from './handleHits.js'
import { MAP_CLICK_MODES } from '../../mission/mapModes.js'
import { toLatLng } from './leaflet.js'

const ACTIVE = '#fbbf24'
/** O lado da pega, no ecrã; ao toque, a zona sensível é maior (index.css). */
const HANDLE_PX = 26
/** A distância a que uma pega e o pino de uma base não se tocam (o pino tem 30 px). */
const APART_PX = HANDLE_PX / 2 + 16
/** E a que não tapa um vértice: o ponto que dele se vê fica todo de fora. */
const VERTEX_APART_PX = HANDLE_PX / 2 + HANDLE_HIT_MIN_PX
/** O desvio da pega de mover, quando uma base ou um vértice está no centro da área. */
const ASIDE_PX = 40

/** Se a pega em `p` (píxeis do mapa) ficava, toda ou em parte, fora dele ou por baixo do que flutua por cima. */
function hidden(map, p) {
  const box = map.getContainer()
  const { left, top } = box.getBoundingClientRect()
  const r = HANDLE_PX / 2
  return [
    [0, 0],
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ].some(([x, y]) => {
    const at = document.elementFromPoint?.(left + p.x + x, top + p.y + y)
    // sem ecrã (os testes) não há o que tape
    return document.elementFromPoint && (!box.contains(at) || at?.closest('.leaflet-control'))
  })
}
const svg = (d) =>
  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const MOVE_ICON = svg('M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3')
const TURN_ICON = svg('M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7')

/** Este e norte de cada seta. @type {Record<string, [number, number]>} */
const ARROWS = {
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

/**
 * As pegas de mover e de rodar. Enquanto se arrastam, o contorno e as zonas
 * seguem-nas a tracejado; a área só muda ao largar. Com o foco nelas, as setas
 * fazem o mesmo. Devolve a limpeza.
 * @param {{
 *   map: any,
 *   movable: boolean,
 *   rotatable: boolean,
 *   anchorCenter: number[]|null,
 *   ring: number[][]|null,
 *   holes: number[][][]|null,
 *   labels: {move: string, moveTip: string, turn: string, turnTip: string},
 *   stateRef: any,
 *   dragEndRef: any,
 *   focusRef: {current: string|null},
 *   pins?: number[][],
 *   column?: HTMLElement|null,
 * }} o `rotatable`: não num modo de marcar, em que a pega tapava o mapa; `focusRef`:
 *   a pega que tinha o foco quando a área mudou, para ele voltar à nova; `pins`: as bases,
 *   que as pegas não tapam nem ficam por baixo; `column`: os cartões à direita, que mudam de
 *   tamanho
 */
export function addAreaHandles({
  map,
  movable,
  rotatable,
  anchorCenter,
  ring,
  holes,
  labels,
  stateRef,
  dragEndRef,
  focusRef,
  pins = [],
  column = null,
}) {
  // só no modo de área: nos outros modos a pega ficaria no meio do mapa a
  // apanhar os cliques que marcam o corredor, a fachada ou a órbita
  if (!map || !movable) return
  const has = ring?.length >= 3
  const at = anchorCenter
    ? toLatLng(anchorCenter)
    : has
      ? L.latLngBounds(ring.map(toLatLng)).getCenter()
      : null
  if (!at) return
  const group = L.layerGroup().addTo(map)
  const pivot = anchorCenter ?? areaPivot(ring)

  /** A área como ficaria, a tracejado. */
  const ghost = L.layerGroup().addTo(group)
  const showGhost = (to) => {
    ghost.clearLayers()
    if (!has) return
    const next = moveShape({ ring, holes }, mover({ pivot, ...to }))
    for (const r of [next.ring, ...(next.holes ?? [])])
      L.polygon(r.map(toLatLng), {
        color: ACTIVE,
        weight: 2,
        dashArray: '6 4',
        fill: false,
        interactive: false,
        className: 'area-ghost',
      }).addTo(ghost)
  }

  const handle = (key, point, icon, name, tip, onKey, side = 'top') => {
    const marker = L.marker(point, {
      icon: L.divIcon({
        className: `area-handle ${key}`,
        html: icon,
        iconSize: [HANDLE_PX, HANDLE_PX],
      }),
      draggable: true,
      zIndexOffset: 400,
    }).addTo(group)
    marker.bindTooltip(tip, {
      className: 'handle-tip',
      direction: side,
      offset: side === 'top' ? [0, -14] : [16, 0],
    })
    // a pega fica no centro da área: num modo de marcar (base, ponto de
    // inspecção, POI) o clique nela é um clique no mapa nesse ponto
    marker.on('click', (e) => {
      const s = stateRef.current
      if (MAP_CLICK_MODES.has(s.mode)) s.onMapClick([e.latlng.lng, e.latlng.lat])
    })
    const el = marker.getElement()
    el.setAttribute('aria-label', name)
    L.DomEvent.on(el, 'keydown', (/** @type {any} */ e) => {
      const arrow = ARROWS[e.key]
      if (!arrow || e.ctrlKey || e.metaKey || e.altKey) return
      L.DomEvent.stop(e) // as setas também deslocam o mapa
      focusRef.current = key
      onKey(arrow, e.shiftKey)
    })
    if (focusRef.current === key) el.focus({ preventScroll: true })
    return marker
  }

  const move = handle(
    'anchor-handle',
    at,
    MOVE_ICON,
    labels.move,
    labels.moveTip,
    ([east, north], big) => {
      const m = big ? VERTEX_STEP_BIG_M : VERTEX_STEP_M
      stateRef.current.onAreaNudge(east * m, north * m)
    },
  )
  // a meio de um arrasto as pegas são do rato
  let held = false
  const px = (/** @type {any} */ p) => map.latLngToContainerPoint(p)
  /** Os vértices da área e das zonas, no ecrã. */
  const vertexPx = () => [...(ring ?? []), ...(holes ?? []).flat()].map((v) => px(toLatLng(v)))
  /** O que uma pega não tapa: os pinos das bases, os vértices e `others` (outra pega). */
  const obstacles = (others = []) => [
    ...[...pins.map((b) => px(toLatLng(b))), ...others].map(({ x, y }) => ({
      x,
      y,
      apart: APART_PX,
    })),
    ...vertexPx().map(({ x, y }) => ({ x, y, apart: VERTEX_APART_PX })),
  ]
  // onde a pega está em repouso: no centro ou, com uma base lá (ao longe caem no mesmo
  // sítio, e o arrasto levava a base) ou um vértice de uma zona (não se apanhava), ao lado
  let origin = L.latLng(at)
  const homeMove = () => {
    const c = px(at)
    const spots = [
      [0, 0],
      [ASIDE_PX, 0],
      [-ASIDE_PX, 0],
      [0, ASIDE_PX],
      [0, -ASIDE_PX],
    ].map((d) => c.add(d))
    const spot = freeSpot(spots, obstacles())
    origin = spot === spots[0] ? L.latLng(at) : map.containerPointToLatLng(spot)
    move.setLatLng(origin)
  }
  const shiftNow = () => {
    const p = move.getLatLng()
    return [p.lng - origin.lng, p.lat - origin.lat]
  }
  move.on('dragstart', () => {
    held = true
  })
  move.on('drag', () => {
    const [dLon, dLat] = shiftNow()
    showGhost({ to: [pivot[0] + dLon, pivot[1] + dLat] })
  })
  move.on('dragend', () => {
    held = false
    dragEndRef.current = performance.now()
    ghost.clearLayers()
    stateRef.current.onAreaMove(shiftNow())
  })

  /** A zona sensível de uma pega não chega aos vértices do lado dela. */
  const share = (/** @type {any[]} */ ...handles) => {
    const vertices = vertexPx()
    for (const h of handles) shareAreaHit(h, vertices, px(h.getLatLng()), HANDLE_PX / 2)
  }
  let settle = () => {
    homeMove()
    share(move)
  }
  if (has && rotatable) {
    // por cima do lado norte, com uma haste, à mesma distância em qualquer zoom; se um cartão
    // ou uma base a tapava aí, ou se tapava um vértice, noutro lado
    const bounds = L.latLngBounds(ring.map(toLatLng))
    const home = () => {
      const [nw, se] = [px(bounds.getNorthWest()), px(bounds.getSouthEast())]
      const [x, y] = [(nw.x + se.x) / 2, (nw.y + se.y) / 2]
      const sides = [
        { foot: L.point(x, nw.y), out: [0, -ROTATE_STEM_PX] },
        { foot: L.point(x, se.y), out: [0, ROTATE_STEM_PX] },
        { foot: L.point(se.x, y), out: [ROTATE_STEM_PX, 0] },
        { foot: L.point(nw.x, y), out: [-ROTATE_STEM_PX, 0] },
      ].map(({ foot, out }) => [foot, foot.add(out)])
      const seen = sides.filter(([, p]) => !hidden(map, p))
      const tips = (seen.length ? seen : sides.slice(0, 1)).map(([, p]) => p)
      const tip = freeSpot(tips, obstacles([px(move.getLatLng())]))
      return sides.find(([, p]) => p === tip).map((p) => map.containerPointToLatLng(p))
    }
    const stem = L.polyline(home(), {
      color: '#38bdf8',
      weight: 2,
      interactive: false,
      className: 'rotate-stem',
    }).addTo(group)
    const turn = handle(
      'rotate-handle',
      stem.getLatLngs()[1],
      TURN_ICON,
      labels.turn,
      labels.turnTip,
      ([east, north], big) =>
        stateRef.current.onAreaTurn((east + north) * (big ? AREA_TURN_BIG_DEG : AREA_TURN_DEG)),
      'right', // por cima dela está a barra do mapa
    )
    settle = () => {
      homeMove()
      const [foot, tip] = home()
      stem.setLatLngs([foot, tip])
      turn.setLatLng(tip)
      share(move, turn)
    }
    /** O rumo do centro da área à pega, no ecrã (o mapa conserva os ângulos). */
    const aim = () => {
      const c = map.latLngToLayerPoint(toLatLng(pivot))
      const p = map.latLngToLayerPoint(turn.getLatLng())
      return (Math.atan2(p.x - c.x, c.y - p.y) * 180) / Math.PI
    }
    let from = 0
    // a graus certos; mais fino, no campo do cartão
    const turned = () => turnOf(Math.round(aim() - from))
    turn.on('dragstart', () => {
      held = true
      from = aim()
    })
    turn.on('drag', () => {
      const deg = turned()
      showGhost({ deg })
      stem.setLatLngs([toLatLng(pivot), turn.getLatLng()])
      turn.setTooltipContent(`${deg > 0 ? '+' : ''}${deg}°`)
      turn.openTooltip()
    })
    turn.on('dragend', () => {
      held = false
      dragEndRef.current = performance.now()
      const deg = turned()
      ghost.clearLayers()
      turn.setTooltipContent(labels.turnTip)
      settle() // sem rotação, a pega volta ao sítio
      stateRef.current.onAreaRotate(deg)
    })
  }
  const onView = () => {
    if (!held) settle()
  }
  onView()
  map.on('zoomend moveend', onView)
  // os cartões da direita abrem-se e fecham-se por cima da pega
  const watch = column && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onView) : null
  if (column) watch?.observe(column)
  focusRef.current = null

  return () => {
    const el = document.activeElement
    for (const key of ['anchor-handle', 'rotate-handle'])
      if (el?.classList.contains(key) && map.getContainer().contains(el)) focusRef.current = key
    map.off('zoomend moveend', onView)
    watch?.disconnect()
    group.remove()
  }
}

/**
 * O clique junto de um lado da área escolhe-o; noutro sítio do mapa, larga-o. As
 * células e os vértices ficam com os cliques deles. Devolve a limpeza.
 * @param {{map: any, ring: number[][]|null, active: boolean, stateRef: any, dragEndRef: any}} o
 */
export function listenSides({ map, ring, active, stateRef, dragEndRef }) {
  if (!map || !active || !(ring?.length >= 3)) return
  const onClick = (e) => {
    const s = stateRef.current
    // a hora do clique, e não a de o tratar: num computador lento o segundo clique de um
    // duplo clique espera que a área se faça, e passava dos 400 ms
    const at = e.originalEvent?.timeStamp ?? performance.now()
    if (MAP_CLICK_MODES.has(s.mode) || at - dragEndRef.current < 400) return
    const pts = ring.map((p) => map.latLngToLayerPoint(toLatLng(p)))
    let best = null
    let near = SIDE_PICK_PX
    pts.forEach((p, i) => {
      const d = L.LineUtil.pointToSegmentDistance(e.layerPoint, p, pts[(i + 1) % pts.length])
      if (d <= near) [best, near] = [i, d]
    })
    s.onSidePick(best)
  }
  map.on('click', onClick)
  return () => map.off('click', onClick)
}

/**
 * Um lado a âmbar por cima do contorno: o escolhido para alinhar as linhas ou, com um
 * vértice seleccionado, o que lhe chega. Há só um. Devolve a limpeza.
 * @param {{map: any, side: {a: number[], b: number[]}|null}} o
 */
export function drawSide({ map, side }) {
  if (!map || !side) return
  const line = L.polyline([toLatLng(side.a), toLatLng(side.b)], {
    color: ACTIVE,
    weight: 5,
    opacity: 0.95,
    interactive: false,
    className: 'area-side',
  }).addTo(map)
  return () => line.remove()
}
