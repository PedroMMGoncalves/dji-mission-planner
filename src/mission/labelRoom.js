/**
 * Onde cabem os nomes de um conjunto de pontos do mapa, em píxeis: por ordem, e cada um no
 * primeiro dos seus lados que não tape um rótulo, um ponto ou uma linha da rota, nem um nome já
 * posto. O que não cabe fica sem nome à vista. Lógica pura.
 */

/** @typedef {{x0: number, y0: number, x1: number, y1: number}} Box */
/** @typedef {'w'|'e'|'n'|'s'} Side */
/** @typedef {number|Record<Side, number>} Gap */

const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

const holds = (a, b) => b.x0 >= a.x0 && b.x1 <= a.x1 && b.y0 >= a.y0 && b.y1 <= a.y1

/**
 * O segmento a–b toca na caixa (Liang–Barsky).
 * @param {number[]} a @param {number[]} b @param {Box} box
 */
function crosses([ax, ay], [bx, by], { x0, y0, x1, y1 }) {
  let [t0, t1] = [0, 1]
  const [dx, dy] = [bx - ax, by - ay]
  for (const [p, q] of [
    [-dx, ax - x0],
    [dx, x1 - ax],
    [-dy, ay - y0],
    [dy, y1 - ay],
  ]) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 > t1) return false
  }
  return true
}

/**
 * A caixa de um nome de um lado do ponto, a `gap` dele (um só, ou um por lado).
 * @param {number[]} at @param {Side} side @param {{w: number, h: number, gap: Gap}} size
 * @returns {Box}
 */
function boxAt([x, y], side, { w, h, gap: gaps }) {
  const gap = typeof gaps === 'number' ? gaps : gaps[side]
  if (side === 'w') return { x0: x - gap - w, x1: x - gap, y0: y - h / 2, y1: y + h / 2 }
  if (side === 'e') return { x0: x + gap, x1: x + gap + w, y0: y - h / 2, y1: y + h / 2 }
  if (side === 'n') return { x0: x - w / 2, x1: x + w / 2, y0: y - gap - h, y1: y - gap }
  return { x0: x - w / 2, x1: x + w / 2, y0: y + gap, y1: y + gap + h }
}

/**
 * @param {Array<{at: number[], w: number, h: number, gap: Gap, sides: Side[]}>} names
 * @param {{boxes?: Box[], paths?: number[][][], within?: Box|null}} taken `boxes`: os rótulos e os pontos, que têm
 *   prioridade; `paths`: as linhas; `within`: o que se vê, de onde nenhum nome sai cortado
 * @returns {Array<Side|null>} o lado de cada um; null sem lugar
 */
export function labelRoom(names, { boxes = [], paths = [], within = null } = {}) {
  const segments = paths.flatMap((p) => p.slice(1).map((b, i) => [p[i], b]))
  const used = [...boxes]
  return names.map((n) => {
    for (const side of n.sides) {
      const box = boxAt(n.at, side, n)
      if (within && !holds(within, box)) continue
      if (used.some((u) => meet(u, box)) || segments.some(([a, b]) => crosses(a, b, box))) continue
      used.push(box)
      return side
    }
    return null
  })
}
