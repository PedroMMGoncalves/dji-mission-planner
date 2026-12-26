/**
 * A rota exportável do separador aberto, para a vista 3D, a folga ao solo,
 * os buracos do relevo e os trânsitos: waypoints [lon, lat, altura relativa]
 * e a cota de referência (o zero das alturas), por modo. Lógica pura que
 * vivia num useMemo do App.jsx (M3-C15).
 */
import { blocksViewRoute } from './baseLayout.js'
import { shiftHeights } from './takeoffRef.js'

/**
 * @param {{missionMode: string,
 *   elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   facePlan?: any, faceBaseline?: number[][]|null,
 *   orbitPlan?: any, orbitPoi?: number[]|null,
 *   corridorPlan?: any, corridorReference?: any,
 *   circularPlan?: any, circularReference?: any,
 *   planOk?: any, terrainResult?: any, reference?: any,
 *   blockRefs?: {refs: (number|null)[], common: number|null}|null, blocks?: any[]|null,
 *   altitude: number, corridorAltitude?: number,
 *   faceTakeoff?: any, orbitTakeoff?: any}} c
 * @returns {{waypoints: number[][], refElev: number|null, refSource?: string|null,
 *   breaks?: number[]|null, perWaypoint?: any[]|null}|null}
 */
export function activeRoute(c) {
  const {
    missionMode,
    elevationAt = null,
    facePlan,
    faceBaseline,
    orbitPlan,
    orbitPoi,
    corridorPlan,
    corridorReference,
    circularPlan,
    circularReference,
    planOk,
    terrainResult,
    reference,
    blockRefs,
    blocks,
    altitude,
    // a altura do corredor (a sua, ou a da área)
    corridorAltitude = altitude,
    // descolagem da face e da órbita numa base (takeoffReference): as alturas
    // relativas a ela e a cota de referência a da base
    faceTakeoff = null,
    orbitTakeoff = null,
  } = c
  const atBase = (ref) => ref && ref.mode === 'base' && !ref.error && Number.isFinite(ref.refElev)
  if (missionMode === 'face' && facePlan && !facePlan.error) {
    if (atBase(faceTakeoff)) {
      return {
        waypoints: shiftHeights(facePlan.waypoints, faceTakeoff.dh),
        refElev: faceTakeoff.refElev,
        perWaypoint: facePlan.perWaypoint ?? null,
      }
    }
    const foot = elevationAt?.(faceBaseline[0][0], faceBaseline[0][1])
    return {
      waypoints: facePlan.waypoints,
      refElev: Number.isFinite(foot) ? foot : 0,
      perWaypoint: facePlan.perWaypoint ?? null,
    }
  }
  if (missionMode === 'orbit' && orbitPlan && !orbitPlan.error) {
    if (atBase(orbitTakeoff)) {
      return {
        waypoints: shiftHeights(orbitPlan.waypoints, orbitTakeoff.dh),
        refElev: orbitTakeoff.refElev,
        perWaypoint: orbitPlan.perWaypoint ?? null,
      }
    }
    const ground = elevationAt?.(orbitPoi[0], orbitPoi[1])
    return {
      waypoints: orbitPlan.waypoints,
      refElev: Number.isFinite(ground) ? ground : 0,
      perWaypoint: orbitPlan.perWaypoint ?? null,
    }
  }
  // Sem este ramo o modo corredor caía no plano de ÁREA: com um polígono
  // desenhado antes, a vista 3D e o perfil mostravam a grelha da área
  // enquanto o painel do corredor estava aberto — a missão errada.
  // Circular: alturas por ponto (planas ou do terreno) sobre a cota de
  // referência da área, a mesma cadeia do modo área
  if (missionMode === 'circular') {
    if (!circularPlan || circularPlan.error) return null
    return {
      waypoints: circularPlan.waypoints,
      refElev: circularReference?.elev ?? null,
      refSource: circularReference?.source ?? null,
      perWaypoint: circularPlan.perWaypoint ?? null,
    }
  }
  // Corredor: a mesma cadeia de referência da área (base com relevo, senão
  // a mínima debaixo da rota); antes era a cota do início do eixo
  if (missionMode === 'corridor') {
    if (!corridorPlan || corridorPlan.error) return null
    return {
      waypoints: corridorPlan.waypoints.map(([lon, lat, h]) => [lon, lat, h ?? corridorAltitude]),
      refElev: corridorReference?.elev ?? null,
      refSource: corridorReference?.source ?? null,
      // acções por waypoint (foto por waypoint), alinhadas com a rota
      perWaypoint: corridorPlan.perWaypoint ?? null,
      // vários voos: onde começa cada um (o salto entre voos não se voa)
      ...(Array.isArray(corridorPlan.breaks) ? { breaks: corridorPlan.breaks } : {}),
    }
  }
  if (!planOk) return null
  const tfOk = terrainResult && !terrainResult.error
  // Missão dividida em voos: a rota verificada é a dos voos, um a seguir ao
  // outro, que é a que vai nos KMZ — não a do plano por dividir, que não tem
  // os troços de controlo de cada voo nem a sobreposição (#138). Os troços entre voos não se voam. Com bases, cada
  // bloco na cota da zona da sua, exprimido na comum (a mesma altitude
  // absoluta); sem elas, todos na cota de referência única (o voo só com a figura
  // de calibração tem a do seu ponto, também exprimida nela).
  if (blocks?.length) {
    const src = tfOk && terrainResult.blocks3 ? terrainResult.blocks3 : blocks
    const common = blockRefs?.common ?? (tfOk ? terrainResult.refElev : (reference?.elev ?? null))
    const vr = blocksViewRoute(src, { refs: blockRefs?.refs ?? [], common }, altitude)
    return {
      waypoints: vr.waypoints,
      breaks: vr.breaks,
      refElev: common,
      refSource: blockRefs?.common != null ? 'bases' : (reference?.source ?? null),
      perWaypoint: vr.perWaypoint ?? null,
    }
  }
  const wps = tfOk
    ? terrainResult.waypoints
    : planOk.waypoints.map(([lon, lat]) => [lon, lat, altitude])
  // Cota de referência única (useAreaMission): base com relevo, senão a
  // mínima do relevo debaixo da rota. Antes caía em 0 com a base fora do
  // relevo e o perfil punha o voo debaixo da terra.
  const refElev = tfOk ? terrainResult.refElev : (reference?.elev ?? null)
  return {
    waypoints: wps,
    refElev,
    refSource: reference?.source ?? null,
    perWaypoint: (tfOk ? terrainResult.perWaypoint : planOk.perWaypoint) ?? null,
  }
}
