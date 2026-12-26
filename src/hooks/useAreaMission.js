/**
 * Modo área, parte 2 — o plano sobre a geometria de useAreaGeometry: linhas
 * de voo (simples, dupla grelha, por célula), blocos numerados, GCPs,
 * alturas do terrain follow e as três exportações (KML da área, KML dos
 * GCPs, KMZ WPML único ou um por bloco). Corre depois de useTerrain, porque
 * as alturas dependem do relevo carregado. Toda a matemática está em
 * src/mission e src/utils; aqui só se liga estado a funções puras.
 */
import { useCallback, useMemo, useState } from 'react'
import { planArea } from '../mission/areaPlan.js'
import { areaRouteStats, planBlocks } from '../mission/blocks.js'
import { cutIntoStrips } from '../mission/magBlocks.js'
import { lineHeights } from '../mission/magHeights.js'
import { planTerrainFollow, terrainFollowOptions } from '../mission/terrainFollow.js'
import { reliefRouteFor, withReliefTimes } from '../mission/reliefTimes.js'
import { detourFor } from '../mission/noFly.js'
import { buildAreaExport, buildCalibrationExport, exportSignature } from '../mission/areaExport.js'
import {
  MAG_TURN_DAMPING_M,
  isLineSurvey,
  isMagnetometer,
  withReciprocal,
  magCornerDampingM,
  lineTable,
  lineTableCsv,
  repeatsFor,
  calibrationFor,
  withCalibration,
  timeModelFor,
} from '../mission/magnetometer.js'
import { pointCloudTurnM } from '../mission/pointCloud.js'
import { areaPhotoPoints } from '../mission/photoPoints.js'
import {
  areaExportName,
  exportedFlightFiles,
  baseFolder,
  flightsArchiveName,
  selectFlights,
} from '../mission/flightFiles.js'
import {
  blockExportParams,
  downloadBlob,
  exportBlocksZip,
  exportAreaKML,
  exportWPMLKmz,
  safeFileStem,
} from '../utils/exporters.js'
import { areaReference } from '../mission/reference.js'
import {
  blockLayoutKey,
  blockReferences,
  blockCells,
  cellTransits,
  computeZones,
  layoutBlocks,
  measuredBases,
} from '../mission/baseLayout.js'
import { useExported } from './useExported.js'
import { manualFor } from '../mission/splitChoices.js'
import { nearestBase } from '../mission/bases.js'
import { usableBatteryMin } from '../mission/preflight.js'
import { withFlownMission } from '../mission/flownBlock.js'
import { applyGcpManual, buildGcpKML, gcpStats, planGcps, suggestedGcpCount } from '../utils/gcp.js'
import { DEFAULT_GCP_CONFIG } from '../mission/defaults.js'

/** O mesmo mapa enquanto o conteúdo for o mesmo, para o plano não se refazer. */
function useSameMap(map) {
  const text = JSON.stringify(map)
  return useMemo(() => JSON.parse(text), [text])
}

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
    activeCells,
    activeCellIds = null,
    activeCellHoles = null,
    cellsError = null,
    tiles = null,
    gridCells = null,
    // o lado do mosaico: a margem de cada célula é a do quadrado (cellBuffersM)
    tileSide = null,
    blockLengthM = null,
    maxStripM = null,
    flightRadiusM = null,
    split,
  } = geom
  const { bases = [], blockBaseState = { key: null, map: {}, cells: null, ring: null, lost: 0 } } =
    basesState
  const {
    zoneConfig = { radiusM: 100, maxReliefM: 10 },
    vlosM = 500,
    batteryMin,
    sensor,
    wpml,
  } = hw
  const { params, spacing, interval, speed } = areaParams
  const { terrain, terrainFollow, terrainCovers } = terrainState
  const [gcpConfig, setGcpConfig] = useState(() => ({ ...DEFAULT_GCP_CONFIG }))

  // B: disparo por waypoint só com câmara e intervalo válido; com LiDAR ou
  // sem óptica o plano fica no modo distância (e a opção não aparece)
  const photoMode =
    sensor.type === 'camera' && params.triggerMode === 'waypoint' && interval > 0
      ? 'waypoint'
      : 'distance'

  // modelo de tempo do sensor: com um magnetómetro, o medido (segundos por
  // mudança de linha e tempo fixo por voo); com os outros, o das inversões
  const { lineChangeS, overheadS } = useMemo(
    () => timeModelFor(params, sensor.type),
    [params, sensor.type],
  )

  // magnetómetro: o voo de calibração, à cabeça do plano
  const calibration = useMemo(
    () =>
      calibrationFor(
        {
          magCalibration: params.magCalibration,
          magCalPlaced: params.magCalPlaced,
          magCalLon: params.magCalLon,
          magCalLat: params.magCalLat,
          magCalSideM: params.magCalSideM,
          magCalHeightM: params.magCalHeightM,
          altitude: params.altitude,
          // a figura segue o rumo das linhas
          angle: params.angle,
        },
        sensor.type,
      ),
    [
      params.magCalibration,
      params.magCalPlaced,
      params.magCalLon,
      params.magCalLat,
      params.magCalSideM,
      params.magCalHeightM,
      params.angle,
      params.altitude,
      sensor.type,
    ],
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
  const cellLayout = useMemo(() => {
    const rings = tiles?.length ? tiles : gridCells?.length ? gridCells : null
    return {
      key: blockLayoutKey({ tiles, gridCells }),
      cells: rings ? rings.map((r, i) => ({ id: i + 1, ring: r })) : null,
    }
  }, [tiles, gridCells])
  // atribuições manuais para uma disposição: as guardadas, se são dela; senão
  // as que passam por sobreposição; sem blocos, nenhuma
  const carryManual = useCallback(
    (key, cells) => manualFor(blockBaseState, { key, cells, ring }),
    [blockBaseState, ring],
  )
  const cellManual = useSameMap(
    useMemo(() => carryManual(cellLayout.key, cellLayout.cells).map, [carryManual, cellLayout]),
  )
  // cada célula voa-se no sentido que dá menos tempo com a deslocação à sua
  // base (#184); o magnetómetro não, que no sentido das linhas vai o erro de rumo
  const towards = useMemo(
    () =>
      isLineSurvey(sensor.type) || !activeCells
        ? null
        : cellTransits({
            bases,
            zones,
            manual: cellManual,
            vlosM,
            defaultRadiusM: zoneConfig.radiusM,
            speed,
            cells: activeCells,
            cellIds: activeCellIds,
            noFlyZones: noFly?.zones ?? null,
          }),
    [
      sensor.type,
      activeCells,
      activeCellIds,
      bases,
      zones,
      cellManual,
      vlosM,
      zoneConfig.radiusM,
      speed,
      noFly,
    ],
  )

  // o contorno das zonas a não sobrevoar nas ligações entre linhas
  const linkVia = useMemo(() => detourFor(noFly?.zones ?? null), [noFly])
  const keepOut = useMemo(() => noFly?.zones?.map((z) => z.inner) ?? null, [noFly])
  const plan = useMemo(() => {
    if (!planRing || !validation.valid) return null
    // sem células para voar não se planeia a área inteira num só voo (#194)
    if (cellsError) return cellsError
    const opts = {
      spacingM: spacing,
      angleDeg: params.angle,
      bufferPct: params.bufferPct,
      photoIntervalM: interval ?? 0,
      speed,
      crosshatch: params.crosshatch,
      includeNadir: Boolean(params.crosshatch && params.includeNadir),
      overshootM: Math.max(0, params.overshoot || 0),
      tieLine: Boolean(params.tieLine),
      tieEveryM: params.tieEveryM ?? null,
      ...(params.tieCorners === false ? { tieCorners: false } : {}),
      ...(params.bufferM > 0 ? { bufferM: params.bufferM } : {}),
      photoMode,
      holes: planHoles,
      // buracos de cada célula do mosaico, já recortados (buildSquareMosaic)
      cellHoles: activeCellHoles,
      cellSideM: tileSide,
      usefulS: (usableBatteryMin(batteryMin, split.reservePct) ?? 0) * 60 - overheadS,
      towards,
      waypointStops: params.waypointStops,
      lineChangeS,
      ...(keepOut ? { keepOut, avoid: noFly?.strips ?? null } : {}),
      // a L3: os extremos úteis de cada linha, para a gravação da nuvem
      ...(params.pcCoreMarks ? { coreMarks: true, coreBreakM: params.pcBreakM ?? null } : {}),
    }
    // plano simples, ou um plano por célula com alinhamento global (src/mission/areaPlan.js)
    const planned = withCalibration(planArea(planRing, activeCells, opts), calibration, {
      speed,
      lineChangeS,
    })
    // divisão em blocos (magnetómetro, #134): as linhas partidas em faixas
    const cut =
      split.mode === 'blocks' && isLineSurvey(sensor.type)
        ? cutIntoStrips(planned, {
            stripM: blockLengthM,
            maxM: maxStripM,
            flightRadiusM,
            overshootM: opts.overshootM,
            tieEveryM: opts.tieEveryM,
            tieCorners: opts.tieCorners !== false,
            speed,
            lineChangeS,
            waypointStops: params.waypointStops,
            keepOut,
          })
        : planned
    // e, à cabeça, duas linhas também ao contrário (#147)
    return withReciprocal(cut, isMagnetometer(sensor.type) && params.magReciprocal, {
      speed,
      lineChangeS,
    })
  }, [
    cellsError,
    params.magReciprocal,
    activeCellHoles,
    tileSide,
    blockLengthM,
    maxStripM,
    flightRadiusM,
    split.mode,
    split.reservePct,
    sensor.type,
    photoMode,
    planRing,
    planHoles,
    keepOut,
    noFly,
    validation.valid,
    spacing,
    params.angle,
    params.bufferPct,
    interval,
    speed,
    params.crosshatch,
    params.includeNadir,
    params.overshoot,
    params.tieLine,
    params.tieEveryM,
    params.tieCorners,
    params.bufferM,
    calibration,
    params.waypointStops,
    params.pcCoreMarks,
    params.pcBreakM,
    activeCells,
    towards,
    lineChangeS,
    batteryMin,
    overheadS,
  ])

  const planOk = plan && !plan.error ? plan : null
  // magnetómetro: o que se repete entre voos (a sobreposição)
  const repeats = useMemo(
    () => repeatsFor({ magOverlapLines: params.magOverlapLines }, sensor.type),
    [params.magOverlapLines, sensor.type],
  )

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
  // Câmara e LiDAR por linhas: a rota do plano inteiro com o relevo, antes de
  // cortar (#178). Não depende dos blocos nem das bases deles: o corte sai dela
  // e nada volta atrás
  const reliefRoute = useMemo(() => {
    if (split.mode !== 'lines' || Number.isFinite(lineChangeS) || activeCells) return null
    if (!terrainFollow.enabled || !terrainCovers || !planOk?.lines?.length) return null
    try {
      return reliefRouteFor(terrain.data, planOk, followOptions, zones)
    } catch {
      // o seguimento de terreno, abaixo, falha da mesma maneira e di-lo
      return null
    }
  }, [
    split.mode,
    lineChangeS,
    activeCells,
    terrainFollow.enabled,
    terrainCovers,
    terrain.data,
    planOk,
    followOptions,
    zones,
  ])
  const baseZones = useMemo(
    () => measuredBases(bases, zones, zoneConfig.radiusM),
    [bases, zones, zoneConfig.radiusM],
  )

  const basePoints = useMemo(() => bases.map((b) => b.point), [bases])
  // o contorno das zonas só se voa com o seguimento de terreno
  const detoured = terrainFollow.enabled && terrainCovers
  // Divisão em blocos de voo numerados: células da grelha, ou corte da
  // serpentina por área/bateria
  // (o trânsito de cada bloco vem da sua base, em layoutBlocks)
  const blocks = useMemo(
    () =>
      planBlocks(planOk, {
        activeCells,
        cellIds: activeCellIds,
        cellHoles: activeCellHoles,
        split,
        batteryMin,
        speed,
        spacingM: spacing,
        waypointStops: params.waypointStops,
        overshootM: Math.max(0, params.overshoot || 0),
        lineChangeS,
        overheadS,
        // o trânsito de cada voo, da base mais próxima (#94)
        basePoints,
        baseRadiusM: zoneConfig.radiusM,
        baseZones,
        reliefRoute,
        flightRadiusM,
        linkVia: detoured ? linkVia : null,
        ...repeats,
      }),
    [
      baseZones,
      reliefRoute,
      flightRadiusM,
      detoured,
      linkVia,
      basePoints,
      zoneConfig.radiusM,
      repeats,
      planOk,
      activeCells,
      activeCellIds,
      activeCellHoles,
      split,
      batteryMin,
      speed,
      spacing,
      params.waypointStops,
      params.overshoot,
      lineChangeS,
      overheadS,
    ],
  )

  /* ---------------- Bases: atribuição, voos -------------------- */
  const layoutKey = blockLayoutKey({ tiles, gridCells, blocks })
  // as células da disposição, ou o contorno de cada bloco do corte da serpentina
  const layoutCells = useMemo(() => cellLayout.cells ?? blockCells(blocks), [cellLayout, blocks])
  const manualCarry = useMemo(
    () => carryManual(layoutKey, layoutCells),
    [carryManual, layoutKey, layoutCells],
  )
  const blockBase = useSameMap(manualCarry.map)
  const baseLayout = useMemo(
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
  const blockRefs = useMemo(() => blockReferences(blocks, baseLayout), [blocks, baseLayout])
  // base de referência quando a missão sai numa só rota: a mais próxima dela
  const refBase = useMemo(
    () => (bases.length ? nearestBase(bases, planOk?.waypoints ?? ring) : null),
    [bases, planOk, ring],
  )

  // B: aviso brando — missões com milhares de waypoints importam lentamente
  // no Pilot 2; o limite duro do WPML (65535 índices) fica longe
  const waypointWarn = useMemo(() => {
    if (photoMode !== 'waypoint' || !planOk) return null
    const n = blocks?.length
      ? Math.max(...blocks.map((b) => b.waypoints.length))
      : planOk.waypoints.length
    return n > 2000 ? n : null
  }, [photoMode, planOk, blocks])

  /* ------------------------------ GCPs -------------------------------- */
  const gcpAutoCount = useMemo(() => {
    const areaHa = planOk?.stats?.areaHa
    return areaHa ? suggestedGcpCount(areaHa) : 5
  }, [planOk])

  const gcps = useMemo(() => {
    if (!gcpConfig.enabled || !ring || !validation.valid) return null
    try {
      // os alvos arrastados no mapa ficam onde o operador os pôs
      return applyGcpManual(
        planGcps(ring, gcpConfig.count ?? gcpAutoCount, { holes }),
        gcpConfig.manual,
      )
    } catch {
      return null
    }
  }, [gcpConfig, ring, holes, validation.valid, gcpAutoCount])

  const gcpInfo = useMemo(
    () => (gcps && gcps.length > 0 ? gcpStats(ring, gcps, holes) : null),
    [gcps, ring, holes],
  )

  // onde as fotos saem com disparo por distância ou por tempo (com foto por
  // waypoint cada foto já é um ponto da rota): os mesmos grupos da exportação
  const photoPoints = useMemo(
    () =>
      photoMode === 'waypoint' || !planOk || !(interval > 0) || sensor.type !== 'camera'
        ? null
        : areaPhotoPoints(planOk, blocks, { intervalM: interval, spacingM: spacing }),
    [photoMode, planOk, blocks, interval, spacing, sensor.type],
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
      areaReference({
        elevationAt,
        waypoints: planOk?.waypoints ?? null,
        blockRefs,
        refBase,
        zones,
      }),
    [elevationAt, planOk, blockRefs, refBase, zones],
  )

  /* ------------- Terrain follow: alturas por waypoint ----------------- */
  const terrainResult = useMemo(
    /** @returns {import('../mission/terrainFollow.js').TerrainFollowResult|null} */ () => {
      // códigos, não texto: o painel e o preflight traduzem (M3-C8: `t` como
      // dependência refazia o seguimento de terreno a cada render do App);
      // com foto por waypoint os pontos de foto entram na rota do relevo
      // (mergePhotoWaypoints), com a acção a seguir o ponto
      if (!terrainFollow.enabled || !terrainCovers || !planOk?.lines?.length) return null
      try {
        const res = planTerrainFollow(terrain.data, planOk, {
          blocks,
          refElev: reference?.elev ?? null,
          ...followOptions,
          // cada bloco com a cota da zona da sua base
          blockRefs: blockRefs?.refs ?? null,
          full: reliefRoute,
        })
        return res
      } catch (err) {
        return { error: 'terrain-failed', detail: err?.message ?? '' }
      }
    },
    [
      terrainFollow.enabled,
      terrainCovers,
      terrain.data,
      planOk,
      blocks,
      reference,
      blockRefs,
      followOptions,
      reliefRoute,
    ],
  )
  // os voos com o tempo que se voa, com o relevo (#178): os que o preflight,
  // as métricas, as fichas, o dia e o relatório lêem; com a altura, o
  // espaçamento e o sensor, que o registo de voos guarda (flownBlock.js)
  const payloadId = hw.drone.payloadId
  const flownBlocks = useMemo(
    () =>
      withFlownMission(
        withReliefTimes(blocks, terrainResult, {
          speed,
          waypointStops: params.waypointStops,
          lineChangeS,
        }),
        { altitudeM: params.altitude, spacingM: spacing, payloadId, sensor },
      ),
    [
      blocks,
      terrainResult,
      speed,
      params.waypointStops,
      params.altitude,
      lineChangeS,
      spacing,
      payloadId,
      sensor,
    ],
  )

  // As estatísticas de rota que se mostram (src/mission/blocks.js): com
  // blocos, a soma dos voos — cada bloco com a sua rota, sem os troços entre
  // blocos, que não se voam —, e com seguimento de terreno a rota 3D, a que
  // o Pilot 2 escreve em `wpml:distance` (só a horizontal saía curta até
  // ~2 % em terreno acidentado, sempre do lado optimista). A geometria não
  // muda; só as estatísticas mostradas.
  const planRoute = useMemo(
    () =>
      planOk
        ? areaRouteStats(planOk, {
            blocks,
            terrainResult,
            speed,
            waypointStops: params.waypointStops,
            lineChangeS,
          })
        : plan,
    [plan, planOk, blocks, terrainResult, speed, params.waypointStops, lineChangeS],
  )
  const planRouteOk = planRoute && !planRoute.error ? planRoute : null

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
  const magLines = isLineSurvey(sensor.type) && planOk?.lines?.length > 0

  // Voos pela ordem de voo e o nome do KMZ de cada um (o mesmo que a
  // exportação escreve): para o painel das bases, a checklist e o KML
  const terrainOk = Boolean(terrainResult && !terrainResult.error)
  const exportBaseName = areaExportName({
    missionName,
    crosshatch: params.crosshatch,
    includeNadir: params.includeNadir,
    tieLine: params.tieLine,
    terrainOk,
  })
  const flightFileList = useMemo(
    () =>
      blocks?.length
        ? exportedFlightFiles({
            baseName: exportBaseName,
            blockIds: blocks.map((b) => b.id),
            layout: baseLayout,
          })
        : [],
    [blocks, exportBaseName, baseLayout],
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
      kmz: `${exportBaseName}.kmz`,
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
    exportBaseName,
    flightFileList,
    calibration,
    speed,
    elevationAt,
    terrainResult,
  ])

  // tudo o que a montagem do KMZ precisa (src/mission/areaExport.js)
  const exportArgs = useMemo(
    () => ({
      missionName,
      plan: planOk,
      terrainResult,
      blocks,
      spacingM: spacing,
      photoMode,
      sensorType: sensor.type,
      altitude: params.altitude,
      speed,
      wpml,
      photoIntervalM: interval,
      photoIntervalS: intervalS,
      triggerMode: params.triggerMode,
      gimbalPitch: params.gimbalPitch,
      crosshatch: params.crosshatch,
      includeNadir: params.includeNadir,
      tieLine: params.tieLine,
      waypointStops: params.waypointStops,
      layout: baseLayout,
      safety,
      // rumo fixo na grelha (null = segue a rota)
      fixedHeadingDeg: params.headingMode === 'fixed' ? params.headingDeg : null,
      // magnetómetro: curvas coordenadas, como no ficheiro que voou, e a
      // duração do modelo medido
      coordinatedTurnM: isLineSurvey(sensor.type) ? MAG_TURN_DAMPING_M : pointCloudTurnM(sensor),
      coordinatedCornerM: isLineSurvey(sensor.type) ? magCornerDampingM(params.overshoot) : null,
      frontOverlapPct: params.frontOverlap,
      lineChangeS,
    }),
    [
      missionName,
      planOk,
      terrainResult,
      blocks,
      spacing,
      photoMode,
      sensor,
      params.altitude,
      params.triggerMode,
      intervalS,
      params.gimbalPitch,
      params.crosshatch,
      params.includeNadir,
      params.tieLine,
      params.waypointStops,
      params.frontOverlap,
      params.headingMode,
      params.headingDeg,
      speed,
      wpml,
      interval,
      baseLayout,
      safety,
      lineChangeS,
      params.overshoot,
    ],
  )

  // a figura de calibração sozinha (#155), da base mais próxima dela
  const handleExportCalibration = useCallback(() => {
    if (!calibration || !terrainCovers) return
    const near = bases.length ? nearestBase(bases, calibration.legs.flat()) : null
    const zone = near ? zones[near.id] : null
    const kmz = buildCalibrationExport(exportArgs, {
      calibration,
      terrain: terrain.data,
      name: `${safeName}_calibracao`,
      tf: {
        ...followOptions,
        refElev: zone && !zone.error ? zone.refElev : (reference?.elev ?? null),
      },
    })
    if (kmz) runExport(() => exportWPMLKmz(kmz))
  }, [
    calibration,
    terrainCovers,
    terrain.data,
    bases,
    zones,
    exportArgs,
    safeName,
    followOptions,
    reference,
    runExport,
  ])

  // a última exportação da missão inteira que saiu, para o guia (#162): vale
  // enquanto a missão der o mesmo ficheiro. As de uma só base, de um só voo
  // e a da calibração não contam
  const signatureOf = useCallback(() => exportSignature(exportArgs), [exportArgs])
  const { isExported, markExported: markMission } = useExported(signatureOf)
  const exported = useMemo(() => isExported(), [isExported])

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
      const chosen = selectFlights(exportBlocks, sel)
      if (chosen.length === 0) return
      if (sel?.kind === 'flight') {
        runExport(() => exportWPMLKmz(blockExportParams(exportParams, chosen[0])))
        return
      }
      // por base: uma pasta por base (cada piloto leva as das suas bases)
      const byBase = { folderOf: (b) => baseFolder(b.baseLabel) }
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
      ).then((ok) => markExported(ok && chosen.length === exportBlocks.length))
    },
    [canExportKMZ, exportArgs, runExport, markMission],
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
    waypointWarn,
    gcpAutoCount,
    gcps,
    gcpInfo,
    photoPoints,
    terrainResult,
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
    exportCalibration: calibration && terrainOk ? handleExportCalibration : null,
    handleExportKMZ,
    exportKind,
    exportSelection,
    handleExportFlights,
    flightFiles: flightFileList,
    exportBaseName,
    safeName,
  }
}
