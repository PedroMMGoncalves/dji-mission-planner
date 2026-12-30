/**
 * O voo só com a figura de calibração do magnetómetro (#229): quando a figura
 * passa para um voo seu, e de onde esse voo descola e se vê. Com bases marcadas é
 * sempre um voo seu, e descola da base que melhor a vê (#268); sem bases, ou se o
 * operador o escolheu, descola do ponto de calibração, onde o piloto fica. Lógica pura.
 */
import { OUT_OF_SIGHT_TOL_M } from './limits/sight.js'
import { shiftLines } from './magnetometer.js'
import {
  assignBlocksToBases,
  blockWorstVlosM,
  enclosingCenter,
  enclosingRadius,
} from './takeoffZones.js'

/** Quantas das primeiras linhas do plano são da figura (as outras de `calLines` são as de sentido contrário). */
export const figureLines = (plan) => plan?.calFigure ?? plan?.calLines ?? 0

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

/**
 * Onde vai a figura pedida: num voo só seu ('apart'), com as linhas ('lines'), ou em
 * nenhum: 'out', numa missão em células sem bases marcadas, ou 'kept', nas de uma versão
 * anterior, que não o voava (split.keptCells).
 * @param {any} plan
 * @param {any} calibration calibrationFor
 * @returns {'apart'|'lines'|'out'|'kept'|null} null sem figura ou sem plano
 */
export function calibrationPlace(plan, calibration) {
  if (!calibration || !plan || plan.error) return null
  if (!(figureLines(plan) > 0)) return plan.asFlown ? 'kept' : 'out'
  return plan.calApart ? 'apart' : 'lines'
}

/** A figura sozinha, para o seu voo; `fromBase`: descola de uma base (#268). */
export function figurePlan(plan) {
  const lines = plan.lines.slice(0, figureLines(plan))
  return { lines, calLines: lines.length, fromBase: Boolean(plan.calApart && !plan.calFromPoint) }
}

/** O plano como seria sem a figura: as mesmas linhas, com os índices a contar do zero. */
export function withoutFigure(plan) {
  const n = figureLines(plan)
  const { calApart: _, calFromPoint: _from, ...rest } = shiftLines(plan, -n)
  return {
    ...rest,
    lines: plan.lines.slice(n),
    waypoints: plan.waypoints.slice(2 * n),
    calLines: plan.calLines - n,
    calFigure: 0,
  }
}

/**
 * O número do voo da figura numa divisão em células. O de cada célula é o do seu sítio
 * no mosaico, a contar de 1: é por ele que se escolhem as bases à mão e se desligam
 * blocos, e a figura não o pode mudar.
 */
export const CELLS_FIGURE_ID = 0

/**
 * Os voos com o da figura à cabeça: os números sobem um, salvo os das células, e as
 * linhas de controlo voltam aos índices do plano inteiro.
 * @param {any} plan
 * @param {any[]} figure o voo da figura (figurePlan)
 * @param {any[]} survey os voos do plano sem ela (withoutFigure)
 */
export function figureFirst(plan, figure, survey) {
  const n = figureLines(plan)
  const cells = Boolean(plan.cellPlans)
  // só o da figura é o de calibração, também com as linhas de sentido contrário
  const rest = survey.map(({ calibration: _, ...b }) => ({
    ...b,
    id: cells ? b.id : b.id + figure.length,
    ...(Array.isArray(b.controlPlanLines)
      ? { controlPlanLines: b.controlPlanLines.map((i) => i + n) }
      : {}),
  }))
  return [...figure.map((b) => (cells ? { ...b, id: CELLS_FIGURE_ID } : b)), ...rest]
}

/**
 * A base de onde o voo de calibração descola (#268): a mais próxima da figura, com
 * a medida dos outros voos (assignBlocksToBases: a distância ao ponto mais afastado,
 * do pior ponto da zona). Se alguma base vê a figura inteira, esta vê.
 * @param {number[][]} waypoints os da figura
 * @param {Array<{id: string, point: number[], radiusM: number}>} bases pela ordem dos
 *   rótulos, com o raio efectivo da zona
 * @param {number} vlosM
 * @returns {{baseId: string, worstVlosM: number, withinVlos: boolean}|null} null sem bases
 */
export function calibrationBase(waypoints, bases, vlosM) {
  const near = assignBlocksToBases([{ id: 'cal', ring: waypoints }], bases, { vlosM }).cal
  return near ?? null
}

/**
 * O rótulo do sítio de onde o voo de calibração descola quando é do ponto de
 * calibração, numa missão com bases: o dos voos dele («CAL-1») e o da sua ficha. Não
 * é o de nenhuma base. O que descola de uma base tem o rótulo dela, como os outros.
 */
export const CALIBRATION_LABEL = 'CAL'
/** A cor da figura nos mapas, e a desse voo nas listas: não é de nenhuma base nem de nenhum voo. */
export const CALIBRATION_COLOR = '#ff00c8'

/**
 * O ponto de calibração de um voo só com a figura: o centro dela, por simetria. É
 * de onde o voo descola, e o chão dali é o zero das alturas do seu ficheiro.
 * @param {{waypoints?: number[][]}} flight um voo só com a figura (`calibrationOnly`)
 * @returns {number[]|null}
 */
export const calibrationPoint = ({ waypoints }) =>
  waypoints?.length ? enclosingCenter(waypoints) : null

/**
 * A cota do chão no ponto de calibração: o zero das alturas de um voo só com a
 * figura que descola dali, seja o do plano (layoutBlocks) ou o do ficheiro avulso
 * (buildCalibrationExport).
 * @param {{waypoints?: number[][]}} flight um voo só com a figura
 * @param {((lon: number, lat: number) => number|null)|null|undefined} elevationAt
 * @returns {number|null} null sem relevo no ponto
 */
export function calibrationGround(flight, elevationAt) {
  const point = calibrationPoint(flight)
  const ground = point && typeof elevationAt === 'function' ? elevationAt(point[0], point[1]) : null
  return Number.isFinite(ground) ? ground : null
}

/**
 * A que distância (m) fica o ponto mais afastado do voo de calibração, visto do
 * centro da figura, que é o ponto de calibração. Não leva o raio da zona: o piloto
 * está ali, e não num ponto qualquer dela.
 * @param {{waypoints?: number[][]}} flight um voo só com a figura (`calibrationOnly`)
 */
export function calibrationReachM(flight) {
  const point = calibrationPoint(flight)
  return point ? blockWorstVlosM({ point, radiusM: 0 }, flight.waypoints) : 0
}
