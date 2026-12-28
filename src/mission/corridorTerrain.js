/**
 * Seguimento de terreno do CORREDOR. As passagens do corredor são
 * polilinhas com dobras; o motor da área (terrainFollowLines) perfila cada
 * troço entre vértices, mantém todos os vértices e acrescenta os pontos que
 * o relevo exige, dentro das passagens e nas ligações entre elas. Lógica
 * pura, sem React.
 *
 * Foto por waypoint: os vértices das passagens SÃO as posições de foto e o
 * motor diz onde ficou cada um (`vertexIndex`), pelo que as acções são
 * reindexadas e os pontos novos seguem sem foto (na área, os pontos de foto
 * entram na rota do relevo por mergePhotoWaypoints, em terrainFollow.js).
 */
import * as turf from '@turf/turf'
import { terrainFollowLines } from '../utils/terrain.js'
import {
  photosInRanges,
  stripRouteStats,
  triggerMaxLinkM,
  triggerRangesForLines,
} from '../utils/geo.js'
import { TERRAIN_TOLERANCE_M, TERRAIN_UNION_MAX_KM } from './limits/terrain.js'

export { TERRAIN_UNION_MAX_KM } from './limits/terrain.js'

/**
 * @param {any} terrain relevo carregado (terrain.data: elevationAt, verticalDatum)
 * @param {any} plan plano de generateCorridorPlan (sem erro)
 * @param {{refElev: number|null, agl: number, toleranceM?: number, speed: number,
 *   waypointStops?: 'corners'|'all'}} opts
 * @returns {any} `{ waypoints, perLine, perLink, perWaypoint, pathLengthM,
 *   flightTimeS, refElev, elevMin, elevMax, warnings, ... }` ou `{ error }`
 */
export function planCorridorTerrain(
  terrain,
  plan,
  { refElev, agl, toleranceM = TERRAIN_TOLERANCE_M, speed, waypointStops = 'corners' },
) {
  if (!Number.isFinite(refElev)) return { error: 'ref-outside-terrain' }
  if (!plan?.lines?.length) return { error: 'no-plan' }
  const res = terrainFollowLines(terrain, plan.lines, {
    agl,
    refElev,
    toleranceM: Math.max(1, toleranceM),
  })

  // foto por waypoint: cada vértice leva a sua acção para o novo índice
  let perWaypoint = null
  if (Array.isArray(plan.perWaypoint)) {
    perWaypoint = []
    let orig = 0
    res.vertexIndex.forEach((idx) => {
      for (const out of idx) {
        const pw = plan.perWaypoint[orig]
        if (pw) perWaypoint[out] = pw
        orig += 1
      }
    })
  }

  const { pathLengthM, flightTimeS } = stripRouteStats(res.waypoints, {
    speed,
    lineCount: plan.lines.length,
    perLine: res.perLine,
    waypointStops,
  })
  return { ...res, refElev, perWaypoint, pathLengthM, flightTimeS }
}

/**
 * O plano do corredor que sai no KMZ e que o resto da app mostra (vista 3D,
 * perfil, verificações): com o seguimento de terreno, os waypoints do relevo,
 * as acções por waypoint reindexadas para eles e a rota 3D nas estatísticas;
 * sem ele, o plano plano tal qual. As acções do plano plano indexariam mal
 * os waypoints densificados.
 * @param {any} planFlat plano de generateCorridorPlan (com ou sem erro)
 * @param {any} planOk o mesmo plano, sem erro, ou null
 * @param {any} tfOk resultado de planCorridorTerrain sem erro, ou null
 */
export function corridorRouteWithTerrain(planFlat, planOk, tfOk) {
  if (!planFlat || !planOk || !tfOk) return planFlat
  // o disparo por distância conta-se na rota do relevo, a que o ficheiro leva
  const { photoStepM, spacingM } = planOk.stats
  const photoCount =
    photoStepM > 0
      ? photosInRanges(
          tfOk.waypoints,
          triggerRangesForLines(planOk.lines, tfOk.perLine, tfOk.perLink, {
            maxLinkM: triggerMaxLinkM(spacingM),
          }),
          photoStepM,
        )
      : planOk.stats.photoCount
  return {
    ...planOk,
    waypoints: tfOk.waypoints,
    perWaypoint: tfOk.perWaypoint ?? null,
    stats: {
      ...planOk.stats,
      waypointCount: tfOk.waypoints.length,
      pathLengthM: tfOk.pathLengthM,
      flightTimeS: tfOk.flightTimeS,
      photoCount,
      path3D: true,
    },
  }
}

/** Caixa [oeste, sul, este, norte] de um anel ou de uma lista de pontos. */
export function bboxOfPoints(pts) {
  if (!Array.isArray(pts) || pts.length === 0) return null
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  for (const p of pts) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue
    w = Math.min(w, p[0])
    e = Math.max(e, p[0])
    s = Math.min(s, p[1])
    n = Math.max(n, p[1])
  }
  return Number.isFinite(w) ? [w, s, e, n] : null
}

/** A caixa `outer` contém a caixa `inner`? */
export function bboxCovers(outer, inner) {
  if (!outer || !inner) return false
  return (
    inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3]
  )
}

/** Maior lado de uma caixa, em km (aproximação local). */
function bboxSpanKm(b) {
  const lat = (b[1] + b[3]) / 2
  const dx = (b[2] - b[0]) * 111.32 * Math.cos((lat * Math.PI) / 180)
  const dy = (b[3] - b[1]) * 110.574
  return Math.max(dx, dy)
}

/** As caixas `a` e `b` tocam-se? */
export function bboxIntersects(a, b) {
  if (!a || !b) return false
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
}

/**
 * Caixa a cobrir com relevo: todas as geometrias do projecto (área, eixo do
 * corredor, fachada, órbita) juntas. A área e o corredor de uma mina ficam
 * lado a lado: uma só caixa deixa um único MDT da DGT (ou o último
 * levantamento) servir todos, sem trocar de relevo ao mudar de separador.
 * Se a união passar dos 20 km, fica a caixa do modo activo (o circular usa a
 * da área). Sem nenhuma geometria devolve null.
 */
export function terrainTargetBbox({
  areaBbox = null,
  corridorBbox = null,
  faceBbox = null,
  orbitBbox = null,
  missionMode,
}) {
  const boxes = [areaBbox, corridorBbox, faceBbox, orbitBbox].filter(Boolean)
  if (boxes.length === 0) return null
  const union = [
    Math.min(...boxes.map((b) => b[0])),
    Math.min(...boxes.map((b) => b[1])),
    Math.max(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ]
  if (boxes.length === 1 || bboxSpanKm(union) <= TERRAIN_UNION_MAX_KM) return union
  const active = {
    area: areaBbox,
    circular: areaBbox,
    corridor: corridorBbox,
    face: faceBbox,
    orbit: orbitBbox,
  }[missionMode]
  return active ?? null
}

/** Distância (m) da base ao ponto mais próximo da rota. */
export function baseToRouteM(basePoint, waypoints) {
  if (!Array.isArray(basePoint) || !Array.isArray(waypoints) || waypoints.length === 0) return null
  let best = Infinity
  for (const w of waypoints) {
    const d = turf.distance(basePoint, [w[0], w[1]], { units: 'meters' })
    if (d < best) best = d
  }
  return Number.isFinite(best) ? best : null
}
