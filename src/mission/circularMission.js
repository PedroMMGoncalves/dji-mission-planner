/**
 * O modo circular, dos parâmetros ao que se exporta. O painel chama uma etapa por memo
 * (useCircularMission) e a conta dos voos feitos todas de seguida (modeFlights.js). Lógica
 * pura.
 */
import { applyCircularTerrain, circularBlocks } from '../utils/circular.js'
import { measuredBases } from './baseLayout.js'
import { routeReference } from './corridorMission.js'
import { bboxCovers, bboxOfPoints } from './corridorTerrain.js'
import { circularExportParams } from './exportParams.js'
import { pacedCircular } from './modePace.js'

/** Margem (graus) para os pontos da rota exactamente no bordo do relevo. */
const EDGE_DEG = 0.0005

/** A altura e a sobreposição frontal: as próprias ou as da área. */
export const circularFlightOf = (config, area) => {
  const own = config.ownParams === true
  const { altitude, frontOverlap } = own ? config : area
  return { own, altitude, frontOverlap }
}

/** O plano à velocidade que a câmara acompanha (pacedCircular), sem o relevo. */
export const circularPacedOf = (
  config,
  { ring, holes, sensor, flight, askedSpeed, payload, minSpeed },
) =>
  pacedCircular(
    ring,
    {
      sensor: sensor.type === 'camera' ? sensor : null,
      radiusM: config.radiusM,
      overlapPct: config.overlapPct,
      altitude: flight.altitude,
      gimbalPitch: config.gimbalPitch,
      frontOverlapPct: flight.frontOverlap,
      speed: askedSpeed,
      angleDeg: config.angleDeg,
      holes,
    },
    { payload, minSpeed },
  )

/** O relevo cobre os CÍRCULOS, que saem da área até um raio, e não só a área? */
export function circularCoveredBy(terrain, planOk) {
  if (terrain.status !== 'ready' || !planOk) return false
  const b = bboxOfPoints(planOk.waypoints)
  const m = EDGE_DEG
  return Boolean(b) && bboxCovers(terrain.data?.bbox, [b[0] - m, b[1] - m, b[2] + m, b[3] + m])
}

/** A cota de referência da rota; null sem plano ou sem relevo. */
export const circularReferenceOf = (planOk, elevationAt, o) =>
  planOk ? routeReference(elevationAt, { ...o, waypoints: planOk.waypoints }) : null

/**
 * O seguimento de terreno por ponto: os índices das acções não mudam. Pedido e impossível é
 * um ERRO (o preflight bloqueia), nunca alturas planas.
 */
export function circularTerrainOf(planOk, { terrainFollow, covers, ...o }) {
  if (!terrainFollow?.enabled || !planOk) return null
  if (!covers || typeof o.elevationAt !== 'function') return { error: 'terrain-not-loaded' }
  return applyCircularTerrain(planOk, /** @type {any} */ (o))
}

/** O plano que sai no KMZ: com as alturas do terreno e os números da rota 3D, se as há. */
export function circularPlanOf(planFlat, terrainResult) {
  if (!planFlat || planFlat.error || !terrainResult || terrainResult.error) return planFlat
  return {
    ...planFlat,
    waypoints: terrainResult.waypoints,
    stats: {
      ...planFlat.stats,
      pathLengthM: terrainResult.pathLengthM,
      flightTimeS: terrainResult.flightTimeS,
      path3D: true,
      terrainMissing: terrainResult.missing,
    },
  }
}

/** O raio da zona da base, que conta na ida e na volta; 0 sem base. */
export const circularZoneRadiusM = (base, zones, zoneConfig) =>
  base ? (measuredBases([base], zones, zoneConfig?.radiusM)[0]?.radiusM ?? 0) : 0

/** Os voos por bateria, com o trânsito de cada um. */
export const circularFlightsOf = (planOk, { usableMin, speed, basePoint, zoneRadiusM }) =>
  planOk
    ? circularBlocks(planOk, planOk.waypoints, {
        usableS: usableMin != null ? usableMin * 60 : null,
        speed,
        basePoint,
        zoneRadiusM,
      })
    : []

/** Os parâmetros do KMZ; em vários voos, todos da mesma base, o ficheiro leva a base. */
export const circularParamsOf = (planOk, { bases, base, several, ...o }) =>
  circularExportParams(
    /** @type {any} */ ({
      ...o,
      plan: planOk,
      waypoints: planOk.waypoints,
      from: { bases, base, several },
    }),
  )
