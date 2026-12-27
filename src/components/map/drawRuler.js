// Mapa: a régua (#274): dois pontos, a linha entre eles e o rótulo com a distância e o azimute.
import L from 'leaflet'
import { catchOf } from '../../hooks/useDraftEntry.js'
import { azimuthText, sideOf } from '../../mission/drawMeasure.js'
import { toLatLng } from './leaflet.js'
import { followCursor, snapMark } from './drawSnap.js'

const PINK = '#f0abfc'

/**
 * Desenha a medida e, com a régua ligada, segue o rato; devolve a limpeza.
 * @param {{mapRef: any, store: any, active: boolean, a: number[]|null, b: number[]|null}} o
 */
export function addRuler({ mapRef, store, active, a, b }) {
  const map = mapRef.current
  if (!map || (!active && !b)) return
  const g = L.layerGroup().addTo(map)
  const dot = (p) =>
    L.circleMarker(toLatLng(p), {
      radius: 4,
      color: PINK,
      fillColor: '#0f172a',
      fillOpacity: 1,
      weight: 2,
      interactive: false,
    }).addTo(g)

  const draw = () => {
    g.clearLayers()
    const s = store.get()
    const hit = active ? catchOf(s) : null
    if (hit) snapMark(hit).addTo(g)
    if (!a) return
    dot(a)
    const end = b ?? hit?.point ?? s.cursor
    if (!end) return
    L.polyline([a, end].map(toLatLng), {
      color: PINK,
      weight: 3,
      dashArray: '2 6',
      interactive: false,
      className: 'ruler-line',
    }).addTo(g)
    dot(end)
    const { m, deg } = sideOf(a, end)
    L.marker(toLatLng([(a[0] + end[0]) / 2, (a[1] + end[1]) / 2]), {
      icon: L.divIcon({
        className: 'draft-side-label ruler-label',
        html: `<span>${m.toFixed(1)} m · ${azimuthText(deg)}°</span>`,
        iconSize: null,
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 900,
    }).addTo(g)
  }
  draw()
  if (!active) return () => g.remove()
  const unfollow = followCursor(map, store)
  const stop = store.subscribe(draw)
  // com a régua ligada nada no mapa se arrasta nem se escolhe: o clique mede
  const el = map.getContainer()
  el.classList.add('ruling')
  return () => {
    unfollow()
    stop()
    el.classList.remove('ruling')
    g.remove()
  }
}
