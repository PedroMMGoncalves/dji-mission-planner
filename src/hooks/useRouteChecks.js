/**
 * Verificações de segurança sobre a rota que sairia no KMZ do separador
 * aberto (useActiveRoute): a pior folga ao solo, os buracos do relevo
 * debaixo dela, as pernas de trânsito base <-> rota com a sua folga, e a
 * altura de regresso (RTH) e de descolagem que o KMZ escreve, por voo. O
 * preflight (usePreflight) bloqueia com elas.
 */
import { useMemo } from 'react'
import { routeClearance, terrainHolesAlong } from '../mission/clearance.js'
import { rthByFlight, transitLegs, worstReturn, worstTransit } from '../mission/transitLegs.js'
import { DEFAULT_TAKEOFF_SECURITY_HEIGHT_M, defaultRthHeightM } from '../utils/exporters.js'
import {
  GLOBAL_TERRAIN_RESOLUTION_M,
  TERRAIN_MIN_STEP_M,
  CHECK_STEP_M,
  CHECK_MAX_SAMPLES,
  RETURN_MIN_STEP_M,
} from '../mission/limits/terrain.js'

/** A rota de cada voo (view3d.breaks), com o seu rótulo; sem divisão, uma só. */
function flightRoutes(view3d, blocks, baseLayout) {
  const starts = [0, ...(view3d.breaks ?? [])]
  const flown = (blocks ?? []).filter((b) => b.waypoints?.length > 0)
  return starts.map((from, k) => ({
    flight: flown[k]
      ? baseLayout?.byBlock?.[flown[k].id]?.flightLabel || String(flown[k].id)
      : null,
    waypoints: view3d.waypoints.slice(from, starts[k + 1] ?? view3d.waypoints.length),
  }))
}

export function useRouteChecks({
  basesState,
  areaParams,
  terrainState,
  area,
  ops,
  routeView,
  missionMode,
  corridorBase,
  circularBase,
  safety,
}) {
  const { bases } = basesState
  const { params } = areaParams
  const { terrain } = terrainState
  const { blocks, terrainResult, baseLayout, blockRefs } = area
  const { areaBasePoint } = ops
  const { view3d } = routeView
  // Pior folga ao solo da rota que sairia no KMZ, sobre o relevo carregado.
  // E daqui que o preflight bloqueia uma rota que entra no terreno.
  // a amostragem à resolução do relevo (≤ 10 m), não aos 40 m do perfil, que
  // a folga validava contra si próprio (M2-T2); os buracos com o mesmo passo,
  // ou os de menos de 40 m passavam entre duas amostras (#139)
  const res = terrain.data?.resolutionM
  const stepM = Math.min(
    CHECK_STEP_M,
    Math.max(
      TERRAIN_MIN_STEP_M,
      (Number.isFinite(res) && res > 0 ? res : GLOBAL_TERRAIN_RESOLUTION_M) / 2,
    ),
  )
  const clearance = useMemo(() => {
    const elevationAt = terrain.status === 'ready' ? terrain.data?.elevationAt : null
    if (!elevationAt || !view3d?.waypoints?.length || !Number.isFinite(view3d.refElev)) return null
    return routeClearance(view3d.waypoints, {
      elevationAt,
      refElev: view3d.refElev,
      breaks: view3d.breaks ?? null,
      stepM,
      maxSamples: CHECK_MAX_SAMPLES,
    })
  }, [terrain, view3d, stepM])

  // Buracos do relevo debaixo da rota exportável (M2-T1 da revisão da
  // matemática): tiles em falta ou zonas sem dados do MDT dentro da caixa
  // carregada, que o seguimento de terreno atravessava à cota do último
  // ponto válido e a folga ao solo saltava. O preflight bloqueia.
  const terrainHoles = useMemo(() => {
    const elevationAt = terrain.status === 'ready' ? terrain.data?.elevationAt : null
    if (!elevationAt || !view3d?.waypoints?.length) return null
    return terrainHolesAlong(view3d.waypoints, {
      elevationAt,
      breaks: view3d.breaks ?? null,
      stepM,
    })
  }, [terrain, view3d, stepM])

  // Folga ao solo dos trânsitos base ↔ rota (M2-T3): com `flyToWaylineMode`
  // «safely» a aeronave sobe à altura do 1.º waypoint (ou à de segurança da
  // descolagem) e voa a direito até ele; no fim regressa à altura de RTH.
  // Com bases, cada voo descola da sua base, às alturas relativas à cota da
  // zona dela (a rota do 3D está na cota comum); o pior voo manda. O voo só
  // com a figura de calibração descola do ponto dela, também sem bases.
  const transitLegsInfo = useMemo(() => {
    if (!view3d?.waypoints?.length || !Number.isFinite(view3d.refElev)) return []
    const tfOk = terrainResult && !terrainResult.error
    const basePoint =
      missionMode === 'area'
        ? areaBasePoint
        : missionMode === 'corridor'
          ? (corridorBase?.point ?? null)
          : missionMode === 'circular'
            ? (circularBase?.point ?? null)
            : null
    return transitLegs({
      view3d,
      perBlock: missionMode === 'area' && Boolean(blockRefs),
      blocks: tfOk && terrainResult.blocks3 ? terrainResult.blocks3 : blocks,
      baseLayout,
      bases,
      blockRefs,
      basePoint,
    })
  }, [
    view3d,
    missionMode,
    blocks,
    terrainResult,
    baseLayout,
    bases,
    blockRefs,
    areaBasePoint,
    corridorBase,
    circularBase,
  ])
  const transitClearanceInfo = useMemo(() => {
    const elevationAt = terrain.status === 'ready' ? terrain.data?.elevationAt : null
    if (!elevationAt || transitLegsInfo.length === 0) return null
    // as alturas escritas pelo piloto (acções de segurança), senão as omissões
    const takeOffSecurityHeightM =
      safety.takeOffSecurityHeightM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M
    const rthFixed = safety.rthHeightM
    return worstTransit(transitLegsInfo, {
      elevationAt,
      takeOffSecurityHeightM,
      rthHeightOf: (tecto) => (Number.isFinite(rthFixed) ? rthFixed : defaultRthHeightM(tecto)),
      // o passo da rota: a 20 m, um obstáculo estreito passava entre duas
      // amostras (#190)
      stepM,
    })
  }, [terrain, transitLegsInfo, safety.takeOffSecurityHeightM, safety.rthHeightM, stepM])

  // e o regresso a meio do voo (perda de sinal, bateria baixa), de qualquer
  // ponto da rota (#139)
  const returnClearanceInfo = useMemo(() => {
    const elevationAt = terrain.status === 'ready' ? terrain.data?.elevationAt : null
    if (!elevationAt || transitLegsInfo.length === 0) return null
    const rthFixed = safety.rthHeightM
    return worstReturn(transitLegsInfo, {
      elevationAt,
      rthHeightOf: (tecto) => (Number.isFinite(rthFixed) ? rthFixed : defaultRthHeightM(tecto)),
      stepM: Math.max(RETURN_MIN_STEP_M, stepM),
    })
  }, [terrain, transitLegsInfo, safety.rthHeightM, stepM])

  // Altura de regresso (RTH) e subida de descolagem que o KMZ escreve
  // (M3-U3): por voo (cada um no seu KMZ, com ou sem bases, #138), ou da
  // rota inteira quando não há divisão;
  // nenhum ecrã as mostrava e a checklist mandava «confirmar o RTH».
  const rthInfo = useMemo(() => {
    // cada voo com a sua perna, ou com a rota dele (sem bases só o de calibração
    // tem perna); uma perna sem voo é a da rota inteira
    const whole = transitLegsInfo.some((leg) => leg.flight == null)
    const legs = whole
      ? transitLegsInfo
      : view3d?.waypoints?.length
        ? flightRoutes(view3d, missionMode === 'area' ? blocks : null, baseLayout).map(
            (r) => transitLegsInfo.find((leg) => leg.flight === r.flight) ?? r,
          )
        : []
    if (legs.length === 0) return null
    const altitudeM = missionMode === 'area' ? params.altitude : 0
    const byFlight = rthByFlight(legs, { altitudeM, rthHeightM: safety.rthHeightM })
    const values = byFlight.map((r) => r.rthM)
    return {
      minM: Math.min(...values),
      maxM: Math.max(...values),
      takeoffM: safety.takeOffSecurityHeightM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
      // escritas pelo piloto (true) ou automáticas
      rthManual: Number.isFinite(safety.rthHeightM),
      takeoffManual: Number.isFinite(safety.takeOffSecurityHeightM),
      byFlight,
    }
  }, [
    transitLegsInfo,
    view3d,
    missionMode,
    blocks,
    baseLayout,
    params.altitude,
    safety.rthHeightM,
    safety.takeOffSecurityHeightM,
  ])

  return {
    clearance,
    terrainHoles,
    transitClearanceInfo,
    returnClearanceInfo,
    rthInfo,
  }
}
