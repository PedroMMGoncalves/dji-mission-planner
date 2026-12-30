import { useMemo } from 'react'
import { nearestBase } from '../mission/bases.js'
import { chosenBase, takeoffFlights } from '../mission/takeoffBases.js'
import { useBaseViewsheds } from '../hooks/useBaseViewsheds.js'
import { useMissionOps } from '../hooks/useMissionOps.js'
import { useLidarPlanning } from '../hooks/useLidarPlanning.js'
import { useBlockSlack } from '../hooks/useBlockSlack.js'
import { useFlightLinks } from '../hooks/useFlightLinks.js'
import { useAreaMission } from '../hooks/useAreaMission.js'
import { useCorridorRoute } from '../hooks/useCorridorMission.js'
import { useCircularMission } from '../hooks/useCircularMission.js'

/**
 * A missão de cada modo sobre o relevo: rota do Corredor, plano da área e do
 * Circular, com a base de referência, as contas da operação e as bacias de visão.
 */
export function useModeRoutes({
  missionName,
  safety,
  hw,
  obstacleM,
  missionMode,
  basesState,
  runExport,
  areaParams,
  corridor,
  orbit,
  face,
  inspect = null,
  geom,
  terrainState,
  guard,
}) {
  const { sensor } = hw
  const { bases } = basesState
  const { params, trigger } = areaParams
  const { corridorConfig, corridorFlight, corridorPlan: corridorPlanFlat } = corridor
  const { ring, split } = geom

  /* ---------- Corredor, parte 2: relevo, referência, exportação -------- */
  // Modos de rota única: a base de referência é a mais próxima da rota (ou
  // da geometria) desse modo; com uma só base é sempre ela, como antes
  const corridorBase = useMemo(
    () =>
      nearestBase(
        bases,
        corridorPlanFlat && !corridorPlanFlat.error
          ? corridorPlanFlat.waypoints
          : corridorConfig.centreline,
      ),
    [bases, corridorPlanFlat, corridorConfig.centreline],
  )
  const circularBase = useMemo(() => nearestBase(bases, ring), [bases, ring])
  const corridorOnTerrain = useCorridorRoute({
    corridor,
    terrainState,
    hw,
    basePoint: corridorBase?.point ?? null,
    baseRadiusM: corridorBase?.radiusM ?? null,
    base: corridorBase,
    altitude: corridorFlight.altitude,
    interval: corridorFlight.interval,
    bases,
    missionMode,
    missionName,
    safety,
    sensorType: sensor.type,
    runExport,
  })

  /* ---------- Modo área, parte 2: plano, blocos, GCPs, exportação ------ */
  const area = useAreaMission({
    geom,
    basesState,
    hw,
    areaParams,
    terrainState,
    intervalS: trigger.seconds,
    safety,
    missionName,
    runExport,
  })

  // LiDAR sobre o relevo: a cobertura, a densidade e as propostas
  const lidar = useLidarPlanning({ hw, areaParams, geom, terrainState, area, bases, guard })
  const slack = useBlockSlack({ hw, areaParams, geom, terrainState, area, basesState })
  const links = useFlightLinks({
    ...{ hw, areaParams, geom, terrainState, area, basesState, guard },
    ...{ safety, obstacleM },
  })

  /* --------------- Modo circular (circlegrammetry) -------------------- */
  // Sobre o mesmo poligono da area: herda o relevo, a cota de referencia e
  // o seguimento de terreno; a geometria e os blocos sao proprios.
  const circular = useCircularMission({
    geom,
    hw,
    terrainState,
    altitude: params.altitude,
    frontOverlap: params.frontOverlap,
    missionName,
    safety,
    basePoint: circularBase?.point ?? null,
    baseRadiusM: circularBase?.radiusM ?? null,
    bases,
    base: circularBase,
    zones: area.zones,
    reservePct: split.reservePct,
    missionMode,
    runExport,
  })

  // de que base sai cada voo do separador aberto (src/mission/takeoffBases.js): o painel
  // das bases, o mapa, as métricas e o preflight dizem a mesma
  const { planOk, blocks, baseLayout, refBase } = area
  const { corridorRoute } = corridorOnTerrain
  const { circularPlan, circularBlocks } = circular
  const { facePlan } = face
  const { orbitPlan } = orbit
  const faceBaseId = face.faceConfig.takeoffBaseId
  const orbitBaseId = orbit.orbitConfig.takeoffBaseId
  const faceBase = useMemo(() => chosenBase(bases, faceBaseId), [bases, faceBaseId])
  const orbitBase = useMemo(() => chosenBase(bases, orbitBaseId), [bases, orbitBaseId])
  const takeoffs = useMemo(
    () =>
      takeoffFlights(missionMode, {
        plan: {
          area: planOk,
          corridor: corridorRoute,
          circular: circularPlan,
          face: facePlan,
          orbit: orbitPlan,
        }[missionMode],
        blocks,
        byBlock: baseLayout?.byBlock ?? null,
        refBase,
        corridorBase,
        circularBase,
        circularBlocks,
        takeoffBase: missionMode === 'face' ? faceBase : orbitBase,
      }),
    [
      missionMode,
      planOk,
      corridorRoute,
      circularPlan,
      facePlan,
      orbitPlan,
      blocks,
      baseLayout,
      refBase,
      corridorBase,
      circularBase,
      circularBlocks,
      faceBase,
      orbitBase,
    ],
  )

  // trânsitos, alcance visual, voos contra as baterias, métricas e resumo do
  // projecto (src/hooks/useMissionOps.js)
  const ops = useMissionOps({
    hw,
    basesState,
    areaParams,
    corridor,
    orbit,
    face,
    geom,
    corridorOnTerrain,
    area,
    circular,
    corridorBase,
    circularBase,
    faceBase,
    orbitBase,
    inspectPoints: inspect?.inspectPoints ?? null,
    missionMode,
    takeoffs,
  })

  // bacias de visão dos blocos com bases (src/hooks/useBaseViewsheds.js)
  const viewshedState = useBaseViewsheds({
    hw,
    basesState,
    areaParams,
    terrainState,
    area,
    ops,
    missionMode,
    obstacleM,
  })

  return {
    takeoffs,
    corridorBase,
    circularBase,
    corridorOnTerrain,
    area,
    lidar,
    slack,
    links,
    circular,
    ops,
    viewshedState,
  }
}
