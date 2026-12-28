/**
 * Coordenadas escritas e copiadas (#274): um vértice em PT-TM06/ETRS89 ou em graus
 * WGS84, o que se escreve num campo e a lista de vértices para colar numa folha de
 * cálculo. E o vértice pelo lado que lá chega (distância e azimute). Lógica pura.
 */
import proj4 from 'proj4'
import { CRS_OPTIONS } from '../utils/importArea.js'
import { distanceM } from './zones.js'
import { pointAt, sideOf, typedValue } from './drawMeasure.js'
import { SAME_POINT_M } from './limits/geometry.js'
import { DRAFT_SIDE_MAX_M } from './limits/interface.js'
import { PT_TM06_LAT_DEG, PT_TM06_LON_DEG, TYPED_LAT_MAX_DEG } from './limits/precision.js'

/** @typedef {'pttm06'|'wgs84'} CoordSystem */

/** Os sistemas em que se escreve, com a chave do nome, o código e as casas decimais (~1 cm). */
export const COORD_SYSTEMS = {
  pttm06: { label: 'coord.pttm06', epsg: 'EPSG:3763', decimals: 2 },
  wgs84: { label: 'coord.wgs84', epsg: 'EPSG:4326', decimals: 7 },
}

const PT_TM06 = CRS_OPTIONS.find((o) => o.code === COORD_SYSTEMS.pttm06.epsg).def

const within = (/** @type {number} */ v, /** @type {number[]} */ range) =>
  v >= range[0] && v <= range[1]

/** Se o ponto [lon, lat] está na caixa em que o PT-TM06 vale. */
export const inPtTm06 = (/** @type {number[]} */ p) =>
  within(p[0], PT_TM06_LON_DEG) && within(p[1], PT_TM06_LAT_DEG)

/**
 * O sistema em que um ponto se mostra enquanto não se escolhe outro.
 * @param {number[]|null} [point]
 * @returns {CoordSystem}
 */
export const defaultSystem = (point = null) => (!point || inPtTm06(point) ? 'pttm06' : 'wgs84')

/**
 * [lon, lat] nas coordenadas do sistema: [M, P] em metros ou [longitude, latitude].
 * @param {number[]} point
 * @param {CoordSystem} system
 * @returns {number[]}
 */
export const toCoords = (point, system) =>
  system === 'pttm06' ? proj4(proj4.WGS84, PT_TM06, [point[0], point[1]]) : [point[0], point[1]]

const fromCoords = (/** @type {number[]} */ xy, system) =>
  system === 'pttm06' ? proj4(PT_TM06, proj4.WGS84, xy) : xy

/** As duas coordenadas de um ponto, em texto. */
export const coordTexts = (point, system) =>
  toCoords(point, system).map((v) => v.toFixed(COORD_SYSTEMS[system].decimals))

/** Um número escrito ou colado: vírgula ou ponto decimal, espaços e o sinal «−»; senão NaN. */
export function typedNumber(text) {
  const s = text.replace(/\s/g, '').replace(/^[−–]/, '-').replace(',', '.')
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN
}

/**
 * O ponto escrito em coordenadas.
 * @param {string[]} texts as duas coordenadas
 * @param {CoordSystem} system
 * @param {number[]|null} [from] o ponto que os campos mostravam: a coordenada em que
 *   não se mexeu fica a dele, sem o arredondamento do texto
 * @returns {{point: number[], error?: undefined}|{error: string, point?: undefined}}
 */
export function typedPoint(texts, system, from = null) {
  const shown = from && coordTexts(from, system)
  const exact = from && toCoords(from, system)
  const xy = texts.map((s, i) => (shown?.[i] === s ? exact[i] : typedNumber(s)))
  if (xy.some(Number.isNaN)) return { error: 'number' }
  if (system === 'wgs84')
    return Math.abs(xy[0]) <= 180 && Math.abs(xy[1]) <= TYPED_LAT_MAX_DEG
      ? { point: xy }
      : { error: 'degrees' }
  const point = fromCoords(xy, system)
  // longe da projecção a conta dá um valor qualquer, ou nenhum
  return inPtTm06(point) ? { point } : { error: 'pttm06' }
}

/** O comprimento e o azimute de um lado, em texto, com uma casa a mais do que o mapa. */
export function sideTexts(from, to) {
  const { m, deg } = sideOf(from, to)
  return [m.toFixed(2), ((Math.round(deg * 100) % 36000) / 100).toFixed(2)]
}

/**
 * O vértice pelo lado que lá chega; o que não se mudou no texto fica como estava.
 * @param {string[]} texts a distância e o azimute
 * @param {number[]} from o vértice anterior
 * @param {number[]} now o vértice como está
 * @returns {{point: number[], error?: undefined}|{error: string, point?: undefined}}
 */
export function typedSide(texts, from, now) {
  const shown = sideTexts(from, now)
  const { m, deg } = sideOf(from, now)
  const [d, a] = texts.map((s) => s.trim())
  const length = d === shown[0] ? m : typedValue('d', d)
  const azimuth = a === shown[1] ? deg : typedValue('a', a)
  if (!(length > 0)) return { error: 'distance' }
  if (azimuth == null || Number.isNaN(azimuth)) return { error: 'azimuth' }
  return { point: pointAt(from, length, azimuth) }
}

/** O vértice anterior de um anel (o do primeiro é o último). */
export const previousOf = (ring, index) => ring[(index - 1 + ring.length) % ring.length]

/**
 * O que impede um ponto escrito de ficar ligado aos vértices `neighbours`: em cima
 * de um deles, ou a mais do que um lado pode ter (uma troca de coordenadas).
 * @returns {'same'|'far'|null}
 */
export function linkProblem(point, neighbours) {
  const ds = neighbours.map((n) => distanceM(n, point))
  if (ds.some((d) => d < SAME_POINT_M)) return 'same'
  return ds.some((d) => d > DRAFT_SIDE_MAX_M) ? 'far' : null
}

/**
 * Os vértices separados por tabulações, para colar numa folha de cálculo: o número
 * e as duas coordenadas, com uma linha de títulos que diz o sistema.
 * @param {number[][]} ring
 * @param {CoordSystem} system
 * @param {string[]} titles os títulos do número e das duas coordenadas
 */
export function coordsTable(ring, system, [n, x, y]) {
  const { epsg } = COORD_SYSTEMS[system]
  return [
    [n, `${x} ${epsg}`, `${y} ${epsg}`],
    ...ring.map((p, i) => [String(i + 1), ...coordTexts(p, system)]),
  ]
    .map((row) => row.join('\t'))
    .join('\n')
}
