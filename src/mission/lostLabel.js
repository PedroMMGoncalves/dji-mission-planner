/**
 * Onde se escreve «fora do plano» num pedaço da área: longe das pegas da área inteira e dos
 * números das zonas, que ficavam por cima do rótulo, e sem sair do pedaço. Lógica pura.
 */
import * as turf from '@turf/turf'
import { areaPivot } from './areaTransform.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'

/** Por quantos sítios se procura, em cada sentido do pedaço. */
const STEPS = 12

/**
 * @param {number[][][]} rings o pedaço, com os anéis fechados
 * @param {number[]} at um ponto dentro dele, se nenhum outro servir
 * @param {number[][]} avoid os pontos que o rótulo não deve tapar
 * @returns {number[]}
 */
export function lostLabelAt(rings, at, avoid) {
  const poly = turf.polygon(rings)
  const [x0, y0, x1, y1] = turf.bbox(poly)
  const kx = metersPerDegLon((y0 + y1) / 2)
  const far = (a, b) => Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * M_PER_DEG_LAT)
  const edges = rings.map((r) => turf.lineString(r))
  const score = (p) =>
    Math.min(
      ...avoid.map((a) => far(p, a)),
      // perto da beira o rótulo sai do pedaço: conta a dobrar, para não ganhar por ir ao canto
      ...edges.map((l) => 2 * turf.pointToLineDistance(p, l, { units: 'meters' })),
    )
  let best = at
  let bestScore = score(at)
  for (let i = 1; i < STEPS; i++)
    for (let j = 1; j < STEPS; j++) {
      const p = [x0 + ((x1 - x0) * i) / STEPS, y0 + ((y1 - y0) * j) / STEPS]
      if (!turf.booleanPointInPolygon(p, poly)) continue
      const s = score(p)
      if (s > bestScore) [best, bestScore] = [p, s]
    }
  return best
}

/**
 * O que está escrito ou se agarra no mapa sobre a área: a pega de a mover, no centro dela, e
 * o número de cada zona, na média dos vértices.
 * @param {number[][]} ring
 * @param {number[][][]} zones
 */
export const areaMarks = (ring, zones) => [
  areaPivot(ring),
  ...zones.map((z) => [0, 1].map((c) => z.reduce((s, p) => s + p[c] / z.length, 0))),
]
