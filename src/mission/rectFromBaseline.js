/**
 * O rectângulo desenhado por uma linha de base e uma profundidade (#280): dois pontos
 * dão um lado e o terceiro puxa o rectângulo para um dos lados dele. O resultado é a
 * âncora (centro, comprimento, largura e orientação), a mesma do rectângulo pelo centro:
 * as medidas do cartão, a grelha e os projectos gravados não sabem como se desenhou.
 *
 * Lógica pura, sem React; o estado e o teclado estão em hooks/useDraftEntry.js.
 */
import { anchorArea } from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { sideOf, typedValue } from './drawMeasure.js'
import { RECT_FIT_FRAC, RECT_FIT_M } from './limits/precision.js'

/** @typedef {{center: number[], length: number, width: number, orientation: number}} RectAnchor */

/**
 * @typedef {object} Pull o rectângulo a ser puxado
 * @property {number} m a profundidade
 * @property {1|-1} side 1 à direita da linha de base, vista do primeiro ponto; −1 à esquerda
 * @property {boolean} lock profundidade escrita
 * @property {'vertex'|'side'|null} on o lado de lá passa num vértice ou num lado existente
 * @property {number[]|null} point onde está o cursor (ou aquilo a que se prende)
 */

/** De `a` para `b` em metros, no referencial local à latitude `lat`. */
const local = (a, b, lat) => [(b[0] - a[0]) * metersPerDegLon(lat), (b[1] - a[1]) * M_PER_DEG_LAT]
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const round = (v, decimals) => Number(v.toFixed(decimals))

/**
 * A distância de `p` à linha que passa por `a` e `b`: positiva à direita de quem vai de
 * `a` para `b`, negativa à esquerda.
 */
export function depthAt(a, b, p) {
  const { 1: lat } = middle(a, b)
  const [ux, uy] = local(a, b, lat)
  const [px, py] = local(a, p, lat)
  return (px * uy - py * ux) / Math.hypot(ux, uy)
}

/** O centro do rectângulo cuja linha de base tem o meio no meio de `a`–`b`. */
function centreOf(a, b, orientation, depthM) {
  const mid = middle(a, b)
  const phi = (orientation * Math.PI) / 180
  const lat = mid[1] - (Math.sin(phi) * depthM) / 2 / M_PER_DEG_LAT
  return [mid[0] + (Math.cos(phi) * depthM) / 2 / metersPerDegLon(lat), lat]
}

/** Os dois cantos da linha de base e os dois do lado de lá, num anel de `anchorArea`. */
const splitCorners = (ring, depthM) =>
  depthM > 0
    ? { base: [ring[3], ring[2]], far: [ring[0], ring[1]] }
    : { base: [ring[0], ring[1]], far: [ring[3], ring[2]] }

const offBy = (p, q) => Math.hypot(...local(p, q, p[1]))

/**
 * A âncora do rectângulo com o lado `a`–`b` e `depthM` metros para o lado (positivo à
 * direita). As medidas são as que se leram ao desenhar, a 0,01 m e 0,01°, enquanto o lado
 * ficar em cima dos dois pontos; senão, as do referencial da âncora, com as casas precisas.
 * @param {number[]} a
 * @param {number[]} b
 * @param {number} depthM
 * @returns {RectAnchor}
 */
export function rectFromBaseline(a, b, depthM) {
  const read = sideOf(a, b)
  const width = round(Math.abs(depthM), 2)
  const signed = Math.sign(depthM) * width
  const tolM = Math.max(RECT_FIT_M, RECT_FIT_FRAC * Math.max(read.m, width))
  const { 1: lat } = centreOf(a, b, read.deg, signed)
  const [x, y] = local(a, b, lat)
  const plane = { m: Math.hypot(x, y), deg: (Math.atan2(x, y) * 180) / Math.PI + 360 }
  const make = ({ m, deg }, decimals) => {
    const orientation = round(deg, decimals) % 360
    return { center: centreOf(a, b, orientation, signed), length: round(m, 2), width, orientation }
  }
  const fits = (rect) => {
    const { base } = splitCorners(anchorArea(rect).ring, signed)
    return offBy(a, base[0]) <= tolM && offBy(b, base[1]) <= tolM
  }
  const tries = [make(read, 2), make(plane, 2), make(plane, 3), make(plane, 4)]
  return tries.find(fits) ?? make(plane, 5)
}

/** O contorno do rectângulo e os dois cantos do lado de lá da linha de base. */
export function pulledRing(a, b, depthM) {
  const { ring } = anchorArea(rectFromBaseline(a, b, depthM))
  return { ring, far: splitCorners(ring, depthM).far }
}

/**
 * A profundidade de agora: a que se escreveu, senão até ao cursor. O lado é sempre o do
 * cursor; sem ele, o último em que esteve (`side`).
 * @param {{vertices: number[][], cursor: number[]|null, typed: {d: string}, side: 1|-1,
 *   hit?: import('./vertexSnap.js').SnapHit|null}} o
 * @returns {Pull|null} null sem profundidade, ou se a escrita não serve
 */
export function pullOf({ vertices: [a, b], cursor, typed, side, hit = null }) {
  const d = typedValue('d', typed.d)
  if (Number.isNaN(d)) return null
  const caught = d == null && cursor ? hit : null
  const point = caught?.point ?? cursor
  const depth = point ? depthAt(a, b, point) : 0
  if (d == null && !depth) return null
  return {
    m: d ?? Math.abs(depth),
    side: depth ? (depth > 0 ? 1 : -1) : side,
    lock: d != null,
    on: caught?.kind ?? null,
    point,
  }
}
