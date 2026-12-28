/**
 * As linhas de controlo dos voos novos que a malha não cruza, com voos fixos.
 *
 * Cada voo do magnetómetro leva, com as suas linhas, os troços de controlo que as cruzam. O
 * chão já voado pode deixar um pedaço entre duas linhas da malha, ou com uma delas mesmo na
 * ponta das linhas (a menos de CONTROL_END_MARGIN_M, onde o cruzamento não conta): o voo
 * ficava sem nenhuma. Leva então as suas: a que cruza mais linhas, e outra enquanto houver
 * duas linhas seguidas por cruzar, se couber no tempo útil e no alcance visual.
 *
 * Uma linha de controlo cruza duas linhas ou mais. Um voo com uma só fila de linhas repete a do
 * lado, de outro voo novo, como a sobreposição entre voos. Sem ela, com linhas mais curtas do
 * que as margens do cruzamento, ou sem lugar fora das zonas a não sobrevoar, continua sem
 * controlo, e o preflight di-lo. Lógica pura.
 */
import { flightBase, selfTransitM, shortDistM, stripRouteStats } from '../utils/geo.js'
import { flownGround } from './flownPieces.js'
import {
  CONTROL_END_MARGIN_M,
  CONTROL_MIN_M,
  CONTROL_PAD_M,
  LANE_GAP_K,
} from './limits/controlLines.js'
import { RELIEF_MARGIN_S } from './limits/battery.js'
import { crossesRing } from './magBlocks.js'
import { enclosingRadius } from './takeoffZones.js'

/** @typedef {import('./flownPieces.js').Row} Row */

/**
 * O troço [u, w0, w1] que cruza mais linhas de `rows`, com uma de `needy` pelo menos; null se
 * nenhum cruza duas.
 * @param {Row[]} rows
 * @param {Set<Row>} needy
 * @param {{stepM: number, overshootM: number, blocked: (u: number, w0: number, w1: number) => boolean}} o
 */
function bestColumn(rows, needy, { stepM, overshootM, blocked }) {
  const reach = rows
    .map((r) => ({ r, lo: r.lo + CONTROL_END_MARGIN_M, hi: r.hi - CONTROL_END_MARGIN_M }))
    .filter((s) => s.hi > s.lo)
    .sort((a, b) => a.r.w - b.r.w)
  const bounds = [...new Set(reach.flatMap((s) => [s.lo, s.hi]))].sort((a, b) => a - b)
  let best = /** @type {{n: number, wide: number, u: number, w0: number, w1: number}|null} */ (null)
  bounds.slice(1).forEach((hi, i) => {
    const wide = hi - bounds[i]
    const u = (hi + bounds[i]) / 2
    /** @type {Row[][]} */
    const runs = []
    for (const { r } of reach.filter((s) => u > s.lo && u < s.hi)) {
      const run = runs[runs.length - 1]
      const last = run?.[run.length - 1]
      if (last && r.w - last.w <= LANE_GAP_K * stepM) run.push(r)
      else runs.push([r])
    }
    for (const run of runs) {
      const n = run.filter((r) => needy.has(r)).length
      const [from, to] = [run[0].w, run[run.length - 1].w]
      if (!n || to - from < 1) continue
      if (best && (n < best.n || (n === best.n && wide <= best.wide))) continue
      // o troço útil tem o mínimo do processamento, para os dois lados ou para um
      const more = Math.max(0, CONTROL_MIN_M - (to - from) - 2 * CONTROL_PAD_M)
      for (const share of [0.5, 1, 0]) {
        const w0 = from - CONTROL_PAD_M - more * share - overshootM
        const w1 = to + CONTROL_PAD_M + more * (1 - share) + overshootM
        if (blocked(u, w0, w1)) continue
        best = { n, wide, u, w0, w1 }
        break
      }
    }
  })
  return best
}

/**
 * Os voos do que falta, com uma linha de controlo a cada um que ficou sem nenhuma. As novas
 * não são de nenhuma linha do plano: vão inteiras em `controlPlanLines`, e withFixed junta-as.
 * @param {any[]|null} blocks
 * @param {import('./fixedFlights.js').ActiveFixed|null} fixed
 * @param {{tieEveryM: number|null, tiePerBlock: boolean, overshootM: number, speed: number,
 *   lineChangeS: number|null, waypointStops: string, usefulS: number,
 *   keepOut: number[][][]|null, baseZones: Array<{point: number[], radiusM: number}>,
 *   flightRadiusM: number|null,
 *   reliefTimes: ((blocks: any[]) => any[]|null)|null}} o `usefulS`: o tempo útil de um voo,
 *   já sem o tempo fixo; `flightRadiusM`: o raio de um voo, nos «Blocos»
 * @returns {any[]|null}
 */
export function withOwnControls(blocks, fixed, o) {
  const bare = (b) =>
    !b.calibrationOnly && (b.controlFrom == null || b.controlFrom === b.lines.length)
  if (!blocks || !fixed?.flown || !(o.tieEveryM > 0) || !o.tiePerBlock || !blocks.some(bare))
    return blocks
  const { speed, lineChangeS, waypointStops, baseZones } = o
  const overshootM = Math.max(0, o.overshootM || 0)
  const ground = flownGround(fixed.flown, overshootM)
  const rings = (o.keepOut ?? []).map((r) => r.map(ground.uw))
  const blocked = (u, w0, w1) => rings.some((r) => crossesRing(r, u, w0, w1))
  const relief = o.reliefTimes?.(blocks) ?? []
  const timeOf = (lines) =>
    stripRouteStats(lines.flat(), {
      ...{ speed, waypointStops, lineChangeS, lines },
      lineCount: lines.length,
    }).flightTimeS ?? 0
  const surveyOf = (b) =>
    b.calibrationOnly ? [] : b.lines.slice(0, b.controlFrom ?? b.lines.length)
  /** As linhas de um voo com a do lado, de outro voo novo, com que uma linha de controlo dá. */
  const withNeighbour = (lines, rows) => {
    let best = /** @type {{m: number, lines: number[][][], row: Row}|null} */ (null)
    for (const line of blocks.flatMap(surveyOf)) {
      if (lines.includes(line)) continue
      const row = ground.rowOf(line)
      if (!rows.some((r) => Math.abs(r.w - row.w) > 1 && ground.beside(r, row))) continue
      if (!bestColumn([...rows, row], new Set(rows), { stepM: ground.stepM, overshootM, blocked }))
        continue
      const [first, last] = [rows[0], rows[rows.length - 1]]
      const ways = [
        { from: last, to: row, lines: [...lines, line] },
        { from: row, to: first, lines: [line, ...lines] },
      ]
      for (const { from, to, lines: list } of ways) {
        const [p, q] = [from.ends[1], to.ends[0]]
        const m = Math.hypot(p[0] - q[0], p[1] - q[1])
        if (ground.clear(from, to, p, q) && !(best && best.m <= m)) best = { m, lines: list, row }
      }
    }
    return best
  }
  return blocks.map((b, i) => {
    if (!bare(b)) return b
    const rows = b.lines.map(ground.rowOf)
    const needy = new Set(rows)
    const climbS = relief[i] ? Math.max(0, relief[i].timeS - b.timeS) + RELIEF_MARGIN_S : 0
    const fits = (list) => {
      const transitS =
        (selfTransitM(list, baseZones) + 2 * (flightBase(list, baseZones)?.radiusM ?? 0)) / speed
      return (
        timeOf(list) + transitS + climbS <= o.usefulS &&
        !(o.flightRadiusM > 0 && enclosingRadius(list.flat()) > o.flightRadiusM)
      )
    }
    const column = () => bestColumn(rows, needy, { stepM: ground.stepM, overshootM, blocked })
    let { lines } = b
    if (!column()) {
      const more = withNeighbour(lines, rows)
      if (more) {
        lines = more.lines
        rows.push(more.row)
      }
    }
    const survey = lines
    /** @type {number[][][]} */
    const own = []
    while (needy.size) {
      const c = column()
      if (!c) break
      const [p, q] = [ground.at(c.u, c.w0), ground.at(c.u, c.w1)]
      const end = lines[lines.length - 1][1]
      const seg = shortDistM(end, q) < shortDistM(end, p) ? [q, p] : [p, q]
      const next = [...lines, seg]
      if (!fits(next)) break
      lines = next
      own.push(seg)
      for (const r of rows)
        if (
          r.w >= c.w0 &&
          r.w <= c.w1 &&
          c.u >= r.lo + CONTROL_END_MARGIN_M &&
          c.u <= r.hi - CONTROL_END_MARGIN_M
        )
          needy.delete(r)
    }
    if (!own.length) return b
    return {
      ...b,
      ...{ lines, waypoints: lines.flat() },
      lengthM: lines.reduce((m, l) => m + shortDistM(l[0], l[1]), 0),
      timeS: b.timeS + timeOf(lines) - timeOf(b.lines),
      selfTransitS: selfTransitM(lines, baseZones) / speed,
      ownLines: true,
      controlFrom: survey.length,
      controlPlanLines: own,
    }
  })
}
