/**
 * O LiDAR da área sobre o relevo: a cobertura do plano (#175), a densidade
 * com o seu intervalo e as propostas — apertar as linhas, ou a velocidade e o
 * espaçamento de uma densidade pretendida (#176). As contas estão em
 * src/mission/lidarCoverage.js e lidarProposal.js; aqui liga-se o estado.
 * Com outro sensor não há nada disto, e nada muda sem o clique.
 */
import { useCallback, useMemo } from 'react'
import { positioningError } from '../data/drones.js'
import {
  areaLidarCoverage,
  groundGrid,
  plannedAreas,
  recordedTrimM,
} from '../mission/lidarCoverage.js'
import { areaDensity } from '../mission/lidarDensity.js'
import { coverageAdvice, densityProposalAsync } from '../mission/lidarProposal.js'
import { NO_GUARD } from './useFlownGuard.js'

export function useLidarPlanning({
  hw,
  areaParams,
  geom,
  terrainState,
  area,
  bases,
  // a pergunta antes de pôr voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
}) {
  const { sensor, drone, aircraft, activePayload, custom, payloadTuning, batteryMin, vlosM } = hw
  const { params, rawParams, setParams, spacing, speed, footprint } = areaParams
  const {
    ring,
    holes,
    planRing,
    planHoles,
    activeCells,
    gridCells,
    disabledTiles,
    tiles,
    split,
    applySettings,
  } = geom
  const { terrain, terrainCovers, terrainFollow } = terrainState
  const { planOk, blocks, blockRefs, reference, terrainResult, zones } = area
  const isLidar = sensor.type === 'lidar'
  const loaded = isLidar && terrain.status === 'ready' && terrainCovers ? terrain.data : null
  // em malha: a cobertura refaz-se a cada parâmetro, e as cotas são as mesmas
  const ground = useMemo(() => (loaded && ring ? groundGrid(loaded, ring) : null), [loaded, ring])
  const posError = useMemo(
    () => positioningError(aircraft, drone.rtk === true),
    [aircraft, drone.rtk],
  )
  const refElev = reference?.elev ?? null

  const coverage = useMemo(() => {
    // com o seguimento de terreno por resolver, o preflight já bloqueia
    if (!ground || !planOk || terrainResult?.error) return null
    return areaLidarCoverage({
      plan: planOk,
      blocks,
      blockRefs: blockRefs?.refs ?? null,
      refElev,
      terrain: ground,
      terrainResult,
      sensor,
      params,
      spacingM: spacing,
      posError,
      ring: planRing,
      holes: planHoles,
      cells: activeCells,
    })
  }, [
    ground,
    planOk,
    blocks,
    blockRefs,
    refElev,
    terrainResult,
    sensor,
    params,
    spacing,
    posError,
    planRing,
    planHoles,
    activeCells,
  ])

  // a missão como o motor a lê, para planear as propostas
  const zoneRadiusM = hw.equipment.zoneRadiusM
  const refFixed = reference?.source === 'area-min' ? null : refElev
  const context = useMemo(
    () =>
      isLidar && planOk
        ? {
            project: {
              drone,
              custom,
              payloadTuning,
              battery: { usefulMin: batteryMin },
              params: rawParams,
              split,
              ring,
              holes,
              cells: gridCells,
              bases,
              disabledTiles,
            },
            equipment: { zoneRadiusM, vlosM, zones },
            terrain: ground && loaded,
            ground,
            terrainFollow,
            refElev: refFixed,
            posError,
            tiles: split.mode === 'battery' ? tiles : null,
          }
        : null,
    [
      isLidar,
      planOk,
      drone,
      custom,
      payloadTuning,
      batteryMin,
      rawParams,
      split,
      ring,
      holes,
      gridCells,
      bases,
      disabledTiles,
      zoneRadiusM,
      vlosM,
      zones,
      loaded,
      ground,
      terrainFollow,
      refFixed,
      posError,
      tiles,
    ],
  )
  // o que resolve um item da cobertura; só se calcula quando a lista o mostra
  const advice = useMemo(
    () => (context && coverage ? coverageAdvice(context, coverage) : null),
    [context, coverage],
  )
  const propose = useCallback(
    (wanted, stopped) => densityProposalAsync(context, wanted, stopped),
    [context],
  )

  /** Aplica uma proposta de uma vez; um passo do Ctrl+Z, que repõe só o que ela mudou. */
  const apply = useCallback(
    (patch) => {
      const before = Object.fromEntries(Object.keys(patch).map((k) => [k, rawParams[k]]))
      const change = () => setParams((p) => ({ ...p, ...patch }))
      const go = () => {
        const undo = () => {
          setParams((p) => ({ ...p, ...before }))
          return change // Ctrl+Y
        }
        applySettings(null, undo, { code: 'lidar' })
        change()
      }
      guard.ask({ params: patch }, go, { what: 'lidar' })
    },
    [guard, applySettings, rawParams, setParams],
  )

  // com as linhas do plano e, com relevo, o intervalo do mínimo sobre ele
  const pointDensity = useMemo(
    () =>
      isLidar && activePayload.maxPrr
        ? areaDensity({
            payload: activePayload,
            speed,
            acrossM: footprint.across,
            spacingM: spacing,
            params,
            plan: planOk,
            areas: plannedAreas({ ring: planRing, holes: planHoles, cells: activeCells }),
            trimM: recordedTrimM(sensor, params),
            swathM: coverage?.swathM ?? null,
          })
        : null,
    [
      isLidar,
      activePayload,
      sensor,
      speed,
      footprint,
      spacing,
      params,
      planOk,
      planRing,
      planHoles,
      activeCells,
      coverage,
    ],
  )

  return { coverage, advice, context, propose, apply, pointDensity }
}
