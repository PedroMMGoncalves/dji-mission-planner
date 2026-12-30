/**
 * O que liga os voos do magnetómetro quando a sobreposição entre voos e as linhas de controlo
 * já estão ligadas e o preflight ainda os dá por separados (#155), para o botão do aviso.
 *
 * Numa área estreita com as linhas em diagonal, ou nas pontas de uma côncava, o controlo de
 * um voo pode não cruzar nenhuma linha do vizinho. Mais linhas repetidas não resolvem: não há
 * linha comum aos dois lados do limite. Resolvem mais linhas de controlo ou, onde nenhuma
 * chega, outra direcção das linhas. Cada proposta é planeada com o motor da aplicação, e só
 * se propõe a que liga todos os voos. Lógica pura.
 */
import { findOptimalDirection } from '../utils/geo.js'
import { LINK_CONTROL_STEPS, LINK_MAX_LINES, MIN_STRIKE_ANGLE_DEG } from './limits/controlLines.js'
import { angleToStrike, flightGroups, lineTable } from './magnetometer.js'
import { planMissionFromProject } from './planFromProject.js'

/**
 * @typedef {{patch: Record<string, any>, every: number, corners: boolean, angle: number|null,
 *   flights: number, timePct: number}} LinkProposal
 *   `patch`: os parâmetros a mudar; `every`: o intervalo do controlo; `corners`: com os troços
 *   dos cantos, que não estavam; `angle`: a direcção nova, ou null se é o controlo que
 *   muda; `timePct`: o tempo de voo a mais, em %
 */

/** O controlo mais apertado, do que menos tempo acrescenta para o que mais acrescenta. */
function controlTries(every, corners) {
  const steps = [...new Set(LINK_CONTROL_STEPS.map((k) => Math.max(2, Math.floor(every * k))))]
  const tighter = steps.filter((n) => n < every).map((n) => ({ magControlEvery: n }))
  if (corners) return tighter
  const also = [{}, ...tighter].map((p) => ({ ...p, magCornerControl: true }))
  // com os cantos, cada intervalo custa mais do que o seguinte sem eles
  return [...tighter.slice(0, 2), ...also.slice(0, 2), ...tighter.slice(2), ...also.slice(2)]
}

/** As direcções a experimentar: a óptima e a perpendicular, sem deixar as estruturas de través. */
function angleTries(project, params, spacingM) {
  const best = findOptimalDirection(project.ring, spacingM)
  if (best == null) return []
  return [best, best + 90]
    .map((a) => Math.round(a) % 180)
    .filter((a) => a !== params.angle % 180)
    .filter(
      (a) =>
        !params.magStrikeOn || angleToStrike(a, params.magStrikeDeg || 0) >= MIN_STRIKE_ANGLE_DEG,
    )
    .map((angle) => ({ angle }))
}

/**
 * A primeira mudança que liga todos os voos, ou null: não falta nada, uma das duas ligações
 * está desligada (o texto do aviso di-lo), ou nada do que se experimenta resolve.
 * @param {any} project projecto normalizado (o de planMissionFromProject)
 * @param {Parameters<typeof planMissionFromProject>[1]} [ctx]
 * @returns {LinkProposal|null}
 */
export function linkFlights(project, ctx) {
  const at = (patch) => {
    const m = planMissionFromProject({ ...project, params: { ...project.params, ...patch } }, ctx)
    const plan = m.planOk
    if (!plan || plan.lines.length > LINK_MAX_LINES) return null
    const { blocks } = m
    const groups =
      blocks?.length > 1
        ? flightGroups(lineTable(plan, { blocks, overshootM: m.params.overshoot })).length
        : 1
    const timeS = blocks?.length ? blocks.reduce((s, b) => s + b.timeS, 0) : plan.stats.flightTimeS
    return { m, groups, timeS, flights: blocks?.length || 1 }
  }
  const now = at({})
  if (!now || now.groups < 2) return null
  const { params, spacingM } = now.m
  const every = params.magControlEvery
  if (!(every > 0) || !(params.magOverlapLines > 0)) return null
  /** @type {Array<{magControlEvery?: number, magCornerControl?: boolean, angle?: number}>} */
  const tries = [
    ...controlTries(every, Boolean(params.magCornerControl)),
    ...angleTries(project, params, spacingM),
  ]
  for (const patch of tries) {
    const next = at(patch)
    if (next?.groups !== 1) continue
    return {
      patch,
      every: patch.magControlEvery ?? every,
      corners: Boolean(patch.magCornerControl),
      angle: patch.angle ?? null,
      flights: next.flights,
      timePct: Math.round((next.timeS / now.timeS - 1) * 100),
    }
  }
  return null
}
