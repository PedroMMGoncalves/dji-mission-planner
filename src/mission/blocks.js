/**
 * Divisão da missão de área em blocos de voo numerados: as células do
 * mosaico (cada célula é um bloco) ou o corte da serpentina por faixas /
 * área. Lógica pura que vivia num useMemo do App.jsx.
 */
import { nadirLineLocalPerBlock, selfTransitM, splitIntoBlocks } from '../utils/geo.js'
import { stripBlocks } from './magBlocks.js'
import { lineFlights } from './lineFlights.js'
import { flownStats } from './reliefTimes.js'

/**
 * Bloco de voo: a fatia da serpentina que cabe numa bateria ou numa área
 * máxima (splitIntoBlocks), ou uma célula do mosaico, com as suas
 * estatísticas. `selfTransitS` é o trânsito com que o voo se dimensionou, fora
 * de `timeS`; `transitS`, um trânsito já contado em `timeS` (0 nas divisões da
 * aplicação).
 * @typedef {{id: number, lines: any[], waypoints: any[], areaHa: number, lengthM: number,
 *   transitS: number, timeS: number, selfTransitS?: number, overheadS?: number, perLine?: number[]|null, perWaypoint?: any[]|null,
 *   cellRing?: number[][]|null, cellHoles?: number[][][]|null, nadirLineLocal?: number|null}} Block
 */

/**
 * @param {any} plan plano de área válido (generateFlightPlan / composeCellPlans)
 * @param {{activeCells?: any[]|null, cellIds?: number[]|null, cellHoles?: any[]|null,
 *   split: {mode: string, maxAreaHa?: number, reservePct?: number},
 *   batteryMin?: number, speed?: number, spacingM?: number, basePoint?: number[]|null,
 *   waypointStops?: string, overshootM?: number, lineChangeS?: number|null,
 *   overheadS?: number, overlapLines?: number,
 *   tiePerBlock?: boolean, basePoints?: number[][]|null, baseRadiusM?: number,
 *   baseZones?: Array<{point: number[], radiusM: number}>, reliefRoute?: any,
 *   flightRadiusM?: number|null, linkVia?: import('./flightDetour.js').LinkVia|null}} opts `lineChangeS` e `overheadS`: o modelo de tempo
 *   medido e o tempo fixo por voo (splitIntoBlocks); `cellIds`: id estável de cada célula activa (o
 *   do mosaico, que não muda ao desactivar outra); sem ele, a posição + 1
 * @returns {Block[]|null} lista de blocos ou null (sem divisão)
 */
export function planBlocks(
  plan,
  {
    activeCells = null,
    cellIds = null,
    // buracos de cada célula activa (mosaico), para o contorno no KML de campo
    cellHoles = null,
    split,
    batteryMin,
    speed,
    spacingM,
    basePoint = null,
    waypointStops = 'corners',
    overshootM = 0,
    lineChangeS = null,
    overheadS = 0,
    // repetições entre voos (splitIntoBlocks), só no corte por linhas
    overlapLines = 0,
    tiePerBlock = false,
    basePoints = null,
    // raio da zona de descolagem (o trânsito do pior ponto dela)
    baseRadiusM = 0,
    // as bases com o raio efectivo da zona (measuredBases); e, no corte por
    // linhas da câmara e do LiDAR (lineFlights), a rota com o relevo
    // (reliefRouteFor)
    baseZones = [],
    reliefRoute = null,
    // o raio que um voo dos blocos do magnetómetro pode ter (flightRadiusFor)
    flightRadiusM = null,
    // o contorno das zonas a não sobrevoar (detourFor), quando se voa: com
    // seguimento de terreno
    linkVia = null,
  },
) {
  if (!plan) return null
  if (activeCells && plan.cellPlans) {
    return plan.cellPlans.map((p, i) => ({
      id: Number.isInteger(cellIds?.[i]) ? cellIds[i] : i + 1,
      // contorno da célula: alcance visual e proposta de bases
      cellRing: activeCells[i] ?? null,
      cellHoles: cellHoles?.[i] ?? null,
      lines: p.lines,
      waypoints: p.waypoints,
      areaHa: p.stats.areaHa,
      lengthM: p.stats.totalLineLengthM,
      transitS: 0,
      timeS: p.stats.flightTimeS ?? 0,
      // o tempo fixo de cada voo (magnetómetro), para o resumo da operação
      // contar o mesmo que o preflight (#117)
      ...(overheadS > 0 ? { overheadS } : {}),
      // e o trânsito, do centro da célula ou da base mais próxima (#144)
      ...(Number.isFinite(lineChangeS) && speed > 0
        ? { selfTransitS: selfTransitM(p.lines, basePoints) / speed }
        : {}),
      // waypoints densificados e acções de foto da célula (modo por waypoint)
      perLine: p.perLine ?? null,
      perWaypoint: p.perWaypoint ?? null,
      // cada célula tem a sua grelha nadir no fim
      nadirLineLocal: p.nadirStartLine ?? null,
      // e as suas linhas de controlo, depois das do levantamento (#104)
      ...(Number.isInteger(p.tieStartLine) ? { controlFrom: p.tieStartLine } : {}),
    }))
  }
  // 'blocks' (magnetómetro, #134): o plano já vem cortado em faixas
  // (cutIntoStrips), e os voos cortam-se pelo tempo útil dentro de cada uma
  if (split.mode === 'blocks' && !plan.perLine) {
    return stripBlocks(plan, {
      lineChangeS,
      overheadS,
      batteryMin,
      reservePct: split.reservePct,
      speed,
      spacingM,
      basePoint,
      waypointStops,
      overshootM,
      overlapLines,
      tiePerBlock,
      basePoints,
      baseRadiusM,
      baseZones,
      flightRadiusM,
      linkVia,
    })
  }
  // 'battery' e 'tiles' produzem células (acima); 'area' e 'lines' cortam a
  // serpentina no fim de uma linha — por área máxima, ou pelo tempo útil de
  // um voo ('lines': as linhas ficam inteiras, como um levantamento
  // geofísico as quer)
  // (um plano com waypoints densificados não se corta em faixas: com
  // 'blocks' divide-se como por linhas)
  const lines = split.mode === 'lines' || split.mode === 'blocks'
  if (split.mode !== 'area' && !lines) return null
  const common = {
    overheadS,
    batteryMin,
    reservePct: split.reservePct,
    speed,
    spacingM,
    waypointStops,
    overshootM,
  }
  // a câmara e o LiDAR por linhas: o corte que conta tudo o que o voo gasta e
  // reparte as linhas (#173); o magnetómetro tem o seu
  const cut =
    lines && !Number.isFinite(lineChangeS)
      ? lineFlights(plan, { ...common, zones: baseZones, radiusM: baseRadiusM, reliefRoute })
      : splitIntoBlocks(plan, {
          ...common,
          mode: lines ? 'battery' : 'area',
          lineChangeS,
          maxAreaHa: split.maxAreaHa,
          basePoint,
          ...(lines ? { overlapLines, tiePerBlock, basePoints, baseRadiusM, baseZones } : {}),
        })
  if (!cut || plan.nadirStartLine == null) return cut
  // em que linha local de cada bloco começa a grelha nadir
  const locals = nadirLineLocalPerBlock(
    cut.map((b) => b.lines.length),
    plan.nadirStartLine,
  )
  return cut.map((b, i) => ({ ...b, nadirLineLocal: locals[i] }))
}

/**
 * Comprimento e tempo de uma missão dividida em voos: a soma do que cada
 * voo voa — a rota do seu bloco (a 3D, com seguimento de terreno), as suas
 * `n − 1` inversões e, com paragem em todos, as paragens intermédias —, o
 * mesmo que a exportação escreve em `wpml:distance` e `wpml:duration` de
 * cada KMZ (com o magnetómetro o tempo leva também o relevo, #178, e o
 * `wpml:duration` é o do modelo medido, em planta). Sem os troços entre blocos, que não se voam (cada bloco descola
 * da sua base), e sem trânsito.
 * @param {Array<{waypoints?: number[][], lines?: any[], perLine?: number[]|null,
 *   perLink?: number[]|null, perWaypoint?: any[]|null}>} flights
 *   blocos (planBlocks) ou blocos com alturas (`blocks3` de planTerrainFollow)
 * @param {{speed: number, waypointStops?: string, lineChangeS?: number|null}} opts
 * @returns {{pathLengthM: number, flightTimeS: number|null}}
 */
export function flightsRouteStats(
  flights,
  { speed, waypointStops = 'corners', lineChangeS = null },
) {
  let pathLengthM = 0
  /** @type {number|null} */
  let flightTimeS = 0
  for (const b of flights) {
    const st = flownStats(b, { speed, waypointStops, lineChangeS })
    pathLengthM += st.pathLengthM
    flightTimeS =
      flightTimeS == null || st.flightTimeS == null ? null : flightTimeS + st.flightTimeS
  }
  return { pathLengthM, flightTimeS }
}

/**
 * O plano de área com as estatísticas de rota que o painel, o relatório e o
 * resumo do projecto mostram («Distância total», «Tempo na missão»): com
 * blocos, a soma dos voos (flightsRouteStats), sobre os blocos com alturas
 * quando há seguimento de terreno; sem blocos, a rota inteira, a 3D com
 * seguimento de terreno. Sem nada a corrigir devolve o plano tal qual.
 *
 * Até Outubro de 2026, com seguimento de terreno, as estatísticas vinham da
 * rota de toda a área numa só peça: contavam os troços entre blocos e uma
 * inversão a mais por bloco — 20 blocos de 500 m davam 128,5 km e 235 min
 * para 116,3 km e 213 min voados (+10 %); o corte da serpentina por área
 * contava-os também sem seguimento de terreno (+1–2 %).
 * @param {any} plan plano de área válido (planArea), ou null / com erro
 * @param {{blocks?: any[]|null, terrainResult?: any,
 *   speed: number, waypointStops?: string}} opts
 */
/**
 * Quantos waypoints levam altura própria com seguimento de terreno: com
 * blocos, os dos voos (`blocks3`, os que vão nos KMZ), sem os pontos que o
 * relevo pôs nos troços entre blocos, que não se voam; sem blocos, os da rota
 * inteira. O painel contava a rota de toda a área (612 para 589 voados em 20
 * blocos de 500 m).
 * @param {any} terrainResult resultado de planTerrainFollow (ou null / com erro)
 * @returns {number}
 */
export function terrainWaypointCount(terrainResult) {
  if (!terrainResult || terrainResult.error) return 0
  if (Array.isArray(terrainResult.blocks3)) return flownWaypoints(terrainResult.blocks3)
  return terrainResult.waypoints?.length ?? 0
}

/** Os waypoints dos voos, somados: os que vão nos KMZ. */
const flownWaypoints = (flights) => flights.reduce((n, b) => n + (b.waypoints?.length ?? 0), 0)

export function areaRouteStats(
  plan,
  { blocks = null, terrainResult = null, speed, waypointStops = 'corners', lineChangeS = null },
) {
  if (!plan || plan.error) return plan
  const tf =
    terrainResult && !terrainResult.error && terrainResult.waypoints?.length ? terrainResult : null
  const flights = blocks?.length ? (tf?.blocks3 ?? blocks) : null
  let stats
  if (flights) stats = flightsRouteStats(flights, { speed, waypointStops, lineChangeS })
  else if (tf)
    stats = flownStats({ ...tf, lines: plan.lines }, { speed, waypointStops, lineChangeS })
  else return plan
  // um voo só com o controlo cortado: voam-se as linhas dele, não as do plano
  const own = blocks?.length === 1 && blocks[0].clipped ? blocks[0] : null
  return {
    ...plan,
    stats: {
      ...plan.stats,
      ...stats,
      // os waypoints dos KMZ, voo a voo, e não os do plano por dividir: este
      // não tem os que o relevo acrescenta nem as linhas que cada voo repete
      // ou corta, e as Métricas diziam 32 onde o cartão 3 dizia 38 (#165)
      waypointCount: flights ? flownWaypoints(flights) : tf.waypoints.length,
      ...(own ? { lineCount: own.lines.length } : {}),
      ...(tf ? { path3D: true } : {}),
    },
  }
}
