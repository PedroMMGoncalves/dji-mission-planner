// Mapa: onde cada voo com LiDAR calibra o IMU, por cima do plano.
import L from 'leaflet'
import { CALIBRATION_COLOR } from '../../mission/calibrationFlight.js'
import { imuName } from '../../mission/imuMarks.js'
import { labelRoom } from '../../mission/labelRoom.js'
import { floating } from './clearView.js'
import { BACK_PANE, CALIBRATION_PANE, toLatLng } from './leaflet.js'

const plain = (s) => String(s).replace(/[<>&"]/g, '')
/** Um nome no mapa (.imu-label): a largura de cada letra e das margens, e a altura (px). */
const CHAR_PX = 6.6
const PAD_PX = 14
const LABEL_H_PX = 19
/** O ponto, e o alvo à volta dele para o rato e o dedo (px). */
const POINT_PX = 6
const HIT_PX = 14

/** Do lado de fora da linha, e depois por cima e por baixo, ou dos lados. */
const sidesFrom = (side) => [...new Set([side, 'n', 's', 'e', 'w'].filter(Boolean))]

/** O nome à distância `gap` do ponto. */
const SHIFT = {
  w: (gap) => `translate(calc(-100% - ${gap}px), -50%)`,
  e: (gap) => `translate(${gap}px, -50%)`,
  n: (gap) => `translate(-50%, calc(-100% - ${gap}px))`,
  s: (gap) => `translate(-50%, ${gap}px)`,
}

/** Os rótulos que já estão no mapa (os voos e as bases), em píxeis dele. */
function labelsOnMap(map) {
  const at = map.getContainer().getBoundingClientRect()
  const o = map.containerPointToLayerPoint([0, 0])
  return [...map.getPane('markerPane').querySelectorAll('.block-label span, .leaflet-marker-icon')]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0)
    .map((r) => ({
      x0: r.left - at.left + o.x,
      x1: r.right - at.left + o.x,
      y0: r.top - at.top + o.y,
      y1: r.bottom - at.top + o.y,
    }))
}

/** O que se vê do mapa, e o que flutua por cima dele, em píxeis dele. */
function viewOf(map) {
  const o = map.containerPointToLayerPoint([0, 0])
  const boxOf = (min, max) => ({
    ...{ x0: min.x + o.x, y0: min.y + o.y },
    ...{ x1: max.x + o.x, y1: max.y + o.y },
  })
  return {
    within: boxOf({ x: 0, y: 0 }, map.getSize()),
    covers: floating(map).map((r) => boxOf(r.min, r.max)),
  }
}

/**
 * O ponto e o raio que a calibração não passa, à escala e a tracejado. O nome do início e do fim
 * de cada voo só fica à vista onde não tapa as linhas nem os rótulos (labelRoom); o de qualquer
 * ponto aparece ao passar ou tocar nele. Devolve a limpeza.
 * @param {{layersRef: any, mapRef: any, stateRef: any,
 *   marks: import('../../mission/imuMarks.js').ImuMark[]|null, routes: number[][][],
 *   t: (k: string) => string, areaBack: boolean}} o `routes`: a rota de cada voo
 */
export function drawImu({ layersRef, mapRef, stateRef, marks, routes, t, areaBack }) {
  const g = layersRef.current?.imu
  const map = mapRef.current
  if (!g || !map) return undefined
  g.clearLayers()
  if (!marks?.length) return undefined
  const base = { pane: areaBack ? BACK_PANE : CALIBRATION_PANE, interactive: false }
  for (const m of marks) {
    const at = toLatLng(m.center)
    for (const s of [
      { color: '#0a0f1c', weight: 4, opacity: 0.6 },
      { color: CALIBRATION_COLOR, weight: 2, dashArray: '5 5', className: 'imu-reach' },
    ])
      L.circle(at, { ...base, radius: m.radiusM, fill: false, ...s }).addTo(g)
    L.circleMarker(at, {
      ...base,
      radius: m.when === 'mid' ? POINT_PX - 2 : POINT_PX,
      color: '#ffffff',
      weight: 2,
      fillColor: CALIBRATION_COLOR,
      fillOpacity: 1,
      className: `imu-point ${m.when}`,
    }).addTo(g)
    if (areaBack) continue
    L.circleMarker(at, {
      ...base,
      interactive: true,
      radius: HIT_PX,
      stroke: false,
      fillOpacity: 0,
      className: 'imu-hit',
    })
      .bindTooltip(plain(imuName(t, m)), { direction: 'top', offset: [0, -8] })
      // só o nome: por baixo, o clique escolhia o lado da área. A desenhar, conta como sempre
      .on('click', (e) => stateRef.current.mode === 'idle' && L.DomEvent.stopPropagation(e))
      .addTo(g)
  }
  if (areaBack) return undefined
  const names = L.layerGroup().addTo(g)
  const ends = marks.filter((m) => m.when !== 'mid')
  const px = (p) => {
    const { x, y } = map.latLngToLayerPoint(toLatLng(p))
    return [x, y]
  }
  const place = () => {
    names.clearLayers()
    const [lon, lat] = marks[0].center
    const metersPerPx =
      map.distance([lat, lon], map.layerPointToLatLng(px([lon, lat]).map((v) => v + 100))) / 141.42
    const wanted = ends.map((m) => {
      const name = plain(imuName(t, m))
      return {
        name,
        at: px(m.center),
        w: name.length * CHAR_PX + PAD_PX,
        h: LABEL_H_PX,
        gap: Math.round(Math.max(m.radiusM / metersPerPx, POINT_PX + 2)) + 3,
        sides: sidesFrom(m.side),
      }
    })
    const points = marks.map((m) => {
      const [x, y] = px(m.center)
      const r = POINT_PX + 2
      return { x0: x - r, x1: x + r, y0: y - r, y1: y + r }
    })
    const { within, covers } = viewOf(map)
    const sides = labelRoom(wanted, {
      within,
      boxes: [...labelsOnMap(map), ...points, ...covers],
      paths: routes.map((r) => r.map(px)),
    })
    sides.forEach((side, i) => {
      if (!side) return
      const { name, gap } = wanted[i]
      L.marker(toLatLng(ends[i].center), {
        ...base,
        icon: L.divIcon({
          className: 'calibration-label imu-label',
          html: `<span style="border-color:${CALIBRATION_COLOR};transform:${SHIFT[side](gap)}">${name}</span>`,
          iconSize: null,
        }),
        keyboard: false,
      }).addTo(names)
    })
  }
  place()
  // também ao deslocar: um nome não fica cortado na borda, nem por baixo de um cartão
  map.on('moveend', place)
  return () => {
    map.off('moveend', place)
  }
}
