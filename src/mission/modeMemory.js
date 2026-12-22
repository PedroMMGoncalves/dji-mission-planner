/**
 * O que a «Geofísica» e os outros modos lembram um do outro (#145). Os dois
 * partilham o motor da área, e com ele a aeronave, a altura, o espaçamento,
 * o ângulo, a divisão e o seguimento de terreno: sem isto, ir ver a
 * Geofísica e voltar deixava a missão fotográfica à altura do magnetómetro,
 * noutra aeronave e partida em voos. Guarda-se o lado que se deixa e
 * repõe-se o outro; na primeira visita, as omissões desse lado. Lógica pura.
 */
import { PAYLOADS, droneOfKind, isGeophysical } from '../data/drones.js'
import { shapeMatch } from './cellCarryOver.js'
import { longestEdgeBearing } from '../utils/geo.js'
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

/**
 * Quanto de duas áreas tem de coincidir, sobrepostas pelo centro e à mesma
 * escala (shapeMatch), para o ângulo lembrado ainda servir. Mover ou aumentar
 * a área não a roda (#153): com os lados na mesma direcção (o mais comprido
 * pode ter passado a ser o outro) basta uma forma parecida; sem isso, acertar um vértice passa, rodar um rectângulo
 * 10° já não.
 */
const SAME_AREA_MIN = 0.85
const SAME_AXIS_MIN = 0.6
const SAME_AXIS_DEG = 3

/**
 * A mesma área, com a mesma orientação? `then` é o contorno em que o ângulo
 * se escolheu: null se não se sabe (projecto anterior) e fica o lembrado,
 * vazio se não havia área e o ângulo não era de nenhuma.
 * @param {number[][]|null|undefined} then
 * @param {number[][]|null|undefined} now
 */
function sameArea(then, now) {
  if (!then || !now?.length) return true
  if (then.length < 3) return false
  const d = Math.abs(longestEdgeBearing(then) - longestEdgeBearing(now)) % 90
  const axis = Math.min(d, 90 - d) <= SAME_AXIS_DEG
  return shapeMatch(then, now) >= (axis ? SAME_AXIS_MIN : SAME_AREA_MIN)
}

const pick = (params) => Object.fromEntries(KIND_PARAMS.map((k) => [k, params[k]]))

/**
 * @typedef {{drone: any, params: Record<string, any>, splitMode: string, battery?: any,
 *   terrainFollow: {enabled: boolean, tolerance: number}, areaRing?: number[][]|null}} KindMemory
 */

/**
 * A troca de lado: o estado a aplicar e a memória do lado que se deixa.
 * Null quando o sensor já é do tipo pedido.
 * @param {{drone: any, params: Record<string, any>, splitMode: string, terrainFollow: any,
 *   battery?: any, areaRing?: number[][]|null}} now `areaRing`: o contorno desenhado, vazio sem ele;
 *   `battery`: a bateria da missão, com o tempo útil posto à mão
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
          ...(sameArea(known.areaRing, now.areaRing) ? {} : { angle: now.params.angle }),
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
        ...(now.battery ? { battery: now.battery } : {}),
      }
  return { next, memory: left }
}
