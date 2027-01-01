/**
 * O preflight do separador aberto: uma só lista, calculada a partir do mesmo
 * estado que a exportação usa (src/mission/preflightFor.js), com o que só o
 * App junta — os rótulos dos voos, o erro do plano traduzido, o ganho da
 * zona e a altura acima do solo, o alcance do gimbal, a incerteza propagada,
 * as verificações da rota e o obturador da órbita. Os bloqueios desactivam
 * a exportação (exportBlocked).
 */
import { useMemo } from 'react'
import {
  aglCapWarning,
  aircraftLabel,
  customEnumsStatus,
  payloadLabel,
  payloadPair,
  positioningError,
} from '../data/drones.js'
import { stopsAtPhotos } from '../mission/areaPipeline/options.js'
import { checkStepM } from '../mission/clearance.js'
import { flownTracks } from '../mission/lidarCoverage.js'
import { computeGSD } from '../utils/geo.js'
import { FOCUS_MAX_PITCH } from '../utils/exporters.js'
import { isVerifiedFlight, observedPayloadEnums } from '../data/validation.js'
import { bboxCovers, bboxOfPoints } from '../mission/corridorTerrain.js'
import { gimbalRangeViolation } from '../mission/gimbal.js'
import { hasBlockers } from '../mission/preflight.js'
import {
  figureOf,
  flightAtIndex,
  flightBasePoint,
  flightLabelsOf,
  flownNow,
  lidarRangeInput,
  magnetometerInput,
  noFlyInput,
  pointCloudInput,
} from '../mission/areaPipeline/preflightInput.js'
import { followErrorText, planErrorText } from '../mission/planError.js'
import { modeFlights, modeTransit } from '../mission/modeTransit.js'
import { takeoffAmong } from '../mission/takeoffBases.js'
import { preflightFor } from '../mission/preflightFor.js'
import { missionFootprint } from '../mission/airspace/check.js'
import { airspaceItems, missionAirspace } from '../mission/airspace/preflightItems.js'
import { capitaniaSaid, dateTime, zoneSaid } from '../i18n/airspace.js'
import { useLang } from '../i18n.jsx'
import {
  aglAlongLines,
  motionBlur,
  routeChecks,
  terrainReliefRange,
  uncertaintyIntervals,
} from '../mission/uncertainty.js'
import { terrainErrorText } from '../utils/appError.js'
import { orbitLevelsToBlocks } from '../utils/orbit.js'

/** O espaço aéreo por ler. */
const NO_AIR = { status: 'loading', copy: null, zones: [], coast: null, now: 0 }

export function usePreflight({
  hw,
  basesState,
  areaParams,
  corridor,
  orbit,
  face,
  inspect,
  geom,
  terrainState,
  corridorOnTerrain,
  area,
  circular,
  ops,
  // a cobertura do LiDAR sobre o relevo (useLidarPlanning)
  lidarCoverage = null,
  viewshedState,
  routeView,
  safetyChecks,
  t,
  missionMode,
  corridorBase,
  circularBase,
  // de que base sai cada voo (src/mission/takeoffBases.js)
  takeoffs = [],
  safety = null,
  dsmLoaded,
  faceClearance,
  // os rótulos dos voos marcados feitos
  done = null,
  // as zonas da ANAC e as capitanias (useAirspace)
  air = NO_AIR,
}) {
  // o payload com a afinação do projecto: a taxa de impulsos de um LiDAR
  // com modos muda-lhe o tecto de altura
  const {
    drone,
    aircraft,
    activePayload: payload,
    vlosM,
    sensor,
    batteryMin,
    zoneConfig,
    speedRange,
  } = hw
  const { params, speed, spacing, pace, gsdPitch, gsd, triggerWarn } = areaParams
  const {
    corridorConfig,
    corridorSpeed,
    corridorTriggerWarn,
    corridorSpeedLowered,
    corridorFlight,
  } = corridor
  const { orbitPlan, orbitPace, orbitSpeed } = orbit
  const { faceConfig, facePlan } = face
  const { inspectPoints } = inspect
  const { split } = geom
  const splitMode = (geom.splitUsed ?? split).mode
  const { terrain, terrainFollow, terrainCovers, demSurface } = terrainState
  const {
    corridorRoute: corridorPlan,
    corridorTerrain,
    corridorReference,
    corridorCovers,
    corridorBaseDistance,
  } = corridorOnTerrain
  const { photoMode, plan, planOk, blocks, terrainResult, reference, zones, baseLayout, refBase } =
    area
  const { calibrationFile, transits, blockRefs } = area
  const {
    circularConfig,
    circularSpeed,
    circularTriggerWarn,
    circularSpeedLowered,
    circularPlan,
    circularBlocks,
    circularReference,
    circularTerrain,
    circularCovers,
  } = circular
  const {
    areaBasePoint,
    perBlockBases,
    areaBaseDistance,
    areaRouteOps,
    corridorRouteOps,
    circularRouteOps,
    circularBaseDistance,
    faceRouteOps,
    orbitRouteOps,
    faceNearestSight,
    orbitNearestSight,
  } = ops
  const { viewshedByBlock } = viewshedState
  const { faceTakeoff, orbitTakeoff, view3d } = routeView
  const { clearance, terrainHoles, transitClearanceInfo, returnClearanceInfo, rthInfo } =
    safetyChecks
  const { levelTransit } = safetyChecks
  // Rótulo do voo de cada bloco (o do mapa e do ficheiro): um só
  // identificador visível no cartão, no preflight e nas fichas (M3-U4)
  const blockFlightLabels = useMemo(() => flightLabelsOf(baseLayout), [baseLayout])
  // o voo a que um índice da rota de verificação pertence (os blocos seguem-se
  // pela ordem da rota; os cortes em `breaks`)
  const flightOfIndex = useMemo(
    () => flightAtIndex(view3d, blocks, blockFlightLabels),
    [view3d, blocks, blockFlightLabels],
  )

  // A mensagem traduzida do erro do plano, para o preflight não mostrar o
  // código em bruto (M3-U8): a mesma que o painel do modo já mostra
  const planError = useMemo(() => {
    const plans = {
      area: plan,
      corridor: corridorPlan,
      circular: circularPlan,
      face: facePlan,
      orbit: orbitPlan,
    }
    return planErrorText(missionMode, plans[missionMode], t)
  }, [missionMode, plan, corridorPlan, circularPlan, facePlan, orbitPlan, t])

  // Ganho da zona de descolagem (§4.1): o voo real fica entre 0 e +ganho
  // acima do planeado, e isso conta para o tecto AGL do payload e para a
  // nota dos 120 m (M2-T8)
  const zoneGainM = useMemo(() => {
    const gainOf = (z) => (z && !z.error && Number.isFinite(z.gainM) ? z.gainM : 0)
    if (missionMode === 'corridor') return gainOf(corridorReference?.zone)
    if (missionMode === 'circular') return gainOf(circularReference?.zone)
    if (missionMode !== 'area') return 0
    if (perBlockBases) return Math.max(0, ...Object.values(zones ?? {}).map(gainOf))
    return gainOf(refBase ? zones[refBase.id] : null)
  }, [missionMode, corridorReference, circularReference, perBlockBases, zones, refBase])

  // Maior altura acima do solo da rota exportável, sobre o relevo, com o
  // ganho da zona. Só para a nota da categoria aberta (120 m): a altura é
  // decisão do operador e nada é cortado nem bloqueado.
  const aglMaxM = Number.isFinite(clearance?.maxM) ? clearance.maxM + zoneGainM : null

  // O relevo cobre a rota que sairia no KMZ do separador aberto? Sem isto
  // não há exportação: as alturas são relativas à descolagem e só o relevo
  // diz a que altura do chão se voa (o preflight diz o que falta).
  const terrainRoute = useMemo(() => {
    const box = bboxOfPoints(view3d?.waypoints)
    const covered =
      terrain.status === 'ready' && Boolean(box) && bboxCovers(terrain.data?.bbox, box)
    return {
      covered,
      status: terrain.status,
      source: terrain.data?.source ?? null,
      // o ficheiro importado é um MDT (só o chão) ou um MDS
      surface: terrain.data?.source === 'file' ? (demSurface ?? 'dtm') : null,
      // o texto traduzido: o preflight só o mostra
      error: terrain.error ? terrainErrorText(terrain.error, t) : null,
      fromFile: Boolean(terrain.fromFile),
      // as cotas do ficheiro que não parecem certas, e que se aceitaram (demCheck.js)
      doubt: terrain.data?.doubt ?? null,
    }
  }, [view3d, terrain, demSurface, t])

  // Inclinacao do gimbal pedida fora do que o payload alcanca (a exportacao
  // recorta; aqui avisa-se do valor pedido), no modo activo e nos pontos de
  // inspeccao que tenham pitch proprio
  const gimbal = useMemo(() => {
    const pitches =
      missionMode === 'face'
        ? [faceConfig.gimbalPitch]
        : missionMode === 'orbit'
          ? (orbitPlan?.perWaypoint ?? []).map((w) => w.gimbalPitch)
          : missionMode === 'corridor'
            ? [-90]
            : missionMode === 'circular'
              ? [circularConfig.gimbalPitch]
              : [params.gimbalPitch]
    for (const p of inspectPoints ?? []) if (p?.gimbalPitch != null) pitches.push(p.gimbalPitch)
    return gimbalRangeViolation(pitches, payload.gimbalPitch ?? null)
  }, [
    missionMode,
    faceConfig.gimbalPitch,
    orbitPlan,
    circularConfig.gimbalPitch,
    params.gimbalPitch,
    inspectPoints,
    payload,
  ])

  // Teto operacional AGL do payload (T1.3), ex.: LiDAR limitado a 100 m
  const aglWarn = useMemo(
    () =>
      aglCapWarning(payload, params.altitude, {
        terrainFollowActive: Boolean(
          terrainFollow.enabled && terrainResult && !terrainResult.error,
        ),
        toleranceM: terrainFollow.tolerance,
        // a subida do corredor com terreno transversal e o ganho da zona
        routeMaxAglM: clearance?.maxM ?? null,
        gainM: zoneGainM,
      }),
    [payload, params.altitude, terrainFollow, terrainResult, clearance, zoneGainM],
  )

  /* ------------------------ Incerteza propagada ----------------------- */
  // Intervalos [pior, melhor] de AGL, GSD e sobreposicoes com o erro de
  // posicionamento (GNSS ou RTK) e o relevo dentro da area (ou a tolerancia
  // do seguimento); arrastamento por movimento; rota exportada segmento a
  // segmento. Tudo puro em src/mission/uncertainty.js.
  const posError = useMemo(
    () => positioningError(aircraft, drone.rtk === true),
    [aircraft, drone.rtk],
  )
  const relief = useMemo(() => {
    if (!planOk || terrain.status !== 'ready' || !terrain.data?.elevationAt) return null
    return terrainReliefRange(
      planOk.waypoints,
      terrain.data.elevationAt,
      areaBasePoint ?? planOk.waypoints[0],
    )
  }, [planOk, terrain, areaBasePoint])
  const tfActive = Boolean(terrainFollow.enabled && terrainResult && !terrainResult.error)
  // a altura sobre o terreno ao longo das linhas, como se voam: o seguimento
  // sobe com o terreno transversal, e a tolerância sozinha não o dizia
  const refElev = reference?.elev ?? null
  const linesAgl = useMemo(() => {
    const elevationAt = terrain.status === 'ready' ? terrain.data?.elevationAt : null
    if (!planOk || !elevationAt || sensor.type !== 'camera') return null
    return aglAlongLines(
      flownTracks({
        plan: planOk,
        blocks,
        blockRefs,
        refElev,
        altitudeM: params.altitude,
        terrainResult,
      }),
      elevationAt,
      checkStepM(terrain.data?.resolutionM),
    )
  }, [planOk, terrain, sensor.type, blocks, blockRefs, refElev, params.altitude, terrainResult])
  const uncertainty = useMemo(
    () =>
      planOk && sensor.type === 'camera'
        ? uncertaintyIntervals({
            sensor,
            altitude: params.altitude,
            gimbalPitch: gsdPitch,
            spacing,
            // o passo que a câmara dá, e não o que se pede
            interval: pace?.stepM ?? null,
            posError,
            relief,
            agl: linesAgl,
            terrainFollow: tfActive,
            toleranceM: terrainFollow.tolerance,
          })
        : null,
    [
      planOk,
      sensor,
      params.altitude,
      gsdPitch,
      spacing,
      pace,
      posError,
      relief,
      linesAgl,
      tfActive,
      terrainFollow.tolerance,
    ],
  )
  // sem arrastamento quando a aeronave pára em cada foto
  const stopped = stopsAtPhotos(params)
  const blur = useMemo(
    () => (gsd != null && !stopped ? motionBlur({ speed, gsdCm: gsd }) : null),
    [speed, gsd, stopped],
  )
  // e o dos outros modos que fotografam em andamento; na face pára-se
  const modeBlur = useMemo(() => {
    if (sensor.type !== 'camera') return null
    if (missionMode === 'corridor')
      return corridorFlight.stopsAtPhotos
        ? null
        : motionBlur({
            speed: corridorSpeed,
            gsdCm: computeGSD(sensor, corridorFlight.altitude) ?? 0,
          })
    if (missionMode === 'circular')
      return motionBlur({ speed: circularSpeed, gsdCm: circularPlan?.stats?.gsdCm ?? 0 })
    if (missionMode === 'orbit' && orbitPlan?.stats?.capture === 'photo')
      return motionBlur({ speed: orbitSpeed, gsdCm: orbitPlan.stats.gsdCm ?? 0 })
    return null
  }, [
    sensor,
    missionMode,
    corridorFlight,
    corridorSpeed,
    circularSpeed,
    circularPlan,
    orbitPlan,
    orbitSpeed,
  ])
  // Sobre a geometria que sai no KMZ do modo activo (view3d), e nao so na
  // area: a orbita, a fachada, o corredor e a inspeccao ficavam sem nenhuma
  // verificacao de rota, e foi na orbita que apareceu o troco inexecutavel.
  const route = useMemo(() => {
    if (!view3d?.waypoints?.length) return null
    const v =
      missionMode === 'orbit'
        ? orbitSpeed
        : missionMode === 'circular'
          ? circularSpeed
          : missionMode === 'corridor'
            ? corridorSpeed
            : missionMode === 'face'
              ? faceConfig.speedMS
              : speed
    return routeChecks(view3d.waypoints, {
      speed: v,
      maxClimbMS: aircraft.maxClimbMS ?? 5,
      // as descidas contra a velocidade de descida da aeronave (M2-T13)
      maxDescentMS: aircraft.maxDescentMS ?? aircraft.maxClimbMS ?? 5,
      breaks: view3d.breaks ?? null,
    })
  }, [
    view3d,
    missionMode,
    orbitSpeed,
    circularSpeed,
    corridorSpeed,
    faceConfig.speedMS,
    speed,
    aircraft.maxClimbMS,
    aircraft.maxDescentMS,
  ])

  const orbitTriggerWarn = orbitPace?.warn ?? null
  // a velocidade que baixou para a câmara acompanhar, no modo que for
  const speedLowered = pace?.lowered ?? null
  const minPhotoStepM = photoMode === 'waypoint' ? (pace?.minStepM ?? 0) : 0
  const orbitSpeedLowered = orbitPace?.lowered ?? null

  /* ----------------------------- Preflight ---------------------------- */
  // Uma só lista, calculada a partir do mesmo estado que a exportação usa
  // (src/mission/preflight.js). Os bloqueios desactivam o botão do KMZ.
  // o erro do seguimento de terreno é um código (M3-C8); o preflight mostra-o
  // na língua da interface, como o painel do modo
  const terrainSaid = useMemo(() => {
    const said = (mode, res) =>
      res?.error ? { ...res, error: followErrorText(mode, res, t) } : res
    return {
      area: said('area', terrainResult),
      corridor: said('corridor', corridorTerrain),
      circular: said('circular', circularTerrain),
    }
  }, [terrainResult, corridorTerrain, circularTerrain, t])
  // uma combinação aeronave + payload + modo sem KMZ confirmado na matriz: o
  // preflight diz de onde vêm os enums, quando não são de documentação
  const unverified = useMemo(() => {
    if (
      isVerifiedFlight({
        aircraftId: drone.aircraftId,
        payloadId: drone.payloadId,
        mode: missionMode,
      })
    )
      return null
    // a P1 e o Mapper+ do M300: os enums só vêm de ficheiros do Pilot 2
    // (VALIDACAO §5.4)
    const enums = observedPayloadEnums(payload, aircraft)
    return {
      aircraft: aircraftLabel(aircraft, t),
      payload: payloadLabel(payload, t),
      ...(enums ? { enums } : {}),
    }
  }, [drone.aircraftId, drone.payloadId, missionMode, aircraft, payload, t])
  // payload (e aeronave) «Personalizado»: o que o KMZ declara ao Pilot 2 tem
  // de ser escolhido; por escolher, o preflight bloqueia
  const customEnums = useMemo(
    () => customEnumsStatus(aircraft, payload, hw.custom),
    [aircraft, payload, hw.custom],
  )
  // o par aeronave + payload: bloqueado enquanto os enums não se conhecem
  // (P1 e L3 no M400), ou com uma câmara de substituição (o magnetómetro)
  const pair = useMemo(() => {
    const p = payloadPair(aircraft, payload)
    // a P1 no Matrice 400, ou uma câmara própria que se declara como ela, foca no primeiro ponto se a câmara olha para o chão
    // (exporters.js, firstPointFocusXml); na fachada e na órbita, à mão
    const focus =
      hw.wpml?.payloadParam?.focusMode === 'firstPoint'
        ? missionMode === 'face' ||
          missionMode === 'orbit' ||
          (missionMode === 'area' && params.gimbalPitch > FOCUS_MAX_PITCH) ||
          (missionMode === 'circular' && circularConfig.gimbalPitch > FOCUS_MAX_PITCH)
          ? 'unset'
          : 'first'
        : null
    if (!p.blocked && !p.standIn && !focus) return null
    return { ...p, focus, aircraft: aircraftLabel(aircraft, t), payload: payloadLabel(payload, t) }
  }, [aircraft, payload, hw.wpml, t, missionMode, params.gimbalPitch, circularConfig.gimbalPitch])
  // a nuvem de pontos da L3 (#77): o que falta confirmar, a calibração do
  // IMU e o seu tempo por voo, e a versão do WPML contra a do ficheiro
  const hwPc = hw.wpml?.pointCloud ?? null
  const pointCloud = useMemo(
    () =>
      pointCloudInput(hwPc, {
        altitudeM: params.altitude,
        speed,
        minSpeed: speedRange.min,
        frontOverlapPct: params.frontOverlap,
        wpmlVersion: hw.wpmlVersion,
        t,
      }),
    [hwPc, speed, speedRange.min, params.altitude, params.frontOverlap, hw.wpmlVersion, t],
  )
  // levantamento com magnetómetro: o prolongamento que sai do corte, o
  // modelo de tempo e as linhas mais curtas do que dois prolongamentos
  const magnetometer = useMemo(
    () =>
      magnetometerInput({
        sensorType: sensor.type,
        params,
        speed,
        spacingM: spacing,
        plan: planOk,
        blocks,
        terrainResult,
        toleranceM: terrainFollow.tolerance,
        ring: geom.ring,
        splitMode: geom.gridCells ? 'tiles' : splitMode,
        grid: Boolean(geom.gridCells),
        labels: blockFlightLabels,
        done,
      }),
    [
      blockFlightLabels,
      done,
      sensor.type,
      params,
      planOk,
      spacing,
      blocks,
      speed,
      geom.ring,
      geom.gridCells,
      splitMode,
      terrainResult,
      terrainFollow.tolerance,
    ],
  )
  // os voos feitos que ficaram fixos: os que uma zona nova já não deixava voar
  const flown = useMemo(
    () =>
      missionMode === 'area'
        ? flownNow({
            ...{ blocks, done, transits, labels: blockFlightLabels },
            ...{ ring: geom.ring, zones: geom.noFly },
            waypoints: view3d?.waypoints ?? null,
            breaks: view3d?.breaks ?? null,
          })
        : null,
    [missionMode, blocks, done, transits, blockFlightLabels, geom.ring, geom.noFly, view3d],
  )
  // zonas a não sobrevoar (#86): o que a rota de verificação (a que se
  // exporta, voo a voo) e os trânsitos de e para a base ainda cruzam
  const noFly = useMemo(() => {
    const isArea = missionMode === 'area'
    const areaBase = flightBasePoint({ blocks, layout: baseLayout, basePoint: areaBasePoint })
    const waypoints = view3d?.waypoints ?? (isArea ? planOk?.waypoints : null) ?? null
    // nos outros modos, a base de cada ficheiro que se exporta (modeTransit.js)
    const legs =
      !isArea && geom.noFly?.zones?.length
        ? modeTransit(
            geom.noFly,
            modeFlights(missionMode, {
              waypoints,
              bases: basesState.bases,
              corridorFlights: corridorPlan?.flights ?? null,
              corridorBase,
              circularBase,
              takeoffBase: (missionMode === 'face' ? faceTakeoff : orbitTakeoff)?.base ?? null,
              files:
                missionMode === 'circular'
                  ? circularBlocks
                  : missionMode === 'orbit'
                    ? orbitLevelsToBlocks(orbitPlan)
                    : null,
            }),
            vlosM,
          )
        : null
    return noFlyInput(geom.noFly, {
      isArea,
      waypoints,
      breaks: view3d?.breaks ?? null,
      baseOf: isArea ? areaBase : () => null,
      legs,
      sensor,
      overshootM: params.overshoot,
      figure: isArea ? figureOf(planOk) : null,
      flightOfIndex,
      transits: isArea ? transits : null,
      flown,
      labels: blockFlightLabels,
    })
  }, [
    geom.noFly,
    missionMode,
    basesState.bases,
    corridorPlan,
    corridorBase,
    circularBase,
    circularBlocks,
    orbitPlan,
    faceTakeoff,
    orbitTakeoff,
    vlosM,
    sensor,
    view3d,
    planOk,
    blocks,
    baseLayout,
    areaBasePoint,
    params.overshoot,
    flightOfIndex,
    transits,
    flown,
    blockFlightLabels,
  ])
  // com várias bases e uma rota só: de qual se descola, e as outras de onde a mesma rota
  // não se pode voar por causa das zonas
  const finishAction = safety?.finishAction
  const takeoff = useMemo(
    () =>
      takeoffAmong(missionMode, {
        flights: takeoffs,
        bases: basesState.bases,
        waypoints: view3d?.waypoints ?? (missionMode === 'area' ? planOk?.waypoints : null) ?? null,
        noFly: geom.noFly,
        vlosM,
        files:
          missionMode === 'circular'
            ? circularBlocks
            : missionMode === 'orbit'
              ? orbitLevelsToBlocks(orbitPlan)
              : null,
        finishAction,
      }),
    [
      missionMode,
      takeoffs,
      basesState.bases,
      view3d,
      planOk,
      geom.noFly,
      vlosM,
      circularBlocks,
      orbitPlan,
      finishAction,
    ],
  )
  const lidarRange = useMemo(
    () => lidarRangeInput(sensor.type, payload, params.altitude),
    [sensor.type, payload, params.altitude],
  )
  const missionItems = useMemo(
    () =>
      preflightFor(missionMode, {
        plan,
        // (o que já se voou não se verifica outra vez)
        blocks: flown?.blocks ?? blocks,
        flownOutside: flown?.outside,
        partsLeftOut: geom.partsLeftOut,
        smartOblique: area.smartOblique,
        grid: Boolean(geom.gridCells),
        photoMode,
        waypointStops: params.waypointStops,
        terrainFollow,
        terrainCovers,
        terrainResultForPreflight: terrainSaid.area,
        areaBasePoint,
        perBlockBases,
        areaBaseDistance,
        areaRouteOps,
        calibrationFile,
        baseLayout,
        viewshedByBlock,
        refBase,
        zones,
        vlosM,
        zoneRadiusM: zoneConfig.radiusM,
        speed,
        batteryMin,
        reservePct: split.reservePct,
        aglWarn,
        triggerWarn,
        speedLowered,
        minPhotoStepM,
        terrainDatum: terrain.data?.verticalDatum ?? null,
        uncertainty,
        blur,
        modeBlur,
        route,
        clearance,
        terrainHoles,
        transitClearanceInfo,
        returnClearanceInfo,
        levelTransit,
        reference,
        gimbal,
        aglMaxM,
        terrainRoute,
        planErrorText: planError,
        blockFlightLabels,
        routePoints: view3d?.waypoints ?? null,
        flightOfIndex,
        rthHeightM: rthInfo?.maxM ?? null,
        unverified,
        // a nota da versão do WPML que não é a 1.0.2
        wpmlVersion: hw.wpmlVersion,
        // e a que o Pilot 2 escreve nesta aeronave (#74)
        wpmlReference: aircraft.wpmlReference ?? null,
        // payload «Personalizado»: o que o KMZ declara, escolhido ou por escolher
        customEnums,
        pair,
        magnetometer,
        noFly,
        takeoff,
        flightOverheadS: magnetometer ? magnetometer.overheadMin * 60 : null,
        pointCloud,
        lidarRange,
        lidarCoverage,
        autoSlack: geom.autoSlack,
        corridorPlan,
        corridorTriggerWarn,
        corridorSpeedLowered,
        corridorPhotoMode: corridorConfig.photoMode,
        corridorWaypointStops: corridorConfig.waypointStops,
        corridorCovers,
        corridorTerrain: terrainSaid.corridor,
        corridorReference,
        corridorBase,
        corridorBaseDistance,
        corridorRouteOps,
        corridorSpeed,
        circularPlan,
        circularTriggerWarn,
        circularSpeedLowered,
        circularCovers,
        circularTerrain: terrainSaid.circular,
        circularReference,
        circularBase,
        circularBaseDistance,
        circularRouteOps,
        circularSpeed,
        circularBlocks,
        facePlan,
        dsmLoaded,
        faceClearance,
        orbitPlan,
        orbitTriggerWarn,
        orbitSpeedLowered,
        faceTakeoff,
        orbitTakeoff,
        faceRouteOps,
        orbitRouteOps,
        faceNearestSight,
        orbitNearestSight,
      }),
    [
      missionMode,
      plan,
      blocks,
      photoMode,
      params.waypointStops,
      corridorConfig.photoMode,
      corridorConfig.waypointStops,
      terrainFollow,
      terrainCovers,
      terrainSaid,
      areaBasePoint,
      areaBaseDistance,
      perBlockBases,
      baseLayout,
      viewshedByBlock,
      refBase,
      zones,
      vlosM,
      zoneConfig.radiusM,
      corridorBase,
      circularBase,
      circularBaseDistance,
      speed,
      batteryMin,
      split.reservePct,
      aglWarn,
      triggerWarn,
      speedLowered,
      minPhotoStepM,
      corridorPlan,
      corridorTriggerWarn,
      corridorSpeedLowered,
      corridorReference,
      corridorCovers,
      corridorBaseDistance,
      corridorSpeed,
      circularPlan,
      circularTriggerWarn,
      circularSpeedLowered,
      circularReference,
      circularCovers,
      circularSpeed,
      circularBlocks,
      facePlan,
      orbitPlan,
      faceTakeoff,
      orbitTakeoff,
      terrain.data,
      clearance,
      reference,
      gimbal,
      uncertainty,
      blur,
      modeBlur,
      route,
      aglMaxM,
      terrainRoute,
      terrainHoles,
      transitClearanceInfo,
      returnClearanceInfo,
      levelTransit,
      orbitTriggerWarn,
      orbitSpeedLowered,
      areaRouteOps,
      calibrationFile,
      planError,
      blockFlightLabels,
      flightOfIndex,
      rthInfo,
      view3d,
      dsmLoaded,
      faceClearance,
      unverified,
      hw.wpmlVersion,
      aircraft.wpmlReference,
      customEnums,
      pair,
      magnetometer,
      noFly,
      flown,
      geom.partsLeftOut,
      area.smartOblique,
      geom.gridCells,
      takeoff,
      pointCloud,
      lidarRange,
      lidarCoverage,
      geom.autoSlack,
      corridorRouteOps,
      circularRouteOps,
      faceRouteOps,
      orbitRouteOps,
      faceNearestSight,
      orbitNearestSight,
    ],
  )
  // o espaço aéreo que a missão toca: a área, cada voo e as bases
  const lang = /** @type {'pt'|'en'} */ (useLang())
  const { status: airStatus, copy: airCopy, zones: airZones, aan: airAan, coast, now: airNow } = air
  const footprint = useMemo(() => {
    const wps = view3d?.waypoints ?? []
    const starts = [0, ...(view3d?.breaks ?? []), wps.length]
    return missionFootprint({
      ring: missionMode === 'area' || missionMode === 'circular' ? geom.ring : null,
      routes: starts.slice(1).map((end, i) => wps.slice(starts[i], end)),
      points: wps.length || geom.ring ? basesState.bases.map((b) => b.point) : [],
    })
  }, [view3d, missionMode, geom.ring, basesState.bases])
  const airspace = useMemo(
    () => missionAirspace(footprint, { zones: airZones, coast, now: airNow }, aglMaxM),
    [footprint, airZones, coast, airNow, aglMaxM],
  )
  const preflight = useMemo(
    () =>
      // sem plano só se diz o que falta desenhar
      missionItems.some((i) => i.code === 'no-plan')
        ? missionItems
        : [
            ...missionItems,
            ...airspaceItems(
              airspace,
              { status: airStatus, copy: airCopy, aan: airAan, now: airNow },
              {
                zone: (z) => zoneSaid(t, z, lang, airNow, aglMaxM),
                capitania: (c) => capitaniaSaid(t, c),
                when: (iso) => dateTime(iso, lang),
              },
            ),
          ],
    [missionItems, airspace, airStatus, airCopy, airAan, airNow, t, lang, aglMaxM],
  )
  const exportBlocked = hasBlockers(preflight)
  // os ficheiros por nível da órbita, que a ida ou o regresso de um deles pode impedir sozinho
  const levelsBlocked = preflight.some((i) => i.code.startsWith('orbit-levels-'))

  return {
    preflight,
    airspace,
    aglWarn,
    zoneGainM,
    uncertainty,
    blur,
    orbitTriggerWarn,
    exportBlocked,
    levelsBlocked,
    // os blocos que a exportação deixa de fora
    leftOut: flown?.ids ?? null,
  }
}
