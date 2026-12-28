// O plano de voo: a dupla grelha, a passagem nadir e a composição das células.
import * as turf from '@turf/turf'
import { shortDistM } from './distance.js'
import { generateFlightLines, routePlan } from './flightLines.js'
import { routeLengthM, turnCostS } from './flightTime.js'
import { insidePart, linksOutsideM, MIN_INSIDE_GAIN_M, nearArea } from './insideLinks.js'
import { separatePlan } from './separate.js'
import { insideTester, ringToPolygon } from './polygon.js'
import { otherRoutes, sweepArea } from './sweep.js'
import { concatPerWaypoint } from './waypoints.js'
import { SAME_POINT_M, MIN_LINK_M } from '../../mission/limits/geometry.js'

/**
 * A1: composição dos planos por célula (grelha N×M / mosaico) num plano
 * único. Fail loud: o erro de qualquer célula propaga-se tal e qual; uma
 * célula SEM plano (null) devolve { error: 'cell-uncovered', cells: [...] }
 * com os índices 1-based — nunca uma missão silenciosamente mais curta do
 * que a área desenhada (era o comportamento do filter(Boolean) antigo).
 */
export function composeCellPlans(
  ring,
  perCell,
  { photoIntervalM = 0, overshootM = 0, photoMode = 'distance', holes = null } = {},
) {
  const failed = perCell.find((p) => p?.error)
  if (failed) return failed
  const missing = perCell.map((p, i) => (p ? null : i + 1)).filter((i) => i != null)
  if (missing.length > 0) return { error: 'cell-uncovered', cells: missing }
  if (perCell.length === 0) return null
  const sum = (f) => perCell.reduce((acc, p) => acc + (f(p.stats) ?? 0), 0)
  return {
    area: ringToPolygon(ring, holes),
    lines: perCell.flatMap((p) => p.lines),
    waypoints: perCell.flatMap((p) => p.waypoints),
    ...concatPerWaypoint(perCell),
    cellPlans: perCell,
    stats: {
      lineCount: sum((s) => s.lineCount),
      waypointCount: sum((s) => s.waypointCount),
      totalLineLengthM: sum((s) => s.totalLineLengthM),
      pathLengthM: sum((s) => s.pathLengthM),
      photoCount: photoIntervalM > 0 ? sum((s) => s.photoCount) : null,
      photoCountArea:
        photoIntervalM > 0 && overshootM > 0 && photoMode !== 'waypoint'
          ? sum((s) => s.photoCountArea)
          : null,
      flightTimeS: sum((s) => s.flightTimeS),
      areaHa: sum((s) => s.areaHa),
      bufferedAreaHa: sum((s) => s.bufferedAreaHa),
    },
  }
}

/**
 * As acções por waypoint de uma rota de `n` pontos voada ao contrário (lista esparsa, que
 * acaba no último com acção: invertida tal e qual, tudo andava um ponto para o lado). O
 * início útil de uma linha passa a ser o fim da outra (a L3 gravava as viragens em vez das
 * linhas, #152).
 * @param {any[]} marks
 * @param {number} n
 * @returns {any[]}
 */
export function reverseMarks(marks, n) {
  const swap = { start: 'end', end: 'start', calibrate: 'calibrate' }
  /** @type {any[]} */
  const out = []
  marks.forEach((m, i) => {
    if (m == null) return
    out[n - 1 - i] = m.pointCloud ? { ...m, pointCloud: swap[m.pointCloud] } : m
  })
  return out
}

/** O mesmo sub-plano voado ao contrário (faixas, waypoints e, se os houver, perLine/perWaypoint). */
function reversePart(p) {
  const out = {
    ...p,
    lines: [...p.lines].reverse().map((l) => [...l].reverse()),
    waypoints: [...p.waypoints].reverse(),
  }
  if (Array.isArray(p.perLine)) out.perLine = [...p.perLine].reverse()
  if (Array.isArray(p.perWaypoint))
    out.perWaypoint = reverseMarks(p.perWaypoint, p.waypoints.length)
  return out
}

/** `part` ou a sua inversa, a que começa mais perto do fim de `prev`. */
function closerEnd(prev, part) {
  const end = prev.waypoints[prev.waypoints.length - 1]
  const first = part.waypoints[0]
  const last = part.waypoints[part.waypoints.length - 1]
  if (!end || !first || !last) return part
  const dFirst = turf.distance(end, first, { units: 'meters' })
  const dLast = turf.distance(end, last, { units: 'meters' })
  // (nunca a que começa no próprio ponto)
  const near = (d) => (d < SAME_POINT_M ? Infinity : d)
  return near(dLast) < near(dFirst) - 1e-6 ? reversePart(part) : part
}

/**
 * Dupla grelha (crosshatch) para reconstrução 3D: gera a grelha normal e uma
 * segunda perpendicular (+90°), voadas em sequência. `align2` é o alinhamento
 * global da direção perpendicular (para células). Com `includeNadir` (R2.10)
 * acrescenta uma TERCEIRA passagem na direção da primeira grelha, voada no
 * fim — a passagem nadir para o produto orto; o pitch −90 é aplicado na
 * exportação a partir de `nadirStartLine`/`nadirStartWaypoint`. As
 * estatísticas somam todas as passagens, incluindo as ligações entre elas.
 */
export function generateFlightPlan(ring, options, generate = generateFlightLines) {
  // `generate` é injectável apenas para o smoke test forçar sub-planos
  // nulos; em produção é sempre generateFlightLines
  const parts = gridParts(ring, options, generate)
  if (!Array.isArray(parts)) return parts
  return parts.length > 1 ? joinGrids(parts, options) : parts[0]
}

/** As grelhas de um plano, pela ordem de voo; ou null, ou { error }. */
function gridParts(ring, options, generate) {
  let p1 = /** @type {any} */ (generate(ring, options))
  if (!p1 || p1.error) return p1
  if (!options.crosshatch) return [p1]

  const opts2 = {
    ...options,
    angleDeg: (options.angleDeg + 90) % 360,
    align: options.align2 ?? null,
    tieLine: false, // a fiada de amarração só acompanha a primeira grelha
  }
  const p2 = /** @type {any} */ (generate(ring, opts2))
  if (p2 && !p2.error && tieRepeated(p1, p2)) p1 = generate(ring, { ...options, tieLine: false })
  // A2: sem segunda grelha não há dupla grelha — erro explícito, nunca a
  // degradação silenciosa para uma grelha única que aqui existia
  if (!p2) return { error: 'crosshatch-failed' }
  if (p2.error) return p2

  // a partir daqui todos os sub-planos sao validos (sem `error`); cada
  // grelha seguinte começa junto ao fim da anterior (M2-G9: a ligação entre
  // grelhas num bloco de 500 m passava de 685 m para 508 m)
  const grids = [{ part: p2, opts: opts2 }]
  if (options.includeNadir) {
    const opts3 = { ...options, tieLine: false }
    const p3 = /** @type {any} */ (generate(ring, opts3))
    if (!p3) return { error: 'nadir-failed' }
    if (p3.error) return p3
    grids.push({ part: p3, opts: opts3 })
  }
  const usual = grids.reduce((l, g) => [...l, closerEnd(l[l.length - 1], g.part)], [p1])
  return options.insideLinks ? insideGrids(ring, usual, grids, generate) : usual
}

/** A ligação mais curta entre linhas seguidas (m). */
const shortestLinkM = (parts) => {
  const lines = parts.flatMap((p) => p.lines)
  return Math.min(...lines.slice(1).map((l, i) => shortDistM(lines[i][lines[i].length - 1], l[0])))
}

/**
 * As grelhas de uma célula com as ligações entre elas por dentro: cada uma como
 * em `usual` (closerEnd) ou por uma rota que comece onde se chega do fim da
 * anterior. Escolhem-se em conjunto, que o fim de uma muda a ligação à outra; só
 * se deixa a rota de sempre para voar menos fora da célula.
 */
function insideGrids(ring, usual, grids, generate) {
  const inside = nearArea(usual[0].area)
  const outM = (parts) =>
    linksOutsideM(
      parts.flatMap((p) => p.lines),
      inside,
    )
  const usualM = outM(usual)
  if (usualM < MIN_INSIDE_GAIN_M) return usual
  let ways = [[usual[0]]]
  for (const { part, opts } of grids) {
    ways = ways.flatMap((parts) => {
      const prev = parts[parts.length - 1]
      const last = prev.lines[prev.lines.length - 1]
      const alt = generate(ring, { ...opts, startFrom: insidePart(last, inside)[1] })
      const near = [...parts, closerEnd(prev, part)]
      return alt.error ? [near] : [near, [...parts, alt]]
    })
  }
  const minM = Math.min(MIN_LINK_M, shortestLinkM(usual))
  const best = ways
    .filter((parts) => shortestLinkM(parts) >= minM)
    .map((parts) => ({ parts, m: outM(parts) }))
    .reduce((a, b) => (b.m < a.m ? b : a), { parts: usual, m: usualM })
  return best.m < usualM - MIN_INSIDE_GAIN_M ? best.parts : usual
}

/**
 * A segunda grelha pode já ter uma linha onde a fiada de amarração passa:
 * voava-se duas vezes, e numa área estreita com waypoints repetidos (#155).
 */
function tieRepeated(p1, p2) {
  if (!Number.isInteger(p1.tieStartLine)) return false
  const mid = (s) => [(s[0][0] + s[s.length - 1][0]) / 2, (s[0][1] + s[s.length - 1][1]) / 2]
  const ties = p1.lines.slice(p1.tieStartLine).map(mid)
  return ties.some((q) => p2.lines.some((l) => shortDistM(mid(l), q) < 1))
}

/** O primeiro e o último waypoint de um plano. */
const endsOf = (p) => [p.waypoints[0], p.waypoints[p.waypoints.length - 1]]

/** As grelhas voadas em sequência, num só plano; as estatísticas contam as ligações entre elas. */
function joinGrids(parts, options) {
  const v = options.speed > 0 ? options.speed : 10
  let linkM = 0
  for (let i = 1; i < parts.length; i++) {
    linkM += turf.distance(endsOf(parts[i - 1])[1], endsOf(parts[i])[0], { units: 'meters' })
  }
  const sum = (f) => parts.reduce((acc, p) => acc + (f(p.stats) ?? 0), 0)
  const nadir = parts.length === 3
  // uma grelha pode começar ao lado de onde a anterior acaba
  const joined = {
    lines: parts.flatMap((p) => p.lines),
    waypoints: parts.flatMap((p) => p.waypoints),
    ...concatPerWaypoint(parts),
  }
  const flown = separatePlan(joined)
  const lengthOf = (lines) => lines.reduce((m, l) => m + shortDistM(l[0], l[l.length - 1]), 0)
  const same = flown === joined
  const moreM = same ? 0 : routeLengthM(flown.waypoints) - routeLengthM(joined.waypoints)
  const moreLineM = same ? 0 : lengthOf(flown.lines) - lengthOf(joined.lines)
  return {
    area: parts[0].area,
    ...flown,
    nadirStartLine: nadir ? parts[0].stats.lineCount + parts[1].stats.lineCount : null,
    nadirStartWaypoint: nadir ? parts[0].stats.waypointCount + parts[1].stats.waypointCount : null,
    stats: {
      lineCount: sum((s) => s.lineCount),
      waypointCount: sum((s) => s.waypointCount),
      totalLineLengthM: sum((s) => s.totalLineLengthM) + moreLineM,
      pathLengthM: sum((s) => s.pathLengthM) + linkM + moreM,
      photoCount: parts.some((p) => p.stats.photoCount != null) ? sum((s) => s.photoCount) : null,
      photoCountArea: parts.some((p) => p.stats.photoCountArea != null)
        ? sum((s) => s.photoCountArea)
        : null,
      // cada grelha conta as suas n − 1 inversões; a passagem de uma grelha
      // à seguinte é mais uma, que o KMZ já contava sobre a rota inteira e a
      // lista de voos não (#120)
      flightTimeS: parts.every((p) => p.stats.flightTimeS != null)
        ? sum((s) => s.flightTimeS) + (linkM + moreM) / v + (parts.length - 1) * turnCostS(v)
        : null,
      areaHa: parts[0].stats.areaHa,
      bufferedAreaHa: parts[0].stats.bufferedAreaHa,
    },
  }
}

/**
 * As maneiras de voar as linhas de generateFlightPlan a começar e a acabar
 * noutros extremos (#200): cada grelha com as passagens num sentido ou no
 * outro e do princípio para o fim ou ao contrário. As linhas calculam-se uma
 * vez, e o tempo de cada maneira sabe-se sem montar o plano (`plan`).
 * `valid`: não voa mais fora da área do que o plano, nas ligações entre
 * grelhas (as de dentro de uma grelha já vêm escolhidas, otherRoutes).
 * @param {number[][]} ring
 * @param {any} options as de generateFlightPlan
 * Com `insideLinks`, também não voa mais fora da célula no conjunto das ligações.
 * @param {any} [area] a área toda, quando `ring` é uma célula dela
 * @param {{bothEnds?: boolean}} [more] `bothEnds`: numa grelha só, também de trás para a frente
 * @returns {Array<{flightTimeS: number, ends: number[][], valid: () => boolean, plan: () => any}>}
 */
export function flightPlanWays(ring, options, area = null, { bothEnds = false } = {}) {
  const cross = Boolean(options.crosshatch)
  const first = sweepArea(ring, options)
  if (!first || first.error) return []
  const waysOf = (sweep, opts) => {
    const routes = [sweep.route, ...otherRoutes(sweep)]
    const plans = routes.map((r) => /** @type {any} */ (routePlan(sweep, r, opts)))
    if (plans.some((p) => p.error)) return []
    // de trás para a frente, a fiada de amarração continua a ser a última
    if (Number.isInteger(plans[0].tieStartLine)) {
      const swap = (leg) => ({ ...leg, from: leg.to, to: leg.from })
      return [...plans, ...routes.map((r) => routePlan(sweep, [...r].reverse().map(swap), opts))]
    }
    // numa grelha só, a deslocação é a mesma num sentido e no outro: a rota ao contrário só
    // interessa a quem escolhe por onde se começa (`bothEnds`)
    return cross || bothEnds ? [...plans, ...plans.map(reversePart)] : plans
  }
  let grids = [waysOf(first, options)]
  if (cross) {
    const opts2 = {
      ...options,
      angleDeg: (options.angleDeg + 90) % 360,
      align: options.align2 ?? null,
      tieLine: false,
    }
    const second = sweepArea(ring, opts2)
    if (!second || second.error) return []
    const plain = () => waysOf(first, { ...options, tieLine: false })
    grids.push(waysOf(second, opts2))
    if (grids.some((g) => g.length === 0)) return []
    if (tieRepeated(grids[0][0], grids[1][0])) grids[0] = plain()
    if (options.includeNadir) grids.push(plain())
  }
  const v = options.speed > 0 ? options.speed : 10
  const link = (a, b) => turf.distance(endsOf(a)[1], endsOf(b)[0], { units: 'meters' })
  let ways = grids[0].map((p) => ({ parts: [p], linkM: 0 }))
  for (const grid of grids.slice(1)) {
    ways = ways.flatMap(({ parts, linkM }) =>
      grid
        .map((p) => ({ p, m: link(parts[parts.length - 1], p) }))
        // (a menos de SAME_POINT_M são o mesmo ponto)
        .filter(({ m }) => m >= SAME_POINT_M)
        .map(({ p, m }) => ({ parts: [...parts, p], linkM: linkM + m })),
    )
  }
  // as grelhas tal como o plano as voa
  const { insideLinks = false } = options
  const parts0 = cross || insideLinks ? gridParts(ring, options, generateFlightLines) : null
  const now = Array.isArray(parts0) ? parts0 : []
  const outsideM = (parts) => gridLinksOutsideM(parts, area ?? parts[0].area)
  const limitM = (cross ? outsideM(now) : 0) + 1 + 2 * Math.max(0, options.overshootM || 0)
  const inside = nearArea(first.area)
  const cellOutM = (parts) =>
    linksOutsideM(
      parts.flatMap((p) => p.lines),
      inside,
    )
  const cellLimitM = insideLinks ? cellOutM(now) + MIN_INSIDE_GAIN_M : Infinity
  return ways.map(({ parts, linkM }) => ({
    flightTimeS:
      parts.reduce((s, p) => s + p.stats.flightTimeS, 0) +
      linkM / v +
      (parts.length - 1) * turnCostS(v),
    ends: [endsOf(parts[0])[0], endsOf(parts[parts.length - 1])[1]],
    valid: () =>
      (!cross || outsideM(parts) <= limitM) && (!insideLinks || cellOutM(parts) <= cellLimitM),
    plan: () => (cross ? joinGrids(parts, options) : parts[0]),
  }))
}

/** Os metros que as ligações entre grelhas fazem fora da área. */
function gridLinksOutsideM(parts, area) {
  const inside = insideTester(area)
  const ends = parts.map(endsOf)
  const samples = 60
  let out = 0
  for (let i = 1; i < ends.length; i++) {
    const [a, b] = [ends[i - 1][1], ends[i][0]]
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    let n = 0
    for (let k = 0; k < samples; k++) {
      const [x, y] = at((k + 0.5) / samples)
      if (!inside(x, y)) n++
    }
    out += (n / samples) * turf.distance(a, b, { units: 'meters' })
  }
  return out
}
