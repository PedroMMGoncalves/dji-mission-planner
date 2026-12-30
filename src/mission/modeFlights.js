/**
 * Os voos do corredor, da face, da órbita e do circular a partir do projecto, como o registo
 * os compara (flownBlock.js): o mesmo plano e os mesmos ficheiros que o separador exporta, sem
 * ele aberto. É por aqui que uma mudança feita noutro separador, ou na aeronave, sabe que voos
 * feitos de cada modo deixa por voar (flownLoss.js). Lógica pura.
 */
import {
  AIRCRAFT,
  DEFAULT_CUSTOM_SENSOR,
  PAYLOADS,
  lidarAcquisition,
  payloadPositionFor,
  withAcquisition,
} from '../data/drones.js'
import { resolveSensor, validateRing } from '../utils/geo.js'
import { speedWithin } from './areaPipeline/options.js'
import { nearestBase } from './bases.js'
import {
  circularCoveredBy,
  circularFlightOf,
  circularFlightsOf,
  circularPacedOf,
  circularParamsOf,
  circularPlanOf,
  circularReferenceOf,
  circularTerrainOf,
  circularZoneRadiusM,
} from './circularMission.js'
import {
  corridorCoveredBy,
  corridorExportOf,
  corridorFlightOf,
  corridorPlanOf,
  corridorRoutesOf,
  corridorSplitOf,
  corridorTerrainOf,
  routeReference,
} from './corridorMission.js'
import { DEFAULT_PARAMS } from './defaults.js'
import { effectiveParams } from './effectiveParams.js'
import { flownSensor, planFlights } from './flownBlock.js'
import { missionWpml } from './missionWpml.js'
import { modeMission } from './modeMission.js'
import { usableBatteryMin } from './preflight.js'
import {
  facePlanOf,
  faceParamsOf,
  orbitPacedOf,
  orbitParamsOf,
  orbitStartDeg,
} from './targetMissions.js'

/** @typedef {'corridor'|'face'|'orbit'|'circular'} OwnMode */
/** Os modos com plano próprio, pela ordem do menu. */
export const OWN_MODES = /** @type {OwnMode[]} */ (['corridor', 'face', 'orbit', 'circular'])

const ok = (/** @type {any} */ plan) => (plan && !plan.error ? plan : null)

/**
 * O que o registo guarda da missão de cada voo destes modos, além do modo e da rota.
 * @param {{altitudeM: number, payloadId: string, sensor: any, payload: any, tuning: any}} o
 */
export const modeFlownMission = ({ altitudeM, ...hardware }) => ({
  altura: Math.round(altitudeM * 10) / 10,
  espaco: null,
  sensor: flownSensor(hardware),
})

/** A aeronave, o sensor e os parâmetros da área que valem com ele, como nos painéis. */
function hardwareOf(
  /** @type {Record<string, any>} */ n,
  /** @type {string|undefined} */ wpmlVersion,
) {
  const { drone } = n
  const aircraft = AIRCRAFT[drone.aircraftId]
  const payload = PAYLOADS[drone.payloadId]
  const tuning = n.payloadTuning?.[drone.payloadId] ?? null
  const active = withAcquisition(payload, tuning)
  const custom = { ...DEFAULT_CUSTOM_SENSOR, ...n.custom }
  const sensor = resolveSensor(active, custom)
  const range = aircraft.speedRange ?? { min: 1, max: 20 }
  const raw = { ...DEFAULT_PARAMS, ...n.params }
  return {
    ...{ payload, tuning, active, sensor, range },
    area: /** @type {any} */ (effectiveParams(raw, sensor, speedWithin(raw.speed, range))),
    wpml: missionWpml(aircraft, payload, custom, {
      payloadPositionIndex: payloadPositionFor(aircraft, drone.payloadPositionIndex),
      wpmlVersion,
      acquisition: lidarAcquisition(payload, tuning),
    }),
  }
}

/** Seguir um terreno que não chega à rota: conta-se sem ele, como na área. */
const followWithin = (/** @type {any} */ follow, /** @type {boolean} */ covers) =>
  covers ? follow : null

function corridorOut(n, env, hw, common) {
  const { corridor: config, bases } = n
  const { terrain, zoneConfig } = env
  const { speed, pace, flight } = corridorFlightOf(config, {
    area: hw.area,
    sensor: hw.sensor,
    payload: hw.active,
    askedSpeed: speedWithin(config.speedMS, hw.range),
    minSpeed: hw.range.min,
  })
  const inputs = { sensor: hw.sensor, flight, speed, pace }
  const plan = ok(corridorPlanOf(config, inputs))
  if (!plan) return null
  const covers = corridorCoveredBy(terrain, plan)
  const terrainFollow = followWithin(n.terrainFollow, covers)
  const base = nearestBase(bases, plan.waypoints)
  const route = { terrainFollow, covers, terrainData: terrain.data, speed }
  const { altitude } = flight
  const { waypointStops } = config
  const reference = covers
    ? routeReference(terrain.data?.elevationAt, {
        basePoint: base?.point ?? null,
        baseRadiusM: base?.radiusM ?? null,
        zoneConfig,
        waypoints: plan.waypoints,
      })
    : null
  const split = corridorRoutesOf(
    config.centreline,
    corridorSplitOf(config, { usableMin: n.battery.usefulMin, ...inputs }),
    { ...route, bases, zoneConfig, altitude, waypointStops },
  )
  const out = corridorExportOf(plan, {
    ...{ ...common, split, terrainFollow, bases, base, altitude, speed, waypointStops },
    terrainResult: corridorTerrainOf(plan, {
      ...{ ...route, altitude, waypointStops },
      refElev: reference?.elev ?? null,
    }),
    photoMode: config.photoMode,
    photoIntervalM: flight.interval,
  })
  return { out, altitudeM: altitude, labels: split?.routes.map((r) => r.label) }
}

function circularOut(n, env, hw, common) {
  const { circular: config, ring, holes, bases } = n
  const { terrain, zoneConfig } = env
  // retirada do projecto, volta tal como estava ao abrir-se o separador: conta na mesma
  if (!ring || !validateRing(ring, holes).valid) return null
  const flight = circularFlightOf(config, hw.area)
  const { plan: paced, speed } = circularPacedOf(config, {
    ...{ ring, holes, sensor: hw.sensor, flight, payload: hw.active },
    askedSpeed: speedWithin(config.speedMS, hw.range),
    minSpeed: hw.range.min,
  })
  const flat = ok(paced)
  if (!flat) return null
  const { altitude } = flight
  const base = nearestBase(bases, ring)
  const basePoint = base?.point ?? null
  const covers = circularCoveredBy(terrain, flat)
  const elevationAt = terrain.data?.elevationAt
  const terrainResult = circularTerrainOf(flat, {
    ...{ terrainFollow: followWithin(n.terrainFollow, covers), covers, elevationAt, speed },
    agl: altitude,
    refElev:
      circularReferenceOf(flat, elevationAt, {
        ...{ basePoint, baseRadiusM: base?.radiusM ?? null, zoneConfig },
      })?.elev ?? null,
  })
  if (terrainResult?.error) return null
  const plan = circularPlanOf(flat, terrainResult)
  const blocks = circularFlightsOf(plan, {
    ...{ speed, basePoint },
    usableMin: usableBatteryMin(n.battery.usefulMin, n.split?.reservePct),
    zoneRadiusM: circularZoneRadiusM(base, env.zones, zoneConfig),
  })
  const several = blocks.length > 1
  const params = circularParamsOf(plan, {
    ...{ ...common, terrainOk: Boolean(terrainResult), altitude, speed, bases, base, several },
  })
  return { out: { params, blocks: several ? blocks : null }, altitudeM: altitude }
}

const lastHeight = (/** @type {any} */ plan) => plan.stats.heights[plan.stats.heights.length - 1]

// a base de onde se descola na face e na órbita só soma às alturas, que o registo não compara
function faceOut(n, _env, hw, common) {
  const plan = ok(facePlanOf(n.face, hw))
  if (!plan) return null
  const params = faceParamsOf(plan, n.face, { ...common, bases: n.bases })
  return { out: { params, blocks: null }, altitudeM: lastHeight(plan) }
}
function orbitOut(n, _env, hw, common) {
  const paced = orbitPacedOf(n.orbit, {
    ...{ sensor: hw.sensor, wpml: hw.wpml, payload: hw.active, minSpeed: hw.range.min },
    startBearingDeg: orbitStartDeg(n.orbit.poi, n.bases),
  })
  const plan = ok(paced?.plan)
  if (!plan) return null
  const params = orbitParamsOf(plan, { ...common, speed: paced.speed, bases: n.bases })
  return { out: { params, blocks: null }, altitudeM: lastHeight(plan) }
}

const OUT = { corridor: corridorOut, circular: circularOut, face: faceOut, orbit: orbitOut }

/**
 * Os voos de um modo; nenhum sem o que desenhar, ou com um plano que não se faz.
 * @param {OwnMode} mode
 * @param {Record<string, any>} project o projecto (changedProject), com a configuração de cada
 *   modo em `corridor`, `face`, `orbit` e `circular`
 * @param {{terrain: {status: string, data: any}, zoneConfig: any, zones: Record<string, any>|null,
 *   wpmlVersion?: string}} env `zones`: as zonas de descolagem das bases (computeZones)
 * @returns {import('./flownBlock.js').PlanFlight[]}
 */
export function modeFlights(mode, project, env) {
  if (!project[mode]) return []
  /** @type {Record<string, any>} */
  const n = { ...project, bases: project.bases ?? [] }
  const hw = hardwareOf(n, env.wpmlVersion)
  const r = OUT[mode](n, env, hw, {
    missionName: '',
    wpml: hw.wpml,
    sensorType: hw.sensor.type,
    safety: n.safety,
  })
  if (!r?.out) return []
  const m = modeMission({
    mode,
    out: r.out,
    flights: (r.labels ?? []).map((/** @type {string} */ label) => ({ label })),
    mission: modeFlownMission({
      altitudeM: r.altitudeM,
      payloadId: n.drone.payloadId,
      sensor: hw.sensor,
      payload: hw.payload,
      tuning: hw.tuning,
    }),
  })
  return m ? planFlights(m.blocks, m.layout.byBlock) : []
}
