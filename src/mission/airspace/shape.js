/**
 * Contas sobre as zonas do espaço aéreo: se um ponto, uma rota ou uma área toca uma zona,
 * e a que distância fica da orla. Em graus à escala local (o cosseno da latitude do ponto),
 * que chega para distâncias de alguns quilómetros. Lógica pura.
 *
 * Uma área é uma lista de polígonos, cada um com o contorno e os buracos: `[[[lon, lat]…]…]`.
 */

const M_PER_DEG = 111320
const kx = (lat) => M_PER_DEG * Math.cos((lat * Math.PI) / 180)

/**
 * O que se quer verificar: pontos soltos, linhas e contornos fechados.
 * @typedef {{lines: number[][][], rings: number[][][]}} Footprint
 * @typedef {[number, number, number, number]} Box oeste, sul, este, norte
 */

/** @returns {Box} */
export function boxOf(points) {
  /** @type {Box} */
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of points) {
    if (x < b[0]) b[0] = x
    if (y < b[1]) b[1] = y
    if (x > b[2]) b[2] = x
    if (y > b[3]) b[3] = y
  }
  return b
}

const boxes = new WeakMap()
/** A caixa de uma lista de polígonos, calculada uma vez. @returns {Box} */
function areasBox(areas) {
  let b = boxes.get(areas)
  if (!b) {
    b = boxOf(areas.flatMap((rings) => rings[0]))
    boxes.set(areas, b)
  }
  return b
}

const apart = (a, b, mx = 0, my = 0) =>
  a[0] - mx > b[2] || a[2] + mx < b[0] || a[1] - my > b[3] || a[3] + my < b[1]

const inRing = (/** @type {any} */ [x, y], ring) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Dentro da área e fora dos buracos dela. */
export const inAreas = (p, areas) =>
  areas.some((rings) => inRing(p, rings[0]) && !rings.slice(1).some((hole) => inRing(p, hole)))

/** [m] de um ponto a um segmento. */
function toSegment(
  /** @type {any} */ [x, y],
  /** @type {any} */ [ax, ay],
  /** @type {any} */ [bx, by],
) {
  const k = kx(y)
  const [ux, uy] = [(ax - x) * k, (ay - y) * M_PER_DEG]
  const [vx, vy] = [(bx - ax) * k, (by - ay) * M_PER_DEG]
  const len2 = vx * vx + vy * vy
  const s = len2 > 0 ? Math.max(0, Math.min(1, -(ux * vx + uy * vy) / len2)) : 0
  return Math.hypot(ux + s * vx, uy + s * vy)
}

const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
const cross = (a, b, c, d) =>
  side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0

/** Os troços do que se verifica; um ponto só é um troço de comprimento zero. */
const segmentsOf = ({ lines, rings }) => [
  ...lines.flatMap((l) => (l.length === 1 ? [[l[0], l[0]]] : l.slice(1).map((p, i) => [l[i], p]))),
  ...rings.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]])),
]

const pointsOf = ({ lines, rings }) => [...lines.flat(), ...rings.flat()]

/** Entre dois troços, em metros (0 se se cruzam). */
const gap = (/** @type {any} */ [a, b], /** @type {any} */ c, /** @type {any} */ d) =>
  a !== b && cross(a, b, c, d)
    ? 0
    : Math.min(toSegment(a, c, d), toSegment(b, c, d), toSegment(c, a, b), toSegment(d, a, b))

/**
 * Se algum troço fica a menos de `m` de uma linha (com 0, se a cruza).
 * @param {any[][]} segments
 * @param {number[][]} path
 * @param {number} m
 * @param {number[]} box
 */
function nearPath(segments, path, m, box) {
  const [mx, my] = [m / kx(box[1]), m / M_PER_DEG]
  for (let i = 1; i < path.length; i++) {
    const [c, d] = [path[i - 1], path[i]]
    if (apart(box, boxOf([c, d]), mx, my)) continue
    if (segments.some((s) => gap(s, c, d) <= m)) return true
  }
  return false
}

/**
 * Se o que se verifica toca a área, ou fica a menos de `m` dela.
 * @param {Footprint} what
 * @param {number[][][][]} areas
 * @param {number} [m]
 */
export function touchesAreas(what, areas, m = 0) {
  const points = pointsOf(what)
  if (!points.length || !areas.length) return false
  const box = boxOf(points)
  if (apart(box, areasBox(areas), m / kx(box[1]), m / M_PER_DEG)) return false
  // sem cruzar o contorno, um ponto de cada linha diz se ela está dentro
  const starts = [...what.lines, ...what.rings].filter((l) => l.length).map((l) => l[0])
  if (starts.some((p) => inAreas(p, areas))) return true
  // uma zona pequena inteira dentro da área da missão
  if (what.rings.some((r) => areas.some((rings) => inRing(rings[0][0], r)))) return true
  const segments = segmentsOf(what)
  return areas.some((rings) => rings.some((ring) => nearPath(segments, ring, m, box)))
}

/** Se fica a menos de `m` de um ponto. @param {Footprint} what */
export function touchesCircle(what, center, m) {
  return (
    what.rings.some((r) => inRing(center, r)) ||
    segmentsOf(what).some(([a, b]) => toSegment(center, a, b) <= m)
  )
}

/** Se fica a menos de `m` de uma das linhas. @param {Footprint} what */
export function nearLines(what, lines, m) {
  const points = pointsOf(what)
  if (!points.length) return false
  const box = boxOf(points)
  const segments = segmentsOf(what)
  return lines.some((l) => nearPath(segments, l, m, box))
}
