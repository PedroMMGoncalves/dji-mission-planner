/**
 * Montagem da exportação WPML de uma missão de ÁREA: nome com variantes,
 * waypoints (planos ou com terrain follow), intervalos de disparo, blocos e
 * o marcador de gimbal da grelha nadir. Lógica pura, sem React, para ser
 * testada sem browser — vivia no handler de exportação do App.jsx.
 */
import { pointCloudPhotos } from './pointCloud.js'
import {
  passThroughFor,
  stripRouteStats,
  triggerMaxLinkM,
  triggerRangesForLines,
} from '../utils/geo.js'
import { MissionExportError } from '../utils/exporters.js'
import { transitPointsS } from './reliefTimes.js'
import { calibrationFile } from './calibrationFile.js'
import { areaExportName, flightFiles, onlyFlightName } from './flightFiles.js'
import { safetyParams } from './safety.js'
import { seamShots } from './seamShots.js'

/** Copia `pw` com o gimbal a −90° no waypoint `at` (fundindo a entrada existente). */
export function withNadirPitch(pw, at) {
  const out = pw ? [...pw] : []
  out[at] = { ...(out[at] ?? {}), gimbalPitch: -90 }
  return out
}

/**
 * Índice LOCAL do waypoint onde a grelha nadir começa num bloco, ou null
 * quando o bloco não tem linhas nadir. Com terrain follow o bloco já traz o
 * marcador calculado (regroupTerrainBlocks); sem ele, é a soma dos waypoints
 * das linhas anteriores (2 por linha quando não há densificação).
 */
export function nadirMarkerIndex(block, terrainOk) {
  if (terrainOk) return block.nadirMarkerAt ?? null
  if (block.nadirLineLocal == null) return null
  return block.perLine
    ? block.perLine.slice(0, block.nadirLineLocal).reduce((s, n) => s + n, 0)
    : 2 * block.nadirLineLocal
}

/**
 * Devolve `{ params, blocks }`: `params` para exportWPMLKmz, e `blocks`
 * (com `triggerRanges` e `perWaypoint` locais) para exportBlocksZip quando
 * a missão sai em mais de um bloco — senão null.
 *
 * Com `layout` (layoutBlocks, src/mission/baseLayout.js) os blocos saem pela
 * ordem de voo, cada um com o nome do seu ficheiro (`name`, que é também o
 * título da missão no KMZ: `<missao>_area[-variantes]_A-1`), o rótulo do voo
 * e a base (flightFiles); sem ele ficam pela ordem do plano e sem nome (o
 * exportador cai no `_bNN` do id).
 *
 * Com `fixedHeadingDeg` (rumo fixo na grelha) todos os waypoints, da rota e
 * de cada bloco, levam esse rumo (waypointHeadingMode smoothTransition, com
 * o mesmo ângulo em todos): a câmara aponta sempre para o mesmo lado, seja
 * qual for o sentido da faixa. Sem ele, o rumo segue a rota (followWayline).
 * @param {any} args
 * @returns {{params: any, blocks: any[]|null}}
 */
export function buildAreaExport({ fixedHeadingDeg = null, areas = null, ...args }) {
  const built = buildAreaExportBase(args)
  const out = args.smartOblique ? withMappingArea(built, args.smartOblique, areas) : built
  if (!Number.isFinite(fixedHeadingDeg)) return out
  const h = ((Math.round(fixedHeadingDeg) % 360) + 360) % 360
  const params = {
    ...out.params,
    perWaypoint: withFixedHeading(out.params.perWaypoint, out.params.waypoints.length, h),
  }
  const blocks =
    out.blocks?.map((b) => ({
      ...b,
      perWaypoint: withFixedHeading(b.perWaypoint, b.waypoints?.length ?? 0, h),
    })) ?? null
  return { params, blocks }
}

/**
 * O que a exportação escreveria, num texto só: duas missões com a mesma
 * assinatura dão o mesmo ficheiro (#162, «exportada» no guia).
 * @param {any} args os de buildAreaExport
 * @returns {string|null} null sem plano exportável
 */
export function exportSignature(args) {
  return args.plan?.waypoints?.length >= 2 ? JSON.stringify(buildAreaExport(args)) : null
}

/**
 * O KMZ da figura de calibração sozinha (calibrationFile), com os mesmos
 * parâmetros da missão. Com `base` (calibrationTakeoffBase) as alturas contam da
 * zona dela, e é o mesmo voo do plano (#268). Sem ela contam do chão do ponto de
 * calibração (calibrationGround, #229), também quando no plano a figura partilha o voo
 * com as linhas: o piloto descola do ponto e fica lá.
 * Null sem figura ou sem relevo; lança MissionExportError se alguma parte da figura,
 * ou do trânsito da base, não tem relevo ou entra no chão, se a figura atravessa uma zona
 * a não sobrevoar (#261), ou se o trânsito não a consegue contornar (#279).
 * @param {any} args os de buildAreaExport
 * @param {{calibration: any, terrain: any, name: string, tf: any,
 *   noFly?: {zones: any[], marginM: number}|null,
 *   base?: import('./calibrationFile.js').TakeoffBase|null, vlosM?: number}} o `tf`: as opções de
 *   planTerrainFollow (terrainFollowOptions); a cota de referência não se escolhe
 */
export function buildCalibrationExport(args, { name, ...figure }) {
  const { speed, lineChangeS, coordinatedTurnM, coordinatedCornerM } = args
  const file = calibrationFile({
    ...figure,
    speed,
    lineChangeS,
    coordinatedTurnM,
    coordinatedCornerM,
    safety: args.safety ?? null,
  })
  if (!file) return null
  if (file.error) throw new MissionExportError(file.error)
  const { plan, terrainResult } = file
  const { params } = buildAreaExport({ ...args, plan, terrainResult, blocks: null, layout: null })
  return { ...params, name }
}

/**
 * Com a oblíqua inteligente, a área de cada ficheiro: é dela que o Pilot 2 tira as linhas
 * (buildMappingTemplateKML). Sem polígono não há ficheiro: uma rota nossa fotografava só a
 * prumo, sem ninguém o saber.
 * @param {{params: any, blocks: any[]|null}} built
 * @param {any} oblique
 * @param {{ring: number[][]|null, byBlock: Record<string, number[][]>}|null} areas
 */
function withMappingArea({ params, blocks }, oblique, areas) {
  const mapping = (ring) => {
    if (!(ring?.length >= 3)) throw new MissionExportError('oblique-no-area')
    return { ...oblique, ring }
  }
  return {
    params: { ...params, mapping: mapping(areas?.ring) },
    blocks: blocks?.map((b) => ({ ...b, mapping: mapping(areas?.byBlock?.[b.id]) })) ?? null,
  }
}

/** As acções por waypoint com o rumo `h` em todos os `n` waypoints (as acções ficam). */
function withFixedHeading(perWaypoint, n, h) {
  const out = []
  for (let i = 0; i < n; i++) {
    const pw = perWaypoint?.[i]
    out.push(pw ? { ...pw, heading: h } : { heading: h })
  }
  return out
}

/**
 * O primeiro e o último waypoint do levantamento, quando a rota traz o contorno das
 * zonas entre a base e as linhas (transitDetour.js); null sem ele. É entre os dois que
 * a L3 sem calibração do IMU grava: gravava do primeiro ao último ponto do ficheiro, e
 * a nuvem levava a ida e a volta à base.
 * @param {any[]|null|undefined} waypoints
 * @param {{entry: number, exit: number}|null|undefined} transit
 * @returns {[number, number]|null}
 */
export function surveyRangeOf(waypoints, transit) {
  if (!(transit?.entry > 0 || transit?.exit > 0)) return null
  return [transit.entry, waypoints.length - 1 - transit.exit]
}

/** A parar em todos os waypoints, passam só os que o disparo pediu; null sem eles. */
function onlyPassing(points) {
  if (!points?.length) return null
  const out = Array(points[points.length - 1] + 1).fill(false)
  for (const i of points) out[i] = true
  return out
}

function buildAreaExportBase({
  missionName,
  plan,
  terrainResult = null,
  blocks = null,
  spacingM,
  photoMode = 'distance',
  sensorType,
  altitude,
  speed,
  wpml,
  photoIntervalM,
  // o passo que se obtém (m), por distância ou por tempo: centra as fotos das linhas nos
  // voos por células (seamShots)
  photoStepM = null,
  // segundos do disparo por tempo tal como vão para o ficheiro (intervalo
  // manual em segundos, ou o automático já convertido); null fora do tempo
  photoIntervalS = null,
  triggerMode,
  gimbalPitch,
  crosshatch = false,
  includeNadir = false,
  tieLine = false,
  smartOblique = null,
  // 'corners' | 'all': paragem só nos cantos das faixas, ou em todos
  waypointStops = 'corners',
  layout = null,
  // acções de segurança (fim da missão, sinal perdido): src/mission/safety.js
  safety = null,
  // magnetómetro: curvas coordenadas em todos os waypoints do meio (m de
  // amortecimento máximo; null = as viragens de sempre; `coordinatedCornerM`
  // limita-o nos extremos das linhas) e o tempo medido
  // por mudança de linha (null = o modelo das inversões com paragem)
  coordinatedTurnM = null,
  coordinatedCornerM = null,
  lineChangeS = null,
  // o voo de uma missão que sai num só KMZ, com várias bases marcadas (labelAmong)
  onlyLabel = null,
  // a L3: a sobreposição frontal das fotos RGB, de onde sai o intervalo delas
  frontOverlapPct = null,
}) {
  const pcPhotos = wpml?.pointCloud
    ? pointCloudPhotos({ altitudeM: altitude, speed, frontOverlapPct })
    : null
  const terrainOk = Boolean(terrainResult && !terrainResult.error)
  // waypoints por faixa: os do plano (densificado) ou 2 por faixa
  const groups = (lines, perLine) => perLine ?? lines.map(() => 2)
  // Duração que o comando mostra: a previsão do painel (n linhas, n−1
  // inversões, e as paragens intermédias com 'all'), sobre a rota 3D quando
  // há seguimento de terreno, e sem o trânsito até à base, que o Pilot 2 não
  // conta na rota.
  const durationFor = (wps, lines, perLine, perWaypoint = null, transit = null) => {
    const { flightTimeS } = stripRouteStats(wps, {
      speed,
      lineCount: lines.length,
      perLine: groups(lines, perLine),
      waypointStops,
      lineChangeS,
      lines,
      perWaypoint,
    })
    const wayS = transitPointsS({ waypoints: wps, transit }, { speed, waypointStops, lineChangeS })
    return flightTimeS == null ? null : flightTimeS + wayS
  }
  const routeWps = terrainOk ? terrainResult.waypoints : plan.waypoints
  const routePerLine = terrainOk ? terrainResult.perLine : (plan.perLine ?? null)
  const routePerLink = terrainOk ? (terrainResult.perLink ?? null) : null
  // os pontos do contorno das zonas entre a base e as linhas (transitDetour.js)
  const routeTransit = (terrainOk && terrainResult.transit) || null
  // as acções por waypoint da rota (fotos por waypoint, marcadores da L3)
  const routePw = (terrainOk ? terrainResult.perWaypoint : plan.perWaypoint) ?? null
  // E3.1: tipo e variantes codificados no nome do ficheiro
  const name = areaExportName({
    missionName,
    crosshatch,
    includeNadir,
    tieLine,
    smartOblique,
    terrainOk,
  })
  /** @type {Record<string, any>} */
  const params = {
    name,
    // os blocos herdam-nas (blockExportParams)
    ...safetyParams(safety),
    waypoints: routeWps,
    altitude,
    speed,
    wpml,
    // no modo foto-por-waypoint não há gatilho por distância — as fotos vão
    // nas acções por waypoint (perWaypoint)
    photoIntervalM: sensorType === 'camera' && photoMode !== 'waypoint' ? photoIntervalM : 0,
    photoIntervalS: triggerMode === 'time' ? photoIntervalS : null,
    triggerMode,
    gimbalPitch,
    sensorType,
    // a P1 no Matrice 400 foca no primeiro ponto (exporters.js)
    autoFocus: true,
    ...(pcPhotos ? { pointCloudIntervalS: pcPhotos.intervalS } : {}),
    // os blocos herdam-no (blockExportParams)
    ...(Number.isFinite(coordinatedTurnM) && coordinatedTurnM > 0 ? { coordinatedTurnM } : {}),
    ...(Number.isFinite(coordinatedCornerM) && coordinatedCornerM > 0
      ? { coordinatedCornerM }
      : {}),
    durationS:
      !terrainOk && Number.isFinite(plan.stats?.flightTimeS)
        ? plan.stats.flightTimeS
        : durationFor(routeWps, plan.lines, routePerLine, routePw, routeTransit),
    // pontos intermédios sem paragem (null = todos param, como sempre)
    passThrough: passThroughFor(
      groups(plan.lines, routePerLine),
      routePerLink,
      waypointStops,
      routePw,
      routeTransit?.exit,
    ),
    surveyRange: surveyRangeOf(routeWps, routeTransit),
  }

  // Disparo suspenso nas ligações longas (mais de 2,5 espaçamentos): as
  // viragens normais continuam a disparar; as travessias de concavidades,
  // as ligações entre grelhas e entre células deixam de encher o cartão
  // com fotos fora da área. Índices locais a cada bloco.
  const maxLinkM = triggerMaxLinkM(spacingM)
  params.triggerRanges = triggerRangesForLines(
    plan.lines,
    terrainOk ? terrainResult.perLine : null,
    terrainOk ? terrainResult.perLink : null,
    { maxLinkM },
  )
  const planned = terrainOk && terrainResult.blocks3 ? terrainResult.blocks3 : blocks
  const source = seamShots(
    planned,
    sensorType === 'camera' && photoMode !== 'waypoint' ? photoStepM : null,
  )
  let exportBlocks =
    source?.map((b, i) => ({
      ...b,
      triggerRanges:
        b.triggerRanges ??
        triggerRangesForLines(b.lines, b.perLine ?? null, b.perLink ?? null, { maxLinkM }),
      // (sem os pontos onde o disparo começa, que não custam tempo)
      durationS: durationFor(
        planned[i].waypoints,
        b.lines,
        planned[i].perLine ?? null,
        planned[i].perWaypoint ?? null,
        b.transit ?? null,
      ),
      passThrough:
        passThroughFor(
          groups(b.lines, b.perLine ?? null),
          b.perLink ?? null,
          waypointStops,
          b.perWaypoint ?? null,
          b.transit?.exit,
        ) ?? onlyPassing(b.newPoints),
      surveyRange: surveyRangeOf(b.waypoints, b.transit),
    })) ?? null
  const multiBlock = Boolean(exportBlocks && exportBlocks.length > 1)
  if (!multiBlock) params.name = onlyFlightName(name, onlyLabel)
  // um só voo com o controlo cortado para caber na bateria: o KMZ é o do
  // voo, e não o do plano (splitIntoBlocks, #152)
  if (exportBlocks?.length === 1 && exportBlocks[0].clipped) {
    const { waypoints, triggerRanges, durationS, passThrough, surveyRange } = exportBlocks[0]
    return {
      params: { ...params, waypoints, triggerRanges, durationS, passThrough, surveyRange },
      blocks: null,
    }
  }
  if (multiBlock && layout) {
    // ordem de voo e nome de cada ficheiro (A-1, A-2, B-3...)
    const files = flightFiles({ baseName: name, blockIds: exportBlocks.map((b) => b.id), layout })
    const byId = new Map(exportBlocks.map((b) => [b.id, b]))
    exportBlocks = files.map((f) => ({
      ...byId.get(f.blockId),
      name: f.name,
      flightLabel: f.flightLabel,
      baseId: f.baseId,
      baseLabel: f.baseLabel,
      ...(f.calibrationOnly ? { calibrationOnly: true } : {}),
      ...(f.fromPoint ? { fromPoint: true } : {}),
    }))
  }

  // acções de foto por waypoint do plano (null no modo distância); o
  // marcador de gimbal nadir funde-se com a entrada existente do waypoint
  // com terreno, as do terreno (os pontos de foto já lá estão, com altura)
  // e os marcadores do início e do fim útil das linhas da L3 (#77), de onde
  // saem as acções da gravação da nuvem de pontos
  const photoPw = photoMode === 'waypoint' || routePw?.some((m) => m?.pointCloud) ? routePw : null

  // R2.10: com a passagem nadir extra, o gimbal roda a −90 no primeiro
  // waypoint da grelha nadir (a missão arranca no pitch oblíquo global)
  const nadirLine = plan.nadirStartLine ?? plan.cellPlans?.[0]?.nadirStartLine ?? null
  if (nadirLine != null) {
    if (multiBlock) {
      exportBlocks = exportBlocks.map((b) => {
        const at = nadirMarkerIndex(b, terrainOk)
        return at == null ? b : { ...b, perWaypoint: withNadirPitch(b.perWaypoint, at) }
      })
      return { params, blocks: exportBlocks }
    }
    let at
    if (terrainOk) {
      at = 0
      for (let k = 0; k < nadirLine; k++) at += terrainResult.perLine[k] ?? 0
      // depois da ligação que conduz à grelha nadir: o gimbal roda no
      // primeiro waypoint da grelha, não no troço de aproximação
      at += terrainResult.perLink?.[nadirLine] ?? 0
    } else {
      at = plan.nadirStartWaypoint ?? plan.cellPlans?.[0]?.nadirStartWaypoint ?? 2 * nadirLine
    }
    params.perWaypoint = withNadirPitch(photoPw, at)
  } else if (photoPw) {
    params.perWaypoint = photoPw
  }
  return { params, blocks: multiBlock ? exportBlocks : null }
}
