/**
 * O voo do ficheiro avulso de calibração (#261): a figura sozinha, com as alturas a
 * contar do chão do ponto de calibração, e o que se verifica nela antes de a
 * exportar. Em «Bateria» e «Quadrícula» a figura não entra no plano, e nenhuma
 * verificação da missão a vê. Lógica pura.
 */
import { coordinatedTurnAt } from '../utils/exporters.js'
import { calibrationGround, calibrationPoint } from './calibrationFlight.js'
import { checkStepM, routeClearance, terrainHolesAlong } from './clearance.js'
import { flightVia } from './flightDetour.js'
import { CHECK_MAX_SAMPLES } from './limits/terrain.js'
import { calibrationPlan } from './magnetometer.js'
import { noFlyCheck } from './noFly.js'
import { blockWorstVlosM } from './takeoffZones.js'
import { planTerrainFollow } from './terrainFollow.js'

/**
 * @typedef {object} CalibrationFile
 * @property {any} plan a figura como um plano (calibrationPlan)
 * @property {import('./terrainFollow.js').TerrainFollowResult} terrainResult
 * @property {string|null} error porque não se exporta (MissionExportError):
 *   'calibration-no-terrain', o ponto sem relevo; 'calibration-figure-no-terrain',
 *   parte da figura sem ele: o seguimento de terreno passava à cota do último ponto
 *   válido; 'calibration-nofly', uma zona a não sobrevoar; 'calibration-collision',
 *   a figura entra no chão
 * @property {{samples: number, noData: number,
 *   at: {lon: number, lat: number, index: number}|null}|null} [holes]
 * @property {{minM: number}|null} [clearance]
 * @property {{at: number[]|null, near: {distM: number, at: number[]}|null,
 *   marginM: number}|null} [noFly] null sem zonas
 * @property {number} [reachM] do ponto de calibração ao ponto mais afastado (m)
 */

/**
 * @param {{calibration: any, terrain: any, tf: any, speed: number,
 *   lineChangeS?: number|null, noFly?: {zones: any[], marginM: number}|null,
 *   coordinatedTurnM?: number|null, coordinatedCornerM?: number|null}} o
 *   `calibration`: calibrationFor; `tf`: as opções de planTerrainFollow
 *   (terrainFollowOptions), sem a cota de referência; as curvas são as da exportação
 * @returns {CalibrationFile|null} null sem figura ou sem relevo
 */
export function calibrationFile({
  calibration,
  terrain,
  tf,
  speed,
  lineChangeS = null,
  noFly = null,
  coordinatedTurnM = null,
  coordinatedCornerM = null,
}) {
  if (!calibration || !terrain) return null
  const { elevationAt } = terrain
  const plan = calibrationPlan(calibration, { speed, lineChangeS })
  const refElev = calibrationGround(plan, elevationAt)
  const terrainResult = planTerrainFollow(terrain, plan, {
    ...tf,
    linkVia: flightVia(tf.linkVia, plan.lines),
    refElev,
    blocks: null,
  })
  if (terrainResult.error) return { plan, terrainResult, error: 'calibration-no-terrain' }
  const waypoints = terrainResult.waypoints ?? []
  const point = /** @type {number[]} */ (calibrationPoint(plan))
  const sampled = {
    elevationAt,
    stepM: checkStepM(terrain.resolutionM),
    maxSamples: CHECK_MAX_SAMPLES,
  }
  const holes = terrainHolesAlong(waypoints, sampled)
  const clearance = routeClearance(waypoints, {
    ...sampled,
    refElev: /** @type {number} */ (refElev),
  })
  const crossed = noFly?.zones?.length
    ? noFlyCheck(noFly, waypoints, {
        // a ida do ponto à figura e a volta também são deste voo
        baseOf: () => point,
        dampingAt:
          coordinatedTurnM > 0
            ? (flight, i) =>
                coordinatedTurnAt(flight, i, coordinatedTurnM, coordinatedCornerM)?.damping ?? 0
            : null,
      })
    : null
  let error = null
  if (holes?.noData > 0) error = 'calibration-figure-no-terrain'
  else if (crossed && crossed.crossings + crossed.curves + crossed.transit > 0)
    error = 'calibration-nofly'
  else if (clearance?.minM < 0) error = 'calibration-collision'
  return {
    plan,
    terrainResult,
    error,
    holes,
    clearance,
    noFly: crossed ? { at: crossed.at ?? point, near: crossed.near, marginM: noFly.marginM } : null,
    reachM: blockWorstVlosM({ point, radiusM: 0 }, waypoints),
  }
}
