/**
 * BLOCOS RECTANGULARES POR BATERIA (#174): o modo «Bateria» divide a área em
 * faixas ao longo das linhas de voo e corta cada faixa em voos de duração
 * semelhante, no menor número que respeita o tempo útil. Os quadrados iguais
 * (buildSquareMosaic) sobram quase sempre a meio, porque a área raramente é
 * múltipla do lado; aqui as faixas podem ter larguras diferentes.
 *
 *  1. As linhas são as da régua global do plano (computeAlignment): os cortes
 *     através das linhas caem a meio de duas, isto é, a múltiplos do
 *     espaçamento entre si, e cada linha fica num só bloco.
 *  2. As larguras das faixas escolhem-se por programação dinâmica sobre
 *     posições candidatas; numa área côncava ou com buracos experimenta-se
 *     também parti-la, através das linhas, à altura de cada reentrância, e
 *     cada parte tem as suas faixas.
 *  3. Dentro de uma faixa percorrem-se as linhas e fecha-se um voo quando a
 *     seguinte já não cabe; troços separados (os braços de um U) são voos
 *     separados até se juntarem. O corte é depois equilibrado: o mesmo número
 *     de voos com o mais longo tão curto quanto possível.
 *  4. Os blocos pequenos, ou sem linha própria, juntam-se a um vizinho quando
 *     cabem.
 *  5. O tempo de cada bloco confirma-se com o plano de voo verdadeiro
 *     (planArea) e o trânsito de uma base no pior canto do bloco. O que não
 *     couber refaz-se com menos folga ou parte-se em dois.
 *
 * A mesma divisão por quadrados é sempre calculada por quem chama, e
 * chooseBatteryMosaic fica com a de menos voos.
 *
 * Nada aqui depende de onde estão as bases: mover uma base não muda os
 * blocos. Lógica pura e determinista.
 */
import * as turf from '@turf/turf'
import { LINE_CALIBRATION_M, computeAlignment, stopCostS, turnCostS } from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import { planArea } from './areaPlan.js'
import { enclosingRadius } from './takeoffZones.js'
import {
  axisEdges,
  bboxOf,
  boxInsideTester,
  clipRingsToBox,
  planarArea,
  pointInRings,
  sharedBorder,
  signedArea,
  unionPieces,
} from './squareMosaic.js'

/** Geração da divisão por bateria: 3 = estes blocos; 2 = quadrados (project.js, MOSAIC_VERSION). */
export const BATTERY_BLOCKS_VERSION = 3

/** A maior folga por voo (%). */
export const MAX_SLACK_PCT = 30

/** A folga por voo de uma divisão (split.slackPct), dentro dos limites. */
export const slackPctOf = (split) =>
  Math.min(MAX_SLACK_PCT, Math.max(0, Number(split?.slackPct) || 0))

/** Troços de linha mais curtos não se voam (geo.js, MIN_SEGMENT_M). */
const MIN_SEG_M = 1
/** O tecto do lado não desce abaixo disto para um bloco caber no alcance visual (m). */
const MIN_CAP_M = 50
/** Tolerância geométrica (m). */
const EPS_M = 1e-4
/** Um troço recortado pela faixa conta a partir daqui: uma faixa sem linhas mas com área não sai de graça. */
const MIN_CLIP_M = 0.05
/** Posições candidatas dos limites das faixas: o passo é o tecto / CAND_PER_CAP. */
const CAND_PER_CAP = 12
const MAX_CANDS = 90
/** Linhas percorridas numa procura; acima disto não se experimentam mais partes. */
const MAX_WORK = 1.5e5
/** Alturas de reentrância experimentadas, no máximo. */
const MAX_PART_CUTS = 10
/** Uniões que se confirmam com o plano (mergeConfirmed), no máximo. */
const MAX_CONFIRMED = 40
/** E só as que a estimativa não põe mais do que isto acima do tempo útil. */
const MERGE_TRY = 1.15
/** Peso do equilíbrio na procura: só desempata o mesmo número de voos. */
const TIE_WEIGHT = 1e-4

/**
 * @typedef {object} BatteryBlockOptions
 * @property {number[][][]|null} [holes]
 * @property {number} usableS     tempo útil de um voo (s)
 * @property {number} maxSideM    tecto do lado (maxSideFor): nas duas direcções
 * @property {number} [zoneRadiusM]
 * @property {number} [fixedS]    tempo fixo de cada voo (calibrações do IMU da L3)
 * @property {number} [marginSideM] lado a que se refere a margem em % (cellBuffersM)
 * @property {((points: number[][]) => boolean)|null} [inSight] o voo de um bloco com estes
 *   vértices cabe no alcance visual (cellSight.js)
 * @property {Record<string, any>} planOpts os parâmetros de planArea (sem as células)
 * @property {number} [maxCells]
 * @property {any[]|null} [squares] células dos quadrados que passam do tempo útil: também se
 *   experimenta parti-las (chooseBatteryMosaic)
 */

/**
 * @typedef {Pick<BatteryBlockOptions, 'planOpts'|'holes'|'marginSideM'|'zoneRadiusM'|'fixedS'>} CellFlightOptions
 */

/** O referencial das linhas: u ao longo delas, w através, em metros desde o pivô. */
function lineFrame(pivot, angleDeg) {
  const th = (angleDeg * Math.PI) / 180
  const s = Math.sin(th)
  const c = Math.cos(th)
  const kx = metersPerDegLonSafe(pivot[1])
  return {
    fwd: ([lon, lat]) => {
      const x = (lon - pivot[0]) * kx
      const y = (lat - pivot[1]) * M_PER_DEG_LAT
      return [x * s + y * c, y * s - x * c]
    },
    inv: ([u, w]) => [pivot[0] + (u * s - w * c) / kx, pivot[1] + (u * c + w * s) / M_PER_DEG_LAT],
  }
}

/** Troços de u em que a horizontal `w` está dentro dos anéis (fechados). */
function insideAtW(rings, w) {
  const xs = []
  for (const r of rings) {
    for (let k = 0; k + 1 < r.length; k++) {
      const [u1, w1] = r[k]
      const [u2, w2] = r[k + 1]
      if (w1 > w !== w2 > w) xs.push(u1 + ((w - w1) * (u2 - u1)) / (w2 - w1))
    }
  }
  xs.sort((a, b) => a - b)
  const out = []
  for (let i = 0; i + 1 < xs.length; i += 2)
    if (xs[i + 1] - xs[i] >= MIN_SEG_M) out.push([xs[i], xs[i + 1]])
  return out
}

/**
 * Estimativa do tempo de um bloco a partir do que as suas linhas somam: o
 * modelo do plano (faixas, ligações, inversões, paragens, calibrações,
 * passagens, fiada, margem), mais o trânsito de uma base no pior canto.
 * @param {{planOpts: Record<string, any>, marginM: number, zoneRadiusM: number, fixedS: number}} o
 * @returns {(p: {n: number, len: number, link: number, u0: number, u1: number, w0: number, w1: number}) => number}
 */
function timeModel({ planOpts, marginM, zoneRadiusM, fixedS }) {
  const v = planOpts.speed > 0 ? planOpts.speed : 10
  const s = planOpts.spacingM
  const o = Math.max(0, planOpts.overshootM || 0)
  const turnS = turnCostS(v)
  const every =
    planOpts.waypointStops === 'all' && planOpts.photoMode === 'waypoint'
      ? planOpts.photoIntervalM
      : 0
  const breakM = planOpts.coreMarks && planOpts.coreBreakM > 0 ? planOpts.coreBreakM : 0
  const breakS = stopCostS(1, v) * 2 + (2 * LINE_CALIBRATION_M) / v + 2 * turnS
  const marks = planOpts.waypointStops === 'marks' && o > 0
  // paragens e calibrações a meio de uma linha de comprimento `len`
  const lineExtraS = (len) => {
    let t = marks ? stopCostS(2, v) : 0
    if (every > 0) t += stopCostS(Math.max(0, Math.ceil(len / every) - 1) + (o > 0 ? 2 : 0), v)
    if (breakM > 0) t += Math.max(0, Math.ceil(len / breakM - 1e-9) - 1) * breakS
    return t
  }
  const cross = Boolean(planOpts.crosshatch)
  const nadir = cross && Boolean(planOpts.includeNadir)
  return (p) => {
    const m2 = 2 * marginM
    const U = p.u1 - p.u0 + m2
    const W = p.w1 - p.w0 + m2
    let n = Math.max(1, p.n)
    let len = p.n > 0 ? p.len : U
    if (m2 > 0) {
      const mean = len / n + m2
      // os cortes estão a meio de duas linhas: as que a margem ganha de cada lado
      n += 2 * Math.round(marginM / s)
      len = mean * n
    }
    const grid = (k, total, linkM) =>
      (total + 2 * o * k + linkM + (k - 1) * s) / v + (k - 1) * turnS + k * lineExtraS(total / k)
    let t = grid(n, len, p.link + (m2 > 0 ? m2 : 0))
    let ends
    const diag = Math.hypot(U, W)
    if (cross) {
      const n2 = Math.max(1, U / s)
      t += grid(n2, len, 0) + (0.5 * Math.min(U, W)) / v + turnS
      if (nadir) t += grid(n, len, p.link) + (0.5 * Math.min(U, W)) / v + turnS
      ends = diag + (U + W) / 2
    } else {
      // linhas em número par: acaba do lado em que começou
      ends = n % 2 === 0 ? U + diag : Math.max(U + W, diag)
    }
    if (planOpts.tieLine) {
      t += (W + 2 * o + U / 2) / v + turnS + lineExtraS(W)
      // a fiada acaba a meio da largura, do lado em que as linhas começaram
      if (!cross) ends = diag + Math.hypot(U / 2, W)
    }
    return t + fixedS + (2 * zoneRadiusM + ends + o) / v
  }
}

/** Junta os intervalos que se tocam numa linha. */
function joinIntervals(list) {
  const sorted = [...list].sort((a, b) => a[0] - b[0])
  const out = []
  for (const [a, b] of sorted) {
    const last = out[out.length - 1]
    if (last && a <= last[1] + 0.05) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

/** O que as linhas de um bloco somam (`rows`: índice → troços), para timeModel. */
function rowTotals(rows, bbox) {
  const [u0, w0, u1, w1] = bbox
  const ks = [...rows.keys()].sort((a, b) => a - b)
  let n = 0
  let len = 0
  let link = 0
  let prev = null
  for (const k of ks) {
    const segs = rows.get(k)
    for (const [a, b] of segs) {
      n += 1
      len += b - a
    }
    const ends = [segs[0][0], segs[segs.length - 1][1]]
    if (prev) link += (Math.abs(prev[0] - ends[0]) + Math.abs(prev[1] - ends[1])) / 2
    prev = ends
  }
  return { n, len, link, u0, u1, w0, w1 }
}

/** Um bloco a partir do seu contorno e das suas linhas. */
function cellFrom(coords, rows) {
  const bbox = bboxOf(coords)
  return {
    coords,
    rows,
    area: planarArea(coords),
    edges: axisEdges(coords, EPS_M),
    bbox,
    p: rowTotals(rows, bbox),
  }
}

/** Anel orientado: exterior anti-horário, buracos horário (clipRingsToBox). */
function oriented(coords) {
  return coords.map((r, i) =>
    (i === 0 ? signedArea(r) < 0 : signedArea(r) > 0) ? [...r].reverse() : r,
  )
}

/** Recorte de um polígono por um rectângulo, em pedaços. */
function clipTo(rings, boxes, inside, x0, y0, x1, y1) {
  let parts = clipRingsToBox(rings, boxes, x0, y0, x1, y1, EPS_M, inside)
  if (!parts) {
    const sq = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [x0, y0],
    ]
    const res = turf.intersect(turf.featureCollection([turf.polygon([sq]), turf.polygon(rings)]))
    if (!res) return []
    const g = res.geometry
    parts = /** @type {any} */ (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
  }
  return parts.filter((c) => planarArea(c) > 0.01)
}

/**
 * Percorre as linhas `r0`…`r1`−1 na faixa `a`…`b` e fecha um voo quando a
 * linha seguinte já não cabe em `T` ou no tecto. Troços ligados entre linhas
 * são um voo só; onde dois braços se juntam e a soma não cabe, fecha-se o
 * maior. Devolve o número de voos, o tempo total e, com `collect`, os voos;
 * desiste (Infinity) quando passa de `maxFlights`.
 */
function sweepStrip(ctx, a, b, r0, r1, T, { collect = false, maxFlights = Infinity } = {}) {
  const { rowSegs, rowW, s, minW, maxW, capW, estimate, usableS } = ctx
  let flights = 0
  let total = 0
  let longest = 0
  const done = []
  /** @type {any[]} */
  let open = []
  // a junção experimentada: um só objecto, para a procura não criar milhares
  const j = { n: 0, len: 0, link: 0, u0: 0, u1: 0, w0: 0, w1: 0 }
  const start = (r, ua, ub, lo, hi) => ({
    n: 1,
    len: ub - ua,
    link: 0,
    u0: ua,
    u1: ub,
    w0: lo,
    w1: hi,
    ta: ua,
    tb: ub,
    last: r,
    joined: false,
    segs: collect ? [[r, ua, ub]] : null,
  })
  const joins = (p, c, ta, tb) => {
    j.n = p.n + c.n
    j.len = p.len + c.len
    j.link = p.link + c.link + (Math.abs(p.ta - ta) + Math.abs(p.tb - tb)) / 2
    j.u0 = Math.min(p.u0, c.u0)
    j.u1 = Math.max(p.u1, c.u1)
    j.w0 = Math.min(p.w0, c.w0)
    j.w1 = c.w1
    return j.w1 - j.w0 <= capW + EPS_M && estimate(j) <= T
  }
  const close = (p, natural) => {
    const t = estimate(p)
    flights = t > usableS || flights >= maxFlights ? Infinity : flights + 1
    total += t
    if (t > longest) longest = t
    if (collect) done.push({ segs: p.segs, cut: natural ? null : p.last })
  }
  const touches = (p, ua, ub) => p.tb > ua + 0.05 && p.ta < ub - 0.05
  for (let r = r0; r < r1; r++) {
    const next = []
    const lo = Math.max(minW, rowW[r] - s / 2)
    const hi = Math.min(maxW, rowW[r] + s / 2)
    for (const seg of rowSegs[r]) {
      const ua = seg[0] > a ? seg[0] : a
      const ub = seg[1] < b ? seg[1] : b
      if (ub - ua < MIN_CLIP_M) continue
      const cur = start(r, ua, ub, lo, hi)
      // os voos abertos que tocam este troço, do menor para o maior
      let touching = open
      if (open.length > 1)
        touching = open.filter((p) => touches(p, ua, ub)).sort((p, q) => p.len - q.len)
      for (const p of touching) {
        if (p.joined || !touches(p, ua, ub) || !joins(p, cur, ua, ub)) continue
        Object.assign(cur, j)
        if (collect) cur.segs = p.segs.concat(cur.segs)
        p.joined = true
      }
      next.push(cur)
    }
    for (const p of open) {
      // fechado por corte se a área continua na linha seguinte
      if (!p.joined) close(p, !next.some((q) => touches(p, q.ta, q.tb)))
    }
    if (flights === Infinity) return { flights, total, longest, done }
    open = next
  }
  for (const p of open) close(p, true)
  return { flights, total, longest, done }
}

/**
 * O mesmo que sweepStrip sem `collect`, para a faixa em que cada linha dá um
 * só troço (quase todas): sem objectos por linha, umas dez vezes mais rápido.
 * null quando alguma linha dá mais do que um.
 */
function sweepSimple(ctx, a, b, r0, r1, T, maxFlights) {
  const { rowSegs, rowW, s, minW, maxW, capW, estimate, usableS } = ctx
  let flights = 0
  let total = 0
  // o voo aberto, e o mesmo com a linha seguinte
  const p = { n: 0, len: 0, link: 0, u0: 0, u1: 0, w0: 0, w1: 0 }
  const j = { n: 0, len: 0, link: 0, u0: 0, u1: 0, w0: 0, w1: 0 }
  let ta = 0
  let tb = 0
  let t = 0
  const give = { flights: Infinity, total: 0 }
  for (let r = r0; r < r1; r++) {
    let ua = 0
    let ub = 0
    let found = 0
    const segs = rowSegs[r]
    for (let k = 0; k < segs.length; k++) {
      const x = segs[k][0] > a ? segs[k][0] : a
      const y = segs[k][1] < b ? segs[k][1] : b
      if (y - x < MIN_CLIP_M) continue
      ua = x
      ub = y
      found++
    }
    if (found > 1) return null
    if (p.n > 0 && found === 1 && tb > ua + 0.05 && ta < ub - 0.05) {
      j.n = p.n + 1
      j.len = p.len + ub - ua
      j.link = p.link + (Math.abs(ta - ua) + Math.abs(tb - ub)) / 2
      j.u0 = p.u0 < ua ? p.u0 : ua
      j.u1 = p.u1 > ub ? p.u1 : ub
      j.w0 = p.w0
      j.w1 = Math.min(maxW, rowW[r] + s / 2)
      const next = j.w1 - j.w0 <= capW + EPS_M ? estimate(j) : Infinity
      if (next <= T) {
        p.n = j.n
        p.len = j.len
        p.link = j.link
        p.u0 = j.u0
        p.u1 = j.u1
        p.w1 = j.w1
        ta = ua
        tb = ub
        t = next
        continue
      }
    }
    if (p.n > 0) {
      if (t > usableS || flights >= maxFlights) return give
      flights += 1
      total += t
      p.n = 0
    }
    if (found === 1) {
      p.n = 1
      p.len = ub - ua
      p.link = 0
      p.u0 = ua
      p.u1 = ub
      p.w0 = Math.max(minW, rowW[r] - s / 2)
      p.w1 = Math.min(maxW, rowW[r] + s / 2)
      ta = ua
      tb = ub
      t = estimate(p)
    }
  }
  if (p.n > 0) {
    if (t > usableS || flights >= maxFlights) return give
    flights += 1
    total += t
  }
  return { flights, total }
}

/** O mesmo número de voos com o mais longo tão curto quanto possível. */
function balancedSweep(ctx, a, b, r0, r1, T) {
  const full = sweepStrip(ctx, a, b, r0, r1, T, { collect: true })
  let best = full
  let lo = full.total / Math.max(1, full.flights)
  let hi = full.longest
  for (let i = 0; i < 12 && hi - lo > 1; i++) {
    const mid = (lo + hi) / 2
    const t = sweepStrip(ctx, a, b, r0, r1, mid, { collect: true, maxFlights: full.flights })
    if (t.flights <= full.flights && t.longest < best.longest) {
      best = t
      hi = Math.min(mid, t.longest)
    } else lo = mid
  }
  return best
}

/**
 * As faixas de uma parte da área (linhas `r0`…`r1`−1): programação dinâmica
 * sobre os limites candidatos, com o número de voos por custo e o equilíbrio
 * a desempatar.
 */
function bestStrips(ctx, r0, r1, T) {
  const { rowSegs, capM, corners } = ctx
  let lo = Infinity
  let hi = -Infinity
  for (let r = r0; r < r1; r++)
    for (const [a, b] of rowSegs[r]) {
      if (a < lo) lo = a
      if (b > hi) hi = b
    }
  if (!(hi > lo)) return { cost: 0, strips: [], least: 0 }
  // o contorno pode sair das linhas mais próximas dele: a faixa de fora
  // leva-o, e o tecto conta-o
  for (const [u, w] of corners) {
    if (w < ctx.cutW(r0) || w > ctx.cutW(r1)) continue
    lo = Math.min(lo, u)
    hi = Math.max(hi, u)
  }
  const ext = hi - lo
  const kMin = Math.max(1, Math.ceil(ext / capM - 1e-6))
  const set = new Set([lo, hi])
  for (let k = kMin; k <= kMin + 3; k++) for (let i = 1; i < k; i++) set.add(lo + (ext * i) / k)
  const nGrid = Math.min(MAX_CANDS, Math.max(16, Math.ceil((ext / capM) * CAND_PER_CAP)))
  for (let i = 1; i < nGrid; i++) set.add(lo + (ext * i) / nGrid)
  for (const [u, w] of corners)
    if (u > lo && u < hi && w >= ctx.cutW(r0) && w <= ctx.cutW(r1) && set.size < 2 * MAX_CANDS)
      set.add(u)
  // e as que ficam a um tecto exacto de um dos lados
  for (let u = lo + capM; u < hi && set.size < 2 * MAX_CANDS; u += capM) set.add(u)
  const c = [...set]
    .sort((x, y) => x - y)
    .filter((x, i, arr) => i === 0 || i === arr.length - 1 || x - arr[i - 1] > 0.5)
  if (c.length > 2 && c[c.length - 1] - c[c.length - 2] <= 0.5) c.splice(c.length - 2, 1)
  // voos que o comprimento das linhas pede só por si, entre dois limites: o
  // que já não pode ganhar não se percorre
  const upTo = c.map((u) => {
    let len = 0
    for (let r = r0; r < r1; r++)
      for (const [a, b] of rowSegs[r]) if (u > a) len += Math.min(u, b) - a
    return len
  })
  const fewest = (i, j) => Math.ceil(ctx.leastS(upTo[j] - upTo[i]) / (T - ctx.baseS) - 1e-6)
  const cost = new Array(c.length).fill(Infinity)
  const from = new Array(c.length).fill(-1)
  cost[0] = 0
  let first = 0
  for (let j = 1; j < c.length; j++) {
    while (c[j] - c[first] > capM + 1e-3) first++
    for (let i = first; i < j; i++) {
      if (!(cost[i] + fewest(i, j) < cost[j])) continue
      const maxFlights = cost[j] - cost[i]
      let f = sweepSimple(ctx, c[i], c[j], r0, r1, T, maxFlights)
      ctx.work += r1 - r0
      if (!f) {
        f = sweepStrip(ctx, c[i], c[j], r0, r1, T, { maxFlights })
        ctx.work += 10 * (r1 - r0)
      }
      if (!(f.flights < Infinity)) continue
      const tie = f.flights > 0 ? (f.total / T) ** 2 / f.flights : 0
      const k = cost[i] + f.flights + TIE_WEIGHT * tie
      if (k < cost[j] - 1e-12) {
        cost[j] = k
        from[j] = i
      }
    }
  }
  const strips = []
  for (let j = c.length - 1; j > 0 && from[j] >= 0; j = from[j]) strips.unshift([c[from[j]], c[j]])
  return { cost: cost[c.length - 1], strips, least: fewest(0, c.length - 1) }
}

/** Partes da área: inteira, ou partida à altura de uma reentrância quando poupa. */
function bestParts(ctx, r0, r1, T, cuts, depth) {
  const key = (a, b) => `${a}|${b}`
  const solve = (a, b) => {
    if (!ctx.memo.has(key(a, b))) ctx.memo.set(key(a, b), bestStrips(ctx, a, b, T))
    return ctx.memo.get(key(a, b))
  }
  const whole = solve(r0, r1)
  let best = { cost: whole.cost, parts: [{ r0, r1, strips: whole.strips }] }
  // já no mínimo que a área permite: partir não poupa voos
  if (depth <= 0 || whole.cost < whole.least + 1) return best
  let at = null
  for (const r of cuts) {
    if (r <= r0 || r >= r1) continue
    if (ctx.work > MAX_WORK) break
    const lo = solve(r0, r)
    if (lo.cost >= best.cost) continue
    const hi = solve(r, r1)
    if (lo.cost + hi.cost < best.cost - 1e-9) {
      best = {
        cost: lo.cost + hi.cost,
        parts: [
          { r0, r1: r, strips: lo.strips },
          { r0: r, r1, strips: hi.strips },
        ],
      }
      at = r
    }
  }
  if (at === null) return best
  const a = bestParts(ctx, r0, at, T, cuts, depth - 1)
  const b = bestParts(ctx, at, r1, T, cuts, depth - 1)
  return { cost: a.cost + b.cost, parts: [...a.parts, ...b.parts] }
}

/** Os blocos de uma faixa: o contorno recortado e as linhas de cada voo. */
function stripCells(ctx, part, strip, T, outer) {
  const { rings, ringBoxes, inside, rowW, s, bounds } = ctx
  const [a, b] = strip
  const { done } = balancedSweep(ctx, a, b, part.r0, part.r1, T)
  const pad = 10
  const x0 = outer.left ? bounds[0] - pad : a
  const x1 = outer.right ? bounds[2] + pad : b
  const yLo = part.r0 === 0 ? bounds[1] - pad : ctx.cutW(part.r0)
  const yHi = part.r1 === rowW.length ? bounds[3] + pad : ctx.cutW(part.r1)
  const at = new Set(done.filter((d) => d.cut !== null).map((d) => d.cut + 1))
  // a linha onde um voo começa a meio da faixa: sem cortar por ela, a peça
  // leva também linhas do voo que acaba ao lado
  for (const { segs } of done) {
    const from = segs.reduce((r, seg) => Math.min(r, seg[0]), Infinity)
    if (from <= part.r0 || at.has(from)) continue
    if (ctx.cutStarts) at.add(from)
    else ctx.uncutStarts = true
  }
  const cuts = [...at]
    .map((r) => ctx.cutW(r))
    .filter((y) => y > yLo + s / 4 && y < yHi - s / 4)
    .sort((p, q) => p - q)
  const ys = [yLo, ...cuts, yHi]
  // o voo de cada troço, linha a linha
  const owner = new Map()
  done.forEach((d, id) => {
    for (const [r, ua, ub] of d.segs) {
      if (!owner.has(r)) owner.set(r, [])
      owner.get(r).push([(ua + ub) / 2, id])
    }
  })
  /** @type {Map<number, number[][][][]>} */
  const groups = new Map()
  const loose = []
  for (let i = 0; i + 1 < ys.length; i++) {
    for (const coords of clipTo(rings, ringBoxes, inside, x0, ys[i], x1, ys[i + 1])) {
      let id = null
      const box = bboxOf(coords)
      for (let r = part.r0; r < part.r1 && id === null; r++) {
        if (rowW[r] < box[1] || rowW[r] > box[3]) continue
        const hit = (owner.get(r) ?? []).find(([u]) => pointInRings(u, rowW[r], coords))
        if (hit) id = hit[1]
      }
      if (id === null) loose.push(coords)
      else if (groups.has(id)) groups.get(id).push(coords)
      else groups.set(id, [coords])
    }
  }
  const out = []
  const push = (coords) => out.push(...trimTails(ctx, cellFrom(coords, rowsWithin(ctx, coords))))
  for (const id of [...groups.keys()].sort((p, q) => p - q)) {
    const members = groups.get(id)
    const u = unionPieces(members)
    if (u) push(u)
    else members.forEach(push)
  }
  loose.forEach(push)
  return out
}

/** Um bloco partido nas alturas `ys` (através das linhas). */
function cutAt(ctx, cell, ys) {
  const rings = oriented(cell.coords)
  const boxes = rings.map((r) => bboxOf([r]))
  const inside = boxInsideTester(rings)
  const [x0, y0, x1, y1] = cell.bbox
  const at = [y0 - 1, ...ys, y1 + 1]
  const out = []
  for (let i = 0; i + 1 < at.length; i++)
    out.push(...clipTo(rings, boxes, inside, x0 - 1, at[i], x1 + 1, at[i + 1]))
  return out.map((coords) => cellFrom(coords, rowsWithin(ctx, coords)))
}

/**
 * Um limite de faixa quase paralelo a uma aresta deixa uma ponta com menos de
 * um metro de largura, comprida e sem linhas: separa-se, para se juntar ao
 * bloco do lado (mergeCells) em vez de esticar este para lá do tecto.
 */
function trimTails(ctx, cell) {
  const ks = [...cell.rows.keys()]
  if (ks.length === 0) return [cell]
  const lo = ctx.cutW(Math.min(...ks))
  const hi = ctx.cutW(Math.max(...ks) + 1)
  const ys = []
  if (cell.bbox[1] < lo - ctx.s) ys.push(lo)
  if (cell.bbox[3] > hi + ctx.s) ys.push(hi)
  return ys.length ? cutAt(ctx, cell, ys) : [cell]
}

/** As linhas da régua dentro de um contorno. */
function rowsWithin(ctx, coords) {
  const { rowW } = ctx
  const [, w0, , w1] = bboxOf(coords)
  const rows = new Map()
  for (let r = ctx.rowAt(w0); r < rowW.length && rowW[r] <= w1; r++) {
    if (r < 0 || rowW[r] < w0) continue
    const segs = insideAtW(coords, rowW[r])
    if (segs.length) rows.set(r, segs)
  }
  return rows
}

/** Junta os blocos pequenos aos vizinhos, sempre que o conjunto cabe. */
function mergeCells(ctx, cells, T) {
  const { capM, estimate, s } = ctx
  // `seen`: os blocos com número abaixo deste já se experimentaram com ele
  let list = cells.map((c, i) => ({ ...c, t: estimate(c.p), uid: i, seen: 0 }))
  let uid = list.length
  for (;;) {
    let merged = null
    const order = [...list].sort((a, b) => a.t - b.t || a.uid - b.uid)
    outer: for (const c of order) {
      // um bocado sem linha própria não é um voo: junta-se mesmo que passe um
      // espaçamento do tecto
      const bare = c.rows.size === 0
      const cap = capM + (bare ? s : 0) + 1e-3
      const cands = []
      for (const x of list) {
        if (x === c || x.uid < c.seen) continue
        if (!bare && ctx.leastS(c.p.len + x.p.len) + ctx.baseS > T) continue
        const box = [
          Math.min(c.bbox[0], x.bbox[0]),
          Math.min(c.bbox[1], x.bbox[1]),
          Math.max(c.bbox[2], x.bbox[2]),
          Math.max(c.bbox[3], x.bbox[3]),
        ]
        if (box[2] - box[0] > cap || box[3] - box[1] > cap) continue
        const len = sharedBorder(c.edges, x.edges, 1e-3)
        if (len > (bare ? EPS_M : MIN_SEG_M)) cands.push({ x, len, box })
      }
      cands.sort((p, q) => q.len - p.len || p.x.uid - q.x.uid)
      for (const { x, box } of cands) {
        const rows = new Map(x.rows)
        for (const [k, segs] of c.rows)
          rows.set(k, rows.has(k) ? joinIntervals([...rows.get(k), ...segs]) : segs)
        const t = estimate(rowTotals(rows, box))
        if (t > T && !bare) continue
        const coords = unionPieces([x.coords, c.coords])
        if (!coords) continue
        merged = { ...cellFrom(coords, rows), t, uid: uid++, seen: 0 }
        list = list.filter((q) => q !== c && q !== x)
        list.push(merged)
        break outer
      }
      c.seen = uid
    }
    // uma apara de menos de 1 m² que não toca em nada não chega a dar uma linha
    if (!merged) return list.filter((c) => c.rows.size > 0 || c.area > 1)
  }
}

/**
 * Junta os blocos que cabem num voo com o tempo verdadeiro e no tecto, dos
 * mais curtos para os mais compridos: a estimativa de mergeCells recusa alguns
 * que cabem, e as metades de splitLong não passaram por ela (#201).
 */
function mergeConfirmed(ctx, { cells, times }, usableS, timesOf) {
  let list = cells.map((c, i) => ({ c, t: times[i] }))
  const refused = new Set()
  const pairOf = (a, b) => {
    if (refused.has(a.c) && refused.has(b.c)) return null
    if (ctx.leastS(a.c.p.len + b.c.p.len) + ctx.baseS > usableS) return null
    const [p, q] = [a.c.bbox, b.c.bbox]
    const box = [
      Math.min(p[0], q[0]),
      Math.min(p[1], q[1]),
      Math.max(p[2], q[2]),
      Math.max(p[3], q[3]),
    ]
    if (Math.max(box[2] - box[0], box[3] - box[1]) > ctx.capM + 1e-3) return null
    return sharedBorder(a.c.edges, b.c.edges, 1e-3) > MIN_SEG_M ? box : null
  }
  let left = MAX_CONFIRMED
  const mergeOne = () => {
    const order = [...list].sort((a, b) => a.t - b.t)
    for (const a of order) {
      for (const b of order) {
        if (left <= 0) return false
        const box = b.t >= a.t && a !== b && pairOf(a, b)
        if (!box) continue
        const coords = unionPieces([a.c.coords, b.c.coords])
        if (!coords) continue
        const rows = rowsWithin(ctx, coords)
        if (ctx.estimate(rowTotals(rows, box)) > MERGE_TRY * usableS) continue
        const c = cellFrom(coords, rows)
        left -= 1
        const t = timesOf([c])?.[0]
        if (!(t <= usableS)) continue
        list = [...list.filter((x) => x !== a && x !== b), { c, t }]
        return true
      }
      refused.add(a.c)
    }
    return false
  }
  while (list.length > 1 && mergeOne());
  return { cells: list.map((x) => x.c), times: list.map((x) => x.t) }
}

/** Parte um bloco em dois a meio das suas linhas; null quando só tem uma. */
function halves(ctx, cell) {
  const ks = [...cell.rows.keys()].sort((a, b) => a - b)
  if (ks.length < 2) return null
  let acc = 0
  let k = ks[ks.length - 1]
  for (const r of ks) {
    acc += cell.rows.get(r).reduce((t, [a, b]) => t + b - a, 0)
    if (acc >= cell.p.len / 2) {
      k = r === ks[ks.length - 1] ? r : r + 1
      break
    }
  }
  return cutAt(ctx, cell, [ctx.cutW(k)])
}

/**
 * O tempo de cada célula tal como se voa (cellFlights).
 * @param {number[][]} ring
 * @param {Array<{ring: number[][], holes?: number[][][]}>} cells
 * @param {CellFlightOptions} opts
 * @returns {number[]|null} segundos por célula; null se alguma não tem plano
 */
export function cellFlightTimes(ring, cells, opts) {
  return cellFlights(ring, cells, opts)?.map((f) => f.timeS) ?? null
}

/**
 * Cada célula tal como se voa: o plano de voo verdadeiro (planArea), com o
 * tempo fixo e o trânsito de uma base no pior canto do rectângulo do bloco,
 * com a zona de descolagem, e o raio do menor círculo que contém a rota.
 * @param {number[][]} ring
 * @param {Array<{ring: number[][], holes?: number[][][]}>} cells
 * @param {CellFlightOptions} opts
 * @returns {Array<{timeS: number, radiusM: number}>|null} null se alguma não tem plano
 */
export function cellFlights(ring, cells, opts) {
  const { planOpts, holes = null, marginSideM = null, zoneRadiusM = 0, fixedS = 0 } = opts
  const plan = planArea(
    ring,
    cells.map((c) => c.ring),
    {
      ...planOpts,
      holes,
      // sem os buracos da célula, planArea procura-os entre os da área
      cellHoles: cells.every((c) => c.holes) ? cells.map((c) => c.holes) : null,
      cellSideM: marginSideM,
    },
  )
  if (!plan || plan.error || !plan.cellPlans) return null
  const v = planOpts.speed > 0 ? planOpts.speed : 10
  const frame = lineFrame(ring[0], planOpts.angleDeg)
  return plan.cellPlans.map((p, i) => {
    const [u0, w0, u1, w1] = bboxOf([cells[i].ring.map(frame.fwd)])
    const first = frame.fwd(p.waypoints[0])
    const last = frame.fwd(p.waypoints[p.waypoints.length - 1])
    let far = 0
    for (const [u, w] of [
      [u0, w0],
      [u1, w0],
      [u1, w1],
      [u0, w1],
    ])
      far = Math.max(
        far,
        Math.hypot(u - first[0], w - first[1]) + Math.hypot(u - last[0], w - last[1]),
      )
    return {
      timeS: (p.stats.flightTimeS ?? 0) + fixedS + (2 * zoneRadiusM + far) / v,
      radiusM: enclosingRadius(p.waypoints),
    }
  })
}

/**
 * Blocos rectangulares alinhados com as linhas de voo. Devolve a mesma forma
 * de buildSquareMosaic (`cells` com `id`, `ring`, `holes`, `row`, `col`,
 * `areaM2`), mais `timesS`, o tempo confirmado de cada bloco; ou `{ error }`:
 * 'invalid', 'too-many-cells' ou 'no-fit' (uma só linha já não cabe numa
 * bateria).
 * @param {number[][]} ring
 * @param {BatteryBlockOptions} opts
 * @returns {any}
 */
export function buildBatteryBlocks(ring, opts) {
  const {
    holes = null,
    usableS,
    zoneRadiusM = 0,
    fixedS = 0,
    marginSideM = null,
    planOpts,
    maxCells = 400,
    squares = null,
    inSight = null,
  } = opts
  let { maxSideM } = opts
  const s = planOpts?.spacingM
  if (!(usableS > 0) || !(maxSideM > 0) || !(s > 0.05)) return { error: 'invalid' }
  const align = computeAlignment(ring, s, planOpts.angleDeg, holes)
  if (!align) return { error: 'invalid' }
  const frame = lineFrame(align.pivot, planOpts.angleDeg)
  // o tecto vale nas duas direcções: um quadrado desse lado tem de se ver inteiro
  const seen = (side) =>
    [
      [0, 0],
      [side, 0],
      [side, side],
      [0, side],
    ].map(frame.inv)
  while (inSight && maxSideM > MIN_CAP_M && !inSight(seen(maxSideM))) maxSideM -= 10
  const closed = (r) => {
    const out = r.map(frame.fwd)
    out.push(out[0])
    return out
  }
  const rings = oriented([closed(ring), ...(holes ?? []).filter((h) => h?.length >= 3).map(closed)])
  const bounds = bboxOf(rings)
  const [, minW, , maxW] = bounds
  const totalArea = planarArea(rings)
  if (!(totalArea > 1)) return { error: 'invalid' }

  // --- as linhas da régua global (computeAlignment), como generateFlightLines
  const wRef = (align.yRef - align.pivot[1]) * M_PER_DEG_LAT
  const wMid = (minW + maxW) / 2
  const kMin = Math.ceil((minW - 0.4 - wRef) / s)
  const kMax = Math.floor((maxW + 0.4 - wRef) / s)
  const nRows = kMax - kMin + 1
  if (!(nRows >= 1) || nRows > 2500) return { error: 'invalid' }
  const vertexW = rings.flatMap((r) => r.slice(0, -1).map((p) => p[1]))
  const rowW = []
  for (let k = kMin; k <= kMax; k++) {
    const w = wRef + k * s
    const near = vertexW.some((x) => Math.abs(x - w) <= 0.4)
    rowW.push(near ? w + (w >= wMid ? -0.6 : 0.6) : w)
  }
  const marginM = planOpts.bufferPct > 0 ? (planOpts.bufferPct / 100) * ((marginSideM ?? 0) / 2) : 0
  // reentrâncias e buracos: onde pode compensar mudar de faixas
  const corners = []
  rings.forEach((r, i) => {
    const pts = r.slice(0, -1)
    pts.forEach((p, k) => {
      const q = pts[(k + pts.length - 1) % pts.length]
      const n = pts[(k + 1) % pts.length]
      const turn = (p[0] - q[0]) * (n[1] - p[1]) - (p[1] - q[1]) * (n[0] - p[0])
      corners.push([p[0], p[1], i > 0 || turn < 0])
    })
  })
  const v = planOpts.speed > 0 ? planOpts.speed : 10
  const passes = planOpts.crosshatch ? (planOpts.includeNadir ? 3 : 2) : 1
  const ctx = {
    rings,
    ringBoxes: rings.map((r) => bboxOf([r])),
    inside: boxInsideTester(rings),
    bounds,
    rowSegs: rowW.map((w) => insideAtW(rings, w)),
    rowW,
    s,
    minW,
    maxW,
    capM: maxSideM,
    // o tecto através das linhas: baixa quando um bordo o faz passar
    capW: maxSideM,
    usableS,
    // linhas percorridas na procura (MAX_WORK) e as partes já resolvidas
    work: 0,
    memo: new Map(),
    // cortar também pela linha onde cada voo começa (stripCells), e se há
    // alguma por onde não se cortou
    cutStarts: false,
    uncutStarts: false,
    /** o menor tempo possível para `len` metros de linhas, sem viragens */
    leastS: (len) => (len * passes) / v,
    baseS: fixedS + (2 * zoneRadiusM) / v,
    corners,
    estimate: timeModel({ planOpts, marginM, zoneRadiusM, fixedS }),
    /** o corte antes da linha `r`: a meio das duas */
    cutW: (r) => wRef + (kMin + r - 0.5) * s,
    rowAt: (w) => Math.max(0, Math.floor((w - wRef) / s - kMin)),
  }
  const reflexRows = [
    ...new Set(
      corners
        .filter((c) => c[2])
        .map(([, w]) => Math.round((w - wRef) / s - kMin + 0.5))
        .filter((r) => r > 0 && r < nRows),
    ),
  ].sort((a, b) => a - b)
  const cutEvery = Math.max(1, Math.ceil(reflexRows.length / MAX_PART_CUTS))
  const partCuts = reflexRows.filter((_, i) => i % cutEvery === 0)

  const build = (T) => {
    ctx.work = 0
    ctx.memo.clear()
    const { parts, cost } = bestParts(ctx, 0, nRows, T, partCuts, partCuts.length > 3 ? 2 : 1)
    if (!(cost < Infinity)) return null
    const cells = []
    parts.forEach((part) => {
      part.strips.forEach((strip, i) => {
        const outer = { left: i === 0, right: i === part.strips.length - 1 }
        for (const c of stripCells(ctx, part, strip, T, outer)) cells.push(c)
      })
    })
    return mergeCells(ctx, cells, T)
  }
  const toLonLat = (r) => r.slice(0, -1).map(frame.inv)
  const view = (cells) =>
    cells.map((c) => ({ ring: toLonLat(c.coords[0]), holes: c.coords.slice(1).map(toLonLat) }))
  // um bloco que não muda de uma volta para a outra não se planeia outra vez
  const known = new Map()
  const timesOf = (cells) => {
    const keys = cells.map((c) =>
      c.coords.map((r) => r.map((p) => p.map((x) => x.toFixed(2)))).join(),
    )
    const fresh = cells.filter((_, i) => !known.has(keys[i]))
    if (fresh.length) {
      const times = cellFlightTimes(ring, view(fresh), opts)
      if (!times) return null
      fresh.forEach((c, i) => known.set(keys[cells.indexOf(c)], times[i]))
    }
    return keys.map((k) => known.get(k))
  }

  const widest = (cells) =>
    Math.max(...cells.map((c) => Math.max(c.bbox[2] - c.bbox[0], c.bbox[3] - c.bbox[1])))
  const search = () => {
    let best = null
    let factor = 1
    ctx.capW = maxSideM
    for (let i = 0; i < (best ? 3 : 8); i++) {
      const cells = build(usableS * factor)
      if (!cells) break
      // um braço que acaba entre duas linhas pode passar do tecto
      if (ctx.capW > maxSideM - 2 * s && cells.some((c) => c.bbox[3] - c.bbox[1] > maxSideM + 1)) {
        ctx.capW -= s
        i -= 1
        continue
      }
      const limit = best ? best.cells.length - 1 : Infinity
      if (cells.length > limit) break
      if (cells.length > maxCells) return { count: cells.length }
      const times = timesOf(cells)
      if (!times) break
      const worst = Math.max(...times) / usableS
      if (worst <= 1) {
        best = { cells, times }
        break
      }
      // o que não cabe parte-se em dois; a volta seguinte tenta sem isso
      const fixedCells = splitLong(ctx, cells, times, usableS, limit, timesOf)
      if (fixedCells) best = fixedCells
      factor *= Math.max(0.9, 0.995 / worst)
    }
    // (com um bloco para lá do tecto, um voo a menos trocava os quadrados por ele)
    return best && widest(best.cells) <= maxSideM + 1
      ? mergeConfirmed(ctx, best, usableS, timesOf)
      : best
  }

  let best = null
  try {
    const first = search()
    if (first?.count) return { error: 'too-many-cells', count: first.count }
    best = first
    // nenhum dos dois cortes ganha sempre: fica o de menos voos, e em empate o
    // que já servia os projectos gravados (#201)
    if (ctx.uncutStarts && !(best?.cells.length === 1)) {
      ctx.cutStarts = true
      const other = search()
      if (other?.cells && widest(other.cells) <= maxSideM + 1)
        if (!best || other.cells.length < best.cells.length) best = other
    }
    if (squares && (!best || squares.length < best.cells.length - 1)) {
      const cells = squares.map((c) => {
        const coords = oriented([closed(c.ring), ...(c.holes ?? []).map(closed)])
        return cellFrom(coords, rowsWithin(ctx, coords))
      })
      const limit = best ? best.cells.length - 1 : Infinity
      const times = timesOf(cells)
      const split = times && splitLong(ctx, cells, times, usableS, limit, timesOf)
      if (split && widest(split.cells) <= maxSideM + 1)
        best = mergeConfirmed(ctx, split, usableS, timesOf)
    }
  } catch {
    return { error: 'invalid' }
  }
  if (!best) return { error: 'no-fit' }
  // um bocado sem linhas pode levar um bloco um espaçamento para lá do tecto
  if (inSight && !view(best.cells).every((c) => inSight(c.ring))) return { error: 'no-fit' }
  return numbered(best, { view, maxSideM, angleDeg: planOpts.angleDeg })
}

/** Os blocos acima do tempo útil partidos em dois, enquanto couber em `limit`. */
function splitLong(ctx, cells, times, usableS, limit, timesOf) {
  let list = cells
  let t = times
  for (let i = 0; i < 4; i++) {
    const next = []
    let changed = false
    list.forEach((c, k) => {
      const two = t[k] > usableS ? halves(ctx, c) : null
      if (two) {
        changed = true
        next.push(...two)
      } else next.push(c)
    })
    if (!changed || next.length > limit) return null
    list = next
    t = timesOf(list)
    if (!t) return null
    if (Math.max(...t) <= usableS) return { cells: list, times: t }
  }
  return null
}

/** Numeração em serpentina: faixa a faixa, sentido alternado. */
function numbered({ cells, times }, { view, maxSideM, angleDeg }) {
  const items = cells.map((c, i) => ({
    c,
    t: times[i],
    u: (c.bbox[0] + c.bbox[2]) / 2,
    w: (c.bbox[1] + c.bbox[3]) / 2,
    half: (c.bbox[2] - c.bbox[0]) / 2,
  }))
  // colunas: os blocos cujo centro cai na mesma faixa de u
  const sorted = [...items].sort((a, b) => a.u - b.u || a.w - b.w)
  const cols = []
  for (const it of sorted) {
    const col = cols[cols.length - 1]
    if (col && it.u - col.u < Math.max(col.half, 1)) col.list.push(it)
    else cols.push({ u: it.u, half: it.half, list: [it] })
  }
  const ordered = cols.flatMap((col, i) => {
    col.list.sort((a, b) => (i % 2 === 0 ? a.w - b.w : b.w - a.w) || a.u - b.u)
    return col.list.map((it, j) => ({
      ...it,
      row: i,
      col: i % 2 === 0 ? j : col.list.length - 1 - j,
    }))
  })
  const shapes = view(ordered.map((x) => x.c))
  return {
    shape: /** @type {'rect'} */ ('rect'),
    sideM: maxSideM,
    orientationDeg: ((angleDeg % 180) + 180) % 180,
    cells: ordered.map((x, i) => ({
      id: i + 1,
      ...shapes[i],
      row: x.row,
      col: x.col,
      areaM2: x.c.area,
      alongM: x.c.bbox[2] - x.c.bbox[0],
      acrossM: x.c.bbox[3] - x.c.bbox[1],
    })),
    timesS: ordered.map((x) => x.t),
  }
}

/** Quanto os voos diferem entre si: o desvio-padrão em fracção do tempo útil. */
function unevenness(times, usableS) {
  const mean = times.reduce((a, b) => a + b, 0) / times.length
  return Math.sqrt(times.reduce((a, b) => a + (b - mean) ** 2, 0) / times.length) / usableS
}

/**
 * A divisão por bateria: os blocos rectangulares ou os quadrados, a que tiver
 * menos voos com todos eles dentro do tempo útil. Em empate, os rectângulos só
 * quando os seus voos são mais iguais entre si.
 * @param {number[][]} ring
 * @param {any} squares o resultado de buildSquareMosaic com o lado por bateria
 * @param {BatteryBlockOptions} opts
 * @returns {any} o mosaico escolhido, com `shape` 'rect' ou 'square'
 */
export function chooseBatteryMosaic(ring, squares, opts) {
  const n = Array.isArray(squares?.cells) ? squares.cells.length : null
  const same = { ...squares, shape: /** @type {'square'} */ ('square') }
  // com os quadrados, que servem de ponto de partida quando não cabem no tempo
  // útil: parti-los em dois pode dar menos voos do que os blocos
  const rect = buildBatteryBlocks(ring, { ...opts, squares: n === null ? null : squares.cells })
  const m = rect.cells?.length ?? Infinity
  if (n === null) return rect.cells ? rect : same
  if (m < n) return rect
  // o lado dos quadrados sai de uma fórmula: só contam se couberem de facto
  const times = cellFlightTimes(ring, squares.cells, opts)
  if (!times || Math.max(...times) > opts.usableS) return rect.cells ? rect : same
  if (m > n) return same
  return unevenness(rect.timesS, opts.usableS) < unevenness(times, opts.usableS) - 0.005
    ? rect
    : same
}

/**
 * A divisão por bateria usa os blocos rectangulares? Não num projecto gravado
 * com os quadrados (`split.mosaic` 2), que mantém a divisão que tinha, nem
 * com a orientação escolhida à mão, nem no magnetómetro, em que cada bloco
 * leva as suas linhas de controlo (extraControlColumns) e o corte certo é o
 * modo «Blocos».
 * @param {{mode?: string, mosaic?: number, tileOrientationAuto?: boolean}} split
 * @param {boolean} [lineSurvey]
 */
export function usesBatteryBlocks(split, lineSurvey = false) {
  return (
    split?.mode === 'battery' &&
    Number(split.mosaic) >= BATTERY_BLOCKS_VERSION &&
    split.tileOrientationAuto !== false &&
    !lineSurvey
  )
}

/**
 * O mosaico da divisão em voos: `squares` tal como veio, ou, no modo
 * «Bateria», o melhor dos dois (chooseBatteryMosaic), com a folga por voo
 * descontada no tempo útil.
 * @param {number[][]} ring
 * @param {any} squares
 * @param {BatteryBlockOptions & {split: any, lineSurvey?: boolean}} opts
 */
export function batteryMosaic(ring, squares, { split, lineSurvey = false, ...opts }) {
  return usesBatteryBlocks(split, lineSurvey) && opts.usableS > 0
    ? chooseBatteryMosaic(ring, squares, {
        ...opts,
        usableS: opts.usableS / (1 + slackPctOf(split) / 100),
      })
    : squares
}
