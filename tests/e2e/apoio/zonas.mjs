/** O que os KMZ voam, medido contra uma zona a não sobrevoar, em metros. */
import { toM } from '../fixtures.mjs'
import { readRoutes } from '../kmz.mjs'

/** Os waypoints de cada KMZ, em metros. */
export const voosDoKmz = async (file) =>
  (await readRoutes(file)).map(({ wpml }) =>
    [...wpml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) => toM(+m[1], +m[2])),
  )

/** A menor distância de um caminho a uma zona, metro a metro; negativa lá dentro. */
export function distanciaAZona(pts, zona) {
  let min = Infinity
  for (let k = 0; k + 1 < pts.length; k++) {
    const [a, b] = [pts[k], pts[k + 1]]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
    for (let j = 0; j <= n; j++) {
      const [x, y] = [0, 1].map((e) => a[e] + ((b[e] - a[e]) * j) / n)
      let dentro = false
      let d = Infinity
      zona.forEach(([x0, y0], i) => {
        const [x1, y1] = zona[(i + 1) % zona.length]
        const [dx, dy] = [x1 - x0, y1 - y0]
        const t = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)
        const c = Math.min(1, Math.max(0, t))
        d = Math.min(d, Math.hypot(x - x0 - c * dx, y - y0 - c * dy))
        if (y0 > y !== y1 > y && x < x0 + ((y - y0) * dx) / dy) dentro = !dentro
      })
      min = Math.min(min, dentro ? -d : d)
    }
  }
  return min
}
