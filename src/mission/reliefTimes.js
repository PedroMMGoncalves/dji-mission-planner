/**
 * O tempo de cada voo com o relevo (#178): as subidas, os vértices e o
 * contorno das zonas que o seguimento de terreno mete na rota. É o que se
 * mostra e o que o aviso da bateria verifica; o corte por linhas usa-o
 * também, pela rota do plano inteiro (reliefRouteFor, lineFlights.js).
 * Lógica pura, sem React.
 */
import { routeLengthM, stripRouteStats } from '../utils/geo.js'
import { referenceElevation } from './reference.js'
import { planTerrainFollow } from './terrainFollow.js'

const flat = (pts) => pts.map((p) => [p[0], p[1]])

/**
 * O que o relevo acrescenta a um voo no modelo de tempo medido (s). Esse
 * modelo mede as linhas em planta e dá a cada mudança de linha um tempo que
 * já inclui os primeiros `lineChangeS · v / 2` metros da ligação
 * (measuredLinesTimeS): contam-se a mais o comprimento 3D das linhas e o que
 * a ligação, com as subidas e o contorno, passa desses metros.
 */
function measuredReliefS(route, { speed, lineChangeS }) {
  if (!(speed > 0) || !Array.isArray(route.perLine)) return 0
  const freeM = (Math.max(0, lineChangeS) * speed) / 2
  const over = (m) => Math.max(0, m - freeM)
  let extraM = 0
  let from = 0
  route.perLine.forEach((n, i) => {
    const start = from + (route.perLink?.[i] ?? 0)
    const line = route.waypoints.slice(start, from + n)
    extraM += routeLengthM(line) - routeLengthM(flat(line))
    if (i > 0) {
      const link = route.waypoints.slice(from - 1, start + 1)
      const straight = [link[0], link[link.length - 1]]
      extraM += over(routeLengthM(link)) - over(routeLengthM(flat(straight)))
    }
    from += n
  })
  return Math.max(0, extraM) / speed
}

/**
 * Comprimento e tempo de uma rota com ou sem alturas: stripRouteStats e, no
 * modelo medido, o relevo por cima.
 * @param {{waypoints?: number[][], lines?: any[], perLine?: number[]|null,
 *   perLink?: number[]|null, perWaypoint?: any[]|null}} route
 * @param {{speed: number, waypointStops?: string, lineChangeS?: number|null}} opts
 * @returns {{pathLengthM: number, flightTimeS: number|null}}
 */
export function flownStats(route, { speed, waypointStops = 'corners', lineChangeS = null }) {
  const st = stripRouteStats(route.waypoints ?? [], {
    speed,
    lineCount: route.lines?.length ?? 0,
    perLine: route.perLine ?? null,
    waypointStops,
    lineChangeS,
    lines: route.lines ?? null,
    perWaypoint: route.perWaypoint ?? null,
  })
  if (!Number.isFinite(lineChangeS) || st.flightTimeS == null) return st
  return { ...st, flightTimeS: st.flightTimeS + measuredReliefS(route, { speed, lineChangeS }) }
}

/**
 * Os voos com a rota que se exporta: a do seguimento de terreno (`blocks3`), com o
 * contorno das zonas a não sobrevoar, que sai para fora das linhas; sem ele, os
 * mesmos voos. É sobre ela que se mede o alcance visual (#264).
 * @param {any[]|null|undefined} blocks
 * @param {any} terrainResult resultado de planTerrainFollow (ou null / com erro)
 */
export function flownRoutes(blocks, terrainResult) {
  const flown = terrainResult && !terrainResult.error ? terrainResult.blocks3 : null
  if (!blocks?.length || flown?.length !== blocks.length) return blocks
  return blocks.map((b, i) => ({ ...b, waypoints: flown[i].waypoints }))
}

/**
 * Os blocos com o tempo da rota que se voa: a do seguimento de terreno
 * (`blocks3`), quando a há; senão os mesmos blocos. Só muda `timeS`: as
 * linhas, os waypoints e a base de cada voo são os do plano.
 * @param {any[]|null} blocks
 * @param {any} terrainResult resultado de planTerrainFollow (ou null / com erro)
 * @param {{speed: number, waypointStops?: string, lineChangeS?: number|null}} opts
 * @returns {any[]|null}
 */
export function withReliefTimes(blocks, terrainResult, opts) {
  const flown = terrainResult && !terrainResult.error ? terrainResult.blocks3 : null
  if (!blocks?.length || flown?.length !== blocks.length) return blocks
  return blocks.map((b, i) => {
    const { flightTimeS } = flownStats(flown[i], opts)
    return flightTimeS == null ? b : { ...b, timeS: flightTimeS }
  })
}

/**
 * O mesmo antes de haver cotas de base: a função que dá aos voos de um corte o
 * tempo com o relevo, na cota da rota inteira. A cota só muda o arredondamento
 * das alturas. null quando algum voo não se consegue medir.
 * @param {any} terrain
 * @param {any} plan
 * @param {ReturnType<typeof import("./terrainFollow.js").terrainFollowOptions>} followOptions
 * @param {import('./terrainFollow.js').TerrainFollowResult} full reliefRouteFor
 * @param {{speed: number, lineChangeS?: number|null}} opts
 * @returns {(blocks: any[]) => any[]|null}
 */
export function reliefTimesFor(terrain, plan, followOptions, full, opts) {
  return (blocks) => {
    const res = planTerrainFollow(terrain, plan, {
      ...followOptions,
      refElev: full.refElev,
      full,
      blocks,
    })
    return res.error ? null : withReliefTimes(blocks, res, opts)
  }
}

/**
 * A rota do plano inteiro com as alturas do relevo, antes de cortar: de onde
 * o corte por linhas tira o tempo de cada linha. Os pontos não dependem da
 * cota de referência, só o arredondamento das alturas; usa-se a que a missão
 * vai ter quase sempre (a zona de base mais baixa, ou a mínima da área), para
 * planTerrainFollow aproveitar este cálculo (`full`) em vez de o repetir.
 * @param {any} terrain
 * @param {any} plan
 * @param {ReturnType<typeof import("./terrainFollow.js").terrainFollowOptions>} followOptions as de terrainFollowOptions
 * @param {Record<string, any>} [zones] computeZones
 * @returns {import('./terrainFollow.js').TerrainFollowResult|null}
 */
export function reliefRouteFor(terrain, plan, followOptions, zones = {}) {
  const elevationAt = terrain?.elevationAt
  if (typeof elevationAt !== 'function' || !plan?.lines?.length) return null
  const refs = Object.values(zones)
    .map((z) => z?.refElev)
    .filter(Number.isFinite)
  const refElev = refs.length
    ? Math.min(...refs)
    : referenceElevation({ elevationAt, basePoint: null, waypoints: plan.waypoints }).elev
  const res = planTerrainFollow(terrain, plan, { ...followOptions, refElev })
  return res.error ? null : res
}
