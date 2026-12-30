/**
 * O corredor, dos parâmetros ao que se exporta: a altura, as sobreposições e a velocidade a
 * que se voa, o plano, os voos por bateria, a cota de referência, o seguimento de terreno e
 * os ficheiros. O painel chama uma etapa por memo (useCorridorMission, useCorridorRoute) e a
 * conta dos voos feitos todas de seguida (modeFlights.js). Lógica pura.
 */
import { generateCorridorPlan } from '../utils/corridor.js'
import { computeFootprint, photoInterval } from '../utils/geo.js'
import { computeZones, measuredBases } from './baseLayout.js'
import { nearestBase } from './bases.js'
import {
  corridorFlightRoutes,
  corridorFlightsForBases,
  planCorridorFlights,
} from './corridorFlights.js'
import {
  bboxCovers,
  bboxOfPoints,
  corridorRouteWithTerrain,
  planCorridorTerrain,
} from './corridorTerrain.js'
import { corridorExportParams } from './exportParams.js'
import { COVER_MARGIN_DEG } from './limits/terrain.js'
import { pacedCorridor } from './modePace.js'
import { baseZoneFor, referenceElevation } from './reference.js'
import { blockWorstTransitM } from './takeoffZones.js'

const ok = (/** @type {any} */ plan) => (plan && !plan.error ? plan : null)

/**
 * Altura, sobreposições, intervalo de disparo e velocidade do corredor: os seus ou os da
 * área. O intervalo é sempre o automático (pegada × (1 − frontal)).
 * @param {{ownParams?: boolean, altitude: number, frontOverlap: number, sideOverlap: number,
 *   photoMode: string, waypointStops: string}} config
 * @param {{area: {altitude: number, frontOverlap: number, sideOverlap: number}, sensor: any,
 *   payload: any, askedSpeed: number, minSpeed: number}} o
 */
export function corridorFlightOf(config, { area, sensor, payload, askedSpeed, minSpeed }) {
  const own = config.ownParams === true
  const { altitude, frontOverlap, sideOverlap } = own ? config : area
  const alongM = computeFootprint(sensor, altitude).along
  const interval = photoInterval(alongM, frontOverlap)
  // parado em cada foto, a câmara tem o tempo que precisar
  const byPoint = config.photoMode === 'waypoint'
  const stopsAtPhotos = byPoint && config.waypointStops === 'all'
  const { speed, pace } = pacedCorridor({
    intervalM: interval,
    alongM,
    speed: askedSpeed,
    sensorType: sensor.type,
    byPoint,
    stops: stopsAtPhotos,
    payload,
    minSpeed,
  })
  return {
    speed,
    pace,
    flight: {
      own,
      altitude,
      frontOverlap,
      sideOverlap,
      interval,
      photoStepM: pace?.stepM ?? null,
      photoLimited: Boolean(pace?.limited),
      byPoint,
      stopsAtPhotos,
    },
  }
}

/** As opções do plano e dos voos por bateria: as mesmas para os dois. */
const planOptions = (config, { sensor, flight, speed, pace }) => ({
  sensor,
  altitude: flight.altitude,
  bufferM: config.bufferM,
  sideOverlapPct: flight.sideOverlap,
  photoIntervalM: flight.interval ?? 0,
  photoStepM: flight.photoStepM ?? undefined,
  minPhotoStepM: pace?.minStepM ?? 0,
  speed,
  photoMode: config.photoMode,
  simplifyM: config.simplifyM,
  waypointStops: config.waypointStops,
})

/** O plano do corredor num só voo, sem o relevo; null sem eixo. */
export const corridorPlanOf = (config, o) =>
  config.centreline ? generateCorridorPlan(config.centreline, planOptions(config, o)) : null

/**
 * Os voos por bateria: troços do eixo, cada um com o seu plano; `error` quando não cabe.
 * Ainda sem as bases, que contam em corridorRoutesOf.
 */
export function corridorSplitOf(config, { usableMin, sensor, flight, speed, pace }) {
  if (config.split !== 'battery' || !config.centreline) return null
  const options = planOptions(config, { sensor, flight, speed, pace })
  const usableS = usableMin > 0 ? usableMin * 60 : null
  const r = planCorridorFlights(config.centreline, options, { usableS })
  return r.error
    ? { flights: null, error: r.error, options, usableS }
    : { flights: r.flights, error: null, options, usableS }
}

/** O relevo carregado cobre a rota (com margem para os lados da faixa)? */
export function corridorCoveredBy(terrain, planOk) {
  if (terrain.status !== 'ready' || !planOk) return false
  const b = bboxOfPoints(planOk.waypoints)
  if (!b) return false
  const m = COVER_MARGIN_DEG
  return bboxCovers(terrain.data?.bbox, [b[0] - m, b[1] - m, b[2] + m, b[3] + m])
}

/**
 * A cota de referência da rota (reference.js), como na área: a mínima da zona da base com
 * relevo (M2-T6), senão a mínima do relevo debaixo da rota.
 */
export function routeReference(elevationAt, { basePoint, baseRadiusM, zoneConfig, waypoints }) {
  if (typeof elevationAt !== 'function') return null
  const ref = referenceElevation({ elevationAt, basePoint, waypoints })
  const zone = baseZoneFor(basePoint, { elevationAt, zoneConfig, baseRadiusM })
  return zone ? { ...ref, elev: zone.refElev, source: 'base', baseOutside: false, zone } : ref
}

/** O seguimento de terreno da rota inteira, ou o erro; null sem o pedir. */
export function corridorTerrainOf(planOk, o) {
  if (!o.terrainFollow?.enabled || !planOk) return null
  if (!o.covers) return { error: 'terrain-not-loaded' }
  try {
    return planCorridorTerrain(o.terrainData, planOk, {
      refElev: o.refElev,
      agl: o.altitude,
      toleranceM: o.terrainFollow.tolerance,
      speed: o.speed,
      waypointStops: o.waypointStops,
    })
  } catch (err) {
    return { error: err?.message ?? 'terrain-failed' }
  }
}

/**
 * Vários voos: cada um com a sua base, referência e seguimento de terreno, e a rota de todos
 * junta (corridorFlights.js). Com bases marcadas, cada voo cabe na bateria com a ida e a
 * volta à sua, medidas como no relatório e no preflight (useMissionOps). null num só voo.
 */
export function corridorRoutesOf(centreline, corridorSplit, o) {
  const { bases, terrainData, covers, zoneConfig, speed } = o
  const flights = corridorSplit?.flights
  if (!flights) return null
  const routesOf = (/** @type {any[]} */ fs) =>
    corridorFlightRoutes(fs, {
      bases,
      elevationAt: covers ? terrainData?.elevationAt : null,
      zoneConfig,
      terrainFollow: o.terrainFollow,
      terrainData: covers ? terrainData : null,
      altitude: o.altitude,
      speed,
      waypointStops: o.waypointStops,
    })
  const several = (/** @type {any[]} */ fs) => (fs.length > 1 ? routesOf(fs) : null)
  if (!bases.length || !corridorSplit.usableS) return several(flights)
  const now = routesOf(flights)
  const zones = computeZones(bases, {
    elevationAt: terrainData?.elevationAt ?? null,
    radiusM: zoneConfig?.radiusM,
    maxReliefM: zoneConfig?.maxReliefM,
  })
  const cut = corridorFlightsForBases(centreline, flights, corridorSplit.options, {
    usableS: corridorSplit.usableS,
    timesS: now.routes.map((r) => r.route.stats.flightTimeS),
    transitOf: (w) => {
      const [zone] = measuredBases([nearestBase(bases, w)], zones, zoneConfig?.radiusM)
      return blockWorstTransitM(zone, w[0], w[w.length - 1]) / speed
    },
  })
  if (cut !== flights) return several(cut)
  return flights.length > 1 ? now : null
}

/**
 * O plano que sai no KMZ e que o resto da app mostra: alturas do terreno quando as há, com
 * as acções por waypoint reindexadas, e a rota 3D correspondente nas estatísticas; com
 * vários voos, a rota junta (com `breaks`) e as estatísticas somadas.
 */
export function corridorRouteOf(planFlat, split, terrainResult) {
  const planOk = ok(planFlat)
  const tfOk = ok(terrainResult)
  if (!split) return corridorRouteWithTerrain(planFlat, planOk, tfOk)
  const times = split.routes.map((r) => r.route.stats?.flightTimeS ?? 0)
  const sum = (k) => split.routes.reduce((n, r) => n + (r.route.stats?.[k] ?? 0), 0)
  return {
    ...planOk,
    waypoints: split.combined.waypoints,
    perWaypoint: split.combined.perWaypoint,
    breaks: split.combined.breaks,
    flights: split.routes,
    stats: {
      ...planOk.stats,
      waypointCount: split.combined.waypoints.length,
      pathLengthM: sum('pathLengthM'),
      flightTimeS: sum('flightTimeS'),
      photoCount: planOk.stats.photoCount != null ? sum('photoCount') : null,
      flightCount: split.routes.length,
      longestFlightS: Math.max(...times),
      path3D: Boolean(tfOk) || split.routes.some((r) => r.route.stats?.path3D),
    },
  }
}

/** O que o KMZ (ou o ZIP dos voos) leva, ou null sem nada exportável. */
export function corridorExportOf(planOk, { split, terrainFollow, terrainResult, ...o }) {
  if (!planOk) return null
  const { missionName, bases, base, ...common } = /** @type {any} */ (o)
  // vários voos: um KMZ por voo, num ZIP, cada um com a sua referência
  if (split) {
    if (terrainFollow?.enabled && split.routes.some((r) => !ok(r.terrain))) return null
    const perFlight = split.routes.map((r) =>
      corridorExportParams({
        ...common,
        missionName: `${missionName}_${r.label}`,
        plan: r.plan,
        terrainResult: ok(r.terrain),
        // C-1 é o voo, e não uma base C: a dele vai no fim do nome
        from: { bases, base: r.base, several: true },
      }),
    )
    const blocks = perFlight.map((p, i) => ({
      id: i + 1,
      name: p.name,
      waypoints: p.waypoints,
      perWaypoint: p.perWaypoint ?? null,
      triggerRanges: p.triggerRanges ?? null,
      passThrough: p.passThrough ?? null,
      durationS: p.durationS ?? null,
    }))
    return { params: perFlight[0], blocks }
  }
  // seguimento de terreno pedido e impossível: o preflight bloqueia, e
  // aqui também não sai nada com alturas planas
  const tfOk = ok(terrainResult)
  if (terrainFollow?.enabled && !tfOk) return null
  return {
    params: corridorExportParams({
      ...common,
      missionName,
      plan: planOk,
      terrainResult: tfOk,
      from: { bases, base },
    }),
    blocks: null,
  }
}
