/**
 * O que liga os voos do magnetómetro (linkFlights, src/mission/linkFlights.js), para o botão do
 * preflight. São vários planos: só se calcula quando a lista mostra o aviso, e uma só vez por
 * missão. Aplicá-la é um passo do Ctrl+Z.
 */
import { useCallback, useMemo } from 'react'
import { isMagnetometer } from '../mission/magnetometer.js'
import { linkFlights } from '../mission/linkFlights.js'
import { NO_GUARD } from './useFlownGuard.js'

/**
 * @returns {{find: () => ReturnType<typeof linkFlights>,
 *   apply: (patch: Record<string, any>) => void}}
 */
export function useFlightLinks({
  hw,
  areaParams,
  geom,
  terrainState,
  area,
  basesState,
  // a pergunta antes de pôr voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
}) {
  const { bases, blockBaseState } = basesState
  const { drone, payloadTuning, custom, batteryMin, vlosM, zoneConfig, sensor } = hw
  const { rawParams, setParams } = areaParams
  const { ring, holes, split, gridCells, applySettings } = geom
  const { terrainFollow, terrainCovers } = terrainState
  const { zones } = area
  const isMag = isMagnetometer(sensor.type) && !gridCells
  const terrain = isMag && terrainFollow.enabled && terrainCovers ? terrainState.terrain.data : null
  const find = useMemo(() => {
    let found = null
    return () => {
      if (!isMag || !ring) return null
      found ??= {
        value: linkFlights(
          {
            ...{ drone, payloadTuning, custom, ring, holes, bases, split, terrainFollow },
            params: rawParams,
            battery: { usefulMin: batteryMin },
            blockBase: blockBaseState.map,
            blockBaseLayout: blockBaseState,
          },
          { zoneRadiusM: zoneConfig.radiusM, vlosM, zones, terrain },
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
    isMag,
  ])

  const apply = useCallback(
    (/** @type {Record<string, any>} */ patch) => {
      const before = Object.fromEntries(Object.keys(patch).map((k) => [k, rawParams[k]]))
      const change = () => setParams((p) => ({ ...p, ...patch }))
      const go = () => {
        const undo = () => {
          setParams((p) => ({ ...p, ...before }))
          return change // Ctrl+Y
        }
        applySettings(null, undo, { code: 'link' })
        change()
      }
      guard.ask({ params: patch }, go, { what: 'link' })
    },
    [guard, applySettings, rawParams, setParams],
  )
  return { find, apply }
}
