// Espaço aéreo: onde pôr os nomes no mapa nacional, sem uns por cima dos outros.

/** O meio da parte mais larga de uma área: um ponto que fica sempre dentro dela. */
export function labelPoint(areas) {
  let best = { width: -1, at: areas[0][0][0] }
  for (const poly of areas) {
    const ys = poly[0].map((p) => p[1])
    const [lo, hi] = [Math.min(...ys), Math.max(...ys)]
    for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const y = lo + (hi - lo) * f
      const xs = []
      for (const ring of poly)
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [[xi, yi], [xj, yj]] = [ring[i], ring[j]]
          if (yi > y !== yj > y) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi))
        }
      xs.sort((a, b) => a - b)
      for (let k = 1; k < xs.length; k += 2)
        if (xs[k] - xs[k - 1] > best.width)
          best = { width: xs[k] - xs[k - 1], at: [(xs[k] + xs[k - 1]) / 2, y] }
    }
  }
  return best.at
}

const CHAR_PX = 6.6
const LINE_PX = 16

/**
 * Os nomes que cabem, pela ordem em que vêm: cada um só entra se não tapar um anterior.
 * @template {{text: string, x: number, y: number}} T
 * @param {T[]} wanted em píxeis do ecrã
 * @returns {T[]}
 */
export function placeLabels(wanted) {
  /** @type {number[][]} */
  const taken = []
  return wanted.filter(({ text, x, y }) => {
    const w = (text.length * CHAR_PX) / 2 + 4
    const box = [x - w, y - LINE_PX / 2, x + w, y + LINE_PX / 2]
    if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]))
      return false
    taken.push(box)
    return true
  })
}
