// Mapa: as camadas de referência (#280), só para ver e prender. Num painel próprio, por
// cima das faixas e transparente aos cliques (MapView.css).
import L from 'leaflet'
import { toLatLng } from './leaflet.js'

const PANE = 'reference'

/** Cinzento claro a tracejado sobre um rasto escuro: lê-se no mapa escuro e no satélite. */
export const REFERENCE_COLOR = '#e2e8f0'
const CASING = '#0f172a'

/** O painel e o desenho em canvas, feitos à primeira camada. */
function rendererOf(map, layersRef) {
  if (!map.getPane(PANE)) map.createPane(PANE)
  const refs = layersRef.current
  refs.referenceCanvas ??= L.canvas({ padding: 0.3, pane: PANE })
  return refs.referenceCanvas
}

/**
 * As camadas à vista, cada uma com um só traço para todas as linhas. O Leaflet
 * simplifica as linhas ao desenhá-las, conforme o zoom; os vértices não mudam.
 * @param {{mapRef: any, layersRef: any, layers: any[]}} o
 */
export function drawReference({ mapRef, layersRef, layers }) {
  const map = mapRef.current
  if (!map || !layers.length) return
  const base = { renderer: rendererOf(map, layersRef), pane: PANE, interactive: false }
  const group = L.layerGroup()
  for (const { lines, points } of layers) {
    const paths = lines.map((line) => line.map(toLatLng))
    if (paths.length) {
      L.polyline(paths, { ...base, color: CASING, weight: 3.5, opacity: 0.7 }).addTo(group)
      const dashes = { color: REFERENCE_COLOR, weight: 1.5, dashArray: '7 4', lineCap: 'butt' }
      L.polyline(paths, /** @type {any} */ ({ ...base, ...dashes })).addTo(group)
    }
    for (const p of points)
      L.circleMarker(toLatLng(p), {
        ...base,
        radius: 3.5,
        color: CASING,
        weight: 1.5,
        fillColor: REFERENCE_COLOR,
        fillOpacity: 1,
      }).addTo(group)
  }
  group.addTo(map)
  return () => group.remove()
}
