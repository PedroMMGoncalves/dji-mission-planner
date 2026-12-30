/**
 * O que liga os voos do magnetómetro (linkFlights, src/mission/linkFlights.js), para o botão do
 * preflight. São vários planos, cada um visto pelo preflight: só se procura com o aviso à
 * vista, uma só vez por missão e por etapas, com a vez devolvida à interface entre elas. A
 * lista abre logo, e o botão diz que se está a procurar. Aplicar é um passo do Ctrl+Z.
 */
import { useCallback, useMemo, useState } from 'react'
import { DEBOUNCE_MS, SLICE_MS } from '../mission/limits/interface.js'
import { isMagnetometer } from '../mission/magnetometer.js'
import { linkFlightsSteps } from '../mission/linkFlights.js'
import { NO_GUARD } from './useFlownGuard.js'

/**
 * @typedef {import('../mission/linkFlights.js').LinkProposal} LinkProposal
 */

/**
 * @returns {{found: LinkProposal|null|undefined, search: () => (() => void)|undefined,
 *   apply: (patch: Record<string, any>) => void}} `found`: a proposta desta missão, null se não
 *   há nenhuma, undefined enquanto não se procurou; `search`: começa a procurar, e devolve o
 *   que a pára
 */
export function useFlightLinks({
  hw,
  areaParams,
  geom,
  terrainState,
  area,
  basesState,
  // as acções de segurança e a vegetação somada ao relevo, que o preflight da proposta lê
  safety = null,
  obstacleM = 0,
  // a pergunta antes de pôr voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
}) {
  const { bases, blockBaseState } = basesState
  const { drone, payloadTuning, custom, batteryMin, vlosM, zoneConfig, sensor, equipment } = hw
  const { eyeHeightM, antennaHeightM } = equipment
  const { rawParams, setParams } = areaParams
  const { ring, holes, split, gridCells, applySettings } = geom
  const { terrainFollow, terrainCovers, demSurface } = terrainState
  const { zones } = area
  const isMag = isMagnetometer(sensor.type) && !gridCells
  const { status, data } = terrainState.terrain
  const terrain = isMag && terrainFollow.enabled && terrainCovers ? data : null
  // com o seguimento desligado o relevo não entra no plano, mas entra nas verificações
  const check = isMag && status === 'ready' && terrainCovers ? data : null
  const job = useMemo(
    () =>
      isMag && ring
        ? {
            project: {
              ...{ drone, payloadTuning, custom, ring, holes, bases, split, terrainFollow },
              params: rawParams,
              battery: { usefulMin: batteryMin },
              blockBase: blockBaseState.map,
              blockBaseLayout: blockBaseState,
              safety,
            },
            context: {
              ...{ zoneRadiusM: zoneConfig.radiusM, vlosM, zones, terrain, check },
              sight: { eyeHeightM, antennaHeightM, obstacleM, surface: demSurface },
            },
          }
        : null,
    [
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
      safety,
      zoneConfig.radiusM,
      vlosM,
      zones,
      terrain,
      check,
      eyeHeightM,
      antennaHeightM,
      obstacleM,
      demSurface,
      isMag,
    ],
  )
  const [result, setResult] = useState(
    /** @type {{job: any, value: LinkProposal|null}|null} */ (null),
  )
  const search = useCallback(() => {
    if (!job) return undefined
    let until = 0
    const steps = linkFlightsSteps(job.project, job.context, () => performance.now() >= until)
    const slice = () => {
      until = performance.now() + SLICE_MS
      const { done, value } = steps.next()
      if (done) setResult({ job, value: value ?? null })
      else timer = setTimeout(slice, 0)
    }
    // (a mexer num parâmetro com a lista aberta, só se procura quando se pára)
    let timer = setTimeout(slice, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [job])
  const found = !job ? null : result?.job === job ? result.value : undefined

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
  return { found, search, apply }
}
