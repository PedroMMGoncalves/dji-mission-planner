// Mapa: o que se vê de facto, entre os cartões e as barras que flutuam por cima dele. Ao
// concluir uma área, ou ao escrever um vértice, o mapa só mexe se ele ficasse tapado.
import L from 'leaflet'
import { toLatLng } from './leaflet.js'

/** Do Leaflet e dos cartões: o que tapa o mapa. */
const FLOATING =
  '.leaflet-control-zoom, .leaflet-control-layers, .map-legend, .map-bar, .map-tools, .map-column > *'

/**
 * Os rectângulos do que flutua por cima do mapa, em píxeis dele.
 * @param {any} map
 * @returns {any[]}
 */
export function floating(map) {
  const box = map.getContainer()
  const { left, top } = box.getBoundingClientRect()
  return [...(box.closest('main')?.querySelectorAll(FLOATING) ?? [])]
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) =>
      L.bounds([r.left - left, r.top - top], /** @type {any} */ ([r.right - left, r.bottom - top])),
    )
}

/** Se um rectângulo está dentro de um contorno que não lhe toca nos lados: basta um canto. */
const holds = (px, { x, y }) =>
  px.reduce((inside, a, i) => {
    const b = px[(i + 1) % px.length]
    const cuts = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    return cuts ? !inside : inside
  }, false)

/**
 * Se um contorno está todo à vista: dentro do mapa, e sem nada por cima dele.
 * @param {any} map
 * @param {number[][]} ring
 */
export function ringClear(map, ring) {
  const size = map.getSize()
  const px = ring.map((v) => map.latLngToContainerPoint(toLatLng(v)))
  if (px.some((p) => p.x < 0 || p.y < 0 || p.x > size.x || p.y > size.y)) return false
  return floating(map).every(
    (r) =>
      !holds(px, r.min) &&
      px.every((p, i) => !L.LineUtil.clipSegment(p, px[(i + 1) % px.length], r)),
  )
}
