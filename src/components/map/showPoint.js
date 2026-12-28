// Mapa: ir até um ponto que se escreveu em coordenadas (#274).
import L from 'leaflet'
import { TYPED_POINT_ZOOM } from '../../mission/limits/precision.js'
import { pointClear, wayOut } from '../../utils/mapFit.js'
import { floating } from './clearView.js'
import { toLatLng } from './leaflet.js'

/** [lon, lat] do centro do mapa; null antes de ele existir. */
export function centreOf(map) {
  if (!map) return null
  const { lng, lat } = map.getCenter()
  return [lng, lat]
}

/**
 * O primeiro vértice de uma área aproxima o mapa dele; os outros só mexem no mapa se
 * ficarem fora da vista ou por baixo de uma barra, e então vê-se o desenho todo, se couber.
 * @param {any} map
 * @param {number[]} point
 * @param {number[][]} draft os vértices, já com este
 * @param {boolean} hasArea
 */
export function showTypedPoint(map, point, draft, hasArea) {
  if (!map) return
  const at = toLatLng(point)
  const covers = floating(map)
  const px = () => map.latLngToContainerPoint(at)
  if (!hasArea && draft.length <= 1 && map.getZoom() < TYPED_POINT_ZOOM)
    map.setView(at, TYPED_POINT_ZOOM, { animate: false })
  else if (!pointClear(px(), covers, map.getSize()))
    map.fitBounds(L.latLngBounds([...draft, point].map(toLatLng)), {
      padding: [80, 80],
      maxZoom: map.getZoom(),
      animate: false,
    })
  const by = wayOut(px(), covers, map.getSize())
  if (by) map.panBy(by, { animate: false })
}
