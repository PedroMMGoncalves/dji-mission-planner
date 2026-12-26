// Mapa: as pré-visualizações dos modos fachada, corredor, órbita e circular.
import L from 'leaflet'
import { toLatLng } from './leaflet.js'

/**
 * O pé da face, a linha afastada e os rumos.
 * @param {{
 *   layersRef: any,
 *   facePreview: any,
 * }} o
 */
export function drawFace({ layersRef, facePreview }) {
  const g = layersRef.current?.face
  if (!g) return
  g.clearLayers()
  if (!facePreview) return
  if (facePreview.baseline?.length >= 2) {
    L.polyline(facePreview.baseline.map(toLatLng), {
      color: '#f97316',
      weight: 3,
    }).addTo(g)
  }
  if (facePreview.offsetLine?.length >= 2) {
    L.polyline(facePreview.offsetLine.map(toLatLng), {
      color: '#38bdf8',
      weight: 2,
      dashArray: '6 4',
    }).addTo(g)
  }
  if (facePreview.ticks) {
    facePreview.ticks.forEach(([a, b]) => {
      L.polyline([toLatLng(a), toLatLng(b)], {
        color: '#fde047',
        weight: 1.5,
        opacity: 0.9,
      }).addTo(g)
    })
  }
}

/**
 * O eixo, a faixa coberta, as passagens e os rótulos dos voos.
 * @param {{
 *   layersRef: any,
 *   corridorPreview: any,
 * }} o
 */
export function drawCorridor({ layersRef, corridorPreview }) {
  const g = layersRef.current?.corridor
  if (!g) return
  g.clearLayers()
  if (!corridorPreview) return
  if (corridorPreview.buffer?.length >= 3) {
    L.polygon(corridorPreview.buffer.map(toLatLng), {
      color: '#f97316',
      weight: 1,
      opacity: 0.5,
      fillColor: '#f97316',
      fillOpacity: 0.08,
      interactive: false,
    }).addTo(g)
  }
  if (corridorPreview.centreline?.length >= 2) {
    L.polyline(corridorPreview.centreline.map(toLatLng), {
      color: '#f97316',
      weight: 3,
    }).addTo(g)
  }
  corridorPreview.passes?.forEach((seg) => {
    if (seg.length < 2) return
    L.polyline(seg.map(toLatLng), {
      color: '#fde047',
      weight: 2,
      opacity: 0.95,
    }).addTo(g)
  })
  // vários voos: as passagens de cada um na sua cor, e o rótulo no início
  corridorPreview.pieces?.forEach((piece) => {
    piece.passes?.forEach((seg) => {
      if (seg.length < 2) return
      L.polyline(seg.map(toLatLng), {
        color: piece.color,
        weight: 2,
        opacity: 0.95,
      }).addTo(g)
    })
    if (piece.start) {
      L.marker(toLatLng(piece.start), {
        icon: L.divIcon({
          className: 'corridor-flight-label',
          html: `<span style="background:${piece.color}">${String(piece.label).replace(/[<>&]/g, '')}</span>`,
          iconSize: null,
        }),
        interactive: false,
        keyboard: false,
      }).addTo(g)
    }
  })
  // as fotos do corredor vão na camada das fotos (photoPoints), para a
  // legenda as mostrar e esconder com as dos outros modos
}

/**
 * O anel, os rumos e o POI, arrastável.
 * @param {{
 *   layersRef: any,
 *   orbitPreview: any,
 *   stateRef: any,
 * }} o
 */
export function drawOrbit({ layersRef, orbitPreview, stateRef }) {
  const g = layersRef.current?.orbit
  if (!g) return
  g.clearLayers()
  if (!orbitPreview) return
  if (orbitPreview.ring?.length >= 2) {
    L.polyline(orbitPreview.ring.map(toLatLng), {
      color: '#38bdf8',
      weight: 2,
      dashArray: '6 4',
    }).addTo(g)
  }
  if (orbitPreview.ticks) {
    orbitPreview.ticks.forEach(([a, b]) => {
      L.polyline([toLatLng(a), toLatLng(b)], {
        color: '#fde047',
        weight: 1.5,
        opacity: 0.9,
      }).addTo(g)
    })
  }
  if (orbitPreview.poi) {
    const icon = L.divIcon({ className: 'anchor-handle', iconSize: [16, 16] })
    const m = L.marker(toLatLng(orbitPreview.poi), {
      icon,
      draggable: true,
      zIndexOffset: 550,
    }).addTo(g)
    m.on('dragend', () => {
      const p = m.getLatLng()
      stateRef.current.onOrbitPoiDrag?.([p.lng, p.lat])
    })
  }
}

/**
 * Os círculos da grelha e a rota que os liga.
 * @param {{
 *   layersRef: any,
 *   circularPreview: any,
 * }} o
 */
export function drawCircular({ layersRef, circularPreview }) {
  const g = layersRef.current?.circular
  if (!g) return
  g.clearLayers()
  if (!circularPreview) return
  const renderer = layersRef.current?.canvas
  circularPreview.circles?.forEach((c) => {
    L.circle(toLatLng(c.centre), {
      radius: circularPreview.radiusM,
      color: c.clockwise ? '#38bdf8' : '#a78bfa',
      weight: 1,
      opacity: 0.7,
      fill: false,
      dashArray: '4 4',
      interactive: false,
      renderer,
    }).addTo(g)
  })
  if (circularPreview.path?.length >= 2) {
    L.polyline(circularPreview.path.map(toLatLng), {
      color: '#fde047',
      weight: 1.5,
      opacity: 0.9,
      interactive: false,
      renderer,
    }).addTo(g)
  }
}
