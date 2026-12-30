/**
 * Onde um voo com LiDAR calibra o IMU, para os mapas e a vista 3D, voo a voo. Lógica pura.
 *
 * Na L3 a calibração é uma acção do ficheiro (`aircraftCalibration`), no waypoint do início
 * útil da primeira linha, no do fim útil da última e a meio das linhas longas. O ficheiro diz o
 * ponto, a distância e as vezes; `calibrationHeading` (0 no início, 1 no fim) não está
 * documentado, e nada diz para que lado a aeronave parte. A marca é por isso o ponto e o raio que
 * ela não passa, sem sentido desenhado.
 */
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { PC_LINE_CALIBRATION } from './pointCloud.js'

/**
 * @typedef {{key: string, when: 'start'|'end'|'mid', flight: string|null, center: number[],
 *   radiusM: number, times: number, side: ''|'w'|'e'|'n'|'s', heightM?: number|null}} ImuMark `flight`: o rótulo do voo, null
 *   numa rota só; `times`: as idas e voltas; `side`: para onde se
 *   afasta da linha o nome no mapa; `heightM`: marksWithHeights
 */

/**
 * O lado de fora de uma linha no extremo `at`, sendo `inner` o ponto seguinte dela.
 * @param {number[]} at
 * @param {number[]|undefined} inner
 * @returns {ImuMark['side']}
 */
function outside(at, inner) {
  if (!inner) return ''
  const dx = (inner[0] - at[0]) * metersPerDegLon(at[1])
  const dy = (inner[1] - at[1]) * M_PER_DEG_LAT
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'w' : 'e'
  return dy > 0 ? 's' : 'n'
}

/**
 * As calibrações da L3 nas rotas que se exportam: as mesmas que os KMZ levam (pointCloudGroups).
 * @param {{plan: any, blocks?: any[]|null, terrainResult?: any,
 *   byBlock?: Record<any, any>|null, pointCloud: any}} o `byBlock`: layoutBlocks;
 *   `pointCloud`: o do sensor (resolveSensor)
 * @returns {ImuMark[]}
 */
export function pointCloudMarks({
  plan,
  blocks = null,
  terrainResult = null,
  byBlock = null,
  pointCloud,
}) {
  if (!pointCloud?.imuCalibration || !plan || plan.error) return []
  const { calibration } = pointCloud
  if (!calibration) return []
  const tf = terrainResult && !terrainResult.error ? terrainResult : null
  const routes = blocks?.length ? (tf?.blocks3 ?? blocks) : [tf?.perWaypoint ? tf : plan]
  return routes.flatMap((route, k) => {
    const flight = blocks?.length
      ? String(byBlock?.[blocks[k].id]?.flightLabel || blocks[k].id)
      : null
    const at = (kind) =>
      (route.perWaypoint ?? []).flatMap((m, i) => (m?.pointCloud === kind ? [i] : []))
    const [first, last] = [at('start')[0], at('end').at(-1)]
    if (first == null || last == null) return []
    const mark = (when, i, { times, distanceM }, inner = -1) => ({
      key: `${flight ?? ''}:${when}:${i}`,
      ...{ when, flight, times, radiusM: distanceM },
      center: route.waypoints[i].slice(0, 2),
      side: outside(route.waypoints[i], route.waypoints[inner]),
    })
    return [
      mark('start', first, calibration, first + 1),
      ...at('calibrate').map((i) => mark('mid', i, PC_LINE_CALIBRATION)),
      mark('end', last, calibration, last - 1),
    ]
  })
}

/** A que distância (m) um waypoint da rota é o de uma marca. */
const SAME_M = 1

/**
 * As marcas com a altura (m, acima da cota de referência) a que a rota lá passa.
 * @template {{center: number[]}} T
 * @param {T[]} marks
 * @param {number[][]|null|undefined} waypoints os da vista 3D: [lon, lat, altura]
 * @returns {Array<T & {heightM: number|null}>}
 */
export function marksWithHeights(marks, waypoints) {
  return marks.map((m) => {
    const [lon, lat] = m.center
    const kx = metersPerDegLon(lat)
    const w = waypoints?.find(
      (p) => Math.hypot((p[0] - lon) * kx, (p[1] - lat) * M_PER_DEG_LAT) < SAME_M,
    )
    return { ...m, heightM: Number.isFinite(w?.[2]) ? w[2] : null }
  })
}

const WHEN = { start: 'map.imuStart', end: 'map.imuEnd', mid: 'map.imuMid' }

/**
 * O nome de uma marca num mapa: «IMU · A-1 · início».
 * @param {(key: string, vars?: any) => string} t
 * @param {{when: string, flight: string|null}} mark
 */
export const imuName = (t, { when, flight }) =>
  ['IMU', flight, t(WHEN[when])].filter(Boolean).join(' · ')

/**
 * O que a legenda diz delas.
 * @param {(key: string, vars?: any) => string} t
 * @param {ImuMark[]|null|undefined} marks
 */
export function imuDesc(t, marks) {
  const end = marks?.find((m) => m.when !== 'mid')
  if (!end) return ''
  const mid = marks?.some((m) => m.when === 'mid')
  return [t('legend.imuPoint', { n: end.times, m: end.radiusM }), mid && t('legend.imuMid')]
    .filter(Boolean)
    .join(' · ')
}
