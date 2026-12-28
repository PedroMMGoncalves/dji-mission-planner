// Mapa: a zona sensível das pegas (#280). O index.css dá-lhe o tamanho, maior ao toque,
// e centra-a na pega; aqui diz-se o espaço que cada uma tem (`--room`, px), para duas
// pegas próximas não apanharem os toques uma da outra.
import { HANDLE_HIT_MIN_PX, MIDPOINT_DOT_PX } from '../../mission/limits/zones.js'

/** @typedef {{marker: any, mid: boolean}} Handle `mid`: um ponto intermédio */

/**
 * O raio que cada vértice pode ter: até meio caminho do vértice mais próximo, e sem
 * tapar o ponto intermédio de um lado curto. Os pontos intermédios ficam por baixo dos
 * vértices, e só se dividem entre eles.
 * @param {Array<{x: number, y: number, mid: boolean}>} points no ecrã
 * @returns {number[]} px; Infinity sem vizinhos
 */
export function hitRooms(points) {
  return points.map((p, i) => {
    let room = Infinity
    points.forEach((q, j) => {
      if (i === j || (p.mid && !q.mid)) return
      const d = Math.hypot(p.x - q.x, p.y - q.y)
      room = Math.min(room, !p.mid && q.mid ? d - MIDPOINT_DOT_PX : d / 2)
    })
    return Math.max(HANDLE_HIT_MIN_PX, room)
  })
}

const setRoom = (/** @type {any} */ marker, /** @type {number} */ room) =>
  marker
    .getElement()
    ?.style.setProperty('--room', Number.isFinite(room) ? `${room.toFixed(1)}px` : '99px')

/**
 * Reparte a zona sensível pelas pegas, agora e a cada zoom, enquanto estiverem no mapa.
 * @param {any} map
 * @param {Handle[]} handles
 */
export function shareHits(map, handles) {
  if (handles.length === 0) return
  const share = () => {
    const points = handles.map(({ marker, mid }) => {
      const { x, y } = map.latLngToLayerPoint(marker.getLatLng())
      return { x, y, mid }
    })
    hitRooms(points).forEach((room, i) => setRoom(handles[i].marker, room))
  }
  share()
  map.on('zoomend', share)
  handles[0].marker.once('remove', () => map.off('zoomend', share))
}

/**
 * O espaço de uma pega da área: até aos vértices mais próximos, e nunca menos do que ela.
 * @param {any} marker
 * @param {Array<{x: number, y: number}>} vertices no ecrã
 * @param {{x: number, y: number}} at
 * @param {number} own o raio da pega desenhada
 */
export function shareAreaHit(marker, vertices, at, own) {
  const near = Math.min(...vertices.map((v) => Math.hypot(v.x - at.x, v.y - at.y)))
  setRoom(marker, Math.max(own, near - HANDLE_HIT_MIN_PX))
}

/** O espaço livre à volta de `p`, para lá do que cada obstáculo pede (px); negativo, tapa um. */
const clearanceAt = (p, obstacles) =>
  Math.min(...obstacles.map((o) => Math.hypot(o.x - p.x, o.y - p.y) - o.apart))

/**
 * O sítio de uma pega: o primeiro de `spots` que não tapa nada ou, sem nenhum, o que fica
 * mais longe do que há à volta.
 * @template {{x: number, y: number}} P
 * @param {P[]} spots pela ordem de preferência
 * @param {Array<{x: number, y: number, apart: number}>} obstacles `apart`: a que distância não
 *   se tocam
 * @returns {P}
 */
export function freeSpot(spots, obstacles) {
  if (obstacles.length === 0) return spots[0]
  const room = spots.map((p) => clearanceAt(p, obstacles))
  const free = room.findIndex((r) => r >= 0)
  return spots[free >= 0 ? free : room.indexOf(Math.max(...room))]
}
