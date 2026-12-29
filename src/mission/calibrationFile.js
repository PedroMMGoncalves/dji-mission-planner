/**
 * O voo do ficheiro avulso de calibração (#261): a figura sozinha, e o que se
 * verifica nela antes de a exportar. É o mesmo voo do plano (#268): com bases marcadas
 * descola da mais próxima, com as alturas a contar da zona dela; sem elas, ou se o
 * operador o escolheu, do ponto de calibração, com o chão dali. Numa missão em células
 * sem bases a figura não entra no plano, e nenhuma verificação da missão a vê.
 * Lógica pura.
 */
import { coordinatedTurnAt } from '../utils/exporters.js'
import { measuredBases } from './baseLayout.js'
import { sortedBases } from './bases.js'
import {
  calibrationBase,
  calibrationGround,
  calibrationPoint,
  calibrationReachM,
} from './calibrationFlight.js'
import { checkStepM, routeClearance, terrainHolesAlong } from './clearance.js'
import { flightVia } from './flightDetour.js'
import { CHECK_MAX_SAMPLES } from './limits/terrain.js'
import { calibrationPlan } from './magnetometer.js'
import { noFlyCheck } from './noFly.js'
import { flownStats } from './reliefTimes.js'
import { blockWorstTransitM, blockWorstVlosM } from './takeoffZones.js'
import { planTerrainFollow } from './terrainFollow.js'
import { withTransits } from './transitDetour.js'
import { worstTransit } from './transitLegs.js'

/**
 * A base de onde o voo de calibração descola, com a sua zona.
 * @typedef {{id: string, label: string, point: number[], radiusM: number, zone: any,
 *   refElev: number|null}} TakeoffBase `refElev`: a cota da zona, o zero das alturas;
 *   null sem relevo na base
 */

/**
 * De que base descola o voo de calibração, em qualquer divisão: a de
 * calibrationBase, a mesma que layoutBlocks lhe dá no plano.
 * @param {{legs: number[][][], fromPoint?: boolean}|null} calibration calibrationFor
 * @param {{bases: any[], zones?: Record<string, any>, zoneRadiusM?: number,
 *   vlosM: number}} o `zones`: computeZones
 * @returns {TakeoffBase|null} null se descola do ponto de calibração
 */
export function calibrationTakeoffBase(calibration, { bases, zones = {}, zoneRadiusM, vlosM }) {
  if (!calibration || calibration.fromPoint) return null
  const order = sortedBases(bases ?? []).filter((b) => Array.isArray(b.point))
  const measured = measuredBases(order, zones, zoneRadiusM)
  const near = calibrationBase(
    calibration.legs.flat(),
    measured.map((m, i) => ({ id: order[i].id, ...m })),
    vlosM,
  )
  if (!near) return null
  const i = order.findIndex((b) => b.id === near.baseId)
  const zone = zones?.[near.baseId]
  const ok = zone && !zone.error ? zone : null
  return {
    id: near.baseId,
    label: order[i].label,
    point: order[i].point,
    radiusM: measured[i].radiusM,
    zone: ok,
    refElev: ok?.refElev ?? null,
  }
}

/**
 * @typedef {object} CalibrationFile
 * @property {any} plan a figura como um plano (calibrationPlan)
 * @property {import('./terrainFollow.js').TerrainFollowResult} terrainResult
 * @property {string|null} error porque não se exporta (MissionExportError):
 *   'calibration-no-terrain', o ponto sem relevo; 'calibration-base-no-terrain', a base
 *   sem ele; 'calibration-figure-no-terrain',
 *   parte da figura sem ele: o seguimento de terreno passava à cota do último ponto
 *   válido; 'calibration-nofly', uma zona a não sobrevoar; 'calibration-nofly-base', a
 *   base está dentro de uma, ou perto de mais; 'calibration-nofly-path', nenhum contorno
 *   leva da base à figura e de volta; 'calibration-collision',
 *   a figura entra no chão; 'calibration-transit-no-terrain' e
 *   'calibration-transit-collision', o mesmo entre a base e a figura
 * @property {TakeoffBase|null} [base] de onde descola; null do ponto de calibração
 * @property {{samples: number, noData: number,
 *   at: {lon: number, lat: number, index: number}|null}|null} [holes]
 * @property {{minM: number}|null} [clearance]
 * @property {{at: number[]|null, near: {distM: number, at: number[]}|null,
 *   marginM: number}|null} [noFly] null sem zonas
 * @property {import('./transitDetour.js').TransitReport|null} [way] por onde vai o
 *   trânsito, com zonas
 * @property {number} [reachM] de onde se descola (o pior ponto da zona da base, ou o
 *   ponto de calibração) ao ponto mais afastado (m)
 * @property {number} [pointReachM] o mesmo, do ponto de calibração
 * @property {any} [transit] a folga entre a base e a figura (worstTransit)
 * @property {number} [transitS] a ida e a volta, do pior ponto da zona
 * @property {number} [timeS] a figura, sem o trânsito nem o tempo fixo
 */

/**
 * @param {{calibration: any, terrain: any, tf: any, speed: number,
 *   lineChangeS?: number|null, noFly?: {zones: any[], marginM: number}|null,
 *   coordinatedTurnM?: number|null, coordinatedCornerM?: number|null,
 *   base?: TakeoffBase|null, safety?: any, vlosM?: number}} o
 *   `calibration`: calibrationFor; `tf`: as opções de planTerrainFollow
 *   (terrainFollowOptions), sem a cota de referência; as curvas são as da exportação;
 *   `base`: calibrationTakeoffBase; `safety`: as acções no fim e as alturas de descolagem
 *   e de regresso; `vlosM`: o alcance visual, para o lado por que se contorna uma zona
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
  base = null,
  safety = null,
  vlosM = 0,
}) {
  if (!calibration || !terrain) return null
  const { elevationAt } = terrain
  const plan = calibrationPlan(calibration, { speed, lineChangeS })
  const refElev = base ? base.refElev : calibrationGround(plan, elevationAt)
  const heights = planTerrainFollow(terrain, plan, {
    ...tf,
    linkVia: flightVia(tf.linkVia, plan.lines),
    refElev,
    blocks: null,
  })
  if (heights.error) {
    const error = base ? 'calibration-base-no-terrain' : 'calibration-no-terrain'
    return { plan, terrainResult: heights, base, error }
  }
  const point = /** @type {number[]} */ (base?.point ?? calibrationPoint(plan))
  const zone = { point, radiusM: base?.radiusM ?? 0, label: base?.label ?? null }
  // a ida à figura e a volta contornam as zonas, como as dos voos do plano (#279)
  const { terrainResult, transits } = withTransits(heights, {
    noFly,
    terrain,
    plan,
    blocks: null,
    layout: null,
    single: zone,
    follow: tf,
    speed,
    vlosM,
    safety,
  })
  const way = transits?.[0] ?? null
  const waypoints = terrainResult.waypoints ?? []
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
        dampingAt:
          coordinatedTurnM > 0
            ? (flight, i) =>
                coordinatedTurnAt(flight, i, coordinatedTurnM, coordinatedCornerM)?.damping ?? 0
            : null,
      })
    : null
  // de uma base a aeronave voa a direito até à figura e volta: as mesmas alturas e a
  // mesma conta dos voos do plano (useRouteChecks)
  const rthM = safety?.rthHeightM
  const transit = base
    ? worstTransit(
        [{ basePoint: point, refElev: /** @type {number} */ (refElev), flight: null, waypoints }],
        {
          elevationAt,
          stepM: sampled.stepM,
          ...(Number.isFinite(safety?.takeOffSecurityHeightM)
            ? { takeOffSecurityHeightM: safety.takeOffSecurityHeightM }
            : {}),
          ...(Number.isFinite(rthM) ? { rthHeightOf: () => rthM } : {}),
        },
      )
    : null
  let error = null
  if (holes?.noData > 0) error = 'calibration-figure-no-terrain'
  else if (crossed && crossed.crossings + crossed.curves > 0) error = 'calibration-nofly'
  else if (way?.problem)
    error =
      way.problem === 'base' || way.problem === 'inside'
        ? 'calibration-nofly-base'
        : 'calibration-nofly-path'
  else if (clearance?.minM < 0) error = 'calibration-collision'
  else if (transit?.noData > 0) error = 'calibration-transit-no-terrain'
  else if (transit?.minM < 0) error = 'calibration-transit-collision'
  return {
    plan,
    terrainResult,
    error,
    holes,
    clearance,
    noFly: crossed ? { at: crossed.at ?? point, near: crossed.near, marginM: noFly.marginM } : null,
    base,
    way,
    reachM: blockWorstVlosM(zone, waypoints),
    pointReachM: calibrationReachM(plan),
    transit,
    transitS:
      terrainResult.transit?.transitS ??
      blockWorstTransitM(zone, waypoints[0], waypoints[waypoints.length - 1]) / speed,
    timeS: flownStats({ ...terrainResult, lines: plan.lines }, { speed, lineChangeS }).flightTimeS,
  }
}
