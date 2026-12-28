/**
 * As zonas a não sobrevoar que não são buracos da área (#279): uma casa entre a base e
 * o bloco, uma linha eléctrica que o atravessa. Guardam-se inteiras, tal como se
 * desenharam, em `split.outsideZones`, ao pé das marcas e da distância das outras; o
 * plano tira-as da área e contorna-as como às de dentro (noFly.js, noFlyPlan).
 *
 * No mapa e no painel as zonas são uma só lista: os buracos (`holes`) e, a seguir, as de
 * fora. Uma de fora que fique dentro da área, porque a área mudou, continua onde está:
 * para a rota é a mesma coisa.
 *
 * Lógica pura, sem React. Os anéis são abertos, [[lon, lat], ...].
 */
import * as turf from '@turf/turf'
import { ringToPolygon } from '../utils/geo.js'
import { polyDifference } from '../utils/polyOps.js'
import { largestPart } from '../utils/geo/polygon.js'
import { noFlyIndices } from './noFly.js'
import { areasOf, planarDistanceM, within } from './zones.js'

/**
 * Onde uma zona fica: toda dentro da área, a atravessar o contorno, ou fora, e então a
 * quantos metros dele.
 * @param {number[][]} zone
 * @param {number[][]} ring
 * @param {number[][][]|null} [cells]
 * @returns {{place: 'inside'|'across'|'outside', awayM: number}}
 */
export function zonePlace(zone, ring, cells = null) {
  const poly = ringToPolygon(zone)
  const areas = areasOf(ring, cells)
  if (areas.some((a) => within(poly, a))) return { place: 'inside', awayM: 0 }
  if (!areas.every((a) => turf.booleanDisjoint(poly, a))) return { place: 'across', awayM: 0 }
  return { place: 'outside', awayM: awayM(zone, areas) }
}

/** A distância (m) entre dois contornos que não se tocam: é sempre a de um vértice. */
function awayM(zone, areas) {
  const mine = [...zone, zone[0]]
  return Math.min(
    ...areas.flatMap((a) => {
      const outline = a.geometry.coordinates[0]
      return [
        ...zone.map((v) => planarDistanceM(v, outline)),
        ...outline.map((v) => planarDistanceM(v, mine)),
      ]
    }),
  )
}

/**
 * Os buracos «não sobrevoar» que um contorno novo deixa de conter passam para fora,
 * inteiros: a casa continua lá. As «não levantar» ficam, e quem edita recusa ou bloqueia.
 * @param {{ring: number[][], cells?: number[][][]|null, holes: number[][][],
 *   marks: number[]|undefined, outside: number[][][]}} o `ring`: o contorno novo
 * @returns {{holes: number[][][], marks: number[], outside: number[][][], moved: number[]}}
 *   `moved`: os índices dos que passaram
 */
export function releaseZones({ ring, cells = null, holes, marks, outside }) {
  const marked = noFlyIndices({ noFlyZones: marks }, holes)
  const areas = areasOf(ring, cells)
  const out = marked.filter((i) => !areas.some((a) => within(ringToPolygon(holes[i]), a)))
  if (!out.length) return { holes, marks: marked, outside, moved: [] }
  const kept = holes.map((_, i) => i).filter((i) => !out.includes(i))
  return {
    holes: kept.map((i) => holes[i]),
    marks: marked.filter((i) => !out.includes(i)).map((i) => kept.indexOf(i)),
    outside: [...outside, ...out.map((i) => holes[i])],
    moved: out,
  }
}

/** «Z4», «Z4–Z6» ou «Z2, Z4–Z5»: os números seguidos de um grupo de zonas, por ordem. */
export function zoneNames(numbers) {
  const runs = []
  for (const n of numbers) {
    const last = runs[runs.length - 1]
    if (last?.[1] === n - 1) last[1] = n
    else runs.push([n, n])
  }
  return runs.map(([a, b]) => (a === b ? `Z${a}` : `Z${a}–Z${b}`)).join(', ')
}

/**
 * A área sem a parte que as zonas de fora lhe tapam: onde não há alvos no chão nem
 * blocos a mostrar, como nos buracos. A mesma, se nenhuma lhe toca.
 * @param {number[][]|null} ring
 * @param {number[][][]} holes
 * @param {number[][][]} outside
 * @returns {{ring: number[][]|null, holes: number[][][]}}
 */
export function openArea(ring, holes, outside) {
  if (!ring || ring.length < 3 || !outside.length) return { ring, holes }
  const area = ringToPolygon(ring)
  const over = outside.map((z) => ringToPolygon(z)).filter((z) => turf.booleanIntersects(z, area))
  if (!over.length) return { ring, holes }
  try {
    let left = /** @type {any} */ (ringToPolygon(ring, holes))
    for (const z of over) left = polyDifference(left, z) ?? left
    const [outer, ...inner] = largestPart(left).geometry.coordinates
    return { ring: outer.slice(0, -1), holes: inner.map((h) => h.slice(0, -1)) }
  } catch {
    return { ring, holes }
  }
}
