// Modo área, a geometria: a folga automática da «Bateria» (#228).
import { useMemo } from 'react'
import { withAutoSlack } from '../../mission/areaPipeline/batteryDivision.js'
import { computeZones } from '../../mission/baseLayout.js'
import { terrainCoversBox } from '../useTerrain.js'

/**
 * O que a folga automática lê de fora da geometria, além das opções da área.
 * @typedef {object} FlightInputs
 * @property {any} hw useHardware
 * @property {{bases?: any[]}} basesState useBasesState
 * @property {{terrain: any, terrainFollow: any}} terrainStore useTerrainStore
 * @property {any} [safety] as acções de segurança (src/mission/safety.js)
 * @property {(terrain: any, box: number[]|null) => boolean} [covers] o relevo cobre a área
 */

const NONE = []

/**
 * A divisão pedida, ou a mesma com a folga por voo que faz caber todos os voos.
 * @param {ReturnType<typeof import('../../mission/areaPipeline/division.js').areaCells>} asked
 * @param {Parameters<typeof withAutoSlack>[1]} cellsInput os argumentos com que se fez
 * @param {{on: boolean, ring: number[][]|null, ringBbox: number[]|null,
 *   options: import('../../mission/areaPipeline/options.js').AreaOptions, vlosM: number|null,
 *   flightInputs: FlightInputs|null}} o `on`: a divisão é a dos blocos por bateria
 */
export function useAutoSlack(
  asked,
  cellsInput,
  { on, ring, ringBbox, options, vlosM, flightInputs },
) {
  const { hw, basesState, terrainStore, safety = null } = flightInputs ?? {}
  const covers = flightInputs?.covers ?? terrainCoversBox
  const active = Boolean(on && flightInputs)
  const { plan, calibration, repeats, lineSurvey, reciprocal, overheadS } = options
  const altitudeM = options.export.altitude
  const sensorType = hw?.sensor.type
  const maxDescentMS = hw?.aircraft?.maxDescentMS ?? null
  const zoneConfig = hw?.zoneConfig
  const bases = basesState?.bases ?? NONE
  // o relevo e o seguimento de terreno como useAreaMission os lê
  const terrain = active ? (terrainStore.terrain.data ?? null) : null
  const following = Boolean(
    active && terrainStore.terrainFollow.enabled && covers(terrainStore.terrain, ringBbox),
  )
  const tolerance = terrainStore?.terrainFollow.tolerance
  return useMemo(() => {
    if (!active) return withAutoSlack(asked, cellsInput, null)
    const zones = computeZones(bases, {
      elevationAt: typeof terrain?.elevationAt === 'function' ? terrain.elevationAt : null,
      radiusM: zoneConfig.radiusM,
      maxReliefM: zoneConfig.maxReliefM,
    })
    return withAutoSlack(asked, cellsInput, {
      ...cellsInput,
      ring,
      options: { plan, calibration, repeats, lineSurvey, reciprocal, overheadS },
      altitudeM,
      sensorType,
      maxDescentMS,
      vlosM,
      bases,
      zones,
      // as bases à mão não contam na folga (withAutoSlack)
      blockBase: null,
      terrain,
      terrainFollow: { enabled: following, tolerance },
      safety,
    })
  }, [
    active,
    asked,
    cellsInput,
    ring,
    plan,
    calibration,
    repeats,
    lineSurvey,
    reciprocal,
    overheadS,
    altitudeM,
    sensorType,
    maxDescentMS,
    vlosM,
    zoneConfig,
    bases,
    terrain,
    following,
    tolerance,
    safety,
  ])
}
