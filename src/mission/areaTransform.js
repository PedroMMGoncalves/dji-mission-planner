/**
 * A área como um todo (#274): deslocá-la e rodá-la com as zonas, as células e as
 * partes importadas, e o azimute dos lados dela, para as linhas se alinharem.
 *
 * Cada ponto guarda-se pela distância e pelo rumo a partir do centro da área e
 * volta a pôr-se a partir do centro novo: os lados e a área ficam os mesmos, o que
 * não acontece com a soma do mesmo deslocamento em graus (um grau de longitude
 * encurta para norte). Tudo na esfera do Turf, como as outras medidas.
 *
 * Lógica pura, sem React. Os anéis são abertos, [[lon, lat], ...].
 */
import * as turf from '@turf/turf'
import { ringToPolygon } from '../utils/geo.js'
import { pointAt, sideOf } from './drawMeasure.js'

/**
 * @typedef {object} AreaShape
 * @property {number[][]} ring
 * @property {number[][][]|null} [holes]
 * @property {number[][][]|null} [gridCells]
 * @property {Array<{ring: number[][], holes?: number[][][]}>|{leftOut: number}|null} [importParts]
 */

/** O centro da área, à volta do qual ela roda: o de massa do contorno. */
export function areaPivot(ring) {
  const c = turf.centerOfMass(ringToPolygon(ring)).geometry.coordinates
  // um contorno que se cruza pode não ter área nenhuma
  return c.every(Number.isFinite) ? c : turf.centroid(ringToPolygon(ring)).geometry.coordinates
}

/**
 * A função que leva um ponto para o sítio novo: `pivot` vai para `to`, e o resto
 * roda `deg` graus à volta dele, no sentido dos ponteiros do relógio (o do azimute).
 * @param {{pivot: number[], to?: number[], deg?: number}} o
 * @returns {(p: number[]) => number[]}
 */
export function mover({ pivot, to = pivot, deg = 0 }) {
  return (p) => {
    const { m, deg: at } = sideOf(pivot, p)
    return m > 0 ? pointAt(to, m, at + deg) : [...to]
  }
}

/**
 * A área inteira com cada ponto levado por `move`. A ordem das zonas não muda: as
 * marcas «não sobrevoar», que são índices delas, continuam certas.
 * @param {AreaShape} area
 * @param {(p: number[]) => number[]} move
 */
export function moveShape({ ring, holes, gridCells, importParts }, move) {
  const one = (r) => r.map(move)
  const all = (rs) => (rs?.length ? rs.map(one) : rs)
  return {
    ring: one(ring),
    holes: all(holes),
    gridCells: all(gridCells),
    // (de um projecto aberto só se sabe quantas eram)
    importParts: Array.isArray(importParts)
      ? importParts.map((p) => ({ ...p, ring: one(p.ring), holes: all(p.holes) }))
      : (importParts ?? null),
  }
}

/**
 * Quantos polígonos do ficheiro da área ficaram de fora.
 * @param {AreaShape['importParts']} [importParts]
 */
export const partsLeft = (importParts) =>
  Array.isArray(importParts) ? Math.max(0, importParts.length - 1) : (importParts?.leftOut ?? 0)

/**
 * O lado `index` do contorno: do vértice com esse índice ao seguinte.
 * @param {number[][]} ring
 * @param {number} index
 */
export function areaSide(ring, index) {
  const [a, b] = [ring[index], ring[(index + 1) % ring.length]]
  return { index, a, b, ...sideOf(a, b) }
}

/** O lado que chega ao vértice `index` num contorno de `n` lados: o que sai do anterior. */
export const sideInto = (index, n) => (index - 1 + n) % n

/**
 * O ângulo das linhas de voo que segue um lado: o azimute dele de 0 a 180° (uma
 * linha não tem sentido), a 0,1°. A um grau certo, as linhas de 500 m afastavam-se
 * do lado até 4 m de ponta a ponta.
 * @param {number} deg o azimute do lado
 * @param {'parallel'|'perpendicular'} kind
 */
export function lineAngleFor(deg, kind) {
  const tenths = Math.round((deg + (kind === 'perpendicular' ? 90 : 0)) * 10)
  return (((tenths % 1800) + 1800) % 1800) / 10
}
