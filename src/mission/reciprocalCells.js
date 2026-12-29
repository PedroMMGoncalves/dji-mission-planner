/**
 * As linhas nos dois sentidos (#147) numa missão em células: «Bateria», «Quadrícula» ou uma
 * grelha importada. Vão à cabeça de um voo do levantamento, com as linhas que repetem, e os
 * outros voos não mudam. Lógica pura.
 */
import { MIN_INSIDE_GAIN_M, selfTransitM, shortDistM, stripRouteStats } from '../utils/geo.js'
import { linksOutsideM, nearArea } from '../utils/geo/insideLinks.js'
import { shortBearingDeg } from '../utils/geo/distance.js'

/** Quantas linhas se repetem ao contrário. */
const PAIR = 2

/** Duas linhas seguidas em sentidos opostos (90° ou mais). */
const opposed = (a, b) =>
  Math.abs(((shortBearingDeg(...a) - shortBearingDeg(...b) + 540) % 360) - 180) >= 90

/**
 * As duas linhas ao contrário para a cabeça de uma lista de linhas: a segunda e a terceira.
 * null sem três seguidas em serpentina.
 * @param {number[][][]} lines só as do levantamento
 * @returns {number[][][]|null}
 */
export function reversedPair([first, second, third]) {
  if (!third || !opposed(first, second) || !opposed(second, third)) return null
  return [second, third].map(([a, b]) => [b, a])
}

/**
 * A célula com as duas linhas ao contrário à cabeça; null se não tem três linhas em
 * serpentina, ou se para as voar tinha de sair do seu chão.
 */
function withPair(p, time) {
  const survey = p.lines.slice(0, p.tieStartLine ?? p.lines.length)
  const added = reversedPair(survey)
  if (!added) return null
  // as ligações novas: entre as duas, e da segunda ao princípio da primeira linha
  if (linksOutsideM([...added, survey[0]], nearArea(p.area)) >= MIN_INSIDE_GAIN_M) return null
  const lines = [...added, ...p.lines]
  const waypoints = [...added.flat(), ...p.waypoints]
  const { pathLengthM, flightTimeS } = stripRouteStats(waypoints, {
    ...time,
    lineCount: lines.length,
    lines,
  })
  return {
    ...p,
    lines,
    waypoints,
    reciprocalLines: PAIR,
    ...(Number.isInteger(p.tieStartLine) ? { tieStartLine: p.tieStartLine + PAIR } : {}),
    stats: {
      ...p.stats,
      lineCount: lines.length,
      waypointCount: waypoints.length,
      totalLineLengthM:
        p.stats.totalLineLengthM + added.reduce((s, l) => s + shortDistM(l[0], l[1]), 0),
      pathLengthM,
      flightTimeS,
    },
  }
}

/**
 * O plano em células com as linhas nos dois sentidos no primeiro voo do levantamento que as
 * possa levar, pela ordem de voo. Com `fit` («Bateria», em que nenhum voo passa do tempo
 * útil) é o primeiro em que ainda cabem; se não couberem em nenhum, e nas células que não se
 * mudam, o primeiro, e o preflight diz que passa da bateria. Sem nenhum, o plano como veio.
 *
 * `reciprocalFrom` é o índice da primeira no plano composto, onde não estão à cabeça.
 * @param {any} plan com `cellPlans` (composeCellPlans)
 * @param {{speed: number, lineChangeS: number|null}} time
 * @param {{transits?: Array<import('./baseLayout.js').CellTransit|null>|null, usefulS?: number,
 *   fit?: boolean}} [o] `transits`: a deslocação e o número do voo de cada célula, com bases
 */
export function reciprocalInCells(plan, time, { transits = null, usefulS = 0, fit = false } = {}) {
  const cells = plan.cellPlans
  const flightNo = (i) => transits?.[i]?.flight ?? i
  const order = cells.map((_, i) => i).sort((a, b) => flightNo(a) - flightNo(b))
  const totalS = (p, i) =>
    p.stats.flightTimeS +
    (transits?.[i]?.seconds([p.waypoints[0], p.waypoints[p.waypoints.length - 1]]) ??
      selfTransitM(p.lines) / time.speed)
  let at = -1
  let chosen = null
  for (const i of order) {
    const p = withPair(cells[i], time)
    if (!p) continue
    const fits = !fit || totalS(p, i) <= usefulS
    if (chosen && !fits) continue
    ;[at, chosen] = [i, p]
    if (fits) break
  }
  if (!chosen) return plan
  const cellPlans = cells.map((p, i) => (i === at ? chosen : p))
  const from = cells.slice(0, at).reduce((s, p) => s + p.lines.length, 0)
  const more = (key) => plan.stats[key] + chosen.stats[key] - cells[at].stats[key]
  return {
    ...plan,
    cellPlans,
    lines: cellPlans.flatMap((p) => p.lines),
    waypoints: cellPlans.flatMap((p) => p.waypoints),
    reciprocalFrom: from,
    // (a segunda e a terceira linhas da célula, depois das duas que entraram)
    reciprocalOf: [from + PAIR + 1, from + PAIR + 2],
    stats: {
      ...plan.stats,
      lineCount: more('lineCount'),
      waypointCount: more('waypointCount'),
      totalLineLengthM: more('totalLineLengthM'),
      pathLengthM: more('pathLengthM'),
      flightTimeS: more('flightTimeS'),
    },
  }
}
