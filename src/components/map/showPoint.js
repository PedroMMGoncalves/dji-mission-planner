// Mapa: ir até um ponto que se escreveu em coordenadas (#274).
import L from 'leaflet'
import { TYPED_POINT_ZOOM } from '../../mission/limits/precision.js'
import { toLatLng } from './leaflet.js'

/** [lon, lat] do centro do mapa; null antes de ele existir. */
export function centreOf(map) {
  if (!map) return null
  const { lng, lat } = map.getCenter()
  return [lng, lat]
}

/**
 * O primeiro vértice de uma área aproxima o mapa dele; os outros só mexem no mapa se
 * ficarem fora da vista, e então vê-se o desenho todo.
 * @param {any} map
 * @param {number[]} point
 * @param {number[][]} draft os vértices já postos
 * @param {boolean} hasArea
 */
export function showTypedPoint(map, point, draft, hasArea) {
  if (!map) return
  const at = toLatLng(point)
  if (!hasArea && draft.length === 0 && map.getZoom() < TYPED_POINT_ZOOM)
    map.setView(at, TYPED_POINT_ZOOM)
  else if (!map.getBounds().contains(at))
    map.fitBounds(L.latLngBounds([...draft, point].map(toLatLng)), {
      padding: [80, 80],
      maxZoom: map.getZoom(),
    })
}
