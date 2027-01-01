/**
 * Modo área, parte 2 — o plano sobre a geometria de useAreaGeometry: linhas
 * de voo (simples, dupla grelha, por célula), blocos numerados, GCPs,
 * alturas do terrain follow e as três exportações (KML da área, KML dos
 * GCPs, KMZ WPML único ou um por bloco). Corre depois de useTerrain, porque
 * as alturas dependem do relevo carregado. Toda a matemática está em
 * src/mission e src/utils; aqui só se liga estado a funções puras.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { areaRouteStats, withPhotoCounts } from '../mission/blocks.js'
import { marginAreaHa } from '../mission/marginArea.js'
import { lineHeights } from '../mission/magHeights.js'
import { terrainFollowOptions } from '../mission/terrainFollow.js'
import { flownRoutes, withReliefTimes, withRouteLengths } from '../mission/reliefTimes.js'
import { detourFor, outsideZonesOf } from '../mission/noFly.js'
import { openArea } from '../mission/outsideZones.js'
import { buildAreaExport, buildCalibrationExport, exportSignature } from '../mission/areaExport.js'
import { calibrationFile, calibrationTakeoffBase } from '../mission/calibrationFile.js'
import { calibrationPlace } from '../mission/calibrationFlight.js'
import { calibrationMark } from '../mission/calibrationMark.js'
import { pointCloudMarks } from '../mission/imuMarks.js'
import { lineTable, lineTableCsv, calibrationFor } from '../mission/magnetometer.js'
import { areaPhotoPoints } from '../mission/photoPoints.js'
import {
  areaExportName,
  exportedFlightFiles,
  flightFolder,
  flightsArchiveName,
  onlyFlightName,
  selectFlights,
} from '../mission/flightFiles.js'
import {
  blockExportParams,
  downloadBlob,
  exportBlocksZip,
  exportAreaKML,
  exportWPMLKmz,
  MissionExportError,
  safeFileStem,
} from '../utils/exporters.js'
import { areaReference } from '../mission/reference.js'
import { withTakeoffRelief } from '../mission/takeoffRelief.js'
import { cellLayoutOf } from '../mission/areaPipeline/division.js'
import { areaPlan, cellsTowardsBases, usefulFlightS } from '../mission/areaPipeline/plan.js'
import { activeFixed, freezeFlights } from '../mission/fixedFlights.js'
import {
  areaFixedFlights,
  areaFlights,
  areaReliefRoute,
  areaReliefTimes,
  areaTerrainHeights,
  areaFlightsTurned,
  areaWithFixed,
} from '../mission/areaPipeline/flights.js'
import { referenceBase } from '../mission/bases.js'
import { areaExportInput } from '../mission/areaPipeline/exportInput.js'
import {
  blockLayoutKey,
  blockReferences,
  blockCells,
  computeZones,
  layoutBlocks,
  measuredBases,
  withFlownSight,
} from '../mission/baseLayout.js'
import { labelAmong } from '../mission/takeoffBases.js'
import { transitLength, withTransits } from '../mission/transitDetour.js'
import { useExported } from './useExported.js'
import { useSame } from './useSame.js'
import { cellAreas, smartObliqueInput } from '../mission/smartOblique.js'
import { manualFor } from '../mission/splitChoices.js'
import { flownMissionOf, withFlownMission } from '../mission/flownBlock.js'
import { applyGcpManual, buildGcpKML, gcpStats, planGcps, suggestedGcpCount } from '../utils/gcp.js'
import { DEFAULT_GCP_CONFIG } from '../mission/defaults.js'
import { DEFAULT_ZONE_RADIUS_M, DEFAULT_MAX_RELIEF_M } from '../mission/limits/bases.js'
import { WAYPOINT_SOFT_LIMIT } from '../mission/limits/preflight.js'
import { GENERIC_VLOS_M } from '../mission/limits/params.js'
import { GCP_COUNT } from '../mission/limits/imports.js'

/**
 * Bases múltiplas (`bases`, `blockBaseState`): cada bloco tem a sua base e
 * as alturas referem-se à zona dela (src/mission/baseLayout.js). As
 * atribuições manuais guardam a disposição de blocos em que foram feitas
 * (`blockBaseState`, src/mission/splitChoices.js): refeito o mosaico, a
 * grelha ou o corte, passam dela para os blocos novos por sobreposição, e as
 * que não passam são contadas (`manualLost`) para o painel o dizer.
 */
export function useAreaMission({
  geom,
  basesState,
  hw,
  areaParams,
  terrainState,
  // segundos do disparo por tempo que vão para o ficheiro (triggerInterval)
  intervalS = null,
  // acções de segurança da missão (src/mission/safety.js)
  safety = null,
  missionName,
  runExport,
}) {
  const {
    ring,
    holes = null,
    // a área de planeamento (sem as zonas a não sobrevoar, #86) e as zonas
    planRing = ring,
    planHoles = holes,
    noFly = null,
    validation,
    active,
    cellsError = null,
    tiles = null,
    gridCells = null,
    // o lado do mosaico: a margem de cada célula é a do quadrado (cellBuffersM)
    tileSide = null,
    blockLengthM = null,
    maxStripM = null,
    flightRadiusM = null,
    // aqui a divisão é sempre a com que se planeia
    splitUsed: split = geom.split,
  } = geom
  const { bases = [], blockBaseState = { key: null, map: {}, cells: null, ring: null, lost: 0 } } =
    basesState
  const {
    zoneConfig = { radiusM: DEFAULT_ZONE_RADIUS_M, maxReliefM: DEFAULT_MAX_RELIEF_M },
    vlosM = GENERIC_VLOS_M,
    batteryMin,
    sensor,
    wpml,
  } = hw
  const { params, spacing, speed, options, pace, photoCount } = areaParams
  const { photoMode, lineChangeS } = options.plan
  const { lineSurvey, overheadS, repeats } = options
  const { terrain, terrainFollow, terrainCovers } = terrainState
  const [gcpConfig, setGcpConfig] = useState(() => ({ ...DEFAULT_GCP_CONFIG }))

  // magnetómetro: o voo de calibração, à cabeça do plano
  const calibration = useMemo(
    () => calibrationFor(options.calibration, sensor.type),
    [options.calibration, sensor.type],
  )
  /* ---------------- Bases: zonas ------------------------------------- */
  const elevationAt = terrain.data?.elevationAt ?? null
  const zones = useMemo(
    () =>
      computeZones(bases, {
        elevationAt: typeof elevationAt === 'function' ? elevationAt : null,
        radiusM: zoneConfig.radiusM,
        maxReliefM: zoneConfig.maxReliefM,
      }),
    [bases, elevationAt, zoneConfig.radiusM, zoneConfig.maxReliefM],
  )

  /* ---------------- Bases: de que lado começa cada bloco -------------- */
  // as células da disposição (as do mosaico, também as desactivadas, ou as da
  // grelha), com o id do bloco de cada uma
  const cellLayout = useMemo(() => cellLayoutOf({ tiles, gridCells }), [tiles, gridCells])
  // atribuições manuais para uma disposição: as guardadas, se são dela; senão
  // as que passam por sobreposição; sem blocos, nenhuma
  const carryManual = useCallback(
    (key, cells) => manualFor(blockBaseState, { key, cells, ring }),
    [blockBaseState, ring],
  )
  const cellManual = useSame(
    useMemo(() => carryManual(cellLayout.key, cellLayout.cells).map, [carryManual, cellLayout]),
  )
  // cada célula voa-se no sentido que dá menos tempo com a deslocação à sua
  // base (#184); no magnetómetro só se conta a deslocação (planArea)
  const towards = useMemo(
    () =>
      cellsTowardsBases({
        active,
        splitMode: split.mode,
        bases,
        zones,
        manual: cellManual,
        vlosM,
        zoneRadiusM: zoneConfig.radiusM,
        speed,
        noFly,
      }),
    [active, split.mode, bases, zones, cellManual, vlosM, zoneConfig.radiusM, speed, noFly],
  )

  // o contorno das zonas a não sobrevoar nas ligações entre linhas
  const linkVia = useMemo(
    () => detourFor(noFly?.zones ?? null, noFly?.marginM, noFly?.turns),
    [noFly],
  )
  const usefulS = usefulFlightS(batteryMin, split.reservePct, overheadS)
  // as faixas são só dos blocos do magnetómetro
  const stripM = lineSurvey ? blockLengthM : null
  // com bases, a figura de calibração é um voo só seu (#268)
  const figureApart = bases.length > 0
  // a missão em que se voa, que o registo guarda com cada voo (flownBlock.js)
  const payloadId = hw.drone.payloadId
  const tuning = hw.payloadTuning?.[payloadId] ?? null
  const mission = useMemo(
    () => ({
      altitudeM: params.altitude,
      spacingM: spacing,
      payloadId,
      sensor,
      payload: hw.payload,
      tuning,
      // (só sobe à sua altura com o seguimento de terreno)
      figureM: terrainFollow.enabled ? params.magCalHeightM : 0,
    }),
    [
      params.altitude,
      params.magCalHeightM,
      terrainFollow.enabled,
      spacing,
      payloadId,
      sensor,
      hw.payload,
      tuning,
    ],
  )
  // os voos feitos que ficam como se voaram: planeia-se o resto (fixedFlights.js)
  const fixed = useMemo(
    () => activeFixed({ split, ring, gridCells, options, mission: flownMissionOf(mission) }),
    [split, ring, gridCells, options, mission],
  )
  const plan = useMemo(
    () =>
      areaPlan({
        valid: validation.valid,
        small: validation.small,
        planRing,
        planHoles,
        cellsError,
        active,
        tileSideM: tileSide,
        options: options.plan,
        noFly,
        usefulS,
        towards,
        calibration,
        stripM,
        maxStripM,
        flightRadiusM,
        reciprocal: options.reciprocal,
        kept: Boolean(split.keptCells),
        figureApart,
        fixed,
      }),
    [
      validation.valid,
      validation.small,
      planRing,
      planHoles,
      cellsError,
      active,
      tileSide,
      options.plan,
      noFly,
      usefulS,
      towards,
      calibration,
      stripM,
      maxStripM,
      flightRadiusM,
      split.keptCells,
      options.reciprocal,
      figureApart,
      fixed,
    ],
  )

  const cutFrom = plan && !plan.error ? plan : null
  // o que a missão, o corte por linhas e a figura de calibração exportada à
  // parte têm em comum no seguimento de terreno
  const maxDescentMS = hw.aircraft?.maxDescentMS ?? null
  const followOptions = useMemo(
    () =>
      terrainFollowOptions({
        sensorType: sensor.type,
        altitudeM: params.altitude,
        toleranceM: terrainFollow.tolerance,
        spacingM: spacing,
        speed,
        maxDescentMS,
        linkVia,
      }),
    [params.altitude, sensor.type, terrainFollow.tolerance, spacing, linkVia, speed, maxDescentMS],
  )
  // o terreno segue-se com o relevo a cobrir a área; só então se voa também o
  // contorno das zonas
  const following = Boolean(terrainFollow.enabled && terrainCovers)
  // a rota do plano inteiro com o relevo, antes de cortar por linhas (#178)
  const reliefRoute = useMemo(
    () =>
      areaReliefRoute({
        on: following,
        splitMode: split.mode,
        active,
        terrain: terrain.data,
        plan: cutFrom,
        follow: followOptions,
        zones,
      }),
    [following, split.mode, active, terrain.data, cutFrom, followOptions, zones],
  )
  // no magnetómetro, o relevo de cada voo depois de cortado (#228)
  const reliefTimes = useMemo(
    () =>
      areaReliefTimes({
        terrain: terrain.data,
        plan: cutFrom,
        follow: followOptions,
        reliefRoute,
        speed,
        lineChangeS,
      }),
    [terrain.data, cutFrom, followOptions, reliefRoute, speed, lineChangeS],
  )
  // Divisão em blocos de voo numerados: células da grelha, ou corte da
  // serpentina por área/bateria
  // (o trânsito de cada bloco vem da sua base, em layoutBlocks)
  const flownVia = following ? linkVia : null
  const transitWayM = useMemo(
    () => (following ? transitLength(noFly, vlosM) : null),
    [following, noFly, vlosM],
  )
  const cut = useMemo(
    () =>
      areaFlights({
        plan: cutFrom,
        active,
        split,
        options: options.plan,
        overheadS,
        batteryMin,
        bases,
        zones,
        zoneRadiusM: zoneConfig.radiusM,
        reliefRoute,
        reliefTimes,
        flightRadiusM,
        linkVia: flownVia,
        transitWayM,
        repeats,
        fixed,
        noFly,
      }),
    [
      noFly,
      cutFrom,
      active,
      split,
      options.plan,
      overheadS,
      batteryMin,
      bases,
      zones,
      zoneConfig.radiusM,
      reliefRoute,
      reliefTimes,
      flightRadiusM,
      flownVia,
      transitWayM,
      repeats,
      fixed,
    ],
  )
  // com os voos fixos, de que a disposição por bases também conta
  const { own: fixedOwn, all: allCut } = useMemo(
    () =>
      areaFixedFlights({
        ...{ cut, fixed, options: options.plan, overheadS },
        ...{ bases, zones, zoneRadiusM: zoneConfig.radiusM },
      }),
    [cut, fixed, options.plan, overheadS, bases, zones, zoneConfig.radiusM],
  )

  /* ---------------- Bases: atribuição, voos -------------------- */
  const layoutKey = blockLayoutKey({ tiles, gridCells, blocks: allCut })
  // as células da disposição, ou o contorno de cada bloco do corte da serpentina
  const layoutCells = useMemo(() => cellLayout.cells ?? blockCells(allCut), [cellLayout, allCut])
  const manualCarry = useMemo(
    () => carryManual(layoutKey, layoutCells),
    [carryManual, layoutKey, layoutCells],
  )
  const blockBase = useSame(manualCarry.map)
  // por linhas, cada voo do lado da sua base, e o plano pela mesma ordem; as
  // atribuições à mão referem-se ao corte, que não muda
  const turned = useMemo(
    () =>
      areaFlightsTurned({
        ...{ plan: cutFrom, blocks: cut, active, split, options: options.plan },
        ...{ bases, zones, manual: blockBase, vlosM, zoneRadiusM: zoneConfig.radiusM, noFly },
        ...{ planRing, planHoles, usefulS, reliefTimes, transitWayM },
        fixed,
      }),
    [
      fixed,
      cutFrom,
      cut,
      active,
      split,
      options.plan,
      bases,
      zones,
      blockBase,
      vlosM,
      zoneConfig.radiusM,
      noFly,
      planRing,
      planHoles,
      usefulS,
      reliefTimes,
      transitWayM,
    ],
  )
  const { plan: planOk, blocks } = useMemo(
    () => areaWithFixed(turned, { fixed, own: fixedOwn, options: options.plan, calibration }),
    [turned, fixed, fixedOwn, options.plan, calibration],
  )
  const plannedLayout = useMemo(
    () =>
      layoutBlocks({
        blocks,
        bases,
        zones,
        manual: blockBase,
        vlosM,
        defaultRadiusM: zoneConfig.radiusM,
        speed,
        elevationAt: typeof elevationAt === 'function' ? elevationAt : null,
      }),
    [blocks, bases, zones, blockBase, vlosM, zoneConfig.radiusM, speed, elevationAt],
  )
  // cotas de referência por bloco (null sem bases ou sem relevo)
  const blockRefs = useMemo(() => blockReferences(blocks, plannedLayout), [blocks, plannedLayout])
  // base de referência quando a missão sai numa só rota: a mais próxima dela
  const refBase = useMemo(() => referenceBase(bases, planOk, ring), [bases, planOk, ring])

  // B: aviso brando — missões com milhares de waypoints importam lentamente
  // no Pilot 2; o limite duro do WPML (65535 índices) fica longe
  const waypointWarn = useMemo(() => {
    if (photoMode !== 'waypoint' || !planOk) return null
    const n = blocks?.length
      ? Math.max(...blocks.map((b) => b.waypoints.length))
      : planOk.waypoints.length
    return n > WAYPOINT_SOFT_LIMIT ? n : null
  }, [photoMode, planOk, blocks])

  /* ------------------------------ GCPs -------------------------------- */
  const gcpAutoCount = useMemo(() => {
    const areaHa = planOk?.stats?.areaHa
    return areaHa ? suggestedGcpCount(areaHa) : GCP_COUNT[0]
  }, [planOk])

  // sem alvos debaixo de uma zona a não sobrevoar que atravesse o contorno
  const outsideZones = outsideZonesOf(geom.split)
  const open = useMemo(
    () => openArea(ring, holes ?? [], validation.valid ? outsideZones : []),
    [ring, holes, outsideZones, validation.valid],
  )
  const gcps = useMemo(() => {
    if (!gcpConfig.enabled || !ring || !validation.valid) return null
    try {
      // os alvos arrastados no mapa ficam onde o operador os pôs
      return applyGcpManual(
        planGcps(/** @type {any} */ (open.ring), gcpConfig.count ?? gcpAutoCount, {
          holes: /** @type {any} */ (open.holes),
        }),
        gcpConfig.manual,
      )
    } catch {
      return null
    }
  }, [gcpConfig, ring, open, validation.valid, gcpAutoCount])

  const gcpInfo = useMemo(
    () => (gcps && gcps.length > 0 ? gcpStats(open.ring, gcps, open.holes) : null),
    [gcps, open],
  )

  /* ------------- Cota de referencia das alturas relativas ------------- */
  // Uma so, para o perfil, o 3D, a folga ao solo e o seguimento de terreno:
  // base com relevo, senao a minima do relevo debaixo da rota (nunca 0, nunca
  // o primeiro waypoint - ver src/mission/reference.js).
  // Com bases, a zona: cada bloco na da sua base (a comum é a mais baixa,
  // para o 3D e o perfil) e uma rota única na da base de referência — a
  // cota mínima da zona, o lado seguro (takeoffZones.js).
  const reference = useMemo(
    () =>
      // (sem base, com o desnível do terreno onde se pode descolar, para o aviso)
      withTakeoffRelief(
        areaReference({
          elevationAt,
          waypoints: planOk?.waypoints ?? null,
          blocks,
          blockRefs,
          refBase,
          zones,
        }),
        { elevationAt, waypoints: planOk?.waypoints ?? null },
      ),
    [elevationAt, planOk, blocks, blockRefs, refBase, zones],
  )

  /* ------------- Terrain follow: alturas por waypoint ----------------- */
  // (com foto por waypoint os pontos de foto entram na rota do relevo, com a
  // acção a seguir o ponto: mergePhotoWaypoints)
  const terrainHeights = useMemo(
    () =>
      areaTerrainHeights({
        on: following,
        terrain: terrain.data,
        plan: planOk,
        blocks,
        follow: followOptions,
        reference,
        blockRefs,
        // a rota já medida é a do plano por virar
        reliefRoute: planOk === cutFrom ? reliefRoute : null,
      }),
    [
      following,
      terrain.data,
      planOk,
      cutFrom,
      blocks,
      followOptions,
      reference,
      blockRefs,
      reliefRoute,
    ],
  )
  // a ida da base e a volta de cada voo, à volta das zonas a não sobrevoar (#279)
  const { terrainResult, transits } = useMemo(
    () =>
      withTransits(terrainHeights, {
        noFly,
        terrain: terrain.data,
        plan: planOk,
        blocks,
        layout: plannedLayout,
        single: refBase
          ? { ...measuredBases([refBase], zones, zoneConfig.radiusM)[0], label: refBase.label }
          : null,
        follow: followOptions,
        speed,
        vlosM,
        safety,
      }),
    [
      terrainHeights,
      noFly,
      terrain.data,
      planOk,
      blocks,
      plannedLayout,
      refBase,
      zones,
      zoneConfig.radiusM,
      followOptions,
      speed,
      vlosM,
      safety,
    ],
  )
  // o alcance visual de cada voo, com o contorno das zonas (#264)
  const baseLayout = useMemo(
    () => withFlownSight(plannedLayout, flownRoutes(blocks, terrainResult), vlosM),
    [plannedLayout, blocks, terrainResult, vlosM],
  )
  // os voos com o tempo e a distância que se voam, com o relevo (#178): os que o preflight,
  // as métricas, as fichas, o dia e o relatório lêem; com as fotos de cada um, a altura, o
  // espaçamento e o sensor, que o registo de voos guarda (flownBlock.js)
  const flownBlocks = useMemo(
    () =>
      withFlownMission(
        withPhotoCounts(
          withRouteLengths(
            withReliefTimes(blocks, terrainResult, {
              speed,
              waypointStops: params.waypointStops,
              lineChangeS,
            }),
            terrainResult,
          ),
          terrainResult,
          photoCount,
        ),
        mission,
      ),
    [blocks, terrainResult, speed, params.waypointStops, lineChangeS, mission, photoCount],
  )
  /** Os voos feitos do plano de agora (os rótulos), para ficarem fixos; null onde não podem. */
  const freeze = useCallback(
    (/** @type {Set<string>} */ done) =>
      freezeFlights({
        ...{ plan: planOk, blocks, byBlock: baseLayout?.byBlock ?? null, done },
        ...{ split, gridCells, planRing, planHoles, noFly, options },
        mission: flownMissionOf(mission),
      }),
    [planOk, blocks, baseLayout, split, gridCells, planRing, planHoles, noFly, options, mission],
  )

  // onde as fotos saem com disparo por distância ou por tempo (com foto por
  // waypoint cada foto já é um ponto da rota): os mesmos grupos da exportação,
  // na rota do ficheiro, para o mapa mostrar tantas quantas se contam
  const photoPoints = useMemo(() => {
    if (photoMode === 'waypoint' || !planOk || !pace) return null
    const tf = terrainResult && !terrainResult.error ? terrainResult : null
    return areaPhotoPoints(
      tf ? { ...tf, lines: planOk.lines } : planOk,
      blocks?.length ? (tf?.blocks3 ?? blocks) : null,
      { intervalM: pace.stepM, spacingM: spacing },
    )
  }, [photoMode, planOk, blocks, terrainResult, pace, spacing])

  // As estatísticas de rota que se mostram (src/mission/blocks.js): com
  // blocos, a soma dos voos — cada bloco com a sua rota, sem os troços entre
  // blocos, que não se voam —, e com seguimento de terreno a rota 3D, a que
  // o Pilot 2 escreve em `wpml:distance` (só a horizontal saía curta até
  // ~2 % em terreno acidentado, sempre do lado optimista). A geometria não
  // muda; só as estatísticas mostradas.
  const marginHa = useMemo(() => marginAreaHa(planOk), [planOk])
  const planRoute = useMemo(
    () =>
      planOk
        ? areaRouteStats(planOk, {
            blocks,
            terrainResult,
            speed,
            waypointStops: params.waypointStops,
            lineChangeS,
            photos: photoCount,
            calibrationS: params.pcCalibrationS,
          })
        : plan,
    [
      plan,
      planOk,
      blocks,
      terrainResult,
      speed,
      params.waypointStops,
      params.pcCalibrationS,
      lineChangeS,
      photoCount,
    ],
  )
  const planRouteOk = useMemo(
    () =>
      planRoute && !planRoute.error
        ? marginHa == null
          ? planRoute
          : { ...planRoute, stats: { ...planRoute.stats, marginHa } }
        : null,
    [planRoute, marginHa],
  )

  /* --------------------------- Exportação ---------------------------- */
  const safeName = safeFileStem(missionName)
  const canExportKML = Boolean(ring && validation.valid)
  // seguir terreno com foto por waypoint exporta como os outros modos: os
  // pontos de foto entram na rota do relevo (mergePhotoWaypoints)
  const canExportKMZ = Boolean(planOk && planOk.waypoints.length >= 2)

  const handleExportKML = useCallback(() => {
    if (canExportKML)
      // Area-only: e o ficheiro que o Pilot 2 aceita para definir a area, e
      // e esse o caso de uso. O ponto de base, os GCPs, as faixas e os
      // buracos ficam de fora de proposito (K-B1 da revisao: a missao de
      // mapeamento do Pilot 2 nao tem zonas de exclusao e um KML com
      // innerBoundaryIs nao e aceite; o botao avisa que os buracos ficam de
      // fora; os GCPs tem exportacao propria).
      runExport(() => exportAreaKML(ring, safeName))
  }, [canExportKML, runExport, ring, safeName])

  const handleExportGcps = useCallback(() => {
    if (!gcps || gcps.length === 0) return
    downloadBlob(
      new Blob([buildGcpKML(gcps, `${safeName}-gcps`)], {
        type: 'application/vnd.google-earth.kml+xml',
      }),
      `${safeName}-gcps.kml`,
    )
  }, [gcps, safeName])

  // magnetómetro: a tabela das linhas (núcleo sem o prolongamento, rumo,
  // voo) em CSV, para o processamento cortar e numerar as linhas
  const magLines = lineSurvey && planOk?.lines?.length > 0

  // Voos pela ordem de voo e o nome do KMZ de cada um (o mesmo que a
  // exportação escreve): para o painel das bases, a checklist e o KML
  const terrainOk = Boolean(terrainResult && !terrainResult.error)
  const exportBaseName = areaExportName({
    missionName,
    crosshatch: params.crosshatch,
    includeNadir: params.includeNadir,
    tieLine: params.tieLine,
    smartOblique: params.smartOblique,
    terrainOk,
  })
  // o voo no nome de uma missão que sai num só KMZ, com várias bases marcadas: a rota
  // única sai da de referência, e o único voo de uma divisão da sua
  const onlyBlock = blocks?.length === 1 ? baseLayout?.byBlock?.[blocks[0].id] : null
  const onlyLabel =
    blocks?.length > 1
      ? null
      : labelAmong(bases, onlyBlock?.baseId ? { label: onlyBlock.baseLabel } : refBase)
  const onlyName = onlyFlightName(exportBaseName, onlyLabel)
  const flightFileList = useMemo(
    () =>
      blocks?.length
        ? exportedFlightFiles({
            baseName: exportBaseName,
            blockIds: blocks.map((b) => b.id),
            layout: baseLayout,
            onlyLabel,
          })
        : [],
    [blocks, exportBaseName, baseLayout, onlyLabel],
  )
  const handleExportLineTable = useCallback(() => {
    if (!planOk) return
    const labels = {}
    for (const b of blocks ?? []) {
      const l = baseLayout?.byBlock?.[b.id]
      labels[b.id] = l?.flightLabel ?? String(l?.flight ?? b.id)
    }
    // pela ordem de voo, que com bases não é a dos blocos (#105)
    const at = new Map(flightFileList.map((x, i) => [x.blockId, i]))
    const flown = blocks
      ? [...blocks].sort((a, b) => (at.get(a.id) ?? a.id) - (at.get(b.id) ?? b.id))
      : blocks
    // a altura planeada sobre o relevo, linha a linha (#140)
    const at3 = typeof elevationAt === 'function' && terrainResult && !terrainResult.error
    const figure = planOk.calFigure ?? planOk.calLines ?? 0
    const heightsFor = (tf) =>
      lineHeights(tf, {
        calLines: !flown || tf.calibration ? figure : 0,
        elevationAt,
        refElev: tf?.refElev ?? terrainResult.refElev,
        overshootM: params.overshoot,
      })
    const heights = !at3
      ? null
      : flown
        ? Object.fromEntries((terrainResult.blocks3 ?? []).map((b) => [b.id, heightsFor(b)]))
        : { '': heightsFor(terrainResult) }
    const rows = lineTable(planOk, {
      heights,
      blocks: flown,
      flightLabels: labels,
      overshootM: params.overshoot,
      // identificação e condições planeadas, para o processamento (#88)
      mission: safeName,
      kmz: `${onlyName}.kmz`,
      kmzByBlock: Object.fromEntries(flightFileList.map((x) => [x.blockId, x.file])),
      heightM: params.altitude,
      calHeightM: calibration?.heightM ?? null,
      speed,
    })
    downloadBlob(
      new Blob([lineTableCsv(rows)], { type: 'text/csv;charset=utf-8' }),
      `${safeName}-linhas.csv`,
    )
  }, [
    planOk,
    blocks,
    baseLayout,
    params.overshoot,
    params.altitude,
    safeName,
    onlyName,
    flightFileList,
    calibration,
    speed,
    elevationAt,
    terrainResult,
  ])

  // a oblíqua inteligente exporta a área de cada voo, e não a rota
  const areas = useMemo(
    () => (params.smartOblique ? { ring, byBlock: cellAreas(active) } : null),
    [params.smartOblique, ring, active],
  )
  const smartOblique = useMemo(
    () =>
      smartObliqueInput(params, {
        ...{ blocks, active, holes, fixed },
        outside: outsideZones,
      }),
    [params, blocks, active, holes, outsideZones, fixed],
  )

  // tudo o que a montagem do KMZ precisa (src/mission/areaExport.js)
  const exportArgs = useMemo(
    () =>
      areaExportInput({
        missionName,
        plan: planOk,
        terrainResult,
        blocks,
        layout: baseLayout,
        options: options.export,
        wpml,
        intervalS,
        safety,
        onlyLabel,
        areas,
      }),
    [
      areas,
      missionName,
      planOk,
      terrainResult,
      blocks,
      baseLayout,
      options.export,
      wpml,
      intervalS,
      safety,
      onlyLabel,
    ],
  )

  // a figura nos mapas, também quando não vai na missão
  const calMark = useMemo(
    () => calibrationMark({ calibration, plan: planOk, blocks, byBlock: baseLayout?.byBlock }),
    [calibration, planOk, blocks, baseLayout],
  )
  // onde cada voo com a L3 calibra o IMU
  const imuMarks = useMemo(
    () =>
      pointCloudMarks({
        plan: planOk,
        blocks,
        terrainResult,
        byBlock: baseLayout?.byBlock ?? null,
        pointCloud: sensor.pointCloud ?? null,
      }),
    [planOk, blocks, terrainResult, baseLayout, sensor.pointCloud],
  )
  // de onde o voo de calibração descola: a base mais próxima, ou o ponto (null)
  const calibrationFrom = useMemo(
    () =>
      calibrationTakeoffBase(calibration, {
        bases,
        zones,
        zoneRadiusM: zoneConfig.radiusM,
        vlosM,
      }),
    [calibration, bases, zones, zoneConfig.radiusM, vlosM],
  )
  // a figura de calibração sozinha (#155): o mesmo voo do plano (#268). O que a impede
  // de sair (relevo em falta, uma zona a não sobrevoar, #261) lê-o também o preflight,
  // que em células não a tem no plano
  const { coordinatedTurnM, coordinatedCornerM } = options.export
  const calibrationCheck = useMemo(
    () =>
      calibration && terrainOk
        ? calibrationFile({
            calibration,
            terrain: terrain.data,
            tf: followOptions,
            speed,
            lineChangeS,
            noFly,
            coordinatedTurnM,
            coordinatedCornerM,
            base: calibrationFrom,
            safety,
            vlosM,
          })
        : null,
    [
      calibration,
      terrainOk,
      terrain.data,
      followOptions,
      speed,
      lineChangeS,
      noFly,
      coordinatedTurnM,
      coordinatedCornerM,
      calibrationFrom,
      safety,
      vlosM,
    ],
  )
  const handleExportCalibration = useCallback(() => {
    if (!calibration || !terrainCovers) return
    // (dentro de runExport: uma figura que não pode sair lança o erro que o diz)
    runExport(() =>
      exportWPMLKmz(
        buildCalibrationExport(exportArgs, {
          calibration,
          terrain: terrain.data,
          name: `${safeName}_calibracao`,
          tf: followOptions,
          noFly,
          base: calibrationFrom,
          vlosM,
        }),
      ),
    )
  }, [
    calibration,
    terrainCovers,
    terrain.data,
    exportArgs,
    safeName,
    followOptions,
    noFly,
    calibrationFrom,
    vlosM,
    runExport,
  ])

  // a última exportação da missão inteira que saiu, para o guia (#162): vale
  // enquanto a missão der o mesmo ficheiro. As de uma só base, de um só voo
  // e a da calibração não contam
  const signatureOf = useCallback(() => exportSignature(exportArgs), [exportArgs])
  const { isExported, markExported: markMission } = useExported(signatureOf)
  const exported = useMemo(() => isExported(), [isExported])

  // os voos já feitos que uma zona marcada depois não deixa voar (flownNow, no preflight)
  const leftOut = useRef(/** @type {Set<any>|null} */ (null))
  const leaveOut = useCallback((/** @type {Set<any>|null} */ ids) => {
    leftOut.current = ids
  }, [])
  /**
   * Exporta a missão: um KMZ sem divisão; com blocos, a escolha `sel` —
   * todos os voos (ZIP `_voos`), os de uma base (ZIP `_base-B`) ou um voo
   * (KMZ `_A-1`), sempre pela ordem de voo (src/mission/flightFiles.js).
   * @param {import('../mission/flightFiles.js').FlightSelection} [sel]
   */
  const handleExportFlights = useCallback(
    (sel = { kind: 'all' }) => {
      if (!canExportKMZ) return
      // toda a montagem (nome com variantes, waypoints do terrain follow,
      // intervalos de disparo, blocos pela ordem de voo, marcador do gimbal
      // nadir) é pura e testada em src/mission/areaExport.js
      const { params: exportParams, blocks: exportBlocks } = buildAreaExport(exportArgs)
      /** @param {boolean} ok */
      const markExported = (ok) => {
        if (ok) markMission()
      }
      if (!exportBlocks) {
        runExport(() => exportWPMLKmz(exportParams)).then(markExported)
        return
      }
      const idOf = (b) => b.blockId ?? b.id
      const goes = (b) => !leftOut.current?.has(idOf(b))
      const asked = selectFlights(exportBlocks, sel)
      const chosen = asked.filter(goes)
      if (asked.length > 0 && chosen.length === 0) {
        const names = asked.map((b) => baseLayout?.byBlock?.[idOf(b)]?.flightLabel ?? idOf(b))
        runExport(async () => {
          throw new MissionExportError('flight-over-zone', names.join(', '))
        })
        return
      }
      if (chosen.length === 0) return
      const whole = exportBlocks.filter(goes).length
      if (sel?.kind === 'flight') {
        runExport(() => exportWPMLKmz(blockExportParams(exportParams, chosen[0])))
        return
      }
      // por base: uma pasta por base (cada piloto leva as das suas bases), e a do
      // voo de calibração
      const byBase = { folderOf: flightFolder }
      if (sel?.kind === 'both') {
        // o cabeçalho com bases: os dois ZIP, soltos e por base
        runExport(async () => {
          await exportBlocksZip(exportParams, chosen, flightsArchiveName(exportParams.name, sel))
          await exportBlocksZip(
            exportParams,
            chosen,
            flightsArchiveName(exportParams.name, { kind: 'byBase' }),
            byBase,
          )
        }).then(markExported)
        return
      }
      const zipName = flightsArchiveName(exportParams.name, sel, chosen[0].baseLabel)
      runExport(() =>
        exportBlocksZip(exportParams, chosen, zipName, sel?.kind === 'byBase' ? byBase : {}),
      ).then((ok) => markExported(ok && chosen.length === whole))
    },
    [canExportKMZ, exportArgs, runExport, markMission, baseLayout],
  )

  // o botão do cabeçalho: a missão inteira (todos os voos); com bases, os
  // dois ZIP (todos soltos e numa pasta por base)
  const hasBases = Boolean(baseLayout?.hasBases && blocks?.length)
  // um clique, um ficheiro (M3-U16): com bases o ZIP por base (cada piloto
  // leva as pastas das suas bases), sem bases o ZIP dos voos; os dois ZIP com
  // os mesmos KMZ punham cada voo duas vezes no Pilot 2
  const handleExportKMZ = useCallback(
    () => handleExportFlights({ kind: hasBases ? 'byBase' : 'all' }),
    [handleExportFlights, hasBases],
  )
  // o que esse clique escreve, para o rótulo do botão: com mais de um bloco
  // um ZIP com um KMZ por voo (buildAreaExport: multiBlock), senão um KMZ
  const exportKind = blocks && blocks.length > 1 ? 'zip' : 'kmz'
  // e qual dos ZIP de «Exportar voos» é, para a dica do botão
  const exportSelection = hasBases ? 'byBase' : 'all'

  return {
    gcpConfig,
    setGcpConfig,
    photoMode,
    plan: planRoute,
    planOk: planRouteOk,
    blocks: flownBlocks,
    // os voos feitos que ficam como se voaram, e como se fixam os de agora
    fixed,
    freeze,
    leaveOut,
    waypointWarn,
    gcpAutoCount,
    gcps,
    gcpInfo,
    photoPoints,
    terrainResult,
    // por onde vai o trânsito de cada voo, com zonas a não sobrevoar (#279)
    transits,
    reference,
    zones,
    baseLayout,
    blockRefs,
    refBase,
    layoutKey,
    layoutCells,
    blockBase,
    manualLost: manualCarry.lost,
    canExportKML,
    canExportKMZ,
    exported,
    handleExportKML,
    handleExportGcps,
    // só com o seguimento de terreno, sem o qual a missão não se exporta e
    // as alturas da tabela não seriam as do KMZ (#108)
    exportLineTable: magLines && terrainOk ? handleExportLineTable : null,
    // a figura e o seu ficheiro avulso, verificado (#261)
    calibration,
    calibrationFile: calibrationCheck,
    calibrationFrom,
    // em que voo vai, ou se fica fora desta divisão
    calibrationIn: calibrationPlace(planOk, calibration),
    calibrationMark: calMark,
    smartOblique,
    imuMarks,
    exportCalibration: calibration && terrainOk ? handleExportCalibration : null,
    handleExportKMZ,
    exportKind,
    exportSelection,
    handleExportFlights,
    flightFiles: flightFileList,
    exportBaseName,
    // o nome da missão num só KMZ, e o voo que leva com várias bases
    onlyName,
    onlyLabel,
    safeName,
  }
}
