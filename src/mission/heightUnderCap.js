/**
 * A altura de voo que respeita o tecto do sensor (`agl-cap`), para o botão do aviso. Baixar os
 * metros que sobram não chega sempre: com o relevo muda a rota, e com a altura mudam as linhas.
 * Por isso cada altura é planeada com o motor da aplicação e medida como o aviso a mede, e só
 * se propõe uma que o tira. Lógica pura.
 */
import { aglCapWarning } from '../data/drones.js'
import { checkStepM, routeClearance } from './clearance.js'
import { PARAM_LIMITS } from './limits/params.js'
import { CHECK_MAX_SAMPLES } from './limits/terrain.js'
import { planMissionFromProject } from './planFromProject.js'

/** Quantas alturas se experimentam: passa-se muito antes, salvo sem solução. */
const TRIES = 8

/** A maior altura acima do solo dos voos, com o relevo que seguem; null sem ele. */
function highestM(mission, terrain) {
  const tr = mission.terrainResult
  if (!tr || tr.error) return null
  const flights = tr.blocks3 ?? [tr]
  const tops = flights.map(
    (f) =>
      routeClearance(f.waypoints, {
        elevationAt: terrain.elevationAt,
        refElev: f.refElev ?? tr.refElev,
        stepM: checkStepM(terrain.resolutionM),
        maxSamples: CHECK_MAX_SAMPLES,
      })?.maxM ?? -Infinity,
  )
  const top = Math.max(...tops)
  return Number.isFinite(top) ? top : null
}

/**
 * @param {any} project projecto normalizado (o de planMissionFromProject)
 * @param {any} ctx o de planMissionFromProject; com `terrain`, a rota segue o relevo
 * @param {{warning: {cap: number, worstAgl: number}, payload: any, gainM?: number}} o
 *   `warning`: o de aglCapWarning; `gainM`: o ganho da zona de descolagem
 * @returns {number|null} a altura (m), ou null se nenhuma das que se experimentam o tira
 */
export function heightUnderCap(project, ctx, { warning, payload, gainM = 0 }) {
  const asked = project.params.altitude
  const toleranceM = Number(project.terrainFollow?.tolerance) || 0
  let height = asked
  let over = warning.worstAgl - warning.cap
  for (let i = 0; i < TRIES; i++) {
    height = Math.floor(height - Math.max(over, i ? 1 : 0) + 1e-6)
    if (!(height >= PARAM_LIMITS.altitude[0])) return null
    if (height >= asked) height = asked - 1
    // sem seguir o terreno, a rota desce por igual
    if (!ctx.terrain) return height
    const mission = planMissionFromProject(
      { ...project, params: { ...project.params, altitude: height } },
      ctx,
    )
    const top = mission.planOk ? highestM(mission, ctx.terrain) : null
    if (top == null) return null
    const left = aglCapWarning(payload, height, {
      terrainFollowActive: true,
      toleranceM,
      routeMaxAglM: top,
      gainM,
    })
    if (!left) return height
    over = left.worstAgl - left.cap
  }
  return null
}
