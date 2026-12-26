/**
 * O plano de uma missão de área a partir de um projecto normalizado
 * (normalizeProject): o mesmo motor da aplicação sem a interface — sensor,
 * pegada, espaçamento e intervalo, mosaico manual ou dimensionado pela
 * bateria, plano simples ou por célula e blocos de voo. Serve a ferramenta
 * planeado-vs-medido (tools/lib/planeado.mjs), as missões de referência
 * (docs/validacao/missoes/esperado.json) e a matriz de conformidade WPML;
 * o App faz o mesmo em useAreaGeometry e useAreaMission, memo a memo, com
 * os mesmos módulos (M3-T9).
 *
 * Fora do âmbito, por ser da interface: a tradução das células desactivadas
 * de um mosaico antigo (mosaicLegacy.js).
 */
import {
  AIRCRAFT,
  DEFAULT_CUSTOM_SENSOR,
  DEFAULT_SELECTION,
  PAYLOADS,
  withAcquisition,
} from '../data/drones.js'
import {
  calibrationFor,
  isLineSurvey,
  isMagnetometer,
  withReciprocal,
  repeatsFor,
  sensorParams,
  timeModelFor,
  withCalibration,
} from './magnetometer.js'
import { batteryMinFor } from '../data/drones.js'
import { nearestBase } from './bases.js'
import { areaReference } from './reference.js'
import {
  anchorArea,
  computeFootprint,
  computeGSD,
  lidarPasses,
  lidarPointDensity,
  lineSpacing,
  normalizeTriggerMode,
  normalizeWaypointStops,
  resolveSensor,
  tilePolygonWithSquares,
  validateRing,
} from '../utils/geo.js'
import { planArea } from './areaPlan.js'
import {
  blockCells,
  blockLayoutKey,
  blockReferences,
  cellTransits,
  computeZones,
  layoutBlocks,
  measuredBases,
  squareSideWithBaseTransit,
} from './baseLayout.js'
import { DEFAULT_MAX_RELIEF_M, DEFAULT_ZONE_RADIUS_M, flightRadiusFor } from './takeoffZones.js'
import { areaRouteStats, planBlocks } from './blocks.js'
import { blockLengthFor, cutIntoStrips, longestStripFor } from './magBlocks.js'
import { triggerInterval } from './triggerInterval.js'
import { DEFAULT_ANCHOR, DEFAULT_PARAMS, DEFAULT_SPLIT, maxSideFor } from './defaults.js'
import { defaultAircraftEquipment, resolveMissionBattery, vlosFor } from './equipment.js'
import { KIND_PARAMS } from './modeMemory.js'
import { legacyTileSide } from './mosaicLegacy.js'
import { hasOlderSquares, olderSquares } from './squaresLegacy.js'
import { usableBatteryMin } from './preflight.js'
import { mosaicOrientationForLines } from './squareMosaic.js'
import { detourFor, noFlyPlan } from './noFly.js'
import { reliefRouteFor, withReliefTimes } from './reliefTimes.js'
import { planTerrainFollow, terrainFollowOptions } from './terrainFollow.js'
import { cellDivision } from './cellDivision.js'
import { NO_LAYOUT, cellSplitError, disabledFor, dropUnknown, manualFor } from './splitChoices.js'

/**
 * @param {any} n projecto normalizado (normalizeProject), ou o que dele interessa
 * @param {{zoneRadiusM?: number, zoneMaxReliefM?: number, vlosM?: number|null, terrain?: any,
 *   zones?: Record<string, any>|null, uncut?: boolean}} [opts] raio da zona de descolagem do
 *   equipamento (o trânsito contado no lado do quadrado por bateria) e a
 *   distância VLOS da aeronave (o tecto do lado; sem ela, a de fábrica); `terrain`, o relevo: com o seguimento de
 *   terreno ligado no projecto, os tempos dos voos e o corte por linhas contam-no; `zones`, as zonas das
 *   bases já medidas sobre ele (computeZones); sem elas, medem-se aqui, com
 *   `zoneRadiusM` e `zoneMaxReliefM`; `uncut`: as células de antes de caberem no
 *   alcance visual (cellDivision)
 */
export function planMissionFromProject(
  n,
  {
    zoneRadiusM = DEFAULT_ZONE_RADIUS_M,
    zoneMaxReliefM = DEFAULT_MAX_RELIEF_M,
    vlosM = null,
    terrain = null,
    zones: measured = null,
    uncut = false,
  } = {},
) {
  const bases = n.bases ?? []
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
  const speed = Math.min(range.max, Math.max(range.min, rawParams.speed))
  // o que o sensor impõe aos parâmetros (magnetómetro: espaçamento manual,
  // prolongamento do corte, sem disparo) e o seu modelo de tempo
  const params = sensorParams(rawParams, sensor.type, speed, sensor)
  const { lineChangeS, overheadS } = timeModelFor(params, sensor.type)
  const footprint = computeFootprint(sensor, params.altitude)
  const spacingM =
    params.spacingMode === 'manual'
      ? Math.max(1, params.manualSpacing)
      : lineSpacing(footprint.across, params.sideOverlap)
  // o mesmo intervalo efectivo da aplicação: automático, ou o escrito à mão
  const intervalM = triggerInterval({
    footprintAlong: footprint.along,
    frontOverlapPct: params.frontOverlap,
    triggerMode: params.triggerMode,
    intervalMode: sensor.type === 'camera' ? params.intervalMode : 'auto',
    manualIntervalM: params.manualIntervalM,
    manualIntervalS: params.manualIntervalS,
    speed,
  }).intervalM
  const gsdPitch = params.crosshatch && params.includeNadir ? -90 : params.gimbalPitch
  const gsdCm = computeGSD(sensor, params.altitude, gsdPitch)
  const photoMode =
    sensor.type === 'camera' && params.triggerMode === 'waypoint' && intervalM > 0
      ? 'waypoint'
      : 'distance'
  // bateria da missão: o tempo útil do projecto (a reserva já descontada,
  // project.js); sem ele, o nominal do equipamento para a combinação
  const usefulMin = n.battery?.usefulMin
  const batteryMin =
    Number.isFinite(usefulMin) && usefulMin > 0
      ? usefulMin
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
  const passes = params.crosshatch ? (params.includeNadir ? 3 : 2) : 1
  const overshootM = Math.max(0, params.overshoot || 0)
  const tieLine = Boolean(params.tieLine)
  const bufferPct = Math.max(0, params.bufferPct || 0)
  // foto por waypoint com paragem em todos: uma paragem a cada intervalo
  const stopEveryM =
    params.waypointStops === 'all' && photoMode === 'waypoint' && intervalM > 0 ? intervalM : 0
  const gridCells = savedCells ?? anchored?.cells ?? null
  // zonas a não sobrevoar (#86): planeia-se sobre a área sem elas, alargadas
  // da margem mais o prolongamento das linhas (noFly.js)
  const noFly = noFlyPlan(ring, holes, split, overshootM)
  const planRing = noFly ? noFly.ring : ring
  const planHoles = noFly ? noFly.holes : holes
  // o que planArea recebe além das células: os blocos por bateria medem com ele
  // o tempo verdadeiro de cada um (batteryBlocks.js)
  const planOpts = {
    spacingM,
    angleDeg: params.angle,
    bufferPct: params.bufferPct,
    photoIntervalM: intervalM ?? 0,
    speed,
    crosshatch: params.crosshatch,
    includeNadir: Boolean(params.crosshatch && params.includeNadir),
    overshootM,
    tieLine,
    tieEveryM: params.tieEveryM ?? null,
    ...(params.tieCorners === false ? { tieCorners: false } : {}),
    ...(params.bufferM > 0 ? { bufferM: params.bufferM } : {}),
    photoMode,
    ...(noFly ? { keepOut: noFly.zones.map((z) => z.inner), avoid: noFly.strips } : {}),
    waypointStops: params.waypointStops,
    lineChangeS,
    ...(params.pcCoreMarks ? { coreMarks: true, coreBreakM: params.pcBreakM ?? null } : {}),
  }
  // o alcance visual, e o raio que um voo pode ter com ele
  const sightM = vlosM ?? defaultAircraftEquipment(aircraft).vlosM
  const flightRadiusM = flightRadiusFor(sightM, zoneRadiusM)
  let mosaic = null
  let tileSide = null
  if (valid && planRing && !gridCells && (split.mode === 'tiles' || split.mode === 'battery')) {
    const division = cellDivision(planRing, {
      split,
      holes: planHoles,
      orientationDeg:
        split.tileOrientationAuto === false
          ? split.tileOrientation
          : mosaicOrientationForLines(params.angle),
      batteryMin,
      reservePct,
      maxSideM: maxSideFor(split, sightM),
      passes,
      stopEveryM,
      zoneRadiusM,
      flightRadiusM,
      // (o App passa da divisão só os campos que a decidem, e o modo de foto só
      // com paragem em cada uma: o resto não muda as células)
      // magnetómetro: o modelo de tempo medido (#117)
      fixedS: overheadS,
      lineSurvey: isLineSurvey(sensor.type),
      uncut,
      planOpts,
    })
    mosaic = division.mosaic
    tileSide = division.side
  }
  const mosaicCells = Array.isArray(mosaic?.cells) ? mosaic.cells : null
  // as células desligadas passam do mosaico em que foram escolhidas (#192)
  const tiles = mosaicCells?.map((c) => c.ring) ?? null
  const layoutNow = (id0) => ({
    key: blockLayoutKey({ tiles, gridCells }),
    cells: (tiles ?? gridCells ?? []).map((r, i) => ({ id: i + id0, ring: r })),
    ring,
  })
  const { disabled } = disabledFor(
    { ...(n.disabledTilesLayout ?? NO_LAYOUT), disabled: new Set(n.disabledTiles ?? []) },
    layoutNow(0),
  )
  // as atribuições manuais numa divisão (as células, ou os voos por linhas)
  const manualOn = (layout) =>
    manualFor({ ...(n.blockBaseLayout ?? NO_LAYOUT), map: n.blockBase ?? {} }, layout).map
  let activeCells = null
  let activeCellIds = null
  let activeCellHoles = null
  if (gridCells) activeCells = gridCells
  else if (mosaicCells) {
    const kept = mosaicCells.map((c, i) => ({ c, i })).filter(({ i }) => !disabled.has(i))
    if (kept.length) {
      activeCells = kept.map(({ c }) => c.ring)
      activeCellIds = kept.map(({ i }) => i + 1)
      activeCellHoles = kept.map(({ c }) => c.holes ?? [])
    }
  }

  /* ------------------------------- plano -------------------------------- */
  // uma divisão em células sem nenhuma não se troca pela área inteira (#194)
  const cellsError = cellSplitError({ gridCells, mosaic, cells: activeCells })
  const planned =
    valid && planRing && cellsError
      ? cellsError
      : valid && planRing
        ? withCalibration(
            planArea(planRing, activeCells, {
              ...planOpts,
              holes: planHoles,
              cellHoles: activeCellHoles,
              cellSideM: tileSide,
              usefulS: (usableBatteryMin(batteryMin, reservePct) ?? 0) * 60 - overheadS,
              // cada bloco do lado da sua base (#184); o magnetómetro não, que
              // no sentido das linhas vai o erro de rumo
              towards: isLineSurvey(sensor.type)
                ? null
                : cellTransits({
                    bases,
                    zones,
                    manual: manualOn(layoutNow(1)),
                    vlosM: sightM,
                    defaultRadiusM: zoneRadiusM,
                    speed,
                    cells: activeCells,
                    cellIds: activeCellIds,
                    noFlyZones: noFly?.zones ?? null,
                  }),
            }),
            calibrationFor(params, sensor.type),
            { speed, lineChangeS },
          )
        : ring
          ? { error: 'invalid-ring' }
          : null
  // divisão em blocos (magnetómetro, #134): as linhas partidas em faixas do
  // comprimento dos blocos, como no App (useAreaGeometry, useAreaMission)
  let blockLengthM = null
  if (split.mode === 'blocks' && isLineSurvey(sensor.type)) {
    const bufferM = params.bufferM > 0 ? params.bufferM / 2 : 0
    const side = squareSideWithBaseTransit(
      {
        batteryMin,
        reservePct,
        speed,
        spacingM,
        maxSideM: maxSideFor(split, sightM),
        passes,
        stopEveryM,
        overshootM,
        tieLine,
        bufferPct,
        ...(bufferM > 0 ? { bufferM } : {}),
        tieEveryM: params.tieEveryM ?? null,
        lineChangeS,
        fixedS: overheadS,
      },
      { zoneRadiusM },
    ).side
    blockLengthM = blockLengthFor(split, side, params.tieEveryM ?? null, sightM, {
      zoneRadiusM,
      overshootM,
    })
  }
  const inStrips =
    blockLengthM != null && planned && !planned.error
      ? cutIntoStrips(planned, {
          stripM: blockLengthM,
          maxM: longestStripFor(sightM, { zoneRadiusM, overshootM }),
          flightRadiusM,
          overshootM,
          tieEveryM: params.tieEveryM ?? null,
          tieCorners: params.tieCorners !== false,
          speed,
          lineChangeS,
          waypointStops: params.waypointStops,
          keepOut: noFly?.zones?.map((z) => z.inner) ?? null,
        })
      : planned
  // e, à cabeça, duas linhas também ao contrário (#147)
  const plannedCut = withReciprocal(inStrips, isMagnetometer(sensor.type) && params.magReciprocal, {
    speed,
    lineChangeS,
  })
  const plannedOk = plannedCut && !plannedCut.error ? plannedCut : null
  // o seguimento de terreno, como em useAreaMission: o corte por linhas usa o
  // tempo de cada linha com o relevo (#178)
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
  const reliefRoute = follow ? reliefRouteFor(terrain, plannedOk, follow, zones) : null
  const cut = plannedOk
    ? planBlocks(plannedOk, {
        activeCells,
        cellIds: activeCellIds,
        cellHoles: activeCellHoles,
        split,
        batteryMin,
        speed,
        spacingM,
        waypointStops: params.waypointStops,
        overshootM,
        lineChangeS,
        overheadS,
        // o trânsito de cada voo, da base mais próxima (#94)
        basePoints: bases.map((b) => b.point),
        baseRadiusM: zoneRadiusM,
        baseZones: measuredBases(bases, zones, zoneRadiusM),
        reliefRoute,
        flightRadiusM,
        linkVia: follow?.linkVia ?? null,
        ...repeatsFor(params, sensor.type),
      })
    : null
  // as alturas de cada voo são relativas à zona da sua base (#202)
  const heightsFrom = () => {
    const cells = tiles || gridCells ? layoutNow(1) : null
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
    const waypoints = plannedOk.waypoints
    const refBase = bases.length ? nearestBase(bases, waypoints) : null
    const reference = areaReference({ elevationAt, waypoints, blockRefs, refBase, zones })
    return { refElev: reference?.elev ?? null, blockRefs: blockRefs?.refs ?? null }
  }
  const terrainResult = reliefRoute
    ? planTerrainFollow(terrain, plannedOk, {
        ...follow,
        blocks: cut,
        ...heightsFrom(),
        // só poupa contas: planTerrainFollow usa-a se a cota de referência for a
        // mesma, e então daria o mesmo resultado. No App só há em «Linhas»
        full: reliefRoute,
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
  const plan = planOk ?? plannedCut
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
  }
}

/** As divisões em células, onde se desligam blocos. */
const CELL_MODES = ['tiles', 'battery']

/** O projecto como o deixou o lado (Geofísica ou os outros modos) que tinha esta divisão. */
function sideOf(n, mode, { equipment = null, vlosM = null }) {
  const m = n.modeMemory
  if (m?.splitMode !== mode) return { side: n, vlosM }
  // o que a memória não traga fica na omissão, como ao trocar de lado (switchKind)
  const ownDefaults = Object.fromEntries(KIND_PARAMS.map((k) => [k, DEFAULT_PARAMS[k]]))
  const { usefulMin } = resolveMissionBattery(equipment, m.drone.aircraftId, m.battery)
  return {
    side: {
      ...n,
      drone: m.drone,
      params: { ...(n.params ?? {}), ...ownDefaults, ...m.params },
      battery: { usefulMin },
    },
    vlosM: vlosFor(equipment, m.drone.aircraftId),
  }
}

/**
 * As células que a divisão `mode` do projecto dava quando ele se gravou (null se
 * não dava), e se é certo que eram essas (`sure`).
 */
function cellsThen(n, mode, opts) {
  const split = { ...n.split, mode }
  const planAs = (m) =>
    planMissionFromProject(
      {
        ...n,
        split: { ...split, mode: m },
        disabledTiles: null,
        bases: [],
        blockBase: {},
        terrainFollow: null,
      },
      { ...opts, uncut: true },
    )
  // (a «Quadrícula» nunca teve outros)
  const squares = n.split?.mosaic === 2 || (mode === 'tiles' && n.split?.mosaic !== 1)
  const older = squares && hasOlderSquares(split)
  if (n.split?.mosaic !== 1 && !older) {
    const plan = planAs(mode)
    return {
      rings: plan.mosaic?.cells?.map((c) => c.ring) ?? null,
      // o tempo do magnetómetro mudou várias vezes sem mudar a versão gravada
      sure: mode !== 'battery' || !isLineSurvey(PAYLOADS[plan.drone.payloadId]?.type),
    }
  }
  const { params, photoMode, intervalM, passes, speed, spacingM, batteryMin } = planAs('none')
  const stopEveryM =
    params.waypointStops === 'all' && photoMode === 'waypoint' ? (intervalM ?? 0) : 0
  if (older)
    return olderSquares({
      appVersion: n.appVersion,
      split,
      ring: n.ring,
      holes: n.holes ?? null,
      orientationDeg:
        split.tileOrientationAuto === false
          ? split.tileOrientation
          : mosaicOrientationForLines(params.angle),
      lineAngleDeg: params.angle,
      batteryMin,
      speed,
      spacingM,
      passes,
      stopEveryM,
      overshootM: Math.max(0, params.overshoot || 0),
      tieLine: Boolean(params.tieLine),
      bufferPct: Math.max(0, params.bufferPct || 0),
      zoneRadiusM: opts.zoneRadiusM ?? DEFAULT_ZONE_RADIUS_M,
    })
  // a grelha de antes do mosaico novo (mosaicLegacy.js)
  const side = legacyTileSide({
    split,
    ring: n.ring,
    basePoint: n.bases?.[0]?.point ?? null,
    batteryMin,
    speed,
    spacingM,
    passes,
    stopEveryM,
  })
  const old = tilePolygonWithSquares(n.ring, side, n.split.tileOrientation ?? 0, n.holes ?? null)
  return { rings: Array.isArray(old) ? old : null, sure: true }
}

/**
 * O projecto com a disposição das escolhas que a não trazem gravada: as células
 * desligadas e as bases à mão de um ficheiro anterior ao #192, só com o número
 * da célula. Referem-se à divisão que a aplicação dava então, em que uma célula
 * podia passar do alcance visual; com ela, passam para as de agora por
 * sobreposição (splitChoices.js), em vez de o mesmo número ser outra célula.
 *
 * Gravado noutra divisão («Linhas», «Nenhuma»), não se sabe em qual das duas
 * divisões em células se desligaram: ficam as duas (`by`), e vale a do modo em
 * que as células voltarem a aparecer (adoptLayout). As bases à mão são então as
 * dos voos dessa divisão, que não se refazem, e só em «Nenhuma» podem ser das células.
 *
 * Os números que essa divisão não tem ficam de fora (dropUnknown). Com algum
 * assim, ou sem se saber ao certo a conta de então, `choicesInDoubt`: pede-se ao
 * operador que as confirme (choicesToConfirm).
 *
 * Só para um projecto acabado de abrir: nos outros, sem disposição, os números
 * são os das células de agora.
 * @param {any} n projecto normalizado (normalizeProject)
 * @param {{zoneRadiusM?: number, vlosM?: number|null, equipment?: any}} [opts] os de
 *   planMissionFromProject, e o equipamento (a bateria e o alcance do outro lado)
 */
export function withChoiceLayouts(n, { equipment = null, ...opts } = {}) {
  const mode = n.split?.mode ?? 'none'
  const cellMode = CELL_MODES.includes(mode)
  const off = (n.disabledTiles?.size ?? 0) > 0 && !n.disabledTilesLayout
  const manual =
    Object.keys(n.blockBase ?? {}).length > 0 && !n.blockBaseLayout && (cellMode || mode === 'none')
  if (!(off || manual) || !n.ring || n.cells?.length || n.legacyMosaic) return n
  /** @type {Record<string, number[][][]>} */
  const then = {}
  let sure = true
  for (const m of cellMode ? [mode] : CELL_MODES) {
    const { side, vlosM } = cellMode
      ? { side: n, vlosM: opts.vlosM }
      : sideOf(n, m, { equipment, vlosM: opts.vlosM })
    const cells = cellsThen(side, m, { ...opts, vlosM })
    if (cells.rings) then[m] = cells.rings
    sure &&= cells.sure
  }
  if (Object.keys(then).length === 0) return n
  /** @returns {import('./splitChoices.js').ChoiceLayout} */
  const layout = (rings, id0) => ({
    key: blockLayoutKey({ tiles: rings }),
    cells: rings.map((ring, i) => ({ id: i + id0, ring })),
    ring: n.ring,
  })
  /** @returns {import('./splitChoices.js').ChoiceLayout} */
  const layouts = (id0) =>
    cellMode
      ? layout(then[mode], id0)
      : {
          ...NO_LAYOUT,
          by: Object.fromEntries(Object.entries(then).map(([m, r]) => [m, layout(r, id0)])),
        }
  const out = { ...n }
  if (off) {
    const { disabled, ...rest } = dropUnknown({ ...layouts(0), disabled: n.disabledTiles })
    out.disabledTiles = disabled
    out.disabledTilesLayout = rest
    sure &&= !rest.missing
  }
  if (manual) {
    const { map, lost: _lost, ...rest } = dropUnknown({ ...layouts(1), map: n.blockBase })
    out.blockBase = map
    out.blockBaseLayout = rest
    sure &&= !rest.missing
  }
  if (!sure) out.choicesInDoubt = true
  return out
}
