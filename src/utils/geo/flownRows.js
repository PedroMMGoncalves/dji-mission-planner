/**
 * As linhas que faltam voar quando parte da área já se voou (fixedFlights.js): as
 * passagens da área, na mesma grelha, menos os troços voados. Junto de um troço voado a
 * passagem nova entra nele o que duas faixas vizinhas partilham (STRIP_OVERLAP_M para
 * cada lado do limite, cutIntoStrips), e ao lado de linhas voadas repetem-se as que cada
 * voo repete do anterior (splitIntoBlocks). As linhas de controlo só cruzam o que falta.
 *
 * Tudo no referencial rodado, em que as linhas são horizontais. Lógica pura.
 */
import * as turf from '@turf/turf'
import { M_PER_DEG_LAT, metersPerDegLon } from '../units.js'
import {
  EDGE_BAND_DEG,
  FLOWN_END_FRAC,
  FLOWN_END_M,
  FLOWN_ROW_FRAC,
  FLOWN_ROW_MAX_FRAC,
  FLOWN_ROW_MIN_M,
  GRID_MARGIN_MAX_K,
  MIN_SEGMENT_M,
} from '../../mission/limits/geometry.js'
import {
  CONTROL_END_MARGIN_M,
  CONTROL_MIN_M,
  CONTROL_SAME_COLUMN_M,
  LANE_GAP_K,
  STRIP_OVERLAP_M,
} from '../../mission/limits/controlLines.js'

/**
 * A grelha dos voos fixos: o pivô da rotação, a altura da primeira linha, o passo, a
 * latitude (rodada) em que se mede o espaçamento do controlo e a posição da primeira
 * linha de controlo.
 * @typedef {{pivot: number[], yRef: number, latStep: number, midLat: number,
 *   xRef: number, cuts?: number[][]}} FlownFrame `cuts`: os limites das faixas (cutIntoStrips)
 */
/**
 * @typedef {{frame: FlownFrame, lines: number[][][], columns: number[][][],
 *   repeat: number}} Flown `lines` e `columns`: o troço útil das linhas do levantamento e
 *   das de controlo voadas, em [lon, lat]; `repeat`: quantas linhas um voo repete do vizinho
 */

/**
 * As posições de uma grelha entre `lo` e `hi`: as dela e, na ponta em que a última fica a
 * mais de `maxK` passos do limite, mais uma a dois terços dessa margem.
 * @param {number} lo
 * @param {number} hi
 * @param {number} ref uma posição da grelha
 * @param {number} step
 * @param {number} maxK
 */
export function anchoredPositions(lo, hi, ref, step, maxK) {
  // (uma linha em cima do limite conta: sweepArea puxa-a para dentro)
  const from = Math.ceil((lo - EDGE_BAND_DEG - ref) / step)
  const to = Math.floor((hi + EDGE_BAND_DEG - ref) / step)
  const out = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ref + (from + i) * step)
  if (out.length === 0) return [(lo + hi) / 2]
  const below = out[0] - lo
  const above = hi - out[out.length - 1]
  if (below > maxK * step) out.unshift(lo + below / 3)
  if (above > maxK * step) out.push(hi - above / 3)
  return out
}

/** As linhas da área na grelha dos voos fixos. */
export const anchoredRows = (minY, maxY, { yRef, latStep }) =>
  anchoredPositions(minY, maxY, yRef, latStep, GRID_MARGIN_MAX_K)

/** Junta intervalos que se tocam. */
function merged(list) {
  const out = []
  for (const [a, b] of [...list].sort((p, q) => p[0] - q[0])) {
    const last = out[out.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

/** Os troços voados, rodados com a área: [{y, a, b}]. */
function turned(lines, { pivot, delta }) {
  if (!lines.length) return []
  const flat = turf.transformRotate(turf.multiPoint(lines.flat()), delta, { pivot })
  const pts = flat.geometry.coordinates
  return lines.map((_, i) => [pts[2 * i], pts[2 * i + 1]])
}

/**
 * As passagens que faltam voar.
 * @param {{grid: Array<[number, number[][]]>, extras: Array<[number, number[][]]>}} rows as
 *   da área toda
 * @param {Flown} flown
 * @param {{pivot: number[], delta: number, latStep: number, midLat: number}} o
 * @returns {{grid: Array<[number, number[][]]>, extras: Array<[number, number[][]]>,
 *   seams: Seam[]}}
 * @typedef {{y: number, lo: number, hi: number, side: number}} Seam o que uma passagem nova
 *   partilha com o troço voado em que entra
 */
export function rowsLeft({ grid, extras }, flown, { pivot, delta, latStep, midLat }) {
  const perM = 1 / metersPerDegLon(midLat)
  const stepM = latStep * M_PER_DEG_LAT
  const tol = Math.min(
    FLOWN_ROW_MAX_FRAC * stepM,
    Math.max(FLOWN_ROW_MIN_M, FLOWN_ROW_FRAC * stepM),
  )
  const cores = turned(flown.lines, { pivot, delta }).map(([a, b]) => ({
    y: (a[1] + b[1]) / 2,
    x0: Math.min(a[0], b[0]),
    x1: Math.max(a[0], b[0]),
  }))
  const flownAt = (y, withinM) =>
    merged(
      cores.filter((c) => Math.abs(c.y - y) * M_PER_DEG_LAT <= withinM).map((c) => [c.x0, c.x1]),
    )
  // junto de um troço voado, o que lhe passa da ponta em menos do que isto fica-lhe ao alcance
  const minX = MIN_SEGMENT_M * perM
  const minSeamX = Math.max(MIN_SEGMENT_M, Math.min(FLOWN_END_M, FLOWN_END_FRAC * stepM)) * perM
  const overlap = 2 * STRIP_OVERLAP_M * perM
  const shortest = CONTROL_MIN_M * perM
  /** @type {Seam[]} */
  const seams = []
  /** O que falta de uma passagem, com o que partilha com o voado. */
  const left = (y, segs, done) => {
    const out = []
    for (const [a, b] of segs) {
      let from = a
      const free = []
      for (const [f0, f1] of done) {
        if (f1 <= from) continue
        if (f0 >= b) break
        if (f0 > from) free.push([from, f0])
        from = Math.max(from, f1)
      }
      if (from < b) free.push([from, b])
      for (const [p, q] of free) {
        if (q - p < (p > a || q < b ? minSeamX : minX)) continue
        // o voado que cada ponta toca, dentro da passagem da área
        const before = p > a ? done.find((f) => Math.abs(f[1] - p) < 1e-12) : null
        const after = q < b ? done.find((f) => Math.abs(f[0] - q) < 1e-12) : null
        const sides = (before ? 1 : 0) + (after ? 1 : 0)
        const grow = sides ? Math.max(overlap, (shortest - (q - p)) / sides) : 0
        const lo = before ? Math.max(a, before[0], p - grow) : p
        const hi = after ? Math.min(b, after[1], q + grow) : q
        if (before) seams.push({ y, lo, hi: p, side: -1 })
        if (after) seams.push({ y, lo: q, hi, side: 1 })
        out.push([lo, hi])
      }
    }
    return merged(out)
  }
  const done = grid.map(([y]) => flownAt(y, tol))
  const rest = grid.map(([y, segs], i) => left(y, segs, done[i]))
  // as linhas voadas ao lado das que faltam, que o voo novo repete
  const again = rest.map(() => /** @type {number[][]} */ ([]))
  for (let k = 1; k <= flown.repeat; k++)
    rest.forEach((segs, i) => {
      for (const j of [i - k, i + k]) {
        if (!grid[j]) continue
        for (const [a, b] of segs)
          for (const [f0, f1] of done[j]) {
            const p = Math.max(a, f0)
            const q = Math.min(b, f1)
            // (na área de agora, que pode já não chegar lá)
            for (const [s0, s1] of grid[j][1]) {
              const seg = [Math.max(p, s0), Math.min(q, s1)]
              if (seg[1] - seg[0] >= shortest) again[j].push(seg)
            }
          }
      }
    })
  // uma linha a mais entre duas (missingRows) só falta onde nem ela nem as duas se voaram
  const beside = extras.map(([y]) => flownAt(y, FLOWN_ROW_MIN_M + stepM / 2))
  return {
    grid: grid.map(([y], i) => [y, merged([...rest[i], ...again[i]])]),
    extras: extras
      .map(([y, segs], i) => /** @type {[number, number[][]]} */ ([y, left(y, segs, beside[i])]))
      .filter(([, segs]) => segs.length > 0),
    seams,
  }
}

/**
 * As linhas de controlo do que falta: a malha dos voos fixos nas passagens que faltam, por
 * troços contíguos, as colunas voadas que cruzam as duas partes de uma junta, e uma onde
 * nenhuma o faz: é ela que liga os voos novos aos voados.
 * @param {Array<[number, number[][]]>} rows as passagens que faltam, por ordem
 * @param {number[]} xs a malha
 * @param {{flown: Flown, seams: Seam[], pivot: number[], delta: number, latStep: number,
 *   midLat: number}} o
 * @returns {Array<{x: number, runs: number[][]}>} `runs`: a primeira e a última passagem
 *   que cada troço cruza
 */
export function columnsLeft(rows, xs, { flown, seams, pivot, delta, latStep, midLat }) {
  const perM = 1 / metersPerDegLon(midLat)
  const margin = CONTROL_END_MARGIN_M * perM
  const crosses = (list, x) => list.some(([a, b]) => x >= a + margin && x <= b - margin)
  /** Os troços contíguos de uma lista de alturas. */
  const runsOf = (ys) => {
    const out = []
    for (const y of ys) {
      const last = out[out.length - 1]
      if (last && y - last[last.length - 1] <= LANE_GAP_K * latStep) last.push(y)
      else out.push([y])
    }
    return out.filter((r) => r.length >= 2).map((r) => [r[0], r[r.length - 1]])
  }
  /** @type {Array<{x: number, runs: number[][]}>} */
  const out = xs.map((x) => ({
    x,
    runs: runsOf(rows.filter(([, list]) => crosses(list, x)).map(([y]) => y)),
  }))
  const inSeam = (s, x) => x >= s.lo + margin && x <= s.hi - margin
  const seamYs = (list, x) =>
    [...new Set(list.filter((s) => inSeam(s, x)).map((s) => s.y))].sort((a, b) => a - b)
  const same = CONTROL_SAME_COLUMN_M * perM
  const add = (x, runs) => {
    if (runs.length && !out.some((c) => Math.abs(c.x - x) < same)) out.push({ x, runs })
  }
  for (const [a, b] of turned(flown.columns, { pivot, delta }))
    add((a[0] + b[0]) / 2, runsOf(seamYs(seams, (a[0] + b[0]) / 2)))
  // as juntas por ligar, uma a uma: as passagens seguidas do mesmo lado
  for (const side of [-1, 1]) {
    const list = seams.filter((s) => s.side === side).sort((p, q) => p.y - q.y || p.lo - q.lo)
    /** @type {Seam[][]} */
    const chains = []
    for (const s of list) {
      const near = chains.find((c) => {
        const last = c[c.length - 1]
        return (
          s.y > last.y &&
          s.y - last.y <= LANE_GAP_K * latStep &&
          Math.min(s.hi, last.hi) - Math.max(s.lo, last.lo) > 2 * margin
        )
      })
      if (near) near.push(s)
      else chains.push([s])
    }
    for (const chain of chains) {
      if (chain.length < 2) continue
      const linked = out.some((c) => {
        const ys = seamYs(chain, c.x)
        return c.runs.some(([a, b]) => ys.filter((y) => y >= a && y <= b).length >= 2)
      })
      if (linked) continue
      // o troço mais comprido da junta que uma coluna cruza
      let best = /** @type {{n: number, x: number, ys: number[]}|null} */ (null)
      chain.forEach((s, i) => {
        let [lo, hi] = [s.lo + margin, s.hi - margin]
        const ys = [s.y]
        for (const t of chain.slice(i + 1)) {
          const [l, h] = [Math.max(lo, t.lo + margin), Math.min(hi, t.hi - margin)]
          if (h < l) break
          ;[lo, hi] = [l, h]
          ys.push(t.y)
        }
        if (hi >= lo && ys.length > (best?.n ?? 1)) best = { n: ys.length, x: (lo + hi) / 2, ys }
      })
      if (best) add(best.x, runsOf(best.ys))
    }
  }
  return out.filter((c) => c.runs.length > 0)
}

/**
 * A parte do comprimento de uma linha que já se voou, e a linha voada que mais a cobre.
 * @param {number[][]} seg o troço útil, em [lon, lat]
 * @param {Flown} flown
 * @returns {{share: number, at: number|null}}
 */
export function flownRowShare([a, b], { lines, frame }) {
  const kx = metersPerDegLon(a[1])
  const xy = (p) => [(p[0] - a[0]) * kx, (p[1] - a[1]) * M_PER_DEG_LAT]
  const e = xy(b)
  const len = Math.hypot(e[0], e[1])
  if (!(len > 0)) return { share: 0, at: null }
  const u = [e[0] / len, e[1] / len]
  const tol = Math.min(
    FLOWN_ROW_MAX_FRAC * frame.latStep * M_PER_DEG_LAT,
    Math.max(FLOWN_ROW_MIN_M, FLOWN_ROW_FRAC * frame.latStep * M_PER_DEG_LAT),
  )
  const spans = []
  let at = null
  let most = 0
  lines.forEach((l, i) => {
    const [p, q] = l.map(xy)
    const off = (v) => Math.abs(v[0] * u[1] - v[1] * u[0])
    if (off(p) > tol || off(q) > tol) return
    const t = [p, q].map((v) => v[0] * u[0] + v[1] * u[1])
    const span = [Math.max(0, Math.min(...t)), Math.min(len, Math.max(...t))]
    if (span[1] <= span[0]) return
    spans.push(span)
    if (span[1] - span[0] > most) {
      most = span[1] - span[0]
      at = i
    }
  })
  const covered = merged(spans).reduce((m, [p, q]) => m + q - p, 0)
  return { share: covered / len, at }
}
