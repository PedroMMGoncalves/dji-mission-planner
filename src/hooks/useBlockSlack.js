/**
 * A folga por voo que faz os blocos da «Bateria» caber no tempo útil
 * (blockSlack, src/mission/batteryPlan.js), para o botão do preflight. São
 * vários planos, mais do que a divisão experimenta sozinha (withAutoSlack), e com
 * as bases à mão: só se calcula quando a lista mostra o aviso, e uma só vez por
 * missão.
 */
import { useMemo } from 'react'
import { blockSlack } from '../mission/batteryPlan.js'

/** @returns {() => ReturnType<typeof blockSlack>} */
export function useBlockSlack({ hw, areaParams, geom, terrainState, area, basesState }) {
  const { bases, blockBaseState } = basesState
  const { drone, payloadTuning, custom, batteryMin, vlosM, zoneConfig } = hw
  const { rawParams } = areaParams
  const { ring, holes, batteryRects, tileSel, autoSlack } = geom
  // a partir da folga que a divisão já leva, a pedida ou a automática (#228)
  const autoPct = autoSlack?.pct ?? null
  const split = useMemo(
    () => (autoPct == null ? geom.split : { ...geom.split, slackPct: autoPct }),
    [geom.split, autoPct],
  )
  const { terrainFollow, terrainCovers } = terrainState
  const { zones } = area
  const terrain =
    batteryRects && terrainFollow.enabled && terrainCovers ? terrainState.terrain.data : null
  return useMemo(() => {
    let found = null
    return () => {
      if (!batteryRects) return null
      found ??= {
        value: blockSlack(
          {
            drone,
            payloadTuning,
            custom,
            params: rawParams,
            battery: { usefulMin: batteryMin },
            ring,
            holes,
            bases,
            blockBase: blockBaseState.map,
            blockBaseLayout: blockBaseState,
            split,
            terrainFollow,
          },
          {
            zoneRadiusM: zoneConfig.radiusM,
            vlosM,
            zones,
            terrain,
            tileSel: tileSel.disabled.size > 0 ? tileSel : null,
          },
        ),
      }
      return found.value
    }
  }, [
    drone,
    payloadTuning,
    custom,
    rawParams,
    batteryMin,
    ring,
    holes,
    bases,
    blockBaseState,
    split,
    terrainFollow,
    zoneConfig.radiusM,
    vlosM,
    zones,
    terrain,
    batteryRects,
    tileSel,
  ])
}
