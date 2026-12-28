/**
 * A forma inteira das zonas «não levantar» que o contorno da área cortou. O que está fora
 * da área não se levanta, e por isso só o pedaço de dentro é um buraco dela; mas, se a zona
 * passar a «não sobrevoar», o obstáculo é o inteiro: com o pedaço, a rota passava por cima
 * do resto dele.
 *
 * Guardam-se em `split.cutZones`, pelos números das zonas (zoneNumbers.js), que não mudam
 * com as outras: `{zones, ring}`, os pedaços que se fizeram dela e o anel de origem. `ring`
 * null: a zona parece cortada e a forma inteira não se sabe (um projecto gravado antes de
 * ela se guardar), e a aplicação di-lo em vez de garantir a distância.
 *
 * Lógica pura, sem React. Os anéis são abertos, [[lon, lat], ...].
 */
import * as turf from '@turf/turf'
import { ringToPolygon } from '../utils/geo.js'
import { ZONE_CUT_TOL_M, ZONE_INSET_M, ZONE_MIN_AREA_M2 } from './limits/zones.js'
import { areasOf, planarDistanceM } from './zones.js'

/** @typedef {{zones: number[], ring: number[][]|null}} CutZone */

/** @type {CutZone[]} */
const NONE = []

/** As que ainda têm algum pedaço dentro da área (`inside`: os números dos buracos). */
export function keptCuts(cuts, inside) {
  const out = (cuts ?? NONE).flatMap((c) => {
    const zones = c.zones.filter((n) => inside.includes(n))
    return zones.length === c.zones.length ? [c] : zones.length ? [{ ...c, zones }] : []
  })
  return out.length ? out : NONE
}

/** O corte de que a zona de número `n` é um pedaço, ou null. */
export const cutOf = (cuts, n) => (cuts ?? NONE).find((c) => c.zones.includes(n)) ?? null

/**
 * A forma inteira de uma zona cortada, com o que se lhe tenha acrescentado depois: um
 * vértice puxado para fora dela não se perde. Nunca fica mais pequena do que a de origem.
 * @param {number[][]} ring a de origem
 * @param {number[][][]} pieces os pedaços, como estão agora
 */
export function wholeZone(ring, pieces) {
  const own = ringToPolygon(ring)
  const all = turf.union(turf.featureCollection([own, ...pieces.map((p) => ringToPolygon(p))]))
  if (!all || turf.area(all) - turf.area(own) < ZONE_MIN_AREA_M2) return ring
  // um pedaço que já não lhe toca: um só contorno à volta de tudo
  const one = /** @type {any} */ (all.geometry.type === 'Polygon' ? all : turf.convex(all))
  return /** @type {number[][]} */ (one.geometry.coordinates[0].slice(0, -1))
}

/**
 * Os buracos de um projecto antigo que parecem cortados pelo contorno: dois vértices ou
 * mais à distância dele a que se corta (ZONE_INSET_M).
 * @param {number[][]} ring
 * @param {number[][][]|null} cells
 * @param {number[][][]} holes
 * @param {number[]} numbers os números deles
 * @returns {CutZone[]}
 */
export function suspectedCuts(ring, cells, holes, numbers) {
  const lines = areasOf(ring, cells).map((a) => a.geometry.coordinates[0])
  const atCut = (v) =>
    lines.some((line) => Math.abs(planarDistanceM(v, line) - ZONE_INSET_M) <= ZONE_CUT_TOL_M)
  return holes.flatMap((h, i) =>
    h.filter(atCut).length >= 2 ? [{ zones: [numbers[i]], ring: null }] : [],
  )
}
