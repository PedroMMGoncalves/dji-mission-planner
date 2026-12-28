/**
 * Os cantos para dentro de uma face: onde a câmara tem de rodar mais do que a sobreposição
 * deixa entre duas fotografias, e o que da parede fica por ver. Em metros, num plano local.
 */
import { FACE_COVER_REACH, FACE_COVER_SAMPLES, FACE_COVER_STEP_M } from '../mission/limits/modes.js'

const DEG = 180 / Math.PI
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
/** A diferença entre dois rumos, em [−180, 180[. */
const turnDeg = (a, b) => ((((b - a + 180) % 360) + 360) % 360) - 180
const bearing = (p, q) => Math.atan2(q[0] - p[0], q[1] - p[1]) * DEG

/**
 * Uma polilinha pelo comprimento: o ponto a `s` metros do início e o pedaço entre dois.
 * @param {number[][]} line
 */
function measured(line) {
  const at = [0]
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + dist(line[i - 1], line[i]))
  const length = at[at.length - 1]
  const point = (s) => {
    let i = 1
    while (i < line.length - 1 && at[i] < s) i++
    const len = at[i] - at[i - 1]
    const t = len > 0 ? Math.max(0, Math.min(1, (s - at[i - 1]) / len)) : 0
    const [p, q] = [line[i - 1], line[i]]
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
  }
  const part = (a, b) => [
    point(a),
    ...line.filter((_, i) => at[i] > a + 1e-6 && at[i] < b - 1e-6),
    point(b),
  ]
  return { at, length, point, part }
}

/**
 * Onde a aeronave está, a partir de `s`, a `stepM` em linha recta do ponto de `s`: do lado de
 * dentro de um canto a corda é mais curta do que o caminho. null se a linha acaba antes.
 */
function chordFrom({ length, point }, s, stepM, dir) {
  const from = point(s)
  const end = dir > 0 ? length - s : s
  if (dist(from, point(s + dir * end)) < stepM && end < 3 * stepM) return null
  let [lo, hi] = [0, stepM]
  while (hi < end && dist(from, point(s + dir * hi)) < stepM) [lo, hi] = [hi, hi + stepM / 4]
  hi = Math.min(hi, end)
  if (dist(from, point(s + dir * hi)) < stepM) return null
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2
    if (dist(from, point(s + dir * mid)) < stepM) lo = mid
    else hi = mid
  }
  return s + dir * hi
}

/**
 * As rotações da câmara em redor dos cantos para dentro: à volta de cada vértice, as posições
 * a `stepM` umas das outras com o rumo a rodar por igual, `maxStepDeg` de cada vez. Entre
 * elas a face fotografa-se como sempre. Dois cantos cujas rotações se tocam fazem-se numa.
 * Onde a linha não chega para todos os passos, fazem-se os que cabem.
 * @param {number[][]} line a linha afastada, em metros
 * @param {{left: boolean, stepM: number, maxStepDeg: number}} o `left`: voa-se à esquerda
 * @returns {{turns: Array<{from: number, to: number, pts: number[][], headings: number[]}>,
 *   length: number, part: (a: number, b: number) => number[][]}}
 */
export function innerCornerTurns(line, { left, stepM, maxStepDeg }) {
  const path = measured(line)
  const { at, length, point, part } = path
  const segs = line.slice(1).map((q, i) => bearing(line[i], q))
  // o rumo cresce para a direita: à esquerda da face, vira-se para a esquerda no canto
  const corners = segs
    .slice(1)
    .map((b, i) => ({ s: at[i + 1], deg: turnDeg(segs[i], b) }))
    .filter(({ deg }) => (left ? deg < -0.5 : deg > 0.5))
  const headingAt = (s, side) => {
    let i = 0
    while (i < segs.length - 1 && at[i + 1] < s + side * 1e-6) i++
    return segs[i] + (left ? 90 : -90)
  }
  const around = (list) => {
    const deg = list.reduce((sum, c) => sum + c.deg, 0)
    const centre = (list[0].s + list[list.length - 1].s) / 2
    const half = Math.max(1, Math.ceil(Math.abs(deg) / maxStepDeg / 2 - 1e-9))
    const walk = (dir, n) => {
      const out = []
      let s = centre
      while (out.length < n) {
        const next = chordFrom(path, s, stepM, dir)
        if (next == null) break
        out.push((s = next))
      }
      return out
    }
    // o que falta de um lado faz-se do outro
    let before = walk(-1, half)
    const after = walk(1, 2 * half - before.length)
    if (after.length < half) before = walk(-1, 2 * half - after.length)
    const stops = [...before.reverse(), centre, ...after]
    return { list, stops, from: stops[0], to: stops[stops.length - 1] }
  }
  let groups = corners.map((c) => around([c]))
  for (let i = 1; i < groups.length;) {
    if (groups[i].from - groups[i - 1].to >= stepM) i++
    else {
      const joined = around([...groups[i - 1].list, ...groups[i].list])
      groups = [...groups.slice(0, i - 1), joined, ...groups.slice(i + 1)]
      i = Math.max(1, i - 1)
    }
  }
  const turns = groups
    // (uma curva suave roda dentro do passo de sempre)
    .filter((g) => Math.abs(g.list.reduce((sum, c) => sum + c.deg, 0)) > maxStepDeg)
    .map(({ stops }) => {
      // uma sobra até à ponta não leva outra fotografia: a última vai para a ponta
      if (stops[0] < stepM) stops[0] = 0
      if (length - stops[stops.length - 1] < stepM) stops[stops.length - 1] = length
      const [from, to] = [stops[0], stops[stops.length - 1]]
      const h0 = headingAt(from, 1)
      const deg = segs
        .slice(1)
        .map((b, i) => (at[i + 1] > from && at[i + 1] < to ? turnDeg(segs[i], b) : 0))
        .reduce((sum, d) => sum + d, 0)
      const n = stops.length - 1
      return {
        from,
        to,
        pts: stops.map(point),
        headings: stops.map((_, k) => h0 + (n > 0 ? (deg * k) / n : deg / 2)),
      }
    })
  return { turns, length, part }
}

/** O segmento p–q atravessa a–b (tocar numa ponta não conta). */
function crosses(p, q, a, b) {
  const side = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])
  return side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0
}

/**
 * Os metros do pé da face que nenhuma fotografia de uma passagem vê: fora do campo da
 * lente, tapados por outra parede, ou só de muito mais longe do que o afastamento.
 * @param {number[][]} base a linha de base, em metros
 * @param {Array<{at: number[], heading: number}>} photos
 * @param {{halfFovDeg: number, standoffM: number, left: boolean}} o
 */
export function unseenFaceM(base, photos, { halfFovDeg, standoffM, left }) {
  const { length } = measured(base)
  const stepM = Math.max(FACE_COVER_STEP_M, length / FACE_COVER_SAMPLES)
  const sees = (x, own) => {
    const near = Math.min(...photos.map((p) => dist(p.at, x)))
    const reachM = FACE_COVER_REACH * Math.max(standoffM, near)
    const [a, b] = [base[own - 1], base[own]]
    return photos.some((p) => {
      if (dist(p.at, x) > reachM) return false
      if (Math.abs(turnDeg(p.heading, bearing(p.at, x))) > halfFovDeg) return false
      // do lado da face em que se voa
      const side = (b[0] - a[0]) * (p.at[1] - a[1]) - (b[1] - a[1]) * (p.at[0] - a[0])
      if (left ? side <= 0 : side >= 0) return false
      return !base.some((q, i) => i > 0 && i !== own && crosses(p.at, x, base[i - 1], q))
    })
  }
  let unseen = 0
  for (let i = 1; i < base.length; i++) {
    const [a, b] = [base[i - 1], base[i]]
    const len = dist(a, b)
    const n = Math.max(1, Math.round(len / stepM))
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n
      if (!sees([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], i)) unseen += len / n
    }
  }
  return unseen
}
