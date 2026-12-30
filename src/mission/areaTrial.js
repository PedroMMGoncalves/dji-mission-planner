/**
 * O que o preflight diria de um plano de área que ainda não se aplicou: as etapas de
 * useAreaMission, useMissionOps, useActiveRoute, useRouteChecks e usePreflight que mudam com
 * a rota, sobre planMissionFromProject. Serve o botão que liga os voos do magnetómetro
 * (linkFlights.js): uma proposta que troca o aviso por um bloqueio não se mostra.
 *
 * Compara-se sempre com o plano de agora, visto pela mesma conta: ficam de fora as verificações
 * que a rota não muda (o WPML, o par aeronave e payload, a velocidade). Que dá os mesmos itens
 * que a aplicação vê-o tests/unit/ligar-voos-preflight.test.mjs. Lógica pura.
 */
import { aglCapWarning } from '../data/drones.js'
import { activeRoute } from './activeRoute.js'
import {
  figureOf,
  flightAtIndex,
  flightBasePoint,
  flightLabelsOf,
  magnetometerInput,
  noFlyInput,
} from './areaPipeline/preflightInput.js'
import { blockReferences } from './baseLayout.js'
import { referenceBase } from './bases.js'
import { calibrationFile, calibrationTakeoffBase } from './calibrationFile.js'
import { checkStepM, routeClearance, terrainHolesAlong } from './clearance.js'
import { bboxCovers, bboxOfPoints } from './corridorTerrain.js'
import { CHECK_MAX_SAMPLES, RETURN_MIN_STEP_M } from './limits/terrain.js'
import { calibrationFor } from './magnetometer.js'
import { detourFor } from './noFly.js'
import { opsSummary } from './opsSummary.js'
import { preflightFor } from './preflightFor.js'
import { areaReference } from './reference.js'
import { routeOpsOf } from './routeOps.js'
import { takeoffAmong, takeoffFlights } from './takeoffBases.js'
import { withTakeoffRelief } from './takeoffRelief.js'
import { terrainFollowOptions } from './terrainFollow.js'
import { transitLegs, transitOptionsOf, worstReturn, worstTransit } from './transitLegs.js'
import { routeChecks } from './uncertainty.js'
import { viewshedJobs, viewshedTerrainModel } from './viewshedPlan.js'
import { selfTransitM } from '../utils/geo.js'

/**
 * @typedef {object} TrialContext o estado que o plano não traz
 * @property {any[]} bases
 * @property {Record<string, any>} zones computeZones
 * @property {number} zoneRadiusM
 * @property {number} vlosM
 * @property {any} terrain o relevo carregado, ou null
 * @property {{enabled: boolean, tolerance: number}} terrainFollow
 * @property {any} safety as acções de segurança
 * @property {{eyeHeightM?: number, antennaHeightM?: number, obstacleM?: number,
 *   surface?: 'dtm'|'dsm'}} [sight] as bacias de visão
 */

const okTf = (tf) => (tf && !tf.error ? tf : null)

/** O ficheiro avulso da figura de calibração, como sai em useAreaMission. */
function calibrationOf(m, c) {
  const { options, noFly, speed } = m
  const calibration = calibrationFor(options.calibration, m.sensor.type)
  if (!calibration || !okTf(m.terrainResult)) return null
  return calibrationFile({
    ...{ calibration, terrain: c.terrain, noFly, speed, vlosM: c.vlosM, safety: c.safety },
    tf: terrainFollowOptions({
      sensorType: m.sensor.type,
      altitudeM: m.params.altitude,
      toleranceM: c.terrainFollow.tolerance,
      spacingM: m.spacingM,
      speed,
      maxDescentMS: m.aircraft.maxDescentMS ?? null,
      linkVia: detourFor(noFly?.zones ?? null, noFly?.marginM, noFly?.turns),
    }),
    lineChangeS: options.plan.lineChangeS,
    coordinatedTurnM: options.export.coordinatedTurnM,
    coordinatedCornerM: options.export.coordinatedCornerM,
    base: calibrationTakeoffBase(calibration, {
      ...{ bases: c.bases, zones: c.zones, zoneRadiusM: c.zoneRadiusM, vlosM: c.vlosM },
    }),
  })
}

/** A folga ao solo, os buracos do relevo, a ida, a volta e as subidas da rota. */
function safetyOf(view, legs, m, c) {
  const { terrain } = c
  const stepM = checkStepM(terrain?.resolutionM)
  const breaks = view.breaks ?? null
  const elevationAt = terrain?.elevationAt ?? null
  const sampled = { elevationAt, breaks, stepM }
  const { takeOffSecurityHeightM, rthHeightM } = c.safety ?? {}
  const way = transitOptionsOf(elevationAt, { takeOffSecurityHeightM, rthHeightM, stepM })
  const { maxClimbMS = 5, maxDescentMS = maxClimbMS } = m.aircraft
  return {
    route: routeChecks(view.waypoints, { speed: m.speed, maxClimbMS, maxDescentMS, breaks }),
    terrainHoles: elevationAt ? terrainHolesAlong(view.waypoints, sampled) : null,
    clearance:
      elevationAt && Number.isFinite(view.refElev)
        ? routeClearance(view.waypoints, {
            ...sampled,
            refElev: view.refElev,
            maxSamples: CHECK_MAX_SAMPLES,
          })
        : null,
    transitClearanceInfo: way && legs.length ? worstTransit(legs, way) : null,
    returnClearanceInfo:
      way && legs.length
        ? worstReturn(legs, { ...way, stepM: Math.max(RETURN_MIN_STEP_M, stepM) })
        : null,
  }
}

/** As bacias de visão a calcular (createViewshedRun), nenhuma sem bases ou sem relevo. */
function sightJobs(m, c, layout) {
  const { sight = {}, terrain } = c
  const model = viewshedTerrainModel(terrain, {
    surface: sight.surface,
    obstacleM: sight.obstacleM,
  })
  if (!model || !layout?.hasBases || !m.blocks?.length) return { jobs: [], options: null }
  const { eyeHeightM, antennaHeightM } = sight
  const { obstacleM, resolutionM } = model
  const eyes = { eyeHeightM, antennaHeightM, obstacleM, resolutionM }
  return {
    jobs: viewshedJobs({
      ...{ blocks: m.blocks, layout, bases: c.bases, zones: c.zones, ...eyes },
      altitudeM: m.params.altitude,
      terrainFollow: Boolean(okTf(m.terrainResult)),
    }),
    options: { elevationAt: terrain.elevationAt, ...eyes },
  }
}

/**
 * @param {ReturnType<typeof import('./planFromProject.js').planMissionFromProject>} m
 * @param {TrialContext} c
 * @returns {{items: (viewsheds?: Record<string, any>|null) => Array<{level: string, code: string,
 *   params: any}>, flownS: number, sight: ReturnType<typeof sightJobs>}} `flownS`: o tempo de
 *   todos os voos, com as manobras, as deslocações e as descolagens (opsSummary)
 */
export function areaTrial(m, c) {
  const { planOk, blocks, terrainResult, params, speed, options, noFly, transits, ring } = m
  const { bases, zones, terrain, vlosM, zoneRadiusM } = c
  const elevationAt = terrain?.elevationAt ?? null
  const waypoints = planOk?.waypoints ?? null
  const tf = okTf(terrainResult)
  const layout = blocks ? m.layoutOf(blocks) : null
  const blockRefs = blockReferences(blocks, layout)
  const refBase = referenceBase(bases, planOk, ring)
  const basePoint = refBase?.point ?? null
  const reference = withTakeoffRelief(
    areaReference({ elevationAt, waypoints, blocks, blockRefs, refBase, zones }),
    { elevationAt, waypoints },
  )
  const altitude = params.altitude
  const view = activeRoute({
    ...{ missionMode: 'area', planOk, terrainResult, reference, blockRefs, blocks, altitude },
  })
  const legs = view
    ? transitLegs({
        ...{ view3d: view, perBlock: Boolean(blockRefs), blocks: tf?.blocks3 ?? blocks },
        ...{ baseLayout: layout, bases, blockRefs, basePoint, altitudeM: altitude },
      })
    : []
  const safe = view ? safetyOf(view, legs, m, c) : null
  const perBlockBases = Boolean(layout?.hasBases && blocks?.length)
  const single =
    perBlockBases || !planOk
      ? null
      : routeOpsOf(refBase, tf?.waypoints ?? waypoints, speed, {
          ...{ zones, radiusM: zoneRadiusM, transit: tf?.transit },
        })
  const labels = flightLabelsOf(layout)
  const flightOfIndex = flightAtIndex(view, blocks, labels)
  const gainOf = (z) => (z && !z.error && Number.isFinite(z.gainM) ? z.gainM : 0)
  const gainM = perBlockBases
    ? Math.max(0, ...Object.values(zones).map(gainOf))
    : gainOf(refBase ? zones[refBase.id] : null)
  const { payload, sensor } = m
  const route = view?.waypoints ?? waypoints
  const takeoffs = takeoffFlights('area', {
    ...{ plan: planOk, blocks, byBlock: layout?.byBlock ?? null, refBase },
  })
  const box = bboxOfPoints(view?.waypoints)
  const file = terrain?.source === 'file'
  const { overheadS } = options
  const state = {
    ...{ plan: m.plan, blocks, photoMode: m.photoMode, waypointStops: params.waypointStops },
    ...{ terrainFollow: c.terrainFollow, terrainCovers: Boolean(terrain) },
    ...{ terrainResultForPreflight: terrainResult, areaBasePoint: basePoint, perBlockBases },
    ...{ areaRouteOps: single, calibrationFile: calibrationOf(m, c), baseLayout: layout },
    ...{ refBase, zones, vlosM, zoneRadiusM, speed, batteryMin: m.batteryMin },
    reservePct: m.reservePct,
    aglWarn: aglCapWarning(payload, altitude, {
      terrainFollowActive: Boolean(tf),
      toleranceM: c.terrainFollow.tolerance,
      routeMaxAglM: safe?.clearance?.maxM ?? null,
      gainM,
    }),
    ...safe,
    ...{ reference, blockFlightLabels: labels, routePoints: view?.waypoints ?? null },
    terrainRoute: {
      covered: Boolean(terrain && box && bboxCovers(terrain.bbox, box)),
      ...{ status: terrain ? 'ready' : 'idle', source: terrain?.source ?? null },
      surface: file ? (c.sight?.surface ?? 'dtm') : null,
      ...{ error: null, fromFile: file, doubt: null },
    },
    flightOfIndex,
    magnetometer: magnetometerInput({
      ...{ sensorType: sensor.type, params, speed, spacingM: m.spacingM, plan: planOk, blocks },
      ...{ terrainResult, toleranceM: c.terrainFollow.tolerance, ring, labels },
      splitMode: m.splitUsed.mode,
    }),
    noFly: noFlyInput(noFly, {
      ...{ isArea: true, waypoints: route, breaks: view?.breaks ?? null, sensor },
      baseOf: flightBasePoint({ blocks, layout, basePoint }),
      ...{ overshootM: params.overshoot, figure: figureOf(planOk), flightOfIndex },
      ...{ transits, labels },
    }),
    takeoff: takeoffAmong('area', {
      ...{ flights: takeoffs, bases, waypoints: route, noFly, vlosM },
      finishAction: c.safety?.finishAction,
    }),
    flightOverheadS: overheadS,
  }
  const total = opsSummary({
    blocks: blocks?.length ? blocks : null,
    byBlock: layout?.byBlock ?? null,
    singleTimeS: planOk?.stats?.flightTimeS ?? null,
    singleTransitS: single?.transitS ?? (speed > 0 ? selfTransitM(planOk?.lines ?? []) / speed : 0),
    singleOverheadS: overheadS,
  })
  return {
    items: (viewsheds = null) => preflightFor('area', { ...state, viewshedByBlock: viewsheds }),
    flownS: total?.flownS ?? 0,
    sight: sightJobs(m, c, layout),
  }
}
