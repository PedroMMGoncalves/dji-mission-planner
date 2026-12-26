// Mapa: os pontos (GCPs, fotos e pontos de inspecção).
import L from 'leaflet'
import { BACK, toLatLng } from './leaflet.js'

/**
 * Os alvos GCP, arrastáveis.
 * @param {{
 *   layersRef: any,
 *   gcps: any,
 *   stateRef: any,
 *   areaBack: boolean,
 *   dragEndRef: any,
 * }} o
 */
export function drawGcps({ layersRef, gcps, stateRef, areaBack, dragEndRef }) {
  const g = layersRef.current?.gcps
  if (!g) return
  g.clearLayers()
  if (!gcps) return
  const draggable = Boolean(stateRef.current.onGcpDrag) && !areaBack
  gcps.forEach(({ id, point, manual }) => {
    const m = L.marker(toLatLng(point), {
      icon: L.divIcon({
        className: `gcp-marker${manual ? ' gcp-manual' : ''}`,
        html: `<div class="gcp-target"></div><div class="gcp-label">${id}</div>`,
        iconSize: null,
      }),
      // arrastável: o operador afina o alvo (um caminho, um afloramento)
      interactive: draggable,
      draggable,
      bubblingMouseEvents: false,
      zIndexOffset: 400,
      ...(areaBack ? BACK : null),
    }).addTo(g)
    if (draggable) {
      m.on('dragstart', () => {
        dragEndRef.current = Infinity
      })
      m.on('dragend', () => {
        dragEndRef.current = performance.now()
        const q = m.getLatLng()
        stateRef.current.onGcpDrag?.(id, [q.lng, q.lat])
      })
    }
  })
}

/**
 * Onde o comando dispara.
 * @param {{
 *   layersRef: any,
 *   photoPoints: any,
 * }} o
 */
export function drawPhotos({ layersRef, photoPoints }) {
  const g = layersRef.current?.photos
  if (!g) return
  g.clearLayers()
  if (!photoPoints?.length) return
  for (const p of photoPoints) {
    L.circleMarker(toLatLng(p), {
      radius: 1.8,
      stroke: false,
      fillColor: '#fde68a',
      fillOpacity: 0.95,
      interactive: false,
      renderer: layersRef.current.canvas,
    }).addTo(g)
  }
}

/**
 * Os pontos de inspecção, numerados e arrastáveis.
 * @param {{
 *   layersRef: any,
 *   inspectPoints: any,
 *   areaBack: boolean,
 *   stateRef: any,
 * }} o
 */
export function drawInspect({ layersRef, inspectPoints, areaBack, stateRef }) {
  const g = layersRef.current?.inspect
  if (!g) return
  g.clearLayers()
  if (!inspectPoints || inspectPoints.length === 0) return
  inspectPoints.forEach((p, i) => {
    const m = L.marker(toLatLng(p.point), {
      icon: L.divIcon({
        className: 'inspect-marker',
        html: `<div class="inspect-dot">${i + 1}</div><div class="inspect-label">${String(p.label ?? '').replace(/[<>&]/g, '')}</div>`,
        iconSize: null,
      }),
      draggable: !areaBack,
      zIndexOffset: 600,
      ...(areaBack ? BACK : null),
    }).addTo(g)
    m.on('dragend', () => {
      const q = m.getLatLng()
      stateRef.current.onInspectDrag?.(p.id, [q.lng, q.lat])
    })
  })
}
