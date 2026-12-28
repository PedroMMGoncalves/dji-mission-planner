/**
 * Zonas de exclusão desenhadas e editadas no mapa (#274): a geometria das três
 * formas (polígono, círculo e faixa), o que uma zona tem de cumprir e as marcas
 * «não sobrevoar».
 *
 * Uma zona toda dentro da área é um buraco dela (`holes`), qualquer que seja a forma
 * com que se desenhou, e a marca é o índice dela em `split.noFlyZones`. As que ficam
 * fora, ou atravessam o contorno, são sempre «não sobrevoar» (outsideZones.js). Uma
 * zona não se cruza a si própria nem toca noutra: duas não se juntam, porque podiam
 * ter marcas diferentes, e a junção mudava uma delas.
 *
 * Lógica pura, sem React. Os anéis são abertos, [[lon, lat], ...].
 */
import * as turf from '@turf/turf'
import { ringToPolygon } from '../utils/geo.js'
import { polyIntersect } from '../utils/polyOps.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import { finishDraft } from './draft.js'
import { noFlyIndices } from './noFly.js'
import { ZONE_MITRE_MAX, ZONE_TOUCH_M } from './limits/precision.js'
import { ZONE_CIRCLE_VERTICES, ZONE_INSET_M, ZONE_MIN_AREA_M2 } from './limits/zones.js'

/** As formas com que se desenha uma zona. */
export const ZONE_SHAPES = ['polygon', 'circle', 'strip']

/** Vértices com que cada forma se pode concluir. */
export const ZONE_MIN_POINTS = { polygon: 3, circle: 1, strip: 2 }

/** Um ponto deslocado `east` e `north` metros. */
export const offsetPoint = ([lon, lat], east, north) => [
  lon + east / metersPerDegLonSafe(lat),
  lat + north / M_PER_DEG_LAT,
]

export const distanceM = (a, b) => turf.distance(a, b, { units: 'meters' })

// um polígono inscrito ficava dentro do círculo pedido; por fora dele, a zona
// nunca é mais pequena do que se desenhou
const OUTSIDE_K = 1 / Math.cos(Math.PI / ZONE_CIRCLE_VERTICES)

/** O círculo em polígono, por fora: o meio de cada lado está a `radiusM`. */
export function circleRing(centre, radiusM) {
  return Array.from({ length: ZONE_CIRCLE_VERTICES }, (_, i) => {
    const a = (2 * Math.PI * i) / ZONE_CIRCLE_VERTICES
    const r = radiusM * OUTSIDE_K
    return offsetPoint(centre, r * Math.sin(a), r * Math.cos(a))
  })
}

/**
 * A faixa de largura `widthM` à volta de uma linha, com as pontas redondas; null
 * se a linha se fecha sobre si própria (a faixa ficava com um buraco).
 */
export function stripRing(line, widthM) {
  const band = turf.buffer(turf.lineString(line), (widthM / 2) * OUTSIDE_K, {
    units: 'meters',
    steps: ZONE_CIRCLE_VERTICES / 4,
  })
  const rings = band?.geometry.coordinates ?? []
  return rings.length === 1 ? /** @type {number[][]} */ (rings[0].slice(0, -1)) : null
}

/**
 * Os contornos em que uma zona pode ficar: o da área e o das outras partes de um
 * ficheiro usadas como células. As células de uma grelha estão dentro da área.
 */
export function areasOf(ring, cells) {
  const main = ringToPolygon(ring)
  const parts = (cells ?? [])
    .map((c) => ringToPolygon(c))
    .filter((c) => !turf.booleanPointInPolygon(turf.pointOnFeature(c), main))
  return [main, ...parts]
}

const outline = (poly) => /** @type {any} */ (turf.polygonToLine(poly))

/** Toda dentro do contorno, sem lhe tocar. */
export const within = (zone, area) =>
  zone.geometry.coordinates[0].every((p) =>
    turf.booleanPointInPolygon(p, area, { ignoreBoundary: true }),
  ) && turf.lineIntersect(outline(zone), outline(area)).features.length === 0

/**
 * O que uma zona não cumpre: `cross` (cruza-se a si própria), `small`, `outside`
 * (fora da área), `partly` (parte fora) e `overlap` (toca na zona `n`).
 * @param {number[][]} ring o anel da zona
 * @param {{ring: number[][]|null, cells?: number[][][]|null, others: {n: number, ring: number[][]}[]}} o
 *   a área (null: a zona pode sair dela) e as outras zonas, com o número de cada uma
 * @returns {{code: string, n?: number}[]}
 */
export function zoneProblems(ring, { ring: area, cells = null, others }) {
  const zone = ringToPolygon(ring)
  const out = []
  if (turf.kinks(zone).features.length > 0) out.push({ code: 'cross' })
  if (turf.area(zone) < ZONE_MIN_AREA_M2) out.push({ code: 'small' })
  const areas = area ? areasOf(area, cells) : []
  if (area && !areas.some((a) => within(zone, a)))
    out.push({ code: areas.every((a) => turf.booleanDisjoint(zone, a)) ? 'outside' : 'partly' })
  for (const o of others)
    if (!turf.booleanDisjoint(zone, ringToPolygon(o.ring))) out.push({ code: 'overlap', n: o.n })
  return out
}

/** As zonas com o seu número (o do mapa e do painel, zoneNumbers.js), menos a `except`. */
export const numbered = (holes, except = -1, numbers = null) =>
  holes.map((ring, i) => ({ n: numbers?.[i] ?? i + 1, ring })).filter((_, i) => i !== except)

/**
 * O problema que uma edição traz a uma zona, ou null. Um que ela já tivesse (um
 * ficheiro com a zona encostada ao contorno) não impede de a acertar. `problems`:
 * zoneProblems, ou outsideProblems numa zona que pode sair da área.
 */
export function editProblem(before, after, ctx, problems = zoneProblems) {
  const key = (p) => `${p.code}${p.n ?? ''}`
  const had = new Set(problems(before, ctx).map(key))
  return problems(after, ctx).find((p) => !had.has(key(p))) ?? null
}

/**
 * A distância de um ponto a um contorno fechado, com os lados direitos em graus, como
 * os trata o teste de dentro e fora: a do Turf segue o círculo máximo, que num lado de
 * 2,5 km se afasta deles perto de 10 cm.
 */
export function planarDistanceM(v, line) {
  const kx = metersPerDegLonSafe(v[1])
  const m = line.map((p) => [(p[0] - v[0]) * kx, (p[1] - v[1]) * M_PER_DEG_LAT])
  return Math.min(
    ...m.slice(1).map((b, i) => {
      const a = m[i]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const k = -(a[0] * dx + a[1] * dy) / Math.max(dx * dx + dy * dy, 1e-12)
      const t = Math.min(1, Math.max(0, k))
      return Math.hypot(a[0] + t * dx, a[1] + t * dy)
    }),
  )
}

/**
 * Os vértices de uma zona encostados ao contorno da área ou a outra zona (a prisão a
 * vértices e lados deixa-os lá em cima) recuam `ZONE_INSET_M` para dentro da própria
 * zona, na bissectriz do canto: os dois lados que lá se juntam afastam-se por igual,
 * e o número de vértices não muda.
 * @param {number[][]} ring
 * @param {{ring: number[][]|null, cells?: number[][][]|null, others: {ring: number[][]}[]}} ctx
 *   `ring` null: só contam as outras zonas
 * @param {number|null} [only] só este vértice (numa edição, o que se mexeu)
 * @returns {{ring: number[][], moved: boolean}}
 */
export function drawInside(ring, { ring: area, cells = null, others }, only = null) {
  const lines = [
    ...(area ? areasOf(area, cells) : []),
    ...others.map((o) => ringToPolygon(o.ring)),
  ].map((poly) => poly.geometry.coordinates[0])
  const touches = (v) => lines.some((line) => planarDistanceM(v, line) <= ZONE_TOUCH_M)
  const kx = metersPerDegLonSafe(ring[0][1])
  const turn = Math.sign(
    ring.reduce((s, a, i) => {
      const b = ring[(i + 1) % ring.length]
      return (
        s + (a[0] - ring[0][0]) * (b[1] - ring[0][1]) - (b[0] - ring[0][0]) * (a[1] - ring[0][1])
      )
    }, 0),
  )
  // a normal de um lado, para dentro da zona
  const normal = (a, b) => {
    const [x, y] = [(b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG_LAT]
    const len = Math.hypot(x, y)
    return len > 0 ? [(-y / len) * turn, (x / len) * turn] : [0, 0]
  }
  let moved = false
  const out = ring.map((v, i) => {
    if ((only != null && i !== only) || !touches(v)) return v
    const n1 = normal(ring[(i - 1 + ring.length) % ring.length], v)
    const n2 = normal(v, ring[(i + 1) % ring.length])
    const k = Math.min(
      ZONE_MITRE_MAX / Math.max(Math.hypot(n1[0] + n2[0], n1[1] + n2[1]), 1e-9),
      1 / Math.max(1 + n1[0] * n2[0] + n1[1] * n2[1], 1e-9),
    )
    moved = true
    return offsetPoint(
      [v[0], v[1]],
      (n1[0] + n2[0]) * k * ZONE_INSET_M,
      (n1[1] + n2[1]) * k * ZONE_INSET_M,
    )
  })
  return { ring: moved ? out : ring, moved }
}

/** O que de uma zona fica dentro da área, afastado do contorno; um pedaço por anel. */
function clipped(ring, areas) {
  const zone = ringToPolygon(ring)
  const out = []
  for (const area of areas) {
    const inner = turf.buffer(area, -ZONE_INSET_M, { units: 'meters' })
    const cut = inner ? polyIntersect(zone, inner) : null
    if (!cut) continue
    const { type, coordinates } = /** @type {any} */ (cut).geometry
    for (const [outer] of type === 'Polygon' ? [coordinates] : coordinates)
      if (turf.area(turf.polygon([outer])) >= ZONE_MIN_AREA_M2) out.push(outer.slice(0, -1))
  }
  return out
}

/**
 * As zonas que um desenho dá: `rings`, os buracos da área, ou `outside`, a que sai dela
 * ou fica fora, tal como se desenhou (placeZone).
 * @param {{shape: string, points: number[][], radiusM: number, widthM: number,
 *   ring: number[][], cells?: number[][][]|null, holes: number[][][]}} o `holes`: as
 *   zonas que já há, também as de fora
 * @returns {PlacedZone|{error: {code: string, n?: number}}}
 */
export function makeZones({ shape, points, radiusM, widthM, ring, cells = null, holes }) {
  const { ok, clean } = finishDraft(points, ZONE_MIN_POINTS[shape])
  if (!ok) return { error: { code: `few-${shape}` } }
  const others = numbered(holes)
  if (shape === 'polygon') return placeZone(clean, { ring, cells, others })
  const drawn = shape === 'circle' ? circleRing(clean[0], radiusM) : stripRing(clean, widthM)
  if (!drawn) return { error: { code: 'loop' } }
  return placeZone(drawn, { ring, cells, others }, { inset: false })
}

/**
 * @typedef {{rings: number[][][], outside?: number[][][], clipped: boolean,
 *   inset?: boolean}} PlacedZone
 */

/**
 * Uma zona a não sobrevoar no sítio em que está (#279): dentro da área é um buraco dela;
 * fora, ou a atravessar o contorno, fica inteira, à parte. Com `inset`, os vértices
 * encostados recuam (drawInside); no contorno, só os de uma que caiba na área.
 * @param {number[][]} drawn
 * @param {{ring: number[][], cells?: number[][][]|null, others: {n: number, ring: number[][]}[]}} ctx
 * @param {{inset?: boolean}} [o]
 * @returns {PlacedZone|{error: {code: string, n?: number}}}
 */
export function placeZone(drawn, { ring, cells = null, others }, { inset = true } = {}) {
  const settle = (ctx) => (inset ? drawInside(drawn, ctx) : { ring: drawn, moved: false })
  const inside = settle({ ring, cells, others })
  const [problem] = zoneProblems(inside.ring, { ring, cells, others })
  const said = (moved) => (moved ? { inset: true } : {})
  if (!problem) return { rings: [inside.ring], clipped: false, ...said(inside.moved) }
  if (problem.code !== 'outside' && problem.code !== 'partly') return { error: problem }
  const free = settle({ ring: null, others })
  const wrong = outsideProblems(free.ring, { ring, cells, others })[0]
  if (wrong) return { error: wrong }
  return { rings: [], outside: [free.ring], clipped: false, ...said(free.moved) }
}

/** O que uma zona que pode sair da área não cumpre: `covers`, se a tapa toda. */
export function outsideProblems(ring, { ring: area, cells = null, others }) {
  const zone = ringToPolygon(ring)
  const covers = areasOf(area, cells).some((a) => within(a, zone))
  return [...zoneProblems(ring, { ring: null, others }), ...(covers ? [{ code: 'covers' }] : [])]
}

/**
 * Uma zona «não levantar» tal como fica na área: inteira, cortada pelo contorno ou
 * recusada.
 * @param {number[][]} drawn
 * @param {{ring: number[][], cells?: number[][][]|null, others: {n: number, ring: number[][]}[]}} ctx
 * @returns {PlacedZone|{error: {code: string, n?: number}}}
 */
export function fitZone(drawn, { ring, cells = null, others }) {
  const problems = zoneProblems(drawn, { ring, cells, others })
  if (problems.length === 0) return { rings: [drawn], clipped: false }
  if (problems[0].code !== 'partly') return { error: problems[0] }
  const areas = areasOf(ring, cells)
  const zone = ringToPolygon(drawn)
  if (areas.some((a) => within(a, zone))) return { error: { code: 'covers' } }
  const rings = clipped(drawn, areas)
  if (rings.length === 0) return { error: { code: 'outside' } }
  for (const r of rings) {
    const [problem] = zoneProblems(r, { ring, cells, others })
    if (problem) return { error: problem }
  }
  return { rings, clipped: true }
}

/**
 * A primeira zona (o índice) que uma mudança do contorno deixa toda de fora, ou
 * -1. Uma que ele atravesse vê-se no mapa e bloqueia o plano (validateRing); uma
 * toda de fora não se via em lado nenhum.
 */
export function zoneLeftOut(before, after, holes) {
  const [was, now] = [ringToPolygon(before), ringToPolygon(after)]
  return holes.findIndex((h) => {
    const zone = ringToPolygon(h)
    return !turf.booleanDisjoint(zone, was) && turf.booleanDisjoint(zone, now)
  })
}

/* ---- as marcas «não sobrevoar»: índices em `holes` --------------------- */

/** As marcas com a zona `index` marcada ou não. */
export function withMark(marks, holes, index, noFly) {
  const others = noFlyIndices({ noFlyZones: marks }, holes).filter((i) => i !== index)
  return noFlyIndices({ noFlyZones: noFly ? [...others, index] : others }, holes)
}

/** As marcas depois de acrescentar `added` zonas ao fim de `holes`. */
export function marksAfterAdd(marks, holes, added, noFly) {
  // as que não eram de nenhuma zona saem: passavam para as novas
  const kept = noFlyIndices({ noFlyZones: marks }, holes)
  return noFly ? [...kept, ...Array.from({ length: added }, (_, i) => holes.length + i)] : kept
}

/** As marcas depois de tirar a zona `index`: as seguintes descem um lugar com a sua zona. */
export const marksAfterDelete = (marks, holes, index) =>
  noFlyIndices({ noFlyZones: marks }, holes)
    .filter((i) => i !== index)
    .map((i) => (i > index ? i - 1 : i))

/** A nota das zonas acabadas de criar, com os nomes que o cartão lhes dá (Z1, Z2…). */
export const madeNote = (noFly, numbers) => ({
  code: noFly ? 'made-nofly' : 'made-survey',
  vars: { zones: numbers.map((n) => `Z${n}`).join(', ') },
})
