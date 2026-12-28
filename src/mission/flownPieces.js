/**
 * Os pedaços do que falta voar com voos fixos (fixedFlights.js). As linhas novas podem ficar
 * de um lado e do outro do chão já voado, e um voo com linhas dos dois lados saía do seu
 * bloco: atravessava-o para ir de umas às outras. Aqui as linhas do plano ordenam-se em
 * pedaços, e cada voo corta-se dentro de um (`plan.pieces`, onePieceEach):
 *
 *  - duas linhas estão no mesmo pedaço se o que têm por voar se toca, fila a fila, ou se se
 *    vai de uma à outra sem passar por cima do voado;
 *  - dentro dele voam-se por uma ordem em que nenhuma ligação passa por cima do voado. Onde
 *    não a há (os dois braços de um U à volta de um bloco feito), são pedaços à parte.
 *
 * Sem voos fixos nada disto se chama. Lógica pura.
 */
import { stripRouteStats, shortDistM } from '../utils/geo.js'
import { controlHits } from '../utils/geo/controlLines.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { LANE_GAP_K, PART_GAP_M, STRIP_OVERLAP_M } from './limits/controlLines.js'
import { FLOWN_CROSS_M } from './limits/division.js'
import { MIN_SEGMENT_M } from './limits/geometry.js'

/**
 * Uma linha no referencial das linhas (m): a altura `w`, o troço útil [lo, hi], os troços
 * dele por voar e as pontas pela ordem de voo.
 * @typedef {{w: number, lo: number, hi: number, fresh: number[][], ends: number[][]}} Row
 */

/** Os metros do troço ab por cima da caixa. */
function overBox(a, b, { lo, hi, w0, w1 }) {
  let [t0, t1] = [0, 1]
  const clip = (from, to, min, max) => {
    const d = to - from
    if (Math.abs(d) < 1e-9) return from > min && from < max
    const [p, q] = [(min - from) / d, (max - from) / d]
    t0 = Math.max(t0, Math.min(p, q))
    t1 = Math.min(t1, Math.max(p, q))
    return t1 > t0
  }
  if (!clip(a[0], b[0], lo, hi) || !clip(a[1], b[1], w0, w1)) return 0
  return (t1 - t0) * Math.hypot(b[0] - a[0], b[1] - a[1])
}

/** O que sobra de [lo, hi] sem os intervalos `cuts`. */
function without(lo, hi, cuts) {
  const out = []
  let from = lo
  for (const [a, b] of [...cuts].sort((p, q) => p[0] - q[0])) {
    if (a > from) out.push([from, Math.min(a, hi)])
    from = Math.max(from, b)
  }
  if (from < hi) out.push([from, hi])
  return out.filter(([a, b]) => b - a > MIN_SEGMENT_M)
}

const meet = (a, b) => a.some(([p, q]) => b.some(([r, s]) => Math.min(q, s) > Math.max(p, r)))

/**
 * As contas sobre o chão voado, no referencial das linhas dele.
 * @param {import('../utils/geo/flownRows.js').Flown} flown
 * @param {number} overshootM
 */
export function flownGround({ lines, frame }, overshootM) {
  const [lon0, lat0] = frame.pivot
  const kx = metersPerDegLon(lat0)
  const longest = lines.reduce((m, l) => (shortDistM(l[0], l[1]) > shortDistM(m[0], m[1]) ? l : m))
  const flat = (p) => [(p[0] - lon0) * kx, (p[1] - lat0) * M_PER_DEG_LAT]
  const [a, b] = longest.map(flat)
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const e = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const uw = (p) => {
    const [x, y] = flat(p)
    return [x * e[0] + y * e[1], y * e[0] - x * e[1]]
  }
  const stepM = frame.latStep * M_PER_DEG_LAT
  const rows = lines.map((l) => {
    const [p, q] = l.map(uw)
    return { w: (p[1] + q[1]) / 2, lo: Math.min(p[0], q[0]), hi: Math.max(p[0], q[0]) }
  })
  // (sem o que as linhas novas partilham com as voadas nas pontas)
  const boxes = rows
    .map((r) => ({
      ...{ lo: r.lo + 2 * STRIP_OVERLAP_M, hi: r.hi - 2 * STRIP_OVERLAP_M },
      ...{ w0: r.w - stepM / 2, w1: r.w + stepM / 2 },
    }))
    .filter((c) => c.hi > c.lo)
  const over = (p, q) => boxes.reduce((m, c) => m + overBox(p, q, c), 0)
  /** @returns {Row} */
  const rowOf = (line) => {
    const ends = [uw(line[0]), uw(line[line.length - 1])]
    const o = Math.max(0, overshootM)
    const [min, max] = [Math.min(ends[0][0], ends[1][0]), Math.max(ends[0][0], ends[1][0])]
    const [lo, hi] = max - min > 2 * o ? [min + o, max - o] : [min, max]
    const w = (ends[0][1] + ends[1][1]) / 2
    const same = rows.filter((r) => Math.abs(r.w - w) < stepM / 2)
    return {
      ...{ w, lo, hi, ends },
      fresh: without(
        lo,
        hi,
        same.map((r) => [r.lo, r.hi]),
      ),
    }
  }
  const beside = (a, b) => Math.abs(a.w - b.w) <= LANE_GAP_K * stepM
  /** Vai-se da linha `a` à `b`, saindo de `p` e chegando a `q`, sem atravessar o voado? */
  const clear = (a, b, p, q) =>
    (beside(a, b) && meet([[a.lo, a.hi]], [[b.lo, b.hi]])) || over(p, q) <= FLOWN_CROSS_M
  /** O ponto [lon, lat] em (u, w). */
  const at = (u, w) => [
    lon0 + (u * e[0] - w * e[1]) / kx,
    lat0 + (u * e[1] + w * e[0]) / M_PER_DEG_LAT,
  ]
  return {
    rowOf,
    clear,
    over,
    uw,
    at,
    stepM,
    touch: (a, b) => beside(a, b) && meet(a.fresh, b.fresh),
    beside,
  }
}

/** As linhas em grupos ligados pelo que têm por voar; cada um com os índices por ordem. */
function groupsOf(rows, ground) {
  const parent = rows.map((_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const join = (i, j) => {
    const [a, b] = [find(i), find(j)].sort((p, q) => p - q)
    parent[b] = a
  }
  const own = rows.flatMap((r, i) => (r.fresh.length ? [i] : []))
  own.forEach((i, k) => {
    for (const j of own.slice(0, k)) if (ground.touch(rows[i], rows[j])) join(i, j)
  })
  // os que uma zona ou um recanto da área separa, e não o chão voado: o voo pode levar os
  // dois se a ida for curta, como as partes de uma faixa
  const near = (i, j) => {
    const [a, b] = [rows[i], rows[j]]
    let best = null
    for (const [p, q] of a.fresh)
      for (const [r, s] of b.fresh) {
        const [lo, hi] = [Math.max(p, r), Math.min(q, s)]
        const pair = hi >= lo ? [(lo + hi) / 2, (lo + hi) / 2] : p > s ? [p, s] : [q, r]
        const m = Math.hypot(pair[0] - pair[1], a.w - b.w)
        if (!best || m < best.m) best = { m, from: [pair[0], a.w], to: [pair[1], b.w] }
      }
    return best
  }
  for (let again = true; again;) {
    again = false
    /** @type {Map<string, any>} */
    const closest = new Map()
    own.forEach((i, k) => {
      for (const j of own.slice(0, k)) {
        if (find(i) === find(j)) continue
        const key = [find(i), find(j)].sort((p, q) => p - q).join()
        const n = near(i, j)
        if (n && n.m <= PART_GAP_M && !(closest.get(key)?.m <= n.m))
          closest.set(key, { ...n, i, j })
      }
    })
    for (const { from, to, i, j } of closest.values())
      if (find(i) !== find(j) && ground.over(from, to) <= FLOWN_CROSS_M) {
        join(i, j)
        again = true
      }
  }
  // uma linha que só repete uma voada vai com a que lhe fica ao lado
  const fresh = new Set(own)
  rows.forEach((r, i) => {
    if (fresh.has(i)) return
    const shared = (j) => Math.min(r.hi, rows[j].hi) - Math.max(r.lo, rows[j].lo)
    const next = own.filter((j) => ground.beside(r, rows[j]) && shared(j) > 0)
    if (next.length) parent[i] = find(next.reduce((a, b) => (shared(b) > shared(a) ? b : a)))
  })
  /** @type {Map<number, number[]>} */
  const groups = new Map()
  rows.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]))
  return [...groups.values()]
}

/**
 * As linhas de um grupo por ordem de voo, em cadeias sem ligações por cima do voado: os
 * troços seguidos do plano, cada um com o mais perto a que se chega, ao contrário se for
 * preciso.
 * @returns {Array<Array<{i: number, back: boolean}>>}
 */
function chainsOf(ids, rows, ground) {
  const endOf = ({ i, back }, last) => rows[i].ends[last !== back ? 1 : 0]
  const clear = (a, b) => ground.clear(rows[a.i], rows[b.i], endOf(a, true), endOf(b, false))
  /** @type {Array<Array<{i: number, back: boolean}>>} */
  const runs = []
  for (const i of ids) {
    const run = runs[runs.length - 1]
    const step = { i, back: false }
    if (run && clear(run[run.length - 1], step)) run.push(step)
    else runs.push([step])
  }
  const turned = (run) => [...run].reverse().map(({ i, back }) => ({ i, back: !back }))
  const far = (a, b) => {
    const [p, q] = [endOf(a, true), endOf(b, false)]
    return Math.hypot(p[0] - q[0], p[1] - q[1])
  }
  const chains = []
  while (runs.length) {
    let chain = runs.shift() ?? []
    for (;;) {
      const [head, tail] = [chain[0], chain[chain.length - 1]]
      let best = /** @type {{m: number, k: number, next: any[]}|null} */ (null)
      runs.forEach((run, k) => {
        for (const way of [run, turned(run)]) {
          if (clear(tail, way[0]) && !(best && best.m <= far(tail, way[0])))
            best = { m: far(tail, way[0]), k, next: [...chain, ...way] }
          const last = way[way.length - 1]
          if (clear(last, head) && !(best && best.m <= far(last, head)))
            best = { m: far(last, head), k, next: [...way, ...chain] }
        }
      })
      if (!best) break
      chain = best.next
      runs.splice(best.k, 1)
    }
    chains.push(chain)
  }
  return chains
}

/**
 * O plano do que falta com as linhas do levantamento por pedaços, e `pieces`: os índices das
 * linhas de cada um e das de controlo que as cruzam, como as faixas (cutIntoStrips), que
 * continuam a não partilhar voos.
 * @param {any} plan já em faixas, se as tem
 * @param {import('../utils/geo/flownRows.js').Flown|null|undefined} flown
 * @param {{speed: number, lineChangeS?: number|null, waypointStops?: string,
 *   overshootM?: number}} o
 */
export function inPieces(
  plan,
  flown,
  { speed, lineChangeS = null, waypointStops, overshootM = 0 },
) {
  if (!flown?.lines.length || !plan?.lines?.length || plan.error || plan.perLine) return plan
  const cal = plan.calLines > 0 ? plan.calLines : 0
  const tieFrom = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : plan.lines.length
  if (tieFrom <= cal) return plan
  const ground = flownGround(flown, overshootM)
  const survey = Array.from({ length: tieFrom - cal }, (_, k) => cal + k)
  const strips = plan.strips?.map((s) => s.lines) ?? [survey]
  const rows = plan.lines.map(ground.rowOf)
  const chains = strips.flatMap((ids) => {
    const own = ids.map((i) => rows[i])
    return groupsOf(own, ground).flatMap((g) =>
      chainsOf(
        g.map((k) => ids[k]),
        rows,
        ground,
      ),
    )
  })
  // as linhas nos dois sentidos são das três primeiras (withReciprocal)
  const first = chains.findIndex((c) => c.length >= 3)
  if (first > 0) chains.unshift(...chains.splice(first, 1))
  const head = plan.lines.slice(0, cal)
  const ties = plan.lines.slice(tieFrom)
  /** @type {Map<number, number>} */
  const at = new Map()
  const lines = [...head]
  const pieces = chains.map((chain) => {
    const from = lines.length
    for (const { i, back } of chain) {
      at.set(i, lines.length)
      lines.push(back ? [...plan.lines[i]].reverse() : plan.lines[i])
    }
    const own = lines.slice(from)
    return {
      lines: own.map((_, k) => from + k),
      ties: ties.flatMap((t, k) => (controlHits(t, own, overshootM) >= 2 ? [tieFrom + k] : [])),
    }
  })
  lines.push(...ties)
  const waypoints = lines.flatMap((l) => [l[0], l[l.length - 1]])
  const { pathLengthM, flightTimeS } = stripRouteStats(waypoints, {
    ...{ speed, waypointStops, lineChangeS, lines },
    lineCount: lines.length,
  })
  return {
    ...plan,
    ...{ lines, waypoints, pieces },
    ...(plan.strips
      ? { strips: plan.strips.map((s) => ({ ...s, lines: s.lines.map((i) => at.get(i)) })) }
      : {}),
    stats: { ...plan.stats, pathLengthM, flightTimeS },
  }
}

/**
 * O corte de um plano, pedaço a pedaço: cada um como um plano só seu, com a figura e as
 * linhas de sentido contrário no primeiro. Os índices das linhas de controlo voltam a ser os
 * do plano.
 * @param {any} plan
 * @param {Array<{lines: number[], ties: number[]}>} parts
 * @param {(sub: any, k: number) => any[]|null} cut
 */
export function eachPart(plan, parts, cut) {
  const cal = plan.calLines > 0 ? plan.calLines : 0
  return parts
    .flatMap((s, k) => {
      const nCal = k === 0 ? cal : 0
      const idx = [...Array.from({ length: nCal }, (_, i) => i), ...s.lines, ...s.ties]
      const sub = {
        lines: idx.map((i) => plan.lines[i]),
        calLines: nCal,
        ...(k === 0 && plan.calFigure != null ? { calFigure: plan.calFigure } : {}),
        ...(k === 0 && plan.reciprocalOf
          ? { keepFirst: plan.reciprocalOf.map((i) => plan.lines[i]) }
          : {}),
        ...(s.ties.length ? { tieStartLine: nCal + s.lines.length } : {}),
      }
      return (cut(sub, k) ?? []).map((b) => ({
        ...b,
        ...(Array.isArray(b.controlPlanLines)
          ? { controlPlanLines: b.controlPlanLines.map((i) => idx[i]) }
          : {}),
      }))
    })
    .map((b, i) => ({ ...b, id: i + 1 }))
}

/** Uma rota de linhas não atravessa o voado mais do que já o fazia (flightsTowardsBases). */
export function linksClear(flown, overshootM) {
  if (!flown?.lines.length) return null
  const ground = flownGround(flown, overshootM)
  return (lines) => {
    const rows = lines.map(ground.rowOf)
    return rows.every(
      (r, i) => i === 0 || ground.clear(rows[i - 1], r, rows[i - 1].ends[1], r.ends[0]),
    )
  }
}
