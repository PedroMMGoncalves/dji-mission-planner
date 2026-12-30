/**
 * Divisão da missão de área em blocos de voo numerados: as células do
 * mosaico (cada célula é um bloco) ou o corte da serpentina por faixas /
 * área. Lógica pura que vivia num useMemo do App.jsx.
 */
import { flightBase, nadirLineLocalPerBlock, selfTransitM, splitIntoBlocks } from '../utils/geo.js'
import { eachPart } from './flownPieces.js'
import { figureFirst, figurePlan, figureTooFar, withoutFigure } from './calibrationFlight.js'
import { stripBlocks } from './magBlocks.js'
import { lineFlights } from './lineFlights.js'
import { areaPhotoCount } from './photoPoints.js'
import { flownStats } from './reliefTimes.js'
import { seamShots } from './seamShots.js'
import { distanceM } from './takeoffZones.js'
import { RELIEF_MARGIN_S, RELIEF_CUTS } from './limits/battery.js'

/**
 * Bloco de voo: a fatia da serpentina que cabe numa bateria ou numa área
 * máxima (splitIntoBlocks), ou uma célula do mosaico, com as suas
 * estatísticas. `selfTransitS` é o trânsito com que o voo se dimensionou, fora
 * de `timeS`; `transitS`, um trânsito já contado em `timeS` (0 nas divisões da
 * aplicação). `fromPoint`: o voo só com a figura descola do ponto de calibração, e
 * não de uma base (#268).
 * @typedef {{id: number, lines: any[], waypoints: any[], areaHa: number, lengthM: number,
 *   transitS: number, timeS: number, selfTransitS?: number, overheadS?: number, perLine?: number[]|null, perWaypoint?: any[]|null,
 *   calibration?: boolean, calibrationOnly?: boolean, fromPoint?: boolean,
 *   cellRing?: number[][]|null, cellHoles?: number[][][]|null, nadirLineLocal?: number|null}} Block
 */

/**
 * O corte do magnetómetro e o dos «Blocos» de qualquer sensor pelo tempo útil, com
 * o que o relevo acrescenta a cada voo (#228, #240). Corta-se em planta; se algum voo passar do tempo útil com as
 * subidas e o contorno das zonas, corta-se outra vez com menos tempo, o que
 * faltou ao pior. Um voo com uma só linha do levantamento não encurta, e não
 * conta. Se nenhum corte servir, fica o que menos passa, e o preflight avisa.
 *
 * O voo da figura de calibração com uma só linha sua ainda encurta: a linha passa ao
 * voo seguinte, e a figura fica sozinha (#264). Só se faz quando os voos, todos
 * juntos, passam menos do tempo útil assim.
 * @param {(batteryMin: number, figureAlone: boolean) => any[]|null} cutWith
 * @param {((blocks: any[]) => any[]|null)|null} reliefTimes
 * @param {{batteryMin?: number, reservePct?: number, speed?: number, calLines: number,
 *   bases: Array<{point: number[], radiusM: number}>,
 *   wayM?: import('./transitDetour.js').TransitLength|null}} o `wayM`: o caminho do
 *   trânsito com o contorno das zonas a não sobrevoar
 */
function cutForRelief(cutWith, reliefTimes, o) {
  const { batteryMin, reservePct = 0, speed, calLines, bases, wayM = null } = o
  const first = cutWith(batteryMin, false)
  if (!first || !reliefTimes || !(batteryMin > 0) || !(speed > 0)) return first
  const share = 1 - reservePct / 100
  const usableS = batteryMin * 60 * share
  /** O que o contorno das zonas acrescenta à ida e à volta (s). */
  const aroundS = (lines, base) => {
    if (!wayM || !base) return 0
    const last = lines[lines.length - 1]
    const ends = [lines[0][0], last[last.length - 1]]
    return ends.reduce((m, p) => m + wayM(base, p) - distanceM(base.point, p), 0) / speed
  }
  /** Quanto passa cada voo do tempo útil (s), e as linhas do levantamento que leva. */
  const flightsOver = (cut) =>
    (reliefTimes(cut) ?? []).map((b, i) => {
      // a deslocação do pior ponto da zona, como o corte a conta; a figura sozinha
      // descola do seu ponto
      const base = b.calibrationOnly ? null : flightBase(b.lines, bases)
      const zoneS = (2 * (base?.radiusM ?? 0)) / speed + aroundS(b.lines, base)
      return {
        survey: (b.controlFrom ?? b.lines.length) - (i === 0 ? calLines : 0),
        overS: b.timeS + (b.selfTransitS ?? 0) + zoneS + (b.overheadS ?? 0) - usableS,
      }
    })
  /** O corte em que passa menos o pior voo que ainda se pode encurtar. */
  const shortened = (start, figureAlone) => {
    const tried = (cut) => {
      const flights = flightsOver(cut)
      const worst = Math.max(...flights.map((f) => (f.survey <= 1 ? -Infinity : f.overS)))
      return { cut, flights, over: flights.length ? worst : 0 }
    }
    let now = tried(start)
    let best = now
    let lessS = 0
    for (let i = 0; i < RELIEF_CUTS && best.over > 0; i++) {
      lessS += Math.max(0, now.over) + RELIEF_MARGIN_S
      const cut = cutWith(batteryMin - lessS / 60 / share, figureAlone)
      if (!cut) break
      now = tried(cut)
      if (now.over < best.over) best = now
    }
    return best
  }
  const best = shortened(first, false)
  const head = best.flights[0]
  const figure = best.cut[0].calibration && !best.cut[0].calibrationOnly
  if (!figure || !head || head.survey > 1 || !(head.overS > 0)) return best.cut
  const start = cutWith(batteryMin, true)
  if (!start?.[0].calibrationOnly) return best.cut
  const apart = shortened(start, true)
  const total = ({ flights }) => flights.reduce((s, f) => s + Math.max(0, f.overS), 0)
  return total(apart) < total(best) ? apart.cut : best.cut
}

/**
 * @param {any} plan plano de área válido (generateFlightPlan / composeCellPlans)
 * @param {{activeCells?: any[]|null, cellIds?: number[]|null, cellHoles?: any[]|null,
 *   split: {mode: string, maxAreaHa?: number, reservePct?: number},
 *   batteryMin?: number, speed?: number, spacingM?: number, basePoint?: number[]|null,
 *   waypointStops?: string, overshootM?: number, lineChangeS?: number|null,
 *   overheadS?: number, overlapLines?: number,
 *   tiePerBlock?: boolean, basePoints?: number[][]|null, baseRadiusM?: number,
 *   baseZones?: Array<{point: number[], radiusM: number}>, reliefRoute?: any,
 *   reliefTimes?: ((blocks: any[]) => any[]|null)|null,
 *   flightRadiusM?: number|null, linkVia?: import('./flightDetour.js').LinkVia|null,
 *   transitWayM?: import('./transitDetour.js').TransitLength|null}} opts `lineChangeS` e `overheadS`: o modelo de tempo
 *   medido e o tempo fixo por voo (splitIntoBlocks); `cellIds`: id estável de cada célula activa (o
 *   do mosaico, que não muda ao desactivar outra); sem ele, a posição + 1
 * @returns {Block[]|null} lista de blocos ou null (sem divisão)
 */
export function planBlocks(plan, opts) {
  if (plan?.calApart) return figureApart(plan, opts)
  return cutPlan(plan, opts)
}

/**
 * Com bases marcadas (#268): a figura num voo só seu, à cabeça, e os outros como a
 * missão os teria sem ela. Sem divisão, as linhas ficam todas no segundo voo.
 * @param {any} plan
 * @param {any} opts as de planBlocks
 */
function figureApart(plan, opts) {
  const lines = withoutFigure(plan)
  const whole = { ...opts, split: { ...opts.split, mode: 'area', maxAreaHa: Infinity } }
  const survey = cutPlan(lines, opts) ?? cutPlan(lines, whole)
  const [figure] = splitIntoBlocks(figurePlan(plan), { ...opts, mode: 'battery' })
  const own = plan.calFromPoint ? { ...figure, fromPoint: true } : figure
  // (sem nada por voar além dela, com os outros voos fixos)
  return figureFirst(plan, [own], survey ?? [])
}

/**
 * @param {any} plan
 * @param {any} opts
 * @returns {Block[]|null}
 */
function cutPlan(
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
    // no magnetómetro e nos «Blocos», o tempo dos voos de um corte com o relevo (reliefTimesFor)
    reliefTimes = null,
    // o raio que um voo dos blocos pode ter (flightRadiusFor)
    flightRadiusM = null,
    // o contorno das zonas a não sobrevoar (detourFor), quando se voa: com
    // seguimento de terreno
    linkVia = null,
    // e o do trânsito de cada voo (transitLength)
    transitWayM = null,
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
      // as primeiras linhas são de sentido contrário (reciprocalInCells)
      ...(p.reciprocalLines ? { reciprocalLines: p.reciprocalLines } : {}),
    }))
  }
  const relief = {
    batteryMin,
    reservePct: split.reservePct,
    speed,
    calLines: plan.calLines ?? 0,
    bases: baseZones,
    wayM: transitWayM,
  }
  // 'blocks' (magnetómetro, #134): o plano já vem cortado em faixas
  // (cutIntoStrips), e os voos cortam-se pelo tempo útil dentro de cada uma
  if (split.mode === 'blocks' && !plan.perLine) {
    const cutWith = (minutes, figureAlone) =>
      stripBlocks(plan, {
        figureAlone,
        lineChangeS,
        overheadS,
        batteryMin: minutes,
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
    return cutForRelief(cutWith, reliefTimes, relief)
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
  const cutWhole = (p) =>
    cutForRelief(
      (minutes, figureAlone) => {
        const o = {
          ...common,
          figureAlone,
          batteryMin: minutes,
          mode: lines ? 'battery' : 'area',
          lineChangeS,
          maxAreaHa: split.maxAreaHa,
          basePoint,
          ...(lines ? { overlapLines, tiePerBlock, basePoints, baseRadiusM, baseZones } : {}),
        }
        // com voos fixos, cada pedaço do que falta corta-se sozinho (inPieces)
        return p.pieces
          ? eachPart(p, p.pieces, (sub) =>
              splitIntoBlocks(sub, { ...o, clipSingle: p.pieces.length > 1 }),
            )
          : splitIntoBlocks(p, o)
      },
      lines ? reliefTimes : null,
      { ...relief, calLines: p.calLines ?? 0 },
    )
  let cut =
    lines && !Number.isFinite(lineChangeS)
      ? lineFlights(plan, {
          ...common,
          zones: baseZones,
          radiusM: baseRadiusM,
          reliefRoute,
          transitWayM,
        })
      : cutWhole(plan)
  // por linhas, uma figura de calibração que leva o primeiro voo para fora do
  // alcance visual faz um voo só seu, e os outros são os do plano sem ela (#229)
  if (lines && figureTooFar(plan, cut, flightRadiusM)) {
    const survey = cutWhole(withoutFigure(plan))
    if (survey?.length) cut = figureFirst(plan, cutWhole(figurePlan(plan)), survey)
  }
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
 *   speed: number, waypointStops?: string, photos?: any}} opts `photos`: o que
 *   areaPhotoCount pede; sem ele fica a contagem do plano
 */
/**
 * Quantos waypoints levam altura própria com seguimento de terreno: com
 * blocos, os dos voos (`blocks3`, os que vão nos KMZ), sem os pontos que o
 * relevo pôs nos troços entre blocos, que não se voam; sem blocos, os da rota
 * inteira. O painel contava a rota de toda a área (612 para 589 voados em 20
 * blocos de 500 m).
 * @param {any} terrainResult resultado de planTerrainFollow (ou null / com erro)
 * @param {number|null} [stepM] o passo entre fotos (seamShots)
 * @returns {number}
 */
export function terrainWaypointCount(terrainResult, stepM = null) {
  if (!terrainResult || terrainResult.error) return 0
  if (Array.isArray(terrainResult.blocks3))
    return flownWaypoints(seamShots(terrainResult.blocks3, stepM))
  return terrainResult.waypoints?.length ?? 0
}

/**
 * Os voos com as fotografias que cada ficheiro tira (`photos`), a esperar no cartão de cada
 * um: a soma é a das Métricas (areaRouteStats).
 * @param {any[]|null} blocks
 * @param {any} terrainResult resultado de planTerrainFollow (ou null / com erro)
 * @param {any} photos o que areaPhotoCount pede; null sem câmara
 * @returns {any[]|null}
 */
export function withPhotoCounts(blocks, terrainResult, photos) {
  if (!blocks?.length || !photos) return blocks
  const flown = terrainResult && !terrainResult.error ? terrainResult.blocks3 : null
  const { each } = areaPhotoCount(flown?.length === blocks.length ? flown : blocks, photos)
  return blocks.map((b, i) => ({ ...b, photos: each[i] }))
}

/** Os waypoints dos voos, somados: os que vão nos KMZ. */
const flownWaypoints = (flights) => flights.reduce((n, b) => n + (b.waypoints?.length ?? 0), 0)

/**
 * O «Tempo na missão» de um plano: o da rota e o que cada voo pára a calibrar o IMU, que a
 * duração do KMZ também conta.
 * @param {{flightTimeS?: number|null, missionTimeS?: number}|null|undefined} stats
 * @returns {number|null}
 */
export const missionTimeOf = (stats) => stats?.missionTimeS ?? stats?.flightTimeS ?? null

/**
 * As estatísticas da rota que se voa (os voos somados, com o relevo), em `plan.stats`.
 * `calibrationS`: o que a calibração do IMU custa a cada voo (a L3); com ela,
 * `stats.missionTimeS` é o tempo da rota mais o dela em todos os voos.
 */
export function areaRouteStats(plan, options) {
  const out = flownPlanStats(plan, options)
  const { calibrationS = 0, blocks = null } = options
  const routeS = out?.stats?.flightTimeS
  if (!(calibrationS > 0) || !Number.isFinite(routeS)) return out
  const missionTimeS = routeS + calibrationS * Math.max(1, blocks?.length ?? 0)
  return { ...out, stats: { ...out.stats, missionTimeS } }
}

function flownPlanStats(
  plan,
  {
    blocks = null,
    terrainResult = null,
    speed,
    waypointStops = 'corners',
    lineChangeS = null,
    photos = null,
  },
) {
  if (!plan || plan.error) return plan
  const tf =
    terrainResult && !terrainResult.error && terrainResult.waypoints?.length ? terrainResult : null
  const flights = blocks?.length ? (tf?.blocks3 ?? blocks) : null
  // as fotos contam-se na rota de cada ficheiro, com as alturas e o passo que
  // ele leva: em planta e com o passo por arredondar saíam até 7 % a menos
  const shots =
    photos && (photos.everyS > 0 || plan.stats?.photoCount != null)
      ? areaPhotoCount(flights ?? [tf ? { ...tf, lines: plan.lines } : plan], photos)
      : null
  const shotStats = shots
    ? {
        photoCount: shots.total,
        photoCountArea: plan.stats.photoCountArea != null ? shots.inArea : null,
      }
    : null
  let stats
  if (flights) stats = flightsRouteStats(flights, { speed, waypointStops, lineChangeS })
  else if (tf)
    stats = flownStats({ ...tf, lines: plan.lines }, { speed, waypointStops, lineChangeS })
  else return shotStats ? { ...plan, stats: { ...plan.stats, ...shotStats } } : plan
  // um voo só com o controlo cortado: voam-se as linhas dele, não as do plano
  const own = blocks?.length === 1 && blocks[0].clipped ? blocks[0] : null
  return {
    ...plan,
    stats: {
      ...plan.stats,
      ...stats,
      ...shotStats,
      // os waypoints dos KMZ, voo a voo, e não os do plano por dividir: este
      // não tem os que o relevo acrescenta nem as linhas que cada voo repete
      // ou corta, e as Métricas diziam 32 onde o cartão 3 dizia 38 (#165)
      waypointCount: flights
        ? flownWaypoints(seamShots(flights, photos?.byPoint ? null : photos?.stepM))
        : tf.waypoints.length,
      ...(own ? { lineCount: own.lines.length } : {}),
      ...(tf ? { path3D: true } : {}),
    },
  }
}
