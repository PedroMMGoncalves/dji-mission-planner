// Mapa: a zona de exclusão que se está a desenhar em círculo ou em faixa.
import L from 'leaflet'
import { circleRing, distanceM, stripRing } from '../../mission/zones.js'
import { ZONE_DRAFT_COLOR, toLatLng } from './leaflet.js'

/**
 * O círculo à volta do centro marcado, com o raio do campo até o rato se mexer e
 * depois até ele; ou a faixa ao longo da linha, com o troço até ao rato. Devolve
 * a limpeza.
 * @param {{
 *   layersRef: any,
 *   mapRef: any,
 *   shape: string|null,
 *   points: number[][],
 *   radiusM: number,
 *   widthM: number,
 *   radiusLabel: string,
 * }} o `shape`: null sem zona em desenho; `radiusLabel` com `{r}`
 */
export function drawZoneDraft({ layersRef, mapRef, shape, points, radiusM, widthM, radiusLabel }) {
  const g = layersRef.current?.zoneDraft
  const map = mapRef.current
  if (!g || !map) return
  g.clearLayers()
  if ((shape !== 'circle' && shape !== 'strip') || points.length === 0) return

  const draw = (cursor) => {
    g.clearLayers()
    const r = cursor ? distanceM(points[0], cursor) : radiusM
    const line = cursor ? [...points, cursor] : points
    const ring =
      shape === 'circle'
        ? circleRing(points[0], r)
        : line.length > 1
          ? stripRing(line, widthM)
          : null
    if (!ring) return
    L.polygon(ring.map(toLatLng), {
      color: ZONE_DRAFT_COLOR,
      weight: 2,
      dashArray: '6 4',
      fillColor: ZONE_DRAFT_COLOR,
      fillOpacity: 0.12,
      className: 'zone-preview',
      interactive: false,
    }).addTo(g)
    if (shape !== 'circle') return
    // o rótulo em cima do círculo, com o raio
    L.marker(toLatLng(ring[0]), {
      icon: L.divIcon({
        className: 'zone-measure',
        html: `<span>${radiusLabel.replace('{r}', String(Math.round(r)))}</span>`,
        iconSize: null,
      }),
      interactive: false,
      keyboard: false,
    }).addTo(g)
  }
  draw(null)
  const onMove = (e) => draw([e.latlng.lng, e.latlng.lat])
  // fora do mapa vale a medida do campo, que é a que o «Concluir» do cartão usa
  const onOut = () => draw(null)
  map.on('mousemove', onMove)
  map.on('mouseout', onOut)
  return () => {
    map.off('mousemove', onMove)
    map.off('mouseout', onOut)
    g.clearLayers()
  }
}
