/**
 * O preflight do separador aberto (M3-C15): escolhe o motor (preflightArea
 * para a área, preflightPlan para os outros modos) e monta o contexto de
 * cada um a partir do estado do App — os campos comuns (folga, buracos,
 * trânsitos, RTH, textos) e os de cada modo (plano, referência, base,
 * terreno, avisos). Lógica pura que vivia num useMemo com 57 dependências.
 */
import { preflightArea, preflightPlan } from './preflight.js'

/**
 * @param {string} missionMode 'area' | 'corridor' | 'circular' | 'face' | 'orbit'
 * @param {Record<string, any>} s o estado que o preflight lê (ver o App)
 * @returns {Array<{level: 'block'|'warn'|'info', code: string, params: object}>}
 */
export function preflightFor(missionMode, s) {
  const {
    plan,
    blocks,
    photoMode,
    waypointStops,
    terrainFollow,
    terrainCovers,
    terrainResultForPreflight,
    areaBasePoint,
    perBlockBases,
    areaBaseDistance,
    areaRouteOps,
    calibrationFile = null,
    baseLayout,
    viewshedByBlock,
    refBase,
    zones,
    vlosM,
    zoneRadiusM,
    speed,
    batteryMin,
    reservePct,
    aglWarn,
    triggerWarn,
    speedLowered = null,
    minPhotoStepM = 0,
    terrainDatum,
    uncertainty,
    blur,
    // o arrastamento do modo aberto, fora da área (usePreflight)
    modeBlur = null,
    route,
    clearance,
    terrainHoles,
    transitClearanceInfo,
    returnClearanceInfo = null,
    // e a dos ficheiros por nível da órbita, um a um
    levelTransit = null,
    reference,
    gimbal,
    aglMaxM,
    terrainRoute,
    planErrorText,
    blockFlightLabels,
    routePoints,
    flightOfIndex,
    rthHeightM,
    unverified,
    wpmlVersion = null,
    wpmlReference = null,
    customEnums = null,
    pair = null,
    magnetometer = null,
    noFly = null,
    takeoff = null,
    // os voos já feitos com linhas fora do contorno de agora (flownNow)
    flownOutside = [],
    partsLeftOut = 0,
    smartOblique = null,
    // as células de uma grelha de blocos, cada uma um voo
    grid = false,
    flightOverheadS = null,
    pointCloud = null,
    lidarRange = null,
    lidarCoverage = null,
    autoSlack = null,
    corridorPlan,
    corridorTriggerWarn,
    corridorSpeedLowered = null,
    corridorPhotoMode,
    corridorWaypointStops,
    corridorCovers,
    corridorTerrain,
    corridorReference,
    corridorBase,
    corridorBaseDistance,
    corridorRouteOps,
    corridorSpeed,
    circularPlan,
    circularTriggerWarn,
    circularSpeedLowered = null,
    circularCovers,
    circularTerrain,
    circularReference,
    circularBase,
    circularBaseDistance,
    circularRouteOps,
    circularSpeed,
    // os voos do circular, um KMZ cada (circularBlocks)
    circularBlocks = null,
    facePlan,
    dsmLoaded,
    faceClearance,
    orbitPlan,
    orbitTriggerWarn,
    orbitSpeedLowered = null,
    faceTakeoff = null,
    orbitTakeoff = null,
    // com a base de descolagem escolhida: a ida e a volta, e na órbita o nível mais longo
    faceRouteOps = null,
    orbitRouteOps = null,
    // e, com bases e nenhuma escolhida, o alcance visual da mais próxima
    faceNearestSight = null,
    orbitNearestSight = null,
  } = s
  if (missionMode === 'area') {
    return preflightArea({
      plan,
      blocks,
      photoMode,
      waypointStops,
      terrainFollow,
      terrainCovers,
      terrainResult: terrainResultForPreflight,
      basePoint: areaBasePoint,
      // com blocos e bases, o alcance e o trânsito vão bloco a bloco
      baseDistance: perBlockBases ? null : areaBaseDistance,
      baseTransitS: areaRouteOps?.transitS ?? null,
      routeVlosM: areaRouteOps?.vlosWorstM ?? null,
      calibrationFile,
      baseLayout: perBlockBases ? baseLayout : null,
      layout: baseLayout,
      viewsheds: perBlockBases ? viewshedByBlock : null,
      refZone:
        !perBlockBases && refBase && zones[refBase.id] && !zones[refBase.id].error
          ? { label: refBase.label, zone: zones[refBase.id] }
          : null,
      vlosM,
      zoneRadiusM,
      flownOutside,
      partsLeftOut,
      smartOblique,
      grid,
      speed,
      batteryMin,
      reservePct,
      aglWarn,
      triggerWarn,
      speedLowered,
      minPhotoStepM,
      terrainDatum,
      uncertainty,
      blur,
      route,
      clearance,
      terrainHoles,
      transitClearance: transitClearanceInfo,
      returnClearance: returnClearanceInfo,
      reference,
      gimbal,
      aglMaxM,
      terrainRoute,
      planErrorText,
      blockFlightLabels,
      routePoints,
      flightOfIndex,
      rthHeightM,
      unverified,
      wpmlVersion,
      wpmlReference,
      customEnums,
      pair,
      magnetometer,
      noFly,
      takeoff,
      flightOverheadS,
      pointCloud,
      lidarRange,
      lidarCoverage,
      autoSlack,
    })
  }
  const other = {
    // o alcance visual verifica-se em todos os modos, com base ou sem ela
    vlosM,
    zoneRadiusM,
    blur: modeBlur,
    batteryMin,
    reservePct,
    clearance,
    terrainHoles,
    transitClearance: transitClearanceInfo,
    returnClearance: returnClearanceInfo,
    route,
    gimbal,
    aglMaxM,
    terrainRoute,
    planErrorText,
    routePoints,
    rthHeightM,
    unverified,
    wpmlVersion,
    wpmlReference,
    customEnums,
    pair,
    noFly,
    takeoff,
    // e a L3 também só grava nas linhas da área (#152)
    pointCloud: pointCloud ? { unsupportedMode: true } : null,
    // o magnetómetro só se planeia na área (os perfis ficam para depois)
    magnetometer: magnetometer ? { ...magnetometer, unsupportedMode: true } : null,
  }
  if (missionMode === 'corridor')
    return preflightPlan({
      ...other,
      mode: missionMode,
      plan: corridorPlan,
      aglWarn,
      triggerWarn: corridorTriggerWarn,
      speedLowered: corridorSpeedLowered,
      photoMode: corridorPhotoMode,
      waypointStops: corridorWaypointStops,
      terrainFollow,
      terrainCovers: corridorCovers,
      terrainResult: corridorTerrain,
      reference: corridorReference,
      basePoint: corridorBase?.point ?? null,
      baseDistance: corridorBaseDistance,
      baseTransitS: corridorRouteOps?.transitS ?? null,
      // partido em voos: o voo mais longo com o trânsito da sua base
      worstFlightS: corridorRouteOps?.worstFlightS ?? null,
      flightRoutes: corridorPlan?.flights?.map((f) => f.route ?? {}) ?? null,
      sightFlights:
        corridorPlan?.flights?.map((f) => ({
          flight: f.label,
          waypoints: f.route?.waypoints ?? f.plan?.waypoints,
        })) ?? null,
      routeVlosM: corridorRouteOps?.vlosWorstM ?? null,
      refZone: corridorReference?.zone
        ? { label: corridorBase?.label ?? '', zone: corridorReference.zone }
        : null,
      speed: corridorSpeed,
      // passagens sem cobertura (a curva mais apertada do que a distância
      // ao eixo): só o painel as dizia (M3-U1)
      corridorDropped: corridorPlan?.stats?.droppedPasses ?? 0,
    })
  if (missionMode === 'circular')
    return preflightPlan({
      ...other,
      mode: missionMode,
      plan: circularPlan,
      aglWarn,
      triggerWarn: circularTriggerWarn,
      speedLowered: circularSpeedLowered,
      terrainFollow,
      terrainCovers: circularCovers,
      terrainResult: circularTerrain,
      reference: circularReference,
      basePoint: circularBase?.point ?? null,
      baseDistance: circularBaseDistance,
      baseTransitS: circularRouteOps?.transitS ?? null,
      // em vários voos, o mais longo com o seu trânsito: são eles que saem
      worstFlightS:
        circularRouteOps?.worstFlightS ??
        (circularBlocks?.length > 1
          ? Math.max(...circularBlocks.map((b) => b.timeS + (b.transitS ?? 0)))
          : null),
      flightRoutes: circularBlocks,
      sightFlights:
        circularBlocks?.length > 1
          ? circularBlocks.map((b, i) => ({ flight: String(i + 1), waypoints: b.waypoints }))
          : null,
      routeVlosM: circularRouteOps?.vlosWorstM ?? null,
      refZone: circularReference?.zone
        ? { label: circularBase?.label ?? '', zone: circularReference.zone }
        : null,
      speed: circularSpeed,
    })
  if (missionMode === 'face')
    // a folga ao DSM e a sua verificação, que só o painel mostrava (M3-U1)
    return preflightPlan({
      ...other,
      mode: missionMode,
      plan: facePlan,
      faceClearance: facePlan && !facePlan.error && dsmLoaded ? faceClearance : null,
      faceUnseenM: facePlan?.stats?.uncoveredCornerM ?? 0,
      faceDsmLoaded: facePlan && !facePlan.error ? dsmLoaded : null,
      takeoffRef: faceTakeoff,
      baseTransitS: faceRouteOps?.transitS ?? null,
      routeVlosM: faceRouteOps?.vlosWorstM ?? null,
      nearestSight: faceNearestSight,
    })
  return preflightPlan({
    ...other,
    mode: missionMode,
    plan: orbitPlan,
    triggerWarn: orbitTriggerWarn,
    speedLowered: orbitSpeedLowered,
    takeoffRef: orbitTakeoff,
    baseTransitS: orbitRouteOps?.transitS ?? null,
    routeVlosM: orbitRouteOps?.vlosWorstM ?? null,
    nearestSight: orbitNearestSight,
    worstLevel: orbitRouteOps?.worstLevel ?? null,
    levelTransit,
  })
}
