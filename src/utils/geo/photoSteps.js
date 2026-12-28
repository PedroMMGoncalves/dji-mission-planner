// Uma foto por waypoint: os passos de uma passagem que a câmara acompanha.
import { MIN_WAYPOINT_DIST_M } from '../../mission/limits/terrain.js'
import { shortDistM } from './distance.js'
import { insideTester } from './polygon.js'
import { stepsFor } from './separate.js'

/** O ponto `m` metros para lá de `b`, na recta de `a` para `b`. */
function past(a, b, m) {
  const len = shortDistM(a, b)
  if (!(m > 0) || !(len > 0)) return b
  return [b[0] + ((b[0] - a[0]) * m) / len, b[1] + ((b[1] - a[1]) * m) / len]
}

/** Uma folga ao passo (m): as coordenadas do ficheiro arredondam-se. */
export const FILE_EPS_M = 0.02

/**
 * Uma passagem com uma foto por waypoint. Os passos são iguais, `comprimento / n`, e numa
 * linha curta ficam bem abaixo do pedido: a câmara não os acompanha. Aí as fotografias ficam
 * ao passo que ela acompanha e passam das pontas, metade para cada lado; ou todas para um,
 * se do outro há uma zona a não sobrevoar. Mais longe do que o pedido nunca ficam.
 * @param {number[][]} core as pontas do troço com fotografias
 * @param {number[][]} line as pontas da linha, com o prolongamento
 * @param {{stepM: number, minStepM?: number, blocked?: ((x: number, y: number) => boolean)|null}} o
 *   `minStepM`: o menor passo que a câmara acompanha; `blocked`: não se pode voar aí
 * @returns {{core: number[][], line: number[][], steps: number|null}} as pontas de novo, e
 *   quantos passos; `steps` null se nada muda
 */
export function photoPass(core, line, { stepM, minStepM = 0, blocked = null }) {
  const same = { core, line, steps: null }
  const [a, b] = core
  const len = shortDistM(a, b)
  const steps = stepsFor(len, stepM)
  const least = Math.min(stepM, minStepM > 0 ? minStepM + FILE_EPS_M : 0)
  const extra = steps * least - len
  if (!(len > 0) || !(extra > 1e-6)) return same
  const over = [shortDistM(line[0], a), shortDistM(b, line[1])]
  const free = (from, to, already) => {
    if (!blocked) return true
    const m = shortDistM(from, to)
    // (o que a linha já voava não conta)
    for (let s = m; s > already; s -= 1)
      if (blocked(from[0] + ((to[0] - from[0]) * s) / m, from[1] + ((to[1] - from[1]) * s) / m))
        return false
    return true
  }
  for (const share of [0.5, 1, 0]) {
    const own = [past(b, a, extra * share), past(a, b, extra * (1 - share))]
    if (!free(a, own[0], over[0]) || !free(b, own[1], over[1])) continue
    // a ponta da linha só fica à parte se a DJI aceitar os dois pontos
    const end = (k, m) => (over[k] - m >= MIN_WAYPOINT_DIST_M ? line[k] : own[k])
    return {
      core: own,
      line: [end(0, extra * share), end(1, extra * (1 - share))],
      steps,
    }
  }
  return same
}

/** Um teste de «dentro de algum destes anéis», já no referencial das linhas; null sem eles. */
export function insideAny(polygons) {
  if (!polygons.length) return null
  const tests = polygons.map(insideTester)
  return (x, y) => tests.some((f) => f(x, y))
}

/** O primeiro ponto da polilinha (m) a `chordM` do ponto na posição `at`, para a frente. */
function nextAtChord(pts, at, chordM) {
  const [px, py] = at.p
  for (let i = at.i; i + 1 < pts.length; i++) {
    const [ax, ay] = i === at.i ? at.p : pts[i]
    const [dx, dy] = [pts[i + 1][0] - ax, pts[i + 1][1] - ay]
    const a = dx * dx + dy * dy
    if (!(a > 0)) continue
    const [fx, fy] = [ax - px, ay - py]
    const b = fx * dx + fy * dy
    const t = (-b + Math.sqrt(Math.max(0, b * b - a * (fx * fx + fy * fy - chordM * chordM)))) / a
    if (t <= 1) return { i, p: [ax + dx * t, ay + dy * t] }
  }
  return null
}

/**
 * As fotografias de uma passagem com cantos, todas à mesma distância em linha recta: a que
 * a aeronave voa entre dois pontos. Medidas ao longo da passagem, as duas de um lado e do
 * outro de um canto ficavam mais perto do que o passo. A distância é a menor que chega ao
 * fim com os mesmos passos, nunca abaixo de `minStepM`; a última fotografia pode passar do fim.
 * @param {number[][]} pts em metros, sem vértices repetidos
 * @param {{stepM: number, minStepM: number}} o
 */
export function chordSteps(pts, { stepM, minStepM }) {
  const [a, b] = pts.slice(-2)
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const far = 2 * stepM
  const line = [...pts, [b[0] + ((b[0] - a[0]) * far) / len, b[1] + ((b[1] - a[1]) * far) / len]]
  const endI = pts.length - 1
  const ended = (at) => at.i >= endI || Math.hypot(at.p[0] - b[0], at.p[1] - b[1]) < 1e-3
  const march = (chordM, steps = Infinity) => {
    let at = { i: 0, p: pts[0] }
    const out = [at.p]
    while (!ended(at) && out.length <= steps) {
      const next = nextAtChord(line, at, chordM)
      if (!next) break
      at = next
      out.push(at.p)
    }
    return { out, done: ended(at) }
  }
  const widest = march(stepM)
  const steps = widest.out.length - 1
  let [lo, hi] = [Math.min(minStepM, stepM), stepM]
  let best = widest.out
  const least = march(lo, steps)
  if (least.done) return least.out
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2
    const m = march(mid, steps)
    if (m.done) {
      hi = mid
      best = m.out
    } else lo = mid
  }
  return best
}
