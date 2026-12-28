/**
 * Como se distinguem os voos no mapa e no relatório sem ser só pela cor: os de uma base
 * têm todos a cor dela, e as cores repetem-se da nona base (ou voo) em diante. Cada voo tem
 * um traço — cheio, tracejado ou ponteado —, à vez dentro da mesma cor, e o rótulo fica num
 * ponto das suas linhas longe dos vértices, das bases e dos outros rótulos. Lógica pura.
 */
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { BASE_COLORS } from './bases.js'

/** Os traços, em px (setLineDash e dashArray); o primeiro é cheio. */
export const FLIGHT_DASHES = Object.freeze([
  Object.freeze([]),
  Object.freeze([14, 5]),
  Object.freeze([3, 5]),
])

/**
 * O traço de cada voo, um índice de FLIGHT_DASHES: voos seguidos com a mesma cor têm traços
 * diferentes.
 * @param {Array<{id: any}>|null} blocks
 * @param {Record<any, {color?: string, flight?: number}>|null} [byBlock] layoutBlocks
 * @returns {Map<any, number>}
 */
export function flightPatterns(blocks, byBlock = null) {
  const list = [...(blocks ?? [])].sort(
    (a, b) => (byBlock?.[a.id]?.flight ?? a.id) - (byBlock?.[b.id]?.flight ?? b.id),
  )
  /** @type {Map<string, number>} */
  const seen = new Map()
  const out = new Map()
  list.forEach((b, i) => {
    // sem base, a cor é a do voo na paleta, que tem as mesmas oito
    const color = byBlock?.[b.id]?.color ?? `voo ${i % BASE_COLORS.length}`
    const k = seen.get(color) ?? 0
    seen.set(color, k + 1)
    out.set(b.id, k % FLIGHT_DASHES.length)
  })
  return out
}

/** Os pontos de cada linha onde o rótulo pode ficar. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8]
/** Quantas linhas se experimentam por voo. */
const TRIED = 9
/** A partir daqui (fracção do tamanho do voo) estar mais longe já não conta. */
const CLEAR = 0.35

/**
 * Onde fica o rótulo de cada voo: no meio das linhas dele, ou, com alguma coisa ao pé, no
 * ponto delas mais longe do que se evita (vértices, bases, os rótulos já postos).
 * @param {Array<{id: any, lines: number[][][], controlFrom?: number}>|null} blocks
 * @param {number[][]} [avoid] pontos [lon, lat]
 * @returns {Map<any, number[]>}
 */
export function flightLabelPoints(blocks, avoid = []) {
  const out = new Map()
  const taken = [...avoid]
  for (const b of blocks ?? []) {
    const survey = Number.isInteger(b.controlFrom) ? b.lines.slice(0, b.controlFrom) : b.lines
    const lines = survey.length ? survey : b.lines
    if (!lines?.length) continue
    const kx = metersPerDegLon(lines[0][0][1])
    const far = (p, q) => Math.hypot((p[0] - q[0]) * kx, (p[1] - q[1]) * M_PER_DEG_LAT)
    const at = (seg, f) => {
      const [p, q] = [seg[0], seg[seg.length - 1]]
      return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]
    }
    const ends = lines.flatMap((l) => [l[0], l[l.length - 1]])
    const mid = ends.reduce(
      (s, p) => [s[0] + p[0] / ends.length, s[1] + p[1] / ends.length],
      [0, 0],
    )
    const size = Math.max(1, ...ends.map((p) => far(p, mid)))
    const step = Math.max(1, Math.floor(lines.length / TRIED))
    let best = null
    for (let i = Math.floor((lines.length - 1) / 2) % step; i < lines.length; i += step)
      for (const f of ALONG) {
        const p = at(lines[i], f)
        const clear = Math.min(CLEAR * size, ...taken.map((q) => far(p, q)))
        const score = clear - 0.2 * far(p, mid)
        if (!best || score > best.score) best = { p, score }
      }
    out.set(b.id, best.p)
    taken.push(best.p)
  }
  return out
}
