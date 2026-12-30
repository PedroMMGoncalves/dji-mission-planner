/**
 * A altura que respeita o tecto do sensor (heightUnderCap, src/mission/heightUnderCap.js), para
 * o botão do aviso. São vários planos: só se calcula quando a lista o mostra, e uma só vez por
 * missão.
 */
import { useMemo } from 'react'
import { heightUnderCap } from '../mission/heightUnderCap.js'

/** @returns {() => number|null} */
export function useHeightUnderCap({
  hw,
  areaParams,
  geom,
  terrainState,
  area,
  basesState,
  missionMode,
  aglWarn,
  gainM,
}) {
  const { bases, blockBaseState } = basesState
  const { drone, payloadTuning, custom, batteryMin, vlosM, zoneConfig, payload } = hw
  const { rawParams } = areaParams
  const { ring, holes, split, gridCells } = geom
  const { terrainFollow, terrainCovers } = terrainState
  const { zones } = area
  const terrain = terrainFollow.enabled && terrainCovers ? terrainState.terrain.data : null
  return useMemo(() => {
    /** @type {{value: number|null}|null} */
    let found = null
    return () => {
      if (missionMode !== 'area' || !aglWarn || !ring) return null
      found ??= {
        value: heightUnderCap(
          {
            ...{ drone, payloadTuning, custom, ring, holes, bases, split, terrainFollow },
            ...(gridCells ? { cells: gridCells } : {}),
            params: rawParams,
            battery: { usefulMin: batteryMin },
            blockBase: blockBaseState.map,
            blockBaseLayout: blockBaseState,
          },
          { zoneRadiusM: zoneConfig.radiusM, vlosM, zones, terrain },
          { warning: aglWarn, payload, gainM },
        ),
      }
      return found.value
    }
  }, [
    missionMode,
    aglWarn,
    gainM,
    drone,
    payloadTuning,
    custom,
    payload,
    rawParams,
    batteryMin,
    ring,
    holes,
    gridCells,
    bases,
    blockBaseState,
    split,
    terrainFollow,
    zoneConfig.radiusM,
    vlosM,
    zones,
    terrain,
  ])
}
