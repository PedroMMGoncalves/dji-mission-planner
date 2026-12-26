/**
 * O plano de uma missão de área a partir de um projecto normalizado
 * (normalizeProject): o mesmo motor da aplicação sem a interface — sensor,
 * pegada, espaçamento e intervalo, mosaico manual ou dimensionado pela
 * bateria, plano simples ou por célula e blocos de voo. Serve a ferramenta
 * planeado-vs-medido (tools/lib/planeado.mjs), as missões de referência
 * (docs/validacao/missoes/esperado.json) e a matriz de conformidade WPML;
 * as etapas são as funções de src/mission/areaPipeline, que o App chama em
 * useAreaParams, useAreaGeometry e useAreaMission, um memo por etapa (M3-T9,
 * #219, #240): o mesmo projecto dá o mesmo plano nos dois.
 *
 * `planError` e `terrainError`: o código do erro do plano e o do seguimento de
 * terreno. Com `terrainError` os voos e os tempos não contam o relevo, e a missão
 * não se pode voar assim.
 *
 * `warnings`: o que a migração do ficheiro mudou (migrationWarnings), o mesmo que
 * o painel diz ao abri-lo.
 */
import {
  AIRCRAFT,
  DEFAULT_CUSTOM_SENSOR,
  DEFAULT_SELECTION,
  PAYLOADS,
  withAcquisition,
} from '../data/drones.js'
import { calibrationFor, sensorParams } from './magnetometer.js'
import { batteryMinFor } from '../data/drones.js'
import { areaReference } from './reference.js'
import {
  anchorArea,
  computeFootprint,
  computeGSD,
  lidarPasses,
  lidarPointDensity,
  normalizeTriggerMode,
  normalizeWaypointStops,
  resolveSensor,
  validateRing,
} from '../utils/geo.js'
import {
  blockCells,
  blockLayoutKey,
  blockReferences,
  computeZones,
  layoutBlocks,
} from './baseLayout.js'
import { DEFAULT_MAX_RELIEF_M, DEFAULT_ZONE_RADIUS_M, flightRadiusFor } from './takeoffZones.js'
import { areaRouteStats } from './blocks.js'
import { longestStripFor } from './magBlocks.js'
import { DEFAULT_ANCHOR, DEFAULT_PARAMS, DEFAULT_SPLIT, maxSideFor } from './defaults.js'
import { defaultAircraftEquipment, resolveMissionBattery } from './equipment.js'
import { usableBatteryMin } from './preflight.js'
import { migrationWarnings } from './projectMigration.js'
import { detourFor, noFlyPlan } from './noFly.js'
import { withReliefTimes } from './reliefTimes.js'
import { terrainFollowOptions } from './terrainFollow.js'
import { withSafeElevation } from '../utils/terrain.js'
import {
  activeCellsOf,
  areaCells,
  areaStripM,
  cellLayoutOf,
  cellSplit,
  mosaicCellsOf,
  tileOrientationFor,
} from './areaPipeline/division.js'
import {
  areaGsdPitch,
  areaOptions,
  areaSpacingM,
  areaTrigger,
  speedWithin,
} from './areaPipeline/options.js'
import { areaPlan, cellsTowardsBases, usefulFlightS } from './areaPipeline/plan.js'
import {
  areaFlights,
  areaReliefRoute,
  areaReliefTimes,
  areaTerrainHeights,
  referenceBase,
} from './areaPipeline/flights.js'
import { NO_LAYOUT, cellSplitError, disabledFor, manualFor } from './splitChoices.js'

/**
 * @param {any} n projecto normalizado (normalizeProject), ou o que dele interessa
 * @param {{zoneRadiusM?: number, zoneMaxReliefM?: number, vlosM?: number|null, terrain?: any,
 *   zones?: Record<string, any>|null}} [opts] raio da zona de descolagem do
 *   equipamento (o trânsito contado no lado do quadrado por bateria) e a
 *   distância VLOS da aeronave (o tecto do lado; sem ela, a de fábrica); `terrain`, o relevo: com o seguimento de
 *   terreno ligado no projecto, os tempos dos voos e o corte por linhas contam-no; `zones`, as zonas das
 *   bases já medidas sobre ele (computeZones); sem elas, medem-se aqui, com
 *   `zoneRadiusM` e `zoneMaxReliefM`
 */
export function planMissionFromProject(
  n,
  {
    zoneRadiusM = DEFAULT_ZONE_RADIUS_M,
    zoneMaxReliefM = DEFAULT_MAX_RELIEF_M,
    vlosM = null,
    terrain: loaded = null,
    zones: measured = null,
  } = {},
) {
  const bases = n.bases ?? []
  // como no painel (useTerrain): um ponto que não se consegue ler fica sem dados
  const terrain = loaded ? withSafeElevation(loaded) : null
  const elevationAt = typeof terrain?.elevationAt === 'function' ? terrain.elevationAt : null
  const zones =
    measured ??
    computeZones(bases, { elevationAt, radiusM: zoneRadiusM, maxReliefM: zoneMaxReliefM })
  const drone = n.drone ?? { ...DEFAULT_SELECTION }
  const aircraft = AIRCRAFT[drone.aircraftId]
  const payload = PAYLOADS[drone.payloadId]
  if (!aircraft || !payload)
    throw new Error(`hardware desconhecido: ${drone.aircraftId}/${drone.payloadId}`)
  // o payload com a afinação do projecto (FOV de trabalho e modo de
  // aquisição do LiDAR), como no App (useHardware)
  const activePayload = withAcquisition(payload, n.payloadTuning?.[drone.payloadId])
  const sensor = resolveSensor(activePayload, { ...DEFAULT_CUSTOM_SENSOR, ...(n.custom ?? {}) })
  const rawParams = {
    ...DEFAULT_PARAMS,
    ...(n.params ?? {}),
    triggerMode: normalizeTriggerMode(n.params?.triggerMode),
    waypointStops: normalizeWaypointStops(n.params?.waypointStops),
  }
  const split = { ...DEFAULT_SPLIT, ...(n.split ?? {}) }
  const range = aircraft.speedRange ?? { min: 1, max: 20 }
  const speed = speedWithin(rawParams.speed, range)
  // o que o sensor impõe aos parâmetros (magnetómetro: espaçamento manual,
  // prolongamento do corte, sem disparo) e o seu modelo de tempo
  const params = /** @type {any} */ (sensorParams(rawParams, sensor.type, speed, sensor))
  const footprint = computeFootprint(sensor, params.altitude)
  const spacingM = areaSpacingM(params, footprint.across)
  const { intervalM } = areaTrigger(params, {
    alongM: footprint.along,
    sensorType: sensor.type,
    speed,
  })
  const gsdCm = computeGSD(sensor, params.altitude, areaGsdPitch(params))
  const options = areaOptions(params, { sensor, spacingM, intervalM, speed })
  const { lineSurvey, overheadS } = options
  const { overshootM, lineChangeS, photoMode } = options.plan
  const { passes } = options.division
  // bateria da missão: o tempo útil do projecto (a reserva já descontada); com a
  // bateria e sem ele, o do equipamento de fábrica, como o painel; sem bateria, o
  // nominal da combinação
  const usefulMin = n.battery?.usefulMin
  const batteryMin =
    Number.isFinite(usefulMin) && usefulMin > 0
      ? usefulMin
      : n.battery
        ? resolveMissionBattery(null, aircraft.id, n.battery).usefulMin
        : batteryMinFor(aircraft, drone.payloadId, n.batteryByCombo ?? {})
  const reservePct = Number.isFinite(split.reservePct) ? split.reservePct : 0
  // as células de uma área da âncora não se gravam: refazem-se dela, com o
  // contorno, como ao abrir o projecto (#202)
  const savedCells = Array.isArray(n.cells) && n.cells.length ? n.cells : null
  const anchored =
    !savedCells && n.areaOrigin === 'anchor'
      ? anchorArea({ ...DEFAULT_ANCHOR, ...(n.anchor ?? {}) })
      : null
  const ring = anchored?.ring ?? n.ring ?? null
  const holes = !anchored && Array.isArray(n.holes) ? n.holes : []
  const valid = ring ? validateRing(ring, holes).valid : false

  /* --------- mosaico: manual ('tiles') ou dimensionado pela bateria --------- */
  const gridCells = savedCells ?? anchored?.cells ?? null
  // zonas a não sobrevoar (#86): planeia-se sobre a área sem elas, alargadas
  // da margem mais o prolongamento das linhas (noFly.js)
  const noFly = noFlyPlan(ring, holes, split, overshootM)
  const planRing = noFly ? noFly.ring : ring
  const planHoles = noFly ? noFly.holes : holes
  // o alcance visual, e o raio que um voo pode ter com ele
  const sightM = vlosM ?? defaultAircraftEquipment(aircraft).vlosM
  const flightRadiusM = flightRadiusFor(sightM, zoneRadiusM)
  const division = areaCells({
    valid,
    planRing,
    planHoles,
    gridCells,
    noFly,
    split: cellSplit(split),
    orientationDeg: tileOrientationFor(split, params.angle),
    options: options.division,
    batteryMin,
    reservePct,
    maxSideM: maxSideFor(split, sightM),
    zoneRadiusM,
    flightRadiusM,
  })
  const mosaic = division?.mosaic ?? null
  const tileSide = division?.side ?? null
  const mosaicCells = mosaicCellsOf(division)
  // as células desligadas passam do mosaico em que foram escolhidas (#192)
  const tiles = mosaicCells?.map((c) => c.ring) ?? null
  const { disabled } = disabledFor(
    { ...(n.disabledTilesLayout ?? NO_LAYOUT), disabled: new Set(n.disabledTiles ?? []) },
    { ...cellLayoutOf({ tiles, gridCells }, { firstId: 0 }), ring },
  )
  // as atribuições manuais numa divisão (as células, ou os voos por linhas)
  const manualOn = (layout) =>
    manualFor({ ...(n.blockBaseLayout ?? NO_LAYOUT), map: n.blockBase ?? {} }, layout).map
  const cellLayout = { ...cellLayoutOf({ tiles, gridCells }), ring }
  const active = activeCellsOf({ gridCells, mosaicCells, disabled })
  const activeCells = active?.cells ?? null

  /* ------------------------------- plano -------------------------------- */
  // uma divisão em células sem nenhuma não se troca pela área inteira (#194)
  const cellsError = cellSplitError({ gridCells, mosaic, cells: activeCells })
  // divisão em blocos: o comprimento deles ao longo das linhas
  const blockLengthM = areaStripM({
    split,
    square: options.square,
    batteryMin,
    reservePct,
    vlosM: sightM,
    zoneRadiusM,
  })
  const planned = areaPlan({
    valid,
    planRing,
    planHoles,
    cellsError,
    active,
    tileSideM: tileSide,
    options: options.plan,
    noFly,
    usefulS: usefulFlightS(batteryMin, reservePct, overheadS),
    towards: cellsTowardsBases({
      active,
      bases,
      zones,
      manual: manualOn(cellLayout),
      vlosM: sightM,
      zoneRadiusM,
      speed,
      noFly,
    }),
    calibration: calibrationFor(options.calibration, sensor.type),
    // as faixas são só dos blocos do magnetómetro (#134)
    stripM: lineSurvey ? blockLengthM : null,
    maxStripM: longestStripFor(sightM, { zoneRadiusM, overshootM }),
    flightRadiusM,
    reciprocal: options.reciprocal,
  })
  const plannedOk = planned && !planned.error ? planned : null
  // o seguimento de terreno: o corte por linhas usa o tempo de cada linha com o
  // relevo (#178)
  const follow =
    terrain && plannedOk && n.terrainFollow?.enabled
      ? terrainFollowOptions({
          sensorType: sensor.type,
          altitudeM: params.altitude,
          toleranceM: n.terrainFollow.tolerance ?? 5,
          spacingM,
          speed,
          maxDescentMS: aircraft.maxDescentMS ?? null,
          linkVia: detourFor(noFly?.zones ?? null),
        })
      : null
  const reliefRoute = areaReliefRoute({
    on: Boolean(follow),
    splitMode: split.mode,
    active,
    terrain,
    plan: plannedOk,
    follow,
    zones,
  })
  const cut = plannedOk
    ? areaFlights({
        plan: plannedOk,
        active,
        split,
        options: options.plan,
        overheadS,
        batteryMin,
        bases,
        zones,
        zoneRadiusM,
        reliefRoute,
        reliefTimes: areaReliefTimes({
          terrain,
          plan: plannedOk,
          follow,
          reliefRoute,
          speed,
          lineChangeS,
        }),
        flightRadiusM,
        linkVia: follow?.linkVia ?? null,
        repeats: options.repeats,
      })
    : null
  // as alturas de cada voo são relativas à zona da sua base (#202)
  const heightsFrom = () => {
    const cells = tiles || gridCells ? cellLayout : null
    const layout = layoutBlocks({
      blocks: cut,
      bases,
      zones,
      manual: manualOn(
        cells ?? { key: blockLayoutKey({ blocks: cut }), cells: blockCells(cut), ring },
      ),
      vlosM: sightM,
      defaultRadiusM: zoneRadiusM,
      speed,
      elevationAt,
    })
    const blockRefs = blockReferences(cut, layout)
    const refBase = referenceBase(bases, plannedOk, ring)
    const { waypoints } = plannedOk
    const reference = areaReference({ elevationAt, waypoints, blockRefs, refBase, zones })
    return { reference, blockRefs }
  }
  const terrainResult = follow
    ? areaTerrainHeights({
        on: true,
        terrain,
        plan: plannedOk,
        blocks: cut,
        follow,
        ...heightsFrom(),
        reliefRoute,
      })
    : null
  const blocks = withReliefTimes(cut, terrainResult, {
    speed,
    waypointStops: params.waypointStops,
    lineChangeS,
  })
  // as estatísticas de rota de uma missão dividida são a soma dos voos, sem
  // os troços entre blocos (areaRouteStats), como no App
  const planOk = plannedOk
    ? areaRouteStats(plannedOk, {
        blocks,
        terrainResult,
        speed,
        waypointStops: params.waypointStops,
        lineChangeS,
      })
    : null
  const plan = planOk ?? planned
  // seguir o terreno sem nenhum relevo também se diz: os voos saem sem ele
  const unfollowed = plannedOk && n.terrainFollow?.enabled && !terrain
  const terrainError = terrainResult?.error ?? (unfollowed ? 'terrain-not-loaded' : null)
  // o voo mais longo (bloco, ou a rota inteira) em fracção do tempo útil:
  // acima de 1 não cabe numa bateria
  const usableS = usableBatteryMin(batteryMin, reservePct) * 60
  const longestS = blocks?.length
    ? Math.max(...blocks.map((b) => b.timeS))
    : (planOk?.stats?.flightTimeS ?? null)
  const worstRatio = longestS != null && usableS > 0 ? longestS / usableS : null
  const density =
    sensor.type === 'lidar' && activePayload.maxPrr
      ? lidarPointDensity({
          prr: activePayload.maxPrr,
          speed,
          swathM: footprint.across,
          spacingM,
          passes: lidarPasses(params),
        })
      : null
  return {
    drone,
    aircraft,
    payload,
    sensor,
    params,
    split,
    speed,
    batteryMin,
    reservePct,
    usableS,
    ring,
    holes,
    noFly,
    basePoint: n.bases?.[0]?.point ?? null,
    footprint,
    spacingM,
    intervalM,
    gsdCm,
    aglM: params.altitude,
    photoMode,
    mosaic,
    tileSide,
    blockLengthM,
    activeCells,
    plan,
    planOk,
    planError: plan?.error ?? null,
    blocks,
    terrainResult,
    terrainError,
    longestS,
    worstRatio,
    densityPerM2: density?.single ?? null,
    densityOverlapPerM2: density?.overlap ?? null,
    // a média da área com todas as passagens, a que o painel mostra (#176)
    densityMeanPerM2: density?.mean ?? null,
    passes,
    // a taxa de impulsos em uso e o seu máximo de altura (lidarProposal.js)
    maxPrr: activePayload.maxPrr ?? null,
    maxAglM: activePayload.maxAglM ?? null,
    tuning: n.payloadTuning?.[drone.payloadId] ?? null,
    // as opções de cada etapa, para montar a exportação (exportInput.js)
    options,
    warnings: migrationWarnings(n),
  }
}
