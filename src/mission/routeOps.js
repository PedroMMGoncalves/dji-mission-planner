/**
 * O trânsito e o alcance visual de uma rota única (M2-T4/G5): do pior ponto da zona da
 * base ao 1.º waypoint e do último de volta, e o vértice mais afastado da rota — a régua
 * dos blocos; a distância à fronteira da área dava 0 com a base dentro e o VLOS não era
 * verificado. Lógica pura, de useMissionOps e do plano que se experimenta (areaTrial.js).
 */
import { convexHull } from './baseLayout.js'
import { blockWorstTransitM, blockWorstVlosM } from './takeoffZones.js'

/**
 * @param {any} base a base, ou null
 * @param {number[][]|null|undefined} waypoints
 * @param {number} speed m/s; 0: sem tempo de trânsito
 * @param {{zones: Record<string, any>, radiusM: number,
 *   transit?: {transitM?: number}|null}} o `radiusM`: o da zona do equipamento, para uma base
 *   sem relevo; `transit`: o que se voa à volta das zonas a não sobrevoar (#279)
 * @returns {{transitM: number, transitS: number, vlosWorstM: number}|null}
 */
export function routeOpsOf(base, waypoints, speed, { zones, radiusM, transit = null }) {
  if (!base || !Array.isArray(waypoints) || waypoints.length === 0) return null
  const z = zones[base.id]
  const zone = z && !z.error ? z : { point: base.point, radiusM: base.radiusM ?? radiusM }
  const transitM =
    transit?.transitM ?? blockWorstTransitM(zone, waypoints[0], waypoints[waypoints.length - 1])
  return {
    transitM,
    transitS: speed > 0 ? transitM / speed : 0,
    vlosWorstM: blockWorstVlosM(zone, convexHull(waypoints)),
  }
}
