/**
 * Enquadramento do visualizador 3D: a caixa de pormenor (a missão e uma
 * margem), a malha e a imagem que lhe cabem, e o encaixe dessa caixa na
 * grelha do relevo em volta.
 *
 * O relevo global chega em blocos inteiros (~7,7 km de lado à latitude de
 * Portugal, com um de margem): uma cena do tamanho do relevo punha uma
 * imagem de 2048 px sobre mais de 20 km (~11 m por píxel) e uma malha de
 * 200 quadrículas com mais de 100 m cada. O pormenor passa a ser só a
 * missão; o resto do relevo fica em volta, em baixa resolução.
 *
 * Caixas [oeste, sul, este, norte] em graus WGS84, como em utils/terrain.js.
 */
import { M_PER_DEG_LAT, metersPerDegLon } from './units.js'
import {
  OUTER_SEGMENTS,
  MIN_SEGMENTS,
  MAX_SEGMENTS,
  TARGET_CELL_M,
  FOCUS_MARGIN_FRAC,
  FOCUS_MIN_MARGIN_M,
  SNAP_FULL_FRAC,
} from '../mission/limits/interface.js'

export { OUTER_SEGMENTS, MIN_SEGMENTS, MAX_SEGMENTS } from '../mission/limits/interface.js'

const TILE = 256

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const isBox = (b) => Array.isArray(b) && b.length >= 4 && b.every(Number.isFinite)

/** Uma caixa com os cantos por ordem (oeste < este, sul < norte). */
export function orderedBox(b) {
  return [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])]
}

/** A caixa dos pontos [lon, lat, …] válidos, ou null sem nenhum. */
export function pointsBox(points) {
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  for (const p of points ?? []) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue
    w = Math.min(w, p[0])
    e = Math.max(e, p[0])
    s = Math.min(s, p[1])
    n = Math.max(n, p[1])
  }
  return Number.isFinite(w) ? [w, s, e, n] : null
}

/**
 * A caixa de pormenor: a dos pontos da missão com uma margem (uma fracção
 * do lado maior, nunca menos de `minMarginM`), recortada pela do relevo.
 * Sem pontos, ou com eles todos fora do relevo, a caixa do relevo inteira.
 */
export function focusBox(
  bbox,
  points,
  { marginFrac = FOCUS_MARGIN_FRAC, minMarginM = FOCUS_MIN_MARGIN_M } = {},
) {
  if (!isBox(bbox)) return null
  const full = orderedBox(bbox)
  const box = pointsBox(points)
  if (!box) return full
  const mLon = metersPerDegLon((box[1] + box[3]) / 2) || 1
  const sideM = Math.max((box[2] - box[0]) * mLon, (box[3] - box[1]) * M_PER_DEG_LAT)
  const marginM = Math.max(minMarginM, sideM * marginFrac)
  const out = [
    Math.max(full[0], box[0] - marginM / mLon),
    Math.max(full[1], box[1] - marginM / M_PER_DEG_LAT),
    Math.min(full[2], box[2] + marginM / mLon),
    Math.min(full[3], box[3] + marginM / M_PER_DEG_LAT),
  ]
  return out[0] < out[2] && out[1] < out[3] ? out : full
}

/**
 * Encaixa a caixa de pormenor nas linhas de uma grelha de `n` quadrículas
 * de lado sobre o relevo, alargando-a para fora (e até três quadrículas, o
 * mínimo para a grelha em volta ter um buraco com fundo). Os índices contam
 * de oeste (ix) e de NORTE (iy), como os vértices de uma PlaneGeometry.
 *
 * Devolve null quando o pormenor já ocupa quase todo o relevo (um MDT
 * importado, recortado pela missão): aí a cena é o relevo inteiro.
 */
export function snapToGrid(box, bbox, n = OUTER_SEGMENTS) {
  if (!isBox(box) || !isBox(bbox) || !(n >= 6)) return null
  const full = orderedBox(bbox)
  const dLon = (full[2] - full[0]) / n
  const dLat = (full[3] - full[1]) / n
  if (!(dLon > 0) || !(dLat > 0)) return null
  const widen = (a, b) => {
    let lo = clamp(Math.floor(a + 1e-9), 0, n)
    let hi = clamp(Math.ceil(b - 1e-9), 0, n)
    while (hi - lo < 3) {
      if (lo > 0) lo -= 1
      if (hi - lo < 3 && hi < n) hi += 1
    }
    return [lo, hi]
  }
  const [ix0, ix1] = widen((box[0] - full[0]) / dLon, (box[2] - full[0]) / dLon)
  const [iy0, iy1] = widen((full[3] - box[3]) / dLat, (full[3] - box[1]) / dLat)
  if (ix1 - ix0 >= SNAP_FULL_FRAC * n && iy1 - iy0 >= SNAP_FULL_FRAC * n) return null
  return {
    box: [full[0] + ix0 * dLon, full[3] - iy1 * dLat, full[0] + ix1 * dLon, full[3] - iy0 * dLat],
    ix0,
    ix1,
    iy0,
    iy1,
  }
}

/** Quadrículas de lado da malha de pormenor para um lado maior em metros. */
export function meshSegments(sideM) {
  if (!(sideM > 0)) return MIN_SEGMENTS
  return clamp(Math.ceil(sideM / TARGET_CELL_M), MIN_SEGMENTS, MAX_SEGMENTS)
}

/** Fracção vertical [0,1] de uma latitude em Web Mercator (0 = Norte). */
export function mercatorN(lat) {
  const s = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)))
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)
}

/**
 * O maior nível de zoom (até `maxZoom`) em que a caixa cabe em `maxPx`
 * píxeis no lado maior; nunca abaixo de 6.
 */
export function imageryZoom(box, maxPx = 2048, maxZoom = 19) {
  const [w, s, e, n] = orderedBox(box)
  for (let z = maxZoom; z >= 6; z--) {
    const k = TILE * 2 ** z
    const wPx = ((e - w) / 360) * k
    const hPx = (mercatorN(s) - mercatorN(n)) * k
    if (Math.max(wPx, hPx) <= maxPx) return z
  }
  return 6
}

/** Metros por píxel da imagem a um nível de zoom, na latitude dada. */
export function imageryResolutionM(zoom, lat) {
  return (metersPerDegLon(lat) * 360) / (TILE * 2 ** zoom)
}
