/**
 * O tempo de cada voo com o relevo (#178): as subidas, os vértices e o
 * contorno das zonas que o seguimento de terreno mete na rota. É o que se
 * mostra e o que o aviso da bateria verifica; o corte por linhas usa-o
 * também, pela rota do plano inteiro (reliefRouteFor, lineFlights.js).
 * Lógica pura, sem React.
 */
import { routeLengthM, stopCostS, stripRouteStats } from '../utils/geo.js'
import { referenceElevation } from './reference.js'
import { planTerrainFollow } from './terrainFollow.js'

const flat = (pts) => pts.map((p) => [p[0], p[1]])

/**
 * O que os pontos do trânsito que vão na rota (transitDetour.js) acrescentam ao tempo
 * dela (s). O modelo medido só conta as linhas: junta-se-lhe o caminho antes da
 * primeira e depois da última. O outro já conta a rota toda: faltam-lhe as paragens
 * depois da última linha, quando se pára em todos os pontos.
 * @param {{waypoints?: number[][], perLink?: number[]|null,
 *   transit?: {entry: number, exit: number}|null}} route
 * @param {{speed: number, waypointStops?: string, lineChangeS?: number|null}} opts
 */
export function transitPointsS(route, { speed, waypointStops = 'corners', lineChangeS = null }) {
  const t = route.transit
  if (!(t?.entry + t?.exit > 0) || !(speed > 0)) return 0
  if (!Number.isFinite(lineChangeS)) return stopCostS(waypointStops === 'all' ? t.exit : 0, speed)
  const { waypoints } = route
  const way = [
    waypoints.slice(0, t.entry + 1),
    waypoints.slice(waypoints.length - t.exit - (t.exit > 0 ? 1 : 0)),
  ]
  return way.reduce((m, pts) => m + routeLengthM(pts), 0) / speed
}

/** Os waypoints de um voo sem os do trânsito: os do levantamento. */
export function surveyWaypoints({ waypoints, transit = null }) {
  if (!transit || !waypoints) return waypoints
  return waypoints.slice(transit.entry, waypoints.length - transit.exit)
}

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
 *   perLink?: number[]|null, perWaypoint?: any[]|null,
 *   transit?: {entry: number, exit: number}|null}} route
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
  if (st.flightTimeS == null) return st
  const wayS = transitPointsS(route, { speed, waypointStops, lineChangeS })
  if (!Number.isFinite(lineChangeS))
    return wayS > 0 ? { ...st, flightTimeS: st.flightTimeS + wayS } : st
  const reliefS = measuredReliefS(route, { speed, lineChangeS })
  return { ...st, flightTimeS: st.flightTimeS + reliefS + wayS }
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
  return blocks.map((b, i) => ({
    ...b,
    waypoints: flown[i].waypoints,
    ...(flown[i].transit ? { transit: flown[i].transit } : {}),
  }))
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
 * Os voos com a distância que cada um voa (`routeM`): a rota inteira do seu KMZ, com as
 * viragens, as ligações, o controlo e o contorno das zonas, em 3D com o seguimento de
 * terreno — o `wpml:distance` do ficheiro. `lengthM` são só as linhas. A soma dos
 * `routeM` é a «Distância total» (areaRouteStats).
 * @param {any[]|null} blocks
 * @param {any} terrainResult resultado de planTerrainFollow (ou null / com erro)
 * @returns {any[]|null}
 */
export function withRouteLengths(blocks, terrainResult) {
  if (!blocks?.length) return blocks
  const flown = flownRoutes(blocks, terrainResult)
  return blocks.map((b, i) => ({ ...b, routeM: routeLengthM(flown[i].waypoints ?? []) }))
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
