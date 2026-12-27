// Mapa: a zona de exclusão que se está a desenhar em círculo ou em faixa.
import L from 'leaflet'
import { nextOf } from '../../hooks/useDraftEntry.js'
import { radiusOf } from '../../mission/drawMeasure.js'
import { circleRing, stripRing } from '../../mission/zones.js'
import { ZONE_DRAFT_COLOR, toLatLng } from './leaflet.js'

/**
 * O círculo à volta do centro marcado, com o raio escrito, até ao rato ou, com ele
 * fora do mapa, o do campo (o que o «Concluir» do cartão usa); ou a faixa ao longo
 * da linha, até ao vértice seguinte. Segue o estado das medidas (useDraftEntry),
 * sem passar pelo React. Devolve a limpeza.
 * @param {{
 *   layersRef: any,
 *   store: any,
 *   shape: string|null,
 *   radiusLabel: string,
 * }} o `shape`: null sem zona em desenho; `radiusLabel` com `{r}`
 */
export function drawZoneDraft({ layersRef, store, shape, radiusLabel }) {
  const g = layersRef.current?.zoneDraft
  if (!g || (shape !== 'circle' && shape !== 'strip')) return

  const draw = () => {
    g.clearLayers()
    const s = store.get()
    if (s.vertices.length === 0) return
    const circle = shape === 'circle'
    const r = circle ? radiusOf(s) : null
    const next = circle ? null : nextOf(s)
    const line = next ? [...s.vertices, next.point] : s.vertices
    const ring = circle
      ? r && circleRing(s.vertices[0], r)
      : line.length > 1
        ? stripRing(line, s.widthM)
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
    if (!circle) return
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
  draw()
  const stop = store.subscribe(draw)
  return () => {
    stop()
    g.clearLayers()
  }
}
