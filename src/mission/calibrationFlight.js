/**
 * O voo só com a figura de calibração do magnetómetro (#229): quando a figura
 * passa para um voo seu na divisão por «Linhas», e o alcance visual desse voo,
 * que se mede do ponto de calibração, onde o piloto fica. Lógica pura.
 */
import { OUT_OF_SIGHT_TOL_M } from './limits/sight.js'
import { blockWorstVlosM, enclosingCenter, enclosingRadius } from './takeoffZones.js'

/** Quantas das primeiras linhas do plano são da figura (as outras de `calLines` são as de sentido contrário). */
const figureLines = (plan) => plan?.calFigure ?? plan?.calLines ?? 0

/**
 * O primeiro voo passa do alcance visual por causa da figura? Tem de passar, e de
 * ser menor sem ela: com o ponto entre as linhas, tirá-la não o encurtava.
 * @param {any} plan
 * @param {any[]|null} blocks o corte com a figura no primeiro voo
 * @param {number|null} flightRadiusM flightRadiusFor
 */
export function figureTooFar(plan, blocks, flightRadiusM) {
  const n = figureLines(plan)
  const first = blocks?.[0]
  if (!(n > 0) || !(flightRadiusM > 0) || !first?.calibration || first.calibrationOnly) return false
  const radiusM = enclosingRadius(first.lines.flat())
  if (radiusM <= flightRadiusM + OUT_OF_SIGHT_TOL_M) return false
  return enclosingRadius(first.lines.slice(n).flat()) < radiusM - OUT_OF_SIGHT_TOL_M
}

/** A figura sozinha, para o seu voo. */
export function figurePlan(plan) {
  const lines = plan.lines.slice(0, figureLines(plan))
  return { lines, calLines: lines.length }
}

/** O plano como seria sem a figura: as mesmas linhas, com os índices a contar do zero. */
export function withoutFigure(plan) {
  const n = figureLines(plan)
  return {
    ...plan,
    lines: plan.lines.slice(n),
    waypoints: plan.waypoints.slice(2 * n),
    calLines: plan.calLines - n,
    calFigure: 0,
    ...(Number.isInteger(plan.tieStartLine) ? { tieStartLine: plan.tieStartLine - n } : {}),
  }
}

/**
 * Os voos com o da figura à cabeça: os números sobem um, e as linhas de controlo
 * voltam aos índices do plano inteiro.
 * @param {any} plan
 * @param {any[]} figure o voo da figura (figurePlan)
 * @param {any[]} survey os voos do plano sem ela (withoutFigure)
 */
export function figureFirst(plan, figure, survey) {
  const n = figureLines(plan)
  // só o da figura é o de calibração, também com as linhas de sentido contrário
  const rest = survey.map(({ calibration: _, ...b }) => ({
    ...b,
    id: b.id + figure.length,
    ...(Array.isArray(b.controlPlanLines)
      ? { controlPlanLines: b.controlPlanLines.map((i) => i + n) }
      : {}),
  }))
  return [...figure, ...rest]
}

/**
 * A que distância (m) fica o ponto mais afastado do voo de calibração, visto do
 * centro da figura, que é o ponto de calibração. Não leva o raio da zona: o piloto
 * está ali, e não num ponto qualquer dela.
 * @param {{waypoints?: number[][]}} flight um voo só com a figura (`calibrationOnly`)
 */
export function calibrationReachM({ waypoints }) {
  if (!waypoints?.length) return 0
  return blockWorstVlosM({ point: enclosingCenter(waypoints), radiusM: 0 }, waypoints)
}
