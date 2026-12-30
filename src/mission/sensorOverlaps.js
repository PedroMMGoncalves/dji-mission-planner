/**
 * As sobreposições de cada tipo de sensor. Uma câmara cobre o chão com fotografias
 * (80/70); um LiDAR cobre-o com a faixa do feixe, a que bastam 50 % entre linhas, e a
 * frontal é só a das fotografias da L3, a 70 %. Ao trocar de câmara para LiDAR, ou ao
 * contrário, guardam-se as do sensor que se deixa e repõem-se as que o outro tinha, ou as
 * omissões na primeira vez. Entre dois sensores do mesmo tipo nada muda.
 *
 * Só na troca feita à mão e na de um modelo de missão, que fica com as que trouxer: um
 * projecto e a Geofísica trazem ou deixam os seus valores. Lógica pura.
 */
import { PAYLOADS } from '../data/drones.js'
import { DEFAULT_PARAMS } from './defaults.js'

/** @typedef {{frontOverlap: number, sideOverlap: number}} Overlaps */
/** @typedef {'camera'|'lidar'} OverlapKind */
/**
 * O que cada tipo tinha ao deixar-se: na área e, se tinha as suas, no corredor.
 * @typedef {Partial<Record<OverlapKind, {area: Overlaps, corridor?: Overlaps}>>} OverlapMemory
 */

export const OVERLAP_KEYS = /** @type {const} */ (['frontOverlap', 'sideOverlap'])

/** @type {Record<OverlapKind, Overlaps>} */
export const OVERLAP_DEFAULTS = {
  camera: { frontOverlap: DEFAULT_PARAMS.frontOverlap, sideOverlap: DEFAULT_PARAMS.sideOverlap },
  // 70 %: guia de operação da Zenmuse L2 (pág. 28), nuvem de pontos com ortofoto
  lidar: { frontOverlap: 70, sideOverlap: 50 },
}

const overlapsOf = (/** @type {any} */ v) => ({
  frontOverlap: v.frontOverlap,
  sideOverlap: v.sideOverlap,
})

/**
 * O tipo do sensor montado; null para o que não tem sobreposições (o magnetómetro).
 * @param {{payloadId: string}} drone
 * @param {{mode?: string}|null|undefined} custom o sensor próprio
 * @returns {OverlapKind|null}
 */
export function overlapKind(drone, custom) {
  const type = PAYLOADS[drone?.payloadId]?.type
  const kind = type === 'custom' ? (custom?.mode ?? 'camera') : type
  return kind === 'camera' || kind === 'lidar' ? kind : null
}

/**
 * O que a troca de sensor muda nas sobreposições, ou null se o tipo é o mesmo.
 * @param {{from: OverlapKind|null, to: OverlapKind|null, params: Overlaps,
 *   corridor?: (Overlaps & {ownParams?: boolean})|null, memory?: OverlapMemory|null}} o
 * @returns {{params: Overlaps, corridor: Overlaps|null, memory: OverlapMemory}|null}
 *   `corridor` null: o corredor usa as da área, e não muda
 */
export function swapOverlaps({ from, to, params, corridor = null, memory = null }) {
  if (!from || !to || from === to) return null
  const own = corridor?.ownParams === true
  const known = memory?.[to]
  const area = { ...OVERLAP_DEFAULTS[to], ...known?.area }
  return {
    params: area,
    // sem as suas com o outro sensor, o corredor usava as da área
    corridor: own ? { ...area, ...known?.corridor } : null,
    memory: {
      ...memory,
      [from]: { area: overlapsOf(params), ...(own ? { corridor: overlapsOf(corridor) } : {}) },
    },
  }
}
