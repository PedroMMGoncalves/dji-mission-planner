/**
 * Uma célula cabe no alcance visual? A medida é a das bases e dos «Blocos» do
 * magnetómetro: o menor círculo que contém o voo tem raio até ao de um voo
 * (flightRadiusFor). A rota passa do contorno da célula no que aqui se soma:
 * o prolongamento das linhas, a margem e as linhas perpendiculares.
 */
import { CONTROL_MIN_M, CONTROL_PAD_M } from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import { convexHull } from './baseLayout.js'
import { surveyWaypoints } from './reliefTimes.js'
import { DEFAULT_ZONE_RADIUS_M, MIN_FLIGHT_RADIUS_M, enclosingRadius } from './takeoffZones.js'
import {
  SIGHT_EPS_M,
  CONTOUR_NEAR_M,
  MIN_ZONE_RADIUS_M,
  OUT_OF_SIGHT_TOL_M,
} from './limits/sight.js'

/** A margem à volta de um vértice: um octógono por fora do círculo. */
const AROUND = Array.from({ length: 8 }, (_, k) => {
  const a = (k * Math.PI) / 4
  return [Math.cos(a), Math.sin(a)].map((x) => x / Math.cos(Math.PI / 8))
})

/** O raio (m) do menor círculo que contém os pontos, pelo invólucro: o mesmo, mais depressa. */
const radiusOf = (points) => enclosingRadius(convexHull(points))

/**
 * Os voos que não cabem no alcance visual, tal como ficaram: a medida da divisão
 * (flightRadiusFor), sem o mínimo a que ela ainda corta. O cartão da divisão e
 * o preflight dizem-no com a mesma conta. O voo só com a figura de calibração não
 * entra: não é a divisão que o corta, e o preflight mede-o de onde descola (#229, #268).
 * Nem o contorno do trânsito (#279), que se mede da base do voo (withFlownSight).
 * @param {Array<{id?: number, waypoints: number[][], calibrationOnly?: boolean,
 *   transit?: {entry: number, exit: number}|null}>|null|undefined} flights
 * @param {{vlosM?: number|null, zoneRadiusM?: number}} equipment
 * @returns {{n: number, total: number, index: number, worstM: number, allowedM: number}|null}
 *   quantos, o pior deles (`index` e o seu raio) e o raio que podia ter; null se
 *   cabem todos ou não há alcance conhecido
 */
export function flightsOutOfSight(flights, { vlosM = null, zoneRadiusM = DEFAULT_ZONE_RADIUS_M }) {
  if (!flights?.length || !(vlosM > 0)) return null
  const allowedM = Math.max(0, vlosM - zoneRadiusM)
  const out = { n: 0, total: flights.length, index: 0, worstM: 0, allowedM }
  flights.forEach((f, index) => {
    if (!f.waypoints?.length || f.calibrationOnly) return
    const m = radiusOf(surveyWaypoints(f))
    // (1 m de folga: a mensagem é ao metro)
    if (m <= allowedM + OUT_OF_SIGHT_TOL_M) return
    out.n += 1
    if (m > out.worstM) Object.assign(out, { index, worstM: m })
  })
  return out.n > 0 ? out : null
}

/**
 * O remédio é uma zona de descolagem menor? É-o quando o alcance se gasta quase
 * todo na zona, e a divisão já não corta tão curto (MIN_FLIGHT_RADIUS_M), desde
 * que os voos caibam com uma zona que ainda sirva. Senão não chega, e há que
 * dividir a área ou cortar as linhas.
 * @param {{worstM: number, allowedM: number}} out flightsOutOfSight
 * @param {number} vlosM
 * @returns {number|null} o raio (m) a que a zona tem de descer; null se não é o remédio
 */
export function zoneRemedyM({ worstM, allowedM }, vlosM) {
  const zoneM = Math.floor(vlosM - worstM)
  return allowedM < MIN_FLIGHT_RADIUS_M && zoneM >= MIN_ZONE_RADIUS_M ? zoneM : null
}

/**
 * O mesmo para o cartão da divisão, com o que o causa: a zona de descolagem gasta
 * o alcance quase todo; as linhas inteiras; o limite de células; ou outra coisa
 * (as células do operador, o contorno de uma zona a não sobrevoar).
 * @param {Array<{waypoints: number[][]}>|null|undefined} flights
 * @param {{vlosM?: number|null, zoneRadiusM?: number, mode: string, grid?: boolean,
 *   short?: boolean}} o `grid`: as células da âncora; `short`: o da divisão (cellDivision)
 */
export function splitOutOfSight(flights, { mode, grid = false, short = false, ...equipment }) {
  const out = flightsOutOfSight(flights, equipment)
  if (!out) return null
  const whole = !grid && ['lines', 'area', 'none'].includes(mode)
  const cause = whole ? 'lines' : short && !grid ? 'cells' : 'other'
  const zoneM = zoneRemedyM(out, equipment.vlosM ?? 0)
  return { ...out, zoneM, cause: zoneM != null ? 'zone' : cause }
}

/** Distância (m) de um ponto a um anel, os dois em metros. */
export function distToRing(p, ring) {
  const [x, y] = p
  let d = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]
    const [dx, dy] = [ring[i][0] - ax, ring[i][1] - ay]
    const l2 = dx * dx + dy * dy
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy))
  }
  return d
}

/**
 * Diz se um ponto [lon, lat] está no contorno da área: é só aí que uma célula
 * leva a margem em metros (cellsWithMargin).
 * @param {number[][]} ring contorno da área
 * @returns {(p: number[]) => boolean}
 */
export function onContour(ring) {
  const [lon0, lat0] = ring[0]
  const kx = metersPerDegLonSafe(lat0)
  const flat = (p) => [(p[0] - lon0) * kx, (p[1] - lat0) * M_PER_DEG_LAT]
  const edges = ring.map(flat)
  return (p) => distToRing(flat(p), edges) <= CONTOUR_NEAR_M
}

/**
 * Uma célula com a margem do contorno: os pontos até onde chega e a área que se
 * voa. Uma tira estreita leva margem dos dois lados, e voa várias vezes a sua
 * área.
 * @param {(p: number[]) => boolean} contour onContour
 * @param {number} marginM
 * @returns {(ring: number[][], areaM2: number) => {points: number[][], areaM2: number}}
 */
export function cellWithMargin(contour, marginM) {
  return (ring, areaM2) => {
    const kx = metersPerDegLonSafe(ring[0][1])
    const n = ring.length
    const at = ring.map(contour)
    const side = (i) => {
      const [a, b] = [ring[i], ring[(i + 1) % n]]
      const d = [(b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG_LAT]
      const out = at[i] && at[(i + 1) % n] && contour([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
      return { d, len: Math.hypot(d[0], d[1]), out }
    }
    const sides = ring.map((_, i) => side(i))
    let extra = 0
    let turns = 0
    sides.forEach((s, i) => {
      if (!s.out) return
      extra += marginM * s.len
      // os cantos entre dois lados do contorno: um quadrado de margem por 90°
      const next = sides[(i + 1) % n]
      if (next.out)
        turns += Math.atan2(
          s.d[0] * next.d[1] - s.d[1] * next.d[0],
          s.d[0] * next.d[0] + s.d[1] * next.d[1],
        )
    })
    const points = ring.flatMap((p, i) =>
      at[i]
        ? AROUND.map(([x, y]) => [p[0] + (x * marginM) / kx, p[1] + (y * marginM) / M_PER_DEG_LAT])
        : [p],
    )
    return { points, areaM2: areaM2 + extra + (Math.abs(turns) / (Math.PI / 2)) * marginM ** 2 }
  }
}

/**
 * @param {{flightRadiusM: number, lineAngleDeg?: number, spacingM: number,
 *   overshootM?: number, crosshatch?: boolean, tieLine?: boolean, tieEveryM?: number|null,
 *   marginM?: number, contour?: ((p: number[]) => boolean)|null}} o `marginM`: a
 *   margem à volta da célula; com `contour` (onContour), só nos vértices do
 *   contorno da área
 * @returns {{radiusM: (points: number[][]) => number, fits: (points: number[][]) => boolean}}
 *   o raio (m), por excesso, do voo de uma célula com estes vértices, e se cabe
 */
export function cellSight({
  flightRadiusM,
  lineAngleDeg = 0,
  spacingM,
  overshootM = 0,
  crosshatch = false,
  tieLine = false,
  tieEveryM = null,
  marginM = 0,
  contour = null,
}) {
  const o = Math.max(0, overshootM || 0)
  // uma linha de controlo cruza duas linhas ou mais, passa da última o que o
  // cruzamento pede ou meio espaçamento, e tem um comprimento mínimo
  const pad = Math.max(CONTROL_PAD_M, spacingM / 2, (CONTROL_MIN_M - spacingM) / 2)
  const across = tieLine && tieEveryM > 0 ? o + pad : tieLine || crosshatch ? o : 0
  const margin = Math.max(0, marginM || 0)
  const th = (lineAngleDeg * Math.PI) / 180
  const [s, c] = [Math.sin(th), Math.cos(th)]
  // em metros (leste, norte): ao longo das linhas e através delas
  const beyond = [
    [o * s, o * c],
    [-o * s, -o * c],
    [across * c, -across * s],
    [-across * c, across * s],
  ]
  const radiusM = (points) => {
    const kx = metersPerDegLonSafe(points[0][1])
    const flown = []
    for (const p of contour ? points : convexHull(points)) {
      const grown = margin > 0 && (!contour || contour(p)) ? AROUND : [[0, 0]]
      for (const [mx, my] of grown)
        for (const [dx, dy] of beyond)
          flown.push([p[0] + (mx * margin + dx) / kx, p[1] + (my * margin + dy) / M_PER_DEG_LAT])
    }
    return radiusOf(flown)
  }
  const most = Math.max(o, across) + 1.1 * margin
  const fits = (points) => {
    // a caixa decide quase sempre, sem o círculo
    const kx = metersPerDegLonSafe(points[0][1])
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const [x, y] of points) {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
    const half = Math.hypot((x1 - x0) * kx, (y1 - y0) * M_PER_DEG_LAT) / 2
    if (half + most < 0.99 * flightRadiusM) return true
    return radiusM(points) <= flightRadiusM + SIGHT_EPS_M
  }
  return { radiusM, fits }
}
