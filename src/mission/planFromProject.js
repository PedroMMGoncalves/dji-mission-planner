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
import { effectiveParams } from './effectiveParams.js'
import { batteryMinFor } from '../data/drones.js'
import {
  anchorArea,
  computeFootprint,
  computeGSD,
  workingPrr,
  normalizeTriggerMode,
  normalizeWaypointStops,
  resolveSensor,
  validateRing,
} from '../utils/geo.js'
import { plannedAreas, recordedTrimM } from './lidarCoverage.js'
import { areaDensity } from './lidarDensity.js'
import { computeZones } from './baseLayout.js'
import { activeFixed } from './fixedFlights.js'
import { flownMissionOf } from './flownBlock.js'
import { DEFAULT_MAX_RELIEF_M, DEFAULT_ZONE_RADIUS_M, flightRadiusFor } from './takeoffZones.js'
import { areaRouteStats } from './blocks.js'
import { DEFAULT_ANCHOR, DEFAULT_PARAMS, DEFAULT_SPLIT, maxSideFor } from './defaults.js'
import { defaultAircraftEquipment, resolveMissionBattery } from './equipment.js'
import { usableBatteryMin } from './preflight.js'
import { migrationWarnings } from './projectMigration.js'
import { noFlyPlan } from './noFly.js'
import { plannedSplit } from './plannedSplit.js'
import { withSafeElevation } from '../utils/terrain.js'
import {
  areaCells,
  areaStripM,
  cellLayoutOf,
  cellSplit,
  mosaicCellsOf,
  tileOrientationFor,
} from './areaPipeline/division.js'
import {
  areaFlight,
  areaGsdPitch,
  areaOptions,
  areaSpacingM,
  photoCounting,
  speedWithin,
} from './areaPipeline/options.js'
import { usefulFlightS } from './areaPipeline/plan.js'
import { denseHold } from './planSize.js'
import { flightsOnDivision, withAutoSlack } from './areaPipeline/batteryDivision.js'
import { routeTurns } from './routeTurns.js'
import { NO_LAYOUT, disabledFor } from './splitChoices.js'

/**
 * @param {any} n projecto normalizado (normalizeProject), ou o que dele interessa
 * @param {{zoneRadiusM?: number, zoneMaxReliefM?: number, vlosM?: number|null, terrain?: any,
 *   zones?: Record<string, any>|null, autoSlack?: boolean,
 *   denseUpTo?: import('./planSize.js').PlanSize|null}} [opts] raio da zona de descolagem do
 *   equipamento (o trânsito contado no lado do quadrado por bateria) e a
 *   distância VLOS da aeronave (o tecto do lado; sem ela, a de fábrica); `terrain`, o relevo: com o seguimento de
 *   terreno ligado no projecto, os tempos dos voos e o corte por linhas contam-no; `zones`, as zonas das
 *   bases já medidas sobre ele (computeZones); sem elas, medem-se aqui, com
 *   `zoneRadiusM` e `zoneMaxReliefM`; `autoSlack` false: a «Bateria» só com a folga do
 *   projecto, sem a automática (#228); `denseUpTo`: um plano de milhares de voos, maior do que o que
 *   se confirmou (null: nenhum), não se faz e sai sem voos (denseHold)
 */
export function planMissionFromProject(
  n,
  {
    zoneRadiusM = DEFAULT_ZONE_RADIUS_M,
    zoneMaxReliefM = DEFAULT_MAX_RELIEF_M,
    vlosM = null,
    terrain: loaded = null,
    zones: measured = null,
    autoSlack: wantsAutoSlack = true,
    denseUpTo = undefined,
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
  // a escolhida; planeia-se com `split`, que pode ser outra (plannedSplit)
  const chosen = { ...DEFAULT_SPLIT, ...(n.split ?? {}) }
  const range = aircraft.speedRange ?? { min: 1, max: 20 }
  // a escrita; a que se voa pode ser menor (areaFlight)
  const askedSpeed = speedWithin(rawParams.speed, range)
  // o que o sensor impõe aos parâmetros (magnetómetro: espaçamento manual,
  // prolongamento do corte, sem disparo) e o seu modelo de tempo
  const params = /** @type {any} */ (effectiveParams(rawParams, sensor, askedSpeed))
  const footprint = computeFootprint(sensor, params.altitude)
  const spacingM = areaSpacingM(params, footprint.across)
  const { speed, trigger, pace } = areaFlight(params, {
    alongM: footprint.along,
    sensorType: sensor.type,
    speed: askedSpeed,
    payload,
    minSpeed: range.min,
  })
  const { intervalM } = trigger
  const gsdCm = computeGSD(sensor, params.altitude, areaGsdPitch(params))
  const options = areaOptions(params, { sensor, spacingM, intervalM, speed, pace })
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
  const reservePct = Number.isFinite(chosen.reservePct) ? chosen.reservePct : 0
  // as células de uma área da âncora não se gravam: refazem-se dela, com o
  // contorno, como ao abrir o projecto (#202)
  const savedCells = Array.isArray(n.cells) && n.cells.length ? n.cells : null
  const anchored =
    !savedCells && n.areaOrigin === 'anchor'
      ? anchorArea({ ...DEFAULT_ANCHOR, ...(n.anchor ?? {}) })
      : null
  const ring = anchored?.ring ?? n.ring ?? null
  const holes = !anchored && Array.isArray(n.holes) ? n.holes : []
  const { valid, small } = validateRing(ring, holes)

  /* --------- mosaico: manual ('tiles') ou dimensionado pela bateria --------- */
  const gridCells = savedCells ?? anchored?.cells ?? null
  const split = plannedSplit(chosen, { lineSurvey: options.lineSurvey, gridCells })
  // zonas a não sobrevoar (#86): planeia-se sobre a área sem elas, alargadas
  // da margem mais o prolongamento das linhas (noFly.js)
  const noFly = noFlyPlan(ring, holes, split, overshootM, gridCells, routeTurns(options.export))
  const planRing = noFly ? noFly.ring : ring
  const planHoles = noFly ? noFly.holes : holes
  // o alcance visual, e o raio que um voo pode ter com ele
  const sightM = vlosM ?? defaultAircraftEquipment(aircraft).vlosM
  const flightRadiusM = flightRadiusFor(sightM, zoneRadiusM)
  // divisão em blocos: o comprimento deles ao longo das linhas
  const blockLengthM = areaStripM({
    split,
    square: options.square,
    batteryMin,
    reservePct,
    vlosM: sightM,
    zoneRadiusM,
  })
  const maxSideM = maxSideFor(split, sightM)
  const tooDense =
    denseUpTo !== undefined &&
    valid &&
    !gridCells &&
    denseHold({
      ring: planRing,
      holes: planHoles,
      options,
      split,
      usefulS: usefulFlightS(batteryMin, reservePct, options.overheadS),
      stripM: blockLengthM,
      maxSideM,
      bases,
      upTo: denseUpTo,
    })
  const divisible = valid && !tooDense
  /** @type {import('./areaPipeline/batteryDivision.js').FlightContext} */
  const context = {
    valid: divisible,
    small,
    ring,
    planRing,
    planHoles,
    gridCells,
    noFly,
    split,
    options,
    altitudeM: params.altitude,
    sensorType: sensor.type,
    maxDescentMS: aircraft.maxDescentMS ?? null,
    batteryMin,
    reservePct,
    vlosM: sightM,
    zoneRadiusM,
    flightRadiusM,
    bases,
    zones,
    blockBase: { ...(n.blockBaseLayout ?? NO_LAYOUT), map: n.blockBase ?? {} },
    terrain,
    terrainFollow: n.terrainFollow ?? null,
    safety: n.safety ?? null,
    // os voos feitos que ficam como estão: planeia-se o resto
    fixed: activeFixed({
      ...{ split, ring, gridCells, options },
      mission: flownMissionOf({
        altitudeM: params.altitude,
        spacingM,
        payloadId: drone.payloadId,
        sensor,
        payload,
        tuning: n.payloadTuning?.[drone.payloadId] ?? null,
      }),
    }),
  }
  const cells = {
    valid: divisible,
    planRing,
    planHoles,
    gridCells,
    noFly,
    split: cellSplit(split),
    orientationDeg: tileOrientationFor(split, params.angle),
    options: options.division,
    batteryMin,
    reservePct,
    maxSideM,
    zoneRadiusM,
    flightRadiusM,
  }
  const { division, autoSlack, flown } = withAutoSlack(
    areaCells(cells),
    cells,
    wantsAutoSlack ? context : null,
  )
  const mosaic = division?.mosaic ?? null
  const tileSide = division?.side ?? null
  const mosaicCells = mosaicCellsOf(division)
  // as células desligadas passam do mosaico em que foram escolhidas (#192)
  const tiles = mosaicCells?.map((c) => c.ring) ?? null
  const { disabled } = disabledFor(
    { ...(n.disabledTilesLayout ?? NO_LAYOUT), disabled: new Set(n.disabledTiles ?? []) },
    { ...cellLayoutOf({ tiles, gridCells }, { firstId: 0 }), ring },
  )

  /* -------------------------------- voos -------------------------------- */
  const {
    activeCells,
    planned,
    plan: plannedOk,
    terrainResult,
    transits,
    blocks,
    choiceLayout,
    layoutOf,
  } = flown && !disabled.size
    ? flown
    : flightsOnDivision(context, { division, disabled, blockLengthM })
  // as estatísticas de rota de uma missão dividida são a soma dos voos, sem
  // os troços entre blocos (areaRouteStats), como no App
  const planOk = plannedOk
    ? areaRouteStats(plannedOk, {
        blocks,
        terrainResult,
        speed,
        waypointStops: params.waypointStops,
        lineChangeS,
        photos: photoCounting(pace, { params, spacingM, sensor, speed }),
        calibrationS: params.pcCalibrationS,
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
      ? areaDensity({
          payload: activePayload,
          speed,
          acrossM: footprint.across,
          spacingM,
          params,
          plan: planOk,
          areas: plannedAreas({ ring: planRing, holes: planHoles, cells: activeCells }),
          trimM: recordedTrimM(sensor, params),
        })
      : null
  return {
    drone,
    aircraft,
    payload,
    // com a afinação do projecto (withAcquisition)
    activePayload,
    sensor,
    params,
    // a divisão escolhida, e a com que se planeou
    split: chosen,
    splitUsed: split,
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
    // o que a câmara dá a esta velocidade (photoPace.js)
    pace,
    gsdCm,
    aglM: params.altitude,
    photoMode,
    mosaic,
    tileSide,
    // a folga por voo que a divisão aplicou sozinha (#228)
    autoSlack,
    blockLengthM,
    activeCells,
    plan,
    planOk,
    planError: plan?.error ?? null,
    blocks,
    // a disposição a que as bases à mão se referem: a do corte, antes de virar os voos
    choiceLayout,
    // a base e o rótulo de cada voo
    layoutOf,
    terrainResult,
    // o trânsito de cada voo à volta das zonas a não sobrevoar (transitDetour.js)
    transits,
    terrainError,
    longestS,
    worstRatio,
    densityPerM2: density?.single ?? null,
    densityOverlapPerM2: density?.overlap ?? null,
    // a média da área com todas as passagens, a que o painel mostra (#176)
    densityMeanPerM2: density?.mean ?? null,
    // o menos entre linhas; null quando não se sabe (lidarPointDensity)
    densityMinPerM2: density?.minimum ?? null,
    passes,
    // a taxa de impulsos em uso, a que cai na faixa de trabalho, e o seu máximo de altura
    // (lidarProposal.js)
    maxPrr: activePayload.maxPrr ?? null,
    workingPrr: workingPrr(activePayload),
    maxAglM: activePayload.maxAglM ?? null,
    tuning: n.payloadTuning?.[drone.payloadId] ?? null,
    // as opções de cada etapa, para montar a exportação (exportInput.js)
    options,
    warnings: migrationWarnings(n),
  }
}
