/**
 * O que a «Geofísica» e os outros modos lembram um do outro (#145). Os dois
 * partilham o motor da área, e com ele a aeronave, a altura, o espaçamento,
 * o ângulo, a divisão e o seguimento de terreno: sem isto, ir ver a
 * Geofísica e voltar deixava a missão fotográfica à altura do magnetómetro,
 * noutra aeronave e partida em voos. Guarda-se o lado que se deixa e
 * repõe-se o outro; na primeira visita, as omissões desse lado. Lógica pura.
 */
import { PAYLOADS, droneOfKind, isGeophysical } from '../data/drones.js'
import { DEFAULT_PARAMS, DEFAULT_TERRAIN_FOLLOW } from './defaults.js'

/** Os parâmetros de voo que cada lado tem seus. */
export const KIND_PARAMS = [
  'altitude',
  'speed',
  'angle',
  'spacingMode',
  'manualSpacing',
  'bufferPct',
  'crosshatch',
]

/** A chave de um contorno, para saber se a área é a mesma. */
export const areaKeyOf = (ring) =>
  Array.isArray(ring) && ring.length
    ? `${ring.length}:${ring[0].map((v) => v.toFixed(5)).join(',')}`
    : null

const pick = (params) => Object.fromEntries(KIND_PARAMS.map((k) => [k, params[k]]))

/**
 * @typedef {{drone: any, params: Record<string, any>, splitMode: string,
 *   terrainFollow: {enabled: boolean, tolerance: number}, areaKey?: string|null}} KindMemory
 */

/**
 * A troca de lado: o estado a aplicar e a memória do lado que se deixa.
 * Null quando o sensor já é do tipo pedido.
 * @param {{drone: any, params: Record<string, any>, splitMode: string, terrainFollow: any,
 *   areaKey?: string|null}} now `areaKey` identifica o contorno desenhado (areaKeyOf)
 * @param {boolean} geo o lado para onde se vai é a Geofísica
 * @param {KindMemory|null} memory o que esse lado tinha
 * @returns {{next: KindMemory, memory: KindMemory}|null}
 */
export function switchKind(now, geo, memory) {
  if (isGeophysical(PAYLOADS[now.drone.payloadId]) === geo) return null
  const left = { ...now, params: pick(now.params) }
  const known = memory && isGeophysical(PAYLOADS[memory.drone?.payloadId]) === geo ? memory : null
  const next = known
    ? {
        ...known,
        params: {
          ...pick(DEFAULT_PARAMS),
          ...known.params,
          // o ângulo lembrado é o da área em que se escolheu
          ...(known.areaKey !== now.areaKey ? { angle: now.params.angle } : {}),
        },
      }
    : {
        drone: droneOfKind(now.drone, geo),
        // o ângulo é o da área, que é a mesma
        params: { ...pick(DEFAULT_PARAMS), angle: now.params.angle },
        // um levantamento geofísico divide-se por blocos (#134) e só se
        // exporta com o seguimento de terreno
        splitMode: geo ? 'blocks' : now.splitMode === 'blocks' ? 'lines' : now.splitMode,
        terrainFollow: { ...DEFAULT_TERRAIN_FOLLOW, enabled: geo },
      }
  return { next, memory: left }
}
