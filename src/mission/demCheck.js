/**
 * As cotas de um MDT importado parecem certas? Compara-as com o relevo global no mesmo sítio
 * e, sem ele, com o que há na Terra ou em Portugal.
 *
 * Um MDT em centímetros, em pés ou com a altura de outro sistema, que o ficheiro não declara,
 * lê-se sem erro, e a aeronave voava à altura errada. Só dúvidas: quem importa responde
 * (useTerrain). Lógica pura, sem React.
 */
import { inPortugal } from './importCheck.js'
import {
  DEM_CHECK_GRID,
  DEM_CHECK_MIN_POINTS,
  DEM_CORRELATION,
  DEM_ELEVATION_PT_M,
  DEM_ELEVATION_WORLD_M,
  DEM_OFFSET_M,
  DEM_RELIEF_MIN_M,
  DEM_RELIEF_RATIO,
} from './limits/terrain.js'

/**
 * @typedef {{kind: 'offset', m: number, own: number, global: number}
 *   | {kind: 'relief', ratio: number}
 *   | {kind: 'range', min: number, max: number}} DemDoubt
 *   `offset`: quanto as cotas estão acima do relevo global (mediana), e as duas medianas;
 *   `relief`: quantas vezes o desnível é o do relevo global; `range`: cotas que não há ali
 */

const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length

/**
 * @param {{elevationAt: (lon: number, lat: number) => number|null}} own o importado
 * @param {{elevationAt: (lon: number, lat: number) => number|null}|null} global
 * @param {number[]} box [oeste, sul, este, norte]
 * @returns {DemDoubt|null} a maior dúvida; null se nada parece errado
 */
export function demDoubt(own, global, box) {
  const pairs = []
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < DEM_CHECK_GRID; i++)
    for (let j = 0; j < DEM_CHECK_GRID; j++) {
      const lon = box[0] + ((box[2] - box[0]) * (i + 0.5)) / DEM_CHECK_GRID
      const lat = box[1] + ((box[3] - box[1]) * (j + 0.5)) / DEM_CHECK_GRID
      const a = own.elevationAt(lon, lat)
      if (!Number.isFinite(a)) continue
      min = Math.min(min, a)
      max = Math.max(max, a)
      // zero certo no relevo global é o mar ou um buraco: não serve para comparar
      const b = global?.elevationAt(lon, lat)
      if (Number.isFinite(b) && b !== 0) pairs.push([a, b])
    }
  if (min > max) return null
  if (pairs.length >= DEM_CHECK_MIN_POINTS) {
    const a = pairs.map((p) => p[0])
    const b = pairs.map((p) => p[1])
    const m = median(pairs.map(([x, y]) => x - y))
    if (Math.abs(m) > DEM_OFFSET_M) return { kind: 'offset', m, own: median(a), global: median(b) }
    const [ma, mb] = [mean(a), mean(b)]
    const sa = Math.sqrt(mean(a.map((x) => (x - ma) ** 2)))
    const sb = Math.sqrt(mean(b.map((x) => (x - mb) ** 2)))
    const relief = Math.max(Math.max(...a) - Math.min(...a), Math.max(...b) - Math.min(...b))
    if (relief >= DEM_RELIEF_MIN_M && sa > 0 && sb > 0) {
      // o mesmo relevo, noutra escala; um sítio que mudou (uma pedreira) não segue o antigo
      const r = mean(pairs.map(([x, y]) => (x - ma) * (y - mb))) / (sa * sb)
      const ratio = sa / sb
      if (r > DEM_CORRELATION && (ratio > DEM_RELIEF_RATIO || ratio < 1 / DEM_RELIEF_RATIO))
        return { kind: 'relief', ratio }
    }
  }
  const [lo, hi] = inPortugal([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2])
    ? DEM_ELEVATION_PT_M
    : DEM_ELEVATION_WORLD_M
  return min < lo || max > hi ? { kind: 'range', min, max } : null
}

/**
 * Os valores de uma dúvida, para as frases (`imp.dem.*`, `preflight.terrain-doubt-*`).
 * @param {DemDoubt} d
 * @returns {Record<string, number|string>}
 */
export function demDoubtVars(d) {
  if (d.kind === 'offset')
    return {
      m: Math.round(Math.abs(d.m)),
      own: Math.round(d.own),
      global: Math.round(d.global),
    }
  if (d.kind === 'relief') return { ratio: d.ratio < 1 ? d.ratio.toFixed(2) : d.ratio.toFixed(1) }
  return { min: Math.round(d.min), max: Math.round(d.max) }
}
