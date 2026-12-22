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
import {
  angleToStrike,
  controlCrossings,
  flightGroups,
  MAG_TURN_DAMPING_M,
  isLineSurvey,
  isMagnetometer,
  lineTable,
  magCornerDampingM,
  reciprocalState,
  timeModelFor,
} from '../mission/magnetometer.js'
import * as turf from '@turf/turf'
import { FOCUS_MAX_PITCH, coordinatedTurnAt } from '../utils/exporters.js'
import { distanceToArea } from '../utils/geo.js'
import { isVerifiedFlight, observedPayloadEnums } from '../data/validation.js'
import { bboxCovers, bboxOfPoints } from '../mission/corridorTerrain.js'
import { gimbalRangeViolation } from '../mission/gimbal.js'
import { hasBlockers } from '../mission/preflight.js'
import {
  CALIBRATIONS_PER_FLIGHT,
  calibrationS,
  pointCloudPhotos,
  pointCloudTurnM,
} from '../mission/pointCloud.js'
import { crossingHeights, crossingLimitM, magToleranceM } from '../mission/magHeights.js'
import { noFlyCheck, noFlyStripM } from '../mission/noFly.js'
import { preflightFor } from '../mission/preflightFor.js'
import {
  motionBlur,
  routeChecks,
  terrainReliefRange,
  uncertaintyIntervals,
} from '../mission/uncertainty.js'
import { terrainErrorText } from '../utils/appError.js'

/** Linhas até às quais se verificam os cruzamentos e a ligação entre voos. */
const MAX_CHECKED_LINES = 8000

export function usePreflight({
  hw,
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
  viewshedState,
  routeView,
  safetyChecks,
  t,
  missionMode,
  corridorBase,
  circularBase,
  dsmLoaded,
  faceClearance,
}) {
  // o payload com a afinação do projecto: a taxa de impulsos de um LiDAR
  // com modos muda-lhe o tecto de altura
  const { drone, aircraft, activePayload: payload, vlosM, sensor, batteryMin } = hw
  const { params, speed, spacing, interval, gsdPitch, gsd, triggerWarn, avisoIntervalo } =
    areaParams
  const { corridorConfig, corridorSpeed, corridorTriggerWarn } = corridor
  const { orbitConfig, orbitPlan } = orbit
  const { faceConfig, facePlan } = face
  const { inspectPoints } = inspect
  const { split } = geom
  const { terrain, terrainFollow, handleLoadTerrain, terrainCovers, demSurface } = terrainState
  const {
    corridorRoute: corridorPlan,
    corridorTerrain,
    corridorReference,
    corridorCovers,
    corridorBaseDistance,
  } = corridorOnTerrain
  const { photoMode, plan, planOk, blocks, terrainResult, reference, zones, baseLayout, refBase } =
    area
  const {
    circularConfig,
    circularSpeed,
    circularTriggerWarn,
    circularPlan,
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
  } = ops
  const { viewshedByBlock } = viewshedState
  const { faceTakeoff, orbitTakeoff, view3d } = routeView
  const { clearance, terrainHoles, transitClearanceInfo, returnClearanceInfo, rthInfo } =
    safetyChecks
  // Rótulo do voo de cada bloco (o do mapa e do ficheiro): um só
  // identificador visível no cartão, no preflight e nas fichas (M3-U4)
  const blockFlightLabels = useMemo(() => {
    const out = {}
    for (const [id, info] of Object.entries(baseLayout?.byBlock ?? {}))
      if (info?.flightLabel) out[id] = info.flightLabel
    return out
  }, [baseLayout])
  // o voo a que um índice da rota de verificação pertence (os blocos seguem-se
  // pela ordem da rota; os cortes em `breaks`)
  const flightOfIndex = useMemo(() => {
    if (!view3d?.breaks?.length || !blocks?.length) return null
    const starts = [0, ...view3d.breaks]
    const withWps = blocks.filter((b) => b.waypoints?.length > 0)
    return (i) => {
      let k = 0
      while (k + 1 < starts.length && i >= starts[k + 1]) k += 1
      const b = withWps[k]
      return b ? (blockFlightLabels[b.id] ?? String(b.id)) : null
    }
  }, [view3d, blocks, blockFlightLabels])

  // A mensagem traduzida do erro do plano, para o preflight não mostrar o
  // código em bruto (M3-U8): a mesma que o painel do modo já mostra
  const planErrorText = useMemo(() => {
    const tr = (key, vars) => {
      const msg = t(key, vars)
      return msg === key ? null : msg
    }
    if (missionMode === 'area') {
      const code = plan?.error
      if (!code) return null
      if (code === 'too-many-lines') return tr('cp.area.tooManyLines')
      return tr(`cp.area.planError.${code}`, { cells: (plan?.errorCells ?? []).join(', ') })
    }
    if (missionMode === 'corridor')
      return corridorPlan?.error ? tr(`co.err.${corridorPlan.error}`) : null
    if (missionMode === 'circular')
      return circularPlan?.error ? tr(`ci.err.${circularPlan.error}`) : null
    if (missionMode === 'face') return facePlan?.error ? tr(`fp.error.${facePlan.error}`) : null
    return orbitPlan?.error ? tr(`orb.err.${orbitPlan.error}`) : null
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
  const uncertainty = useMemo(
    () =>
      planOk && sensor.type === 'camera'
        ? uncertaintyIntervals({
            sensor,
            altitude: params.altitude,
            gimbalPitch: gsdPitch,
            spacing,
            interval,
            posError,
            relief,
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
      interval,
      posError,
      relief,
      tfActive,
      terrainFollow.tolerance,
    ],
  )
  const blur = useMemo(() => (gsd != null ? motionBlur({ speed, gsdCm: gsd }) : null), [speed, gsd])
  // Sobre a geometria que sai no KMZ do modo activo (view3d), e nao so na
  // area: a orbita, a fachada, o corredor e a inspeccao ficavam sem nenhuma
  // verificacao de rota, e foi na orbita que apareceu o troco inexecutavel.
  const route = useMemo(() => {
    if (!view3d?.waypoints?.length) return null
    const v =
      missionMode === 'orbit'
        ? orbitConfig.speedMS
        : missionMode === 'circular'
          ? circularSpeed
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
    orbitConfig.speedMS,
    circularSpeed,
    speed,
    aircraft.maxClimbMS,
    aircraft.maxDescentMS,
  ])

  // Obturador na órbita (M2-E6): a corda voada entre fotos contra o
  // intervalo mínimo do payload — o circular já avisava, a órbita não
  const orbitTriggerWarn = useMemo(() => {
    const s = orbitPlan && !orbitPlan.error ? orbitPlan.stats : null
    if (!s || s.capture === 'video' || !(s.pointsPerOrbit > 0)) return null
    return avisoIntervalo(2 * s.radiusM * Math.sin(Math.PI / s.pointsPerOrbit), orbitConfig.speedMS)
  }, [orbitPlan, orbitConfig.speedMS, avisoIntervalo])

  /* ----------------------------- Preflight ---------------------------- */
  // Uma só lista, calculada a partir do mesmo estado que a exportação usa
  // (src/mission/preflight.js). Os bloqueios desactivam o botão do KMZ.
  // o erro do seguimento de terreno é um código (M3-C8); o preflight mostra-o
  // na língua da interface
  const terrainResultForPreflight = useMemo(() => {
    if (!terrainResult?.error) return terrainResult
    const key = `cp.terrain.err.${terrainResult.error}`
    const msg = t(key, { msg: terrainResult.detail ?? '' })
    return { ...terrainResult, error: msg === key ? String(terrainResult.error) : msg }
  }, [terrainResult, t])
  // primeiro voo de uma combinação aeronave + payload + modo sem KMZ confirmado
  // na matriz (M3-U19): o preflight lembra o que confirmar
  const unverified = useMemo(() => {
    if (
      isVerifiedFlight({
        aircraftId: drone.aircraftId,
        payloadId: drone.payloadId,
        mode: missionMode,
      })
    )
      return null
    // a P1 e o Mapper+ do M300: os enums só vêm de ficheiros do Pilot 2, e
    // o lembrete di-lo (VALIDACAO §5.4)
    const enums = observedPayloadEnums(payload, aircraft)
    return {
      aircraft: aircraftLabel(aircraft, t),
      payload: payloadLabel(payload, t),
      mode: t(`mode.${missionMode}`),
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
    // a P1 no Matrice 400 foca no primeiro ponto se a câmara olha para o chão
    // (exporters.js, firstPointFocusXml); na fachada e na órbita, à mão
    const focus =
      payload.byAircraft?.[aircraft.id]?.payloadParam?.focusMode === 'firstPoint'
        ? missionMode === 'face' ||
          missionMode === 'orbit' ||
          (missionMode === 'area' && params.gimbalPitch > FOCUS_MAX_PITCH) ||
          (missionMode === 'circular' && circularConfig.gimbalPitch > FOCUS_MAX_PITCH)
          ? 'unset'
          : 'first'
        : null
    if (!p.blocked && !p.standIn && !focus) return null
    return { ...p, focus, aircraft: aircraftLabel(aircraft, t), payload: payloadLabel(payload, t) }
  }, [aircraft, payload, t, missionMode, params.gimbalPitch, circularConfig.gimbalPitch])
  // a nuvem de pontos da L3 (#77): o que falta confirmar, a calibração do
  // IMU e o seu tempo por voo, e a versão do WPML contra a do ficheiro
  const hwPc = hw.wpml?.pointCloud ?? null
  const pointCloud = useMemo(() => {
    if (!hwPc) return null
    const photos = pointCloudPhotos({
      altitudeM: params.altitude,
      speed,
      frontOverlapPct: params.frontOverlap,
    })
    const label = {
      rate: 'cp.acq.rate',
      returns: 'cp.acq.returns',
      scan: 'cp.acq.scan',
      photo: 'cp.acq.photo',
    }
    return {
      missing: hwPc.missing.map((k) => t(label[k])),
      imuCalibration: hwPc.imuCalibration,
      calibrationS: hwPc.imuCalibration
        ? CALIBRATIONS_PER_FLIGHT * calibrationS(hwPc.calibration, speed)
        : 0,
      wpmlVersion: hw.wpmlVersion,
      wpmlReference: hwPc.wpmlVersion ?? null,
      photos: photos ? { ...photos, askedPct: params.frontOverlap } : null,
    }
  }, [hwPc, speed, params.altitude, params.frontOverlap, hw.wpmlVersion, t])
  // levantamento com magnetómetro: o prolongamento que sai do corte, o
  // modelo de tempo e as linhas mais curtas do que dois prolongamentos
  const magnetometer = useMemo(() => {
    if (!isMagnetometer(sensor.type)) return null
    const overshootM = Math.max(0, params.overshoot || 0)
    const { lineChangeS, overheadS } = timeModelFor(params, sensor.type)
    let shortLines = 0
    // (os lados da manobra de calibração não são linhas do levantamento, #108)
    for (const seg of (planOk?.lines ?? []).slice(planOk?.calLines > 0 ? planOk.calLines : 0)) {
      const core = turf.distance(seg[0], seg[1], { units: 'meters' }) - 2 * overshootM
      if (overshootM > 0 && core < 2 * overshootM) shortLines += 1
    }
    // a diferença de altura entre linhas e controlo onde se cruzam (#140)
    const cal = planOk?.calLines > 0 ? planOk.calLines : 0
    const tf = terrainResult && !terrainResult.error ? terrainResult : null
    const heights = tf
      ? crossingHeights(
          blocks?.length && tf.blocks3
            ? tf.blocks3.map((b) => ({
                tf: b,
                controlFrom: b.controlFrom ?? null,
                calLines: b.calibration ? cal : 0,
              }))
            : [{ tf, controlFrom: planOk?.tieStartLine ?? null, calLines: cal }],
          crossingLimitM(params.altitude),
        )
      : null
    const toleranceM = magToleranceM(terrainFollow.tolerance, {
      altitudeM: params.altitude,
      spacingM: spacing,
    })
    // acima disto a verificação par a par demora mais do que o plano (#146)
    const table =
      planOk && planOk.lines.length <= MAX_CHECKED_LINES
        ? lineTable(planOk, { blocks, overshootM })
        : []
    const crossings = params.magControlEvery > 0 ? controlCrossings(table) : { lines: 0, under: 0 }
    return {
      overshootM,
      speed,
      underCrossed: crossings.under,
      surveyLines: crossings.lines,
      surveyRows: planOk
        ? (planOk.surveyRows ??
          (Number.isInteger(planOk.tieStartLine) ? planOk.tieStartLine : planOk.lines.length) - cal)
        : null,
      crossingHeights: heights,
      toleranceM: toleranceM < terrainFollow.tolerance ? toleranceM : null,
      toleranceAskedM: terrainFollow.tolerance,
      // o corte que o prolongamento dá de facto: o parâmetro está limitado
      // em metros, e a velocidades altas dá menos segundos do que o pedido (#108)
      cutS: speed > 0 && overshootM > 0 ? overshootM / speed : params.magCutS,
      lineChangeS,
      overheadMin: overheadS / 60,
      shortLines,
      // desenho do levantamento (magDesignItems)
      altitudeM: params.altitude,
      spacingM: spacing,
      objective: params.magObjective,
      minSourceM: params.magMinSourceM,
      strikeOn: Boolean(params.magStrikeOn),
      angleToStrike: angleToStrike(params.angle, params.magStrikeDeg || 0),
      controlEvery: params.magControlEvery,
      margin: Boolean(params.magMargin),
      calibration: {
        on: Boolean(params.magCalibration),
        placed: Boolean(params.magCalPlaced),
        applied: (planOk?.calFigure ?? planOk?.calLines ?? 0) > 0,
        // distância à área: um ponto esquecido de outra área ia no 1.º voo (#139)
        distanceM:
          params.magCalPlaced && geom.ring
            ? distanceToArea([params.magCalLon, params.magCalLat], geom.ring)
            : null,
        sideM: params.magCalSideM,
        heightM: Math.max(params.altitude, params.magCalHeightM),
      },
      reciprocal: params.magReciprocal ? reciprocalState(planOk, table) : null,
      flights: blocks?.length ?? 1,
      // voos que o nivelamento não consegue ligar entre si (#142)
      flightGroups: blocks?.length > 1 ? flightGroups(table).length : 1,
    }
  }, [
    sensor.type,
    params,
    planOk,
    spacing,
    blocks,
    speed,
    geom.ring,
    terrainResult,
    terrainFollow.tolerance,
  ])
  // zonas a não sobrevoar (#86): o que a rota de verificação (a que se
  // exporta, voo a voo) e os trânsitos de e para a base ainda cruzam
  const noFly = useMemo(() => {
    const z = geom.noFly
    if (!z?.zones?.length) return null
    // nos outros modos a rota não se desvia das zonas: só se verifica (#154)
    const isArea = missionMode === 'area'
    const wps = view3d?.waypoints ?? (isArea ? planOk?.waypoints : null) ?? null
    const own = blocks?.filter((b) => b.waypoints?.length > 0)
    const baseOf = (k) => {
      if (missionMode === 'corridor') return corridorBase?.point ?? null
      if (missionMode === 'circular') return circularBase?.point ?? null
      if (!isArea) return null
      const baseId = own?.[k] ? baseLayout?.byBlock?.[own[k].id]?.baseId : null
      return (
        (baseId != null ? baseLayout?.bases?.find((s) => s.id === baseId)?.point : null) ??
        areaBasePoint ??
        null
      )
    }
    // as curvas coordenadas cortam os cantos (as mesmas da exportação)
    const line = isLineSurvey(sensor.type)
    const maxM = !isArea ? null : line ? MAG_TURN_DAMPING_M : pointCloudTurnM(sensor)
    const cornerM = line ? magCornerDampingM(params.overshoot) : null
    const { crossings, curves, at, index, transit, near } = noFlyCheck(z, wps, {
      breaks: view3d?.breaks ?? null,
      baseOf,
      dampingAt: maxM
        ? (flight, i) => coordinatedTurnAt(flight, i, maxM, cornerM)?.damping ?? 0
        : null,
    })
    return {
      checkOnly: !isArea,
      curves,
      zones: z.zones.length,
      marginM: z.marginM,
      stripM: noFlyStripM(z.marginM, params.overshoot),
      lostHa: z.lostHa,
      crossings,
      at,
      flight: index != null && flightOfIndex ? flightOfIndex(index) : null,
      transit,
      near: near
        ? {
            distM: near.distM,
            at: near.at,
            flight: flightOfIndex ? flightOfIndex(near.index) : null,
          }
        : null,
    }
  }, [
    geom.noFly,
    missionMode,
    corridorBase,
    circularBase,
    sensor,
    view3d,
    planOk,
    blocks,
    baseLayout,
    areaBasePoint,
    params.overshoot,
    flightOfIndex,
  ])
  const lidarRange = useMemo(
    () =>
      sensor.type === 'lidar' && payload.minRangeM > 0
        ? { minRangeM: payload.minRangeM, altitudeM: params.altitude }
        : null,
    [sensor.type, payload, params.altitude],
  )
  const preflight = useMemo(
    () =>
      preflightFor(missionMode, {
        plan,
        blocks,
        photoMode,
        waypointStops: params.waypointStops,
        terrainFollow,
        terrainCovers,
        terrainResultForPreflight,
        areaBasePoint,
        perBlockBases,
        areaBaseDistance,
        areaRouteOps,
        baseLayout,
        viewshedByBlock,
        refBase,
        zones,
        vlosM,
        speed,
        batteryMin,
        reservePct: split.reservePct,
        aglWarn,
        triggerWarn,
        terrainDatum: terrain.data?.verticalDatum ?? null,
        uncertainty,
        blur,
        route,
        clearance,
        terrainHoles,
        transitClearanceInfo,
        returnClearanceInfo,
        reference,
        gimbal,
        aglMaxM,
        terrainRoute,
        planErrorText,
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
        flightOverheadS: magnetometer ? magnetometer.overheadMin * 60 : null,
        pointCloud,
        lidarRange,
        corridorPlan,
        corridorTriggerWarn,
        corridorPhotoMode: corridorConfig.photoMode,
        corridorWaypointStops: corridorConfig.waypointStops,
        corridorCovers,
        corridorTerrain,
        corridorReference,
        corridorBase,
        corridorBaseDistance,
        corridorRouteOps,
        corridorSpeed,
        circularPlan,
        circularTriggerWarn,
        circularCovers,
        circularTerrain,
        circularReference,
        circularBase,
        circularBaseDistance,
        circularRouteOps,
        circularSpeed,
        facePlan,
        dsmLoaded,
        faceClearance,
        orbitPlan,
        orbitTriggerWarn,
        faceTakeoff,
        orbitTakeoff,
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
      terrainResultForPreflight,
      areaBasePoint,
      areaBaseDistance,
      perBlockBases,
      baseLayout,
      viewshedByBlock,
      refBase,
      zones,
      vlosM,
      corridorBase,
      circularBase,
      circularBaseDistance,
      speed,
      batteryMin,
      split.reservePct,
      aglWarn,
      triggerWarn,
      corridorPlan,
      corridorTriggerWarn,
      corridorTerrain,
      corridorReference,
      corridorCovers,
      corridorBaseDistance,
      corridorSpeed,
      circularPlan,
      circularTriggerWarn,
      circularReference,
      circularTerrain,
      circularCovers,
      circularSpeed,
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
      route,
      aglMaxM,
      terrainRoute,
      terrainHoles,
      transitClearanceInfo,
      returnClearanceInfo,
      orbitTriggerWarn,
      areaRouteOps,
      planErrorText,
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
      pointCloud,
      lidarRange,
      corridorRouteOps,
      circularRouteOps,
    ],
  )
  const exportBlocked = hasBlockers(preflight)
  // sem relevo sobre a rota, o próprio item do preflight descarrega o global
  const terrainActions = useMemo(() => {
    const a = { label: t('cp.terrain.downloadGlobal'), onClick: handleLoadTerrain }
    return {
      'terrain-missing': a,
      'terrain-download-error': a,
      'terrain-file-outside': a,
      'terrain-file-error': a,
    }
  }, [t, handleLoadTerrain])

  return {
    preflight,
    aglWarn,
    uncertainty,
    blur,
    orbitTriggerWarn,
    exportBlocked,
    terrainActions,
  }
}
