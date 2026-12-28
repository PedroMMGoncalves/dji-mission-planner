/**
 * O que não parece certo num ficheiro acabado de ler, antes de o aceitar: a latitude e a
 * longitude trocadas, um sítio fora de Portugal ou longe do trabalho que lá estava (é onde
 * dá um sistema de coordenadas errado), e um tamanho que ninguém voa. E o que ficava para
 * trás com uma área noutro sítio: as bases e as zonas de fora da anterior.
 *
 * Só dúvidas: quem importa responde (useImportCheck). Lógica pura, sem React.
 */
import * as turf from '@turf/turf'
import { distanceToArea } from '../utils/geo.js'
import {
  FLAT_AREA_M2,
  IMPORT_FAR_KM,
  IMPORT_HUGE_HA,
  IMPORT_LEFT_KM,
  PORTUGAL_MARGIN_KM,
} from './limits/imports.js'

/** O continente (linha de costa e fronteira, a traço grosso), a Madeira e os Açores: [lon, lat]. */
const PORTUGAL = [
  [
    [-8.87, 41.87],
    [-8.75, 41.15],
    [-8.95, 40.15],
    [-9.45, 39.36],
    [-9.52, 38.78],
    [-9.25, 38.4],
    [-8.85, 38.0],
    [-9.02, 37.0],
    [-7.9, 36.94],
    [-7.38, 37.17],
    [-7.5, 37.55],
    [-6.93, 38.2],
    [-7.32, 38.45],
    [-6.95, 39.03],
    [-7.53, 39.66],
    [-6.86, 40.0],
    [-6.8, 41.04],
    [-6.18, 41.58],
    [-6.55, 41.95],
    [-8.2, 41.85],
    [-8.2, 42.15],
    [-8.65, 42.06],
  ],
  [
    [-17.35, 32.3],
    [-16.2, 32.3],
    [-16.2, 33.2],
    [-17.35, 33.2],
  ],
  [
    [-31.4, 36.85],
    [-24.9, 36.85],
    [-24.9, 39.8],
    [-31.4, 39.8],
  ],
]

/** O ponto [lon, lat] está em Portugal, com a folga de quem o traçou a traço grosso? */
export const inPortugal = (p) =>
  Math.abs(p[1]) <= 90 && PORTUGAL.some((r) => distanceToArea(p, r) <= PORTUGAL_MARGIN_KM * 1000)

/** O meio da caixa de um anel ou de uma linha. */
export function middleOf(coords) {
  const box = turf.bbox(turf.multiPoint(coords))
  return [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
}

/** As coordenadas com a latitude e a longitude trocadas, seja qual for o encaixe. */
export const swapLonLat = (c) => (typeof c[0] === 'number' ? [c[1], c[0]] : c.map(swapLonLat))

/** Um anel sem área que se veja: todos os vértices no mesmo ponto, ou numa linha. */
export function isFlat(ring) {
  // com muitos vértices, o contorno à volta de alguns chega quase sempre para dizer que não
  if (ring.length > 500) {
    const step = Math.ceil(ring.length / 200)
    if (!isFlat(ring.filter((_, i) => i % step === 0))) return false
  }
  const hull = turf.convex(turf.multiPoint(ring))
  return !hull || turf.area(hull) < FLAT_AREA_M2
}

/**
 * @typedef {{kind: 'swapped'|'outside', lon: number, lat: number}
 *   | {kind: 'far', km: number, from: 'area'|'base'} | {kind: 'huge', ha: number}} Doubt
 */

/**
 * As dúvidas de uma área ou de uma linha lida, em WGS84.
 * @param {number[][]} coords
 * @param {{ring?: number[][]|null, bases?: Array<{point: number[]}>, line?: boolean}} was o
 *   trabalho que está no mapa; `line`: `coords` é uma linha, sem tamanho a medir
 * @returns {Doubt[]}
 */
export function importDoubts(coords, { ring = null, bases = [], line = false } = {}) {
  const at = middleOf(coords)
  const [lon, lat] = at
  /** @type {Doubt[]} */
  const out = []
  const kmTo = (p) => turf.distance(at, p, { units: 'kilometers' })
  const near = [
    ...(ring ? [{ from: /** @type {const} */ ('area'), km: kmTo(middleOf(ring)) }] : []),
    ...bases.map((b) => ({ from: /** @type {const} */ ('base'), km: kmTo(b.point) })),
  ].sort((a, b) => a.km - b.km)[0]
  const far = near && near.km > IMPORT_FAR_KM
  // ao pé do trabalho que lá está, o sítio é o que se quer, também lá fora
  if ((!near || far) && !inPortugal(at)) {
    out.push({ kind: inPortugal([lat, lon]) ? 'swapped' : 'outside', lon, lat })
  }
  if (far) out.push({ kind: 'far', ...near })
  const ha = line ? 0 : turf.area(turf.polygon([[...coords, coords[0]]])) / 10000
  if (ha > IMPORT_HUGE_HA) out.push({ kind: 'huge', ha })
  return out
}

/**
 * As bases e as zonas de fora que ficam longe de mais da área nova para lhe servirem.
 * @param {number[][]} ring a nova
 * @param {{bases?: Array<{id: string, point: number[]}>, zones?: number[][][]}} was
 * @returns {{bases: string[], zones: number[]}} os ids das bases e os índices das zonas
 */
export function leftBehind(ring, { bases = [], zones = [] }) {
  const beyond = (p) => distanceToArea(p, ring) > IMPORT_LEFT_KM * 1000
  return {
    bases: bases.filter((b) => beyond(b.point)).map((b) => b.id),
    zones: zones.map((z, i) => (z.every(beyond) ? i : -1)).filter((i) => i >= 0),
  }
}
