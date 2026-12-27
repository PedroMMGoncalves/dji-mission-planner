/**
 * Medidas de um desenho por acabar (#274): o comprimento e o azimute de cada
 * lado, e o vértice seguinte a partir do cursor, do que se escreveu (a
 * distância e o azimute presos) e dos ângulos de 45°. Serve qualquer desenho por
 * vértices: um modo passa a ter medidas com uma linha em `DRAFT_SHAPES`. Lógica
 * pura; o estado e o teclado estão em hooks/useDraftEntry.js, os rótulos em
 * components/map/drawMeasures.js.
 *
 * Distâncias, rumos e áreas na esfera do Turf, como no resto da aplicação: um
 * lado escrito com 400 m mede 400 m no cartão e no plano.
 */
import * as turf from '@turf/turf'
import { SAME_POINT_M } from './limits/geometry.js'
import { DRAFT_SIDE_MAX_M, DRAFT_SNAP_DEG } from './limits/interface.js'
import { OUT_OF_SIGHT_TOL_M } from './limits/sight.js'

/**
 * Os modos de desenho com medidas: se a linha fecha num polígono e os vértices
 * que precisa para se concluir.
 * @type {Record<string, {closed: boolean, min: number}>}
 */
export const DRAFT_SHAPES = {
  draw: { closed: true, min: 3 },
}

/** @typedef {'d'|'a'} EntryField a distância ou o azimute */
/** @typedef {{typed: {d: string, a: string}, field: EntryField}} Entry */
/**
 * @typedef {object} NextVertex
 * @property {number[]} point [lon, lat]
 * @property {number|null} m comprimento do lado; null no primeiro vértice
 * @property {number|null} deg azimute do lado; null no primeiro vértice
 * @property {boolean} lockD distância escrita
 * @property {boolean} lockA azimute escrito
 * @property {boolean} snapped preso a um múltiplo de 45°
 */

/** @type {Entry} */
export const NO_ENTRY = { typed: { d: '', a: '' }, field: 'd' }

const norm = (deg) => ((deg % 360) + 360) % 360

/** Comprimento (m) e azimute (0–360°, 0 = norte) do lado de `a` para `b`. */
export function sideOf(a, b) {
  return { m: turf.distance(a, b, { units: 'meters' }), deg: norm(turf.bearing(a, b)) }
}

/** O ponto a `m` metros de `from`, no azimute `deg`. */
export function pointAt(from, m, deg) {
  return turf.destination(from, m, deg, { units: 'meters' }).geometry.coordinates
}

/** Azimute com uma casa: 359,97 é 0.0, e não 360.0. */
export function azimuthText(deg) {
  return ((Math.round(deg * 10) % 3600) / 10).toFixed(1)
}

/**
 * O valor do que se escreveu, com vírgula ou ponto decimal: null com o campo
 * vazio, NaN se não serve (uma distância nula ou sem fim, um azimute acima de 360°).
 * @param {EntryField} field
 * @param {string} text
 */
export function typedValue(field, text) {
  if (text === '') return null
  const n = /^(\d+[.,]?\d*|[.,]\d+)$/.test(text) ? Number(text.replace(',', '.')) : NaN
  if (field === 'a') return n <= 360 ? n % 360 : NaN
  return n > 0 && n <= DRAFT_SIDE_MAX_M ? n : NaN
}

/** Se há alguma coisa escrita. */
export const hasTyped = ({ typed }) => typed.d !== '' || typed.a !== ''

/**
 * O campo com o texto novo: só algarismos e um separador decimal.
 * @param {Entry} entry
 * @param {EntryField} field
 * @param {string} text
 * @returns {Entry}
 */
export function setTyped(entry, field, text) {
  let sep = false
  const clean = [...text]
    .filter((c) => {
      if (/\d/.test(c)) return true
      if (sep || (c !== ',' && c !== '.')) return false
      sep = true
      return true
    })
    .join('')
  return { typed: { ...entry.typed, [field]: clean }, field }
}

/**
 * Apaga o último carácter do campo activo ou, se está vazio, do outro (que passa
 * a activo); null sem nada escrito.
 * @param {Entry} entry
 * @returns {Entry|null}
 */
export function eraseTyped(entry) {
  if (!hasTyped(entry)) return null
  const field = entry.typed[entry.field] !== '' ? entry.field : entry.field === 'd' ? 'a' : 'd'
  return setTyped(entry, field, entry.typed[field].slice(0, -1))
}

/**
 * O vértice seguinte. O que está escrito manda; o resto vem do cursor. Preso aos
 * 45°, o lado fica no múltiplo mais próximo a contar do lado anterior (do norte,
 * no primeiro lado), com o comprimento até onde o cursor se projecta nele.
 * @param {{vertices: number[][], cursor: number[]|null, typed?: {d: string, a: string},
 *   snap?: boolean}} o
 * @returns {NextVertex|null} null se falta a direcção ou a distância, ou se o
 *   que está escrito não serve
 */
export function nextVertex({ vertices, cursor, typed = NO_ENTRY.typed, snap = false }) {
  const last = vertices[vertices.length - 1]
  if (!last)
    return cursor
      ? { point: cursor, m: null, deg: null, lockD: false, lockA: false, snapped: false }
      : null
  const d = typedValue('d', typed.d)
  const a = typedValue('a', typed.a)
  if (Number.isNaN(d) || Number.isNaN(a)) return null
  // em cima do último vértice o cursor não dá direcção nenhuma
  const free = cursor ? sideOf(last, cursor) : null
  const aim = free && free.m > 0 ? free : null
  if (!aim && (d == null || a == null)) return null
  let m = d ?? aim.m
  let deg = a ?? aim.deg
  const snapped = snap && a == null
  if (snapped) {
    const ref = vertices.length > 1 ? sideOf(last, vertices[vertices.length - 2]).deg + 180 : 0
    deg = norm(ref + Math.round((aim.deg - ref) / DRAFT_SNAP_DEG) * DRAFT_SNAP_DEG)
    if (d == null) m = aim.m * Math.cos(((aim.deg - deg) * Math.PI) / 180)
  }
  const asIs = d == null && a == null && !snapped
  return {
    point: asIs ? cursor : pointAt(last, m, deg),
    m,
    deg,
    lockD: d != null,
    lockA: a != null,
    snapped,
  }
}

/** Se o vértice se pode pôr: não em cima do anterior, a repeti-lo. */
export const canPlace = (next) => next != null && (next.m == null || next.m >= SAME_POINT_M)

/** Os lados já desenhados: {mid, m, deg}. */
export function draftSides(vertices) {
  return vertices.slice(1).map((b, i) => {
    const a = vertices[i]
    return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...sideOf(a, b) }
  })
}

/**
 * O comprimento do desenho e, num polígono de três ou mais pontos, o perímetro
 * com o lado que o fecha e a área.
 * @param {number[][]} points
 * @param {boolean} closed
 * @returns {{lengthM: number, areaM2: number|null}}
 */
export function draftTotals(points, closed) {
  const ring = closed && points.length > 2
  const line = ring ? [...points, points[0]] : points
  const lengthM = draftSides(line).reduce((s, x) => s + x.m, 0)
  return { lengthM, areaM2: ring ? turf.area(turf.polygon([line])) : null }
}

/**
 * Até onde se vê de uma base (m): o alcance visual menos o raio da zona dela,
 * porque se pode descolar de qualquer ponto da zona. É a conta do preflight
 * (flightsOutOfSight, blockWorstVlosM): sem o mínimo de flightRadiusFor, que
 * serve para cortar voos e aqui dava por visível o que não se vê.
 * @param {number|null} vlosM
 * @param {number} zoneRadiusM
 * @returns {number|null} null sem alcance visual conhecido
 */
export function sightReachM(vlosM, zoneRadiusM) {
  return vlosM > 0 ? Math.max(0, vlosM - zoneRadiusM) : null
}

/**
 * A distância à base mais próxima. Se essa não alcança o ponto e outra alcança
 * (com uma zona mais pequena), é a que alcança.
 * @template {{point: number[], reachM: number|null}} B
 * @param {number[]} point
 * @param {B[]} bases
 * @returns {{base: B, m: number, beyond: boolean}|null}
 */
export function nearestBase(point, bases) {
  const all = bases.map((base) => {
    const { m } = sideOf(base.point, point)
    return { base, m, beyond: base.reachM != null && m > base.reachM + OUT_OF_SIGHT_TOL_M }
  })
  all.sort((p, q) => Number(p.beyond) - Number(q.beyond) || p.m - q.m)
  return all[0] ?? null
}
