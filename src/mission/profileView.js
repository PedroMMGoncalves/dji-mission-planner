/**
 * O perfil de elevação visto de perto: as linhas de cada voo, a janela que se vê (a rota
 * toda, uma linha ou o que se aproximou), as amostras para o desenho e o que está abaixo do
 * que se pediu. As distâncias são as do percurso (buildProfile). Lógica pura.
 */
import { CLEARANCE_WARN_M, LOW_FLIGHT_SLACK_M } from './limits/preflight.js'
import { PROFILE_MARGIN, PROFILE_MIN_WINDOW_M, PROFILE_JUMP_M } from './limits/interface.js'

/** @typedef {{from: number, to: number}} Range um troço do percurso (m) */
/** @typedef {Range & {n: number, control: boolean}} ProfileLine `n` conta do 1, à parte nas de controlo */

/**
 * As linhas dos voos dados, pela ordem de voo. Vazio se algum não diz as suas: não se
 * adivinha pela forma da rota o que é linha e o que é ligação.
 * @param {Array<{waypoints: number[][], perLine?: number[]|null, perLink?: number[]|null,
 *   lineCount?: number, controlFrom?: number|null}>} flights
 * @param {Array<{d: number}>} nodes os vértices do perfil, um por waypoint
 * @returns {ProfileLine[]}
 */
export function profileLines(flights, nodes) {
  const total = flights.reduce((n, f) => n + f.waypoints.length, 0)
  if (!flights.length || total !== nodes.length) return []
  /** @type {ProfileLine[]} */
  const out = []
  let start = 0
  let [survey, control] = [0, 0]
  for (const f of flights) {
    const counts = f.perLine?.length
      ? f.perLine
      : f.lineCount > 0 && f.waypoints.length === 2 * f.lineCount
        ? new Array(f.lineCount).fill(2)
        : null
    if (!counts || counts.reduce((a, b) => a + b, 0) > f.waypoints.length) return []
    let at = start
    counts.forEach((n, i) => {
      const first = at + (f.perLink?.[i] ?? 0)
      at += n
      if (at - 1 <= first) return
      const isControl = Number.isInteger(f.controlFrom) && i >= f.controlFrom
      out.push({
        from: nodes[first].d,
        to: nodes[at - 1].d,
        n: isControl ? ++control : ++survey,
        control: isControl,
      })
    })
    start += f.waypoints.length
  }
  return out
}

/**
 * Abaixo de que altura ao terreno se assinala: a pedida menos a tolerância, com a folga da
 * amostragem, ou a do aviso do preflight sem altura pedida.
 * @param {{heightM: number, toleranceM: number}|null} target
 */
export const lowLimitM = (target) =>
  target ? Math.max(0, target.heightM - target.toleranceM - LOW_FLIGHT_SLACK_M) : CLEARANCE_WARN_M

/** A menor altura ao terreno num troço. */
export function lowestIn(samples, { from, to }) {
  let low = null
  for (const s of samples) {
    if (s.d < from || s.ground == null) continue
    if (s.d > to) break
    const agl = s.alt - s.ground
    if (!low || agl < low.agl) low = { d: s.d, alt: s.alt, ground: s.ground, agl }
  }
  return low
}

/** Um troço dentro do percurso, com o comprimento mínimo de uma janela. */
export function clampRange({ from, to }, totalM) {
  const len = Math.min(totalM, Math.max(PROFILE_MIN_WINDOW_M, to - from))
  const mid = (from + to) / 2
  const start = Math.min(Math.max(0, mid - len / 2), totalM - len)
  return { from: start, to: start + len }
}

/** Aproxima (`factor` < 1) ou afasta, com `at` parado no ecrã. */
export function zoomRange({ from, to }, factor, at, totalM) {
  const len = Math.min(totalM, Math.max(PROFILE_MIN_WINDOW_M, (to - from) * factor))
  const t = to > from ? (at - from) / (to - from) : 0.5
  const start = Math.min(Math.max(0, at - t * len), totalM - len)
  return { from: start, to: start + len }
}

/** A linha com um pouco do que está antes e depois. */
export const lineRange = (line, totalM) => {
  const m = (line.to - line.from) * PROFILE_MARGIN
  return clampRange({ from: line.from - m, to: line.to + m }, totalM)
}

/** À volta do ponto mais baixo: a linha dele, ou uns metros para cada lado. */
export function lowestRange(low, lines, totalM) {
  const line = lines.find((l) => low.d >= l.from && low.d <= l.to)
  return line
    ? lineRange(line, totalM)
    : clampRange({ from: low.d - PROFILE_JUMP_M, to: low.d + PROFILE_JUMP_M }, totalM)
}

/** A linha que enche a janela, ou -1 (a rota toda, ou aproximado a meio de várias). */
export function lineInView(lines, { from, to }) {
  const mid = (from + to) / 2
  const i = lines.findIndex((l) => mid >= l.from && mid <= l.to)
  if (i < 0) return -1
  const shown = Math.min(to, lines[i].to) - Math.max(from, lines[i].from)
  return shown >= (to - from) * 0.6 ? i : -1
}

/** A amostra mais próxima de `d`, para a leitura. */
export function sampleAt(samples, d) {
  let [lo, hi] = [0, samples.length - 1]
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (samples[mid].d < d) lo = mid
    else hi = mid
  }
  const [a, b] = [samples[lo], samples[hi]]
  if (!a || !b) return a ?? b ?? null
  const near = d - a.d <= b.d - d ? a : b
  return near.alt == null ? null : near
}

/**
 * As amostras de uma janela para desenhar: todas, ou, se forem mais do que o desenho mostra,
 * a mais baixa e a mais alta de cada coluna — a folga mínima nunca se perde. Uma de cada lado
 * leva o traço até à borda. As falhas (sem relevo, saltos entre voos) ficam.
 */
export function drawSamples(samples, { from, to }, columns) {
  let a = samples.findIndex((s) => s.d >= from)
  if (a < 0) return []
  let b = samples.length - 1
  while (b > a && samples[b].d > to) b -= 1
  a = Math.max(0, a - 1)
  b = Math.min(samples.length - 1, b + 1)
  const seen = samples.slice(a, b + 1)
  if (seen.length <= columns * 3) return seen
  const out = [seen[0]]
  const width = (to - from) / columns
  let bucket = []
  let column = -1
  const flush = () => {
    if (!bucket.length) return
    const agl = (s) => s.alt - s.ground
    const low = bucket.reduce((m, s) => (agl(s) < agl(m) ? s : m))
    const high = bucket.reduce((m, s) => (agl(s) > agl(m) ? s : m))
    out.push(...(low === high ? [low] : low.d <= high.d ? [low, high] : [high, low]))
    bucket = []
  }
  for (const s of seen.slice(1, -1)) {
    const c = Math.floor((s.d - from) / width)
    if (s.ground == null) {
      flush()
      out.push(s)
      continue
    }
    if (c !== column) flush()
    column = c
    bucket.push(s)
  }
  flush()
  out.push(seen[seen.length - 1])
  return out
}
