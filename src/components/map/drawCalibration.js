// Mapa: a figura de calibração do magnetómetro, por cima do plano.
import L from 'leaflet'
import { CALIBRATION_COLOR } from '../../mission/calibrationFlight.js'
import { MARK_MIN_PX } from '../../mission/calibrationMark.js'
import { BACK_PANE, CALIBRATION_PANE, toLatLng } from './leaflet.js'

/** Escuro por fora, branco, e a cor por dentro: lê-se sem a cor e sobre qualquer fundo. */
const STROKES = [
  { color: '#0a0f1c', weight: 10 },
  { color: '#ffffff', weight: 7 },
  { color: CALIBRATION_COLOR, weight: 3.5 },
]
const plain = (s) => String(s).replace(/[<>&"]/g, '')

/**
 * A figura e o nome; de longe, onde ela já não se lê, um símbolo no sítio dela. Fora da
 * missão, a tracejado. Devolve a limpeza.
 * @param {{
 *   layersRef: any,
 *   mapRef: any,
 *   mark: import('../../mission/calibrationMark.js').CalibrationMark|null,
 *   name: string,
 *   areaBack: boolean,
 * }} o `name`: calibrationName
 */
export function drawCalibration({ layersRef, mapRef, mark, name, areaBack }) {
  const g = layersRef.current?.calibration
  const map = mapRef.current
  if (!g || !map) return undefined
  g.clearLayers()
  if (!mark) return undefined
  const base = { pane: areaBack ? BACK_PANE : CALIBRATION_PANE, interactive: false }
  const lines = mark.legs.map((l) => l.map(toLatLng))
  let far = null
  const paint = () => {
    const box = L.latLngBounds(lines.flat())
    const [a, b] = [box.getNorthWest(), box.getSouthEast()].map((p) => map.project(p))
    const now = Math.max(b.x - a.x, b.y - a.y) < MARK_MIN_PX
    if (now === far) return
    far = now
    g.clearLayers()
    if (far)
      L.marker(toLatLng(mark.center), {
        ...base,
        icon: L.divIcon({
          className: 'calibration-mark',
          html: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 1.5 22.5 12 12 22.5 1.5 12Z" fill="${mark.out ? '#ffffff' : CALIBRATION_COLOR}" stroke="#0a0f1c" stroke-width="1.5"/><path d="M12 5 19 12 12 19 5 12Z" fill="${CALIBRATION_COLOR}" stroke="#ffffff" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="#ffffff"/></svg>`,
          iconSize: [24, 24],
        }),
        keyboard: false,
      }).addTo(g)
    else
      STROKES.forEach((s, i) =>
        L.polyline(lines, {
          ...base,
          ...s,
          lineCap: 'round',
          dashArray: mark.out && i === 2 ? '7 8' : undefined,
          className: i === 2 ? `calibration-figure${mark.out ? ' out' : ''}` : 'calibration-halo',
        }).addTo(g),
      )
    L.marker(toLatLng(far ? mark.center : mark.top), {
      ...base,
      icon: L.divIcon({
        className: `calibration-label${mark.out ? ' out' : ''}${far ? ' far' : ''}`,
        html: `<span${mark.id != null ? ` data-block-id="${mark.id}"` : ''} style="border-color:${CALIBRATION_COLOR}">${plain(name)}</span>`,
        iconSize: null,
      }),
      keyboard: false,
    }).addTo(g)
  }
  paint()
  map.on('zoomend', paint)
  return () => {
    map.off('zoomend', paint)
  }
}
