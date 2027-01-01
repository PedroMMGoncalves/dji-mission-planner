/**
 * Etapa 1 da missão de área: dos parâmetros de voo e do sensor para as opções
 * que as etapas seguintes lêem. É aqui, e só aqui, que se decide que parâmetro
 * entra em cada uma: o painel (useAreaParams, que memoriza cada grupo à parte) e
 * o motor sem interface (planFromProject.js) recebem os mesmos grupos.
 *
 * Cada grupo só leva o que muda a sua etapa: um parâmetro a mais num deles
 * refazia no painel um plano que não depende dele. Lógica pura.
 */
import { lineSpacing } from '../../utils/geo.js'
import {
  MAG_TURN_DAMPING_M,
  isLineSurvey,
  isMagnetometer,
  magCornerDampingM,
  repeatsFor,
  timeModelFor,
} from '../magnetometer.js'
import { cameraPace, cameraSpeed } from '../photoPace.js'
import { pointCloudPhotos, pointCloudTurnM } from '../pointCloud.js'
import { perViewPayload } from '../smartOblique.js'
import { triggerInterval } from '../triggerInterval.js'

/**
 * A velocidade dentro dos limites da aeronave.
 * @param {number} speed
 * @param {{min: number, max: number}} range
 */
export const speedWithin = (speed, range) => Math.min(range.max, Math.max(range.min, speed))

/**
 * O espaçamento entre linhas (m): o escrito à mão, ou o da sobreposição lateral.
 * @param {{spacingMode: string, manualSpacing: number, sideOverlap: number}} params
 * @param {number} acrossM a pegada através das linhas
 * @returns {number}
 */
export function areaSpacingM({ spacingMode, manualSpacing, sideOverlap }, acrossM) {
  return spacingMode === 'manual' ? Math.max(1, manualSpacing) : lineSpacing(acrossM, sideOverlap)
}

/**
 * O intervalo de disparo: automático (pela sobreposição frontal), ou o escrito à
 * mão, que só a câmara tem.
 * @param {{frontOverlap: number, triggerMode: string, intervalMode: string,
 *   manualIntervalM: number, manualIntervalS: number}} params
 * @param {{alongM: number, sensorType: string, speed: number, heldM?: number|null}} o
 *   `alongM`: a pegada ao longo das linhas; `heldM`: triggerInterval
 */
export function areaTrigger(params, { alongM, sensorType, speed, heldM = null }) {
  return triggerInterval({
    footprintAlong: alongM,
    frontOverlapPct: params.frontOverlap,
    triggerMode: params.triggerMode,
    intervalMode: sensorType === 'camera' ? params.intervalMode : 'auto',
    manualIntervalM: params.manualIntervalM,
    manualIntervalS: params.manualIntervalS,
    speed,
    heldM,
  })
}

/**
 * A velocidade a que se voa, com o disparo e o passo entre fotos a ela: a escrita ou, se a
 * câmara não a acompanha, a que acompanha (cameraSpeed). É a que vai para o ficheiro e para
 * todas as contas.
 * @param {Parameters<typeof areaTrigger>[0] & {waypointStops?: string, obliqueViews?: number}} params
 * @param {{alongM: number, sensorType: string, speed: number, payload: any, minSpeed: number}} o
 *   `speed`: a escrita, já dentro dos limites da aeronave; `minSpeed`: a mínima dela
 */
export function areaFlight(
  params,
  { alongM, sensorType, speed: asked, payload: mounted, minSpeed },
) {
  const payload = perViewPayload(mounted, params.obliqueViews)
  const at = (speed, heldM = null) => areaTrigger(params, { alongM, sensorType, speed, heldM })
  const written = at(asked)
  const timed = params.triggerMode === 'time'
  const speed =
    sensorType === 'camera'
      ? cameraSpeed({
          // por tempo, os segundos do ficheiro saem dos metros e da velocidade
          askedM: timed ? written.intervalM : written.writtenM,
          speed: asked,
          payload,
          minSpeed,
          stops: stopsAtPhotos(params),
          timed,
        })
      : asked
  const trigger = speed < asked ? at(speed, written.intervalM) : written
  const pace = areaPace(params, trigger, { alongM, sensorType, speed, askedSpeed: asked, payload })
  return { speed, trigger, pace }
}

/**
 * O passo entre fotos que se obtém (photoPace), e o que a contagem delas pede
 * (areaPhotoCount). null sem câmara.
 * @param {Record<string, any>} params
 * @param {{writtenM: number|null}} trigger areaTrigger
 * @param {{alongM: number, sensorType: string, speed: number, askedSpeed?: number,
 *   payload: any}} o
 */
export function areaPace(params, trigger, { alongM, sensorType, speed, askedSpeed, payload }) {
  if (sensorType !== 'camera') return null
  return cameraPace({
    askedM: trigger.writtenM,
    speed,
    askedSpeed,
    payload,
    alongM,
    stops: stopsAtPhotos(params),
  })
}

/** A aeronave pára em cada foto: nem o intervalo mínimo nem o arrastamento contam. */
export const stopsAtPhotos = (params) =>
  params.triggerMode === 'waypoint' && params.waypointStops === 'all'

/**
 * O que a contagem das fotos pede (areaPhotoCount). Com a L3 não há `pace`: são as fotos RGB
 * por intervalo, com os segundos que o ficheiro leva (lapsePhotoCount).
 * @param {import('../photoPace.js').PhotoPace|null} pace
 * @param {{params: Record<string, any>, spacingM: number, sensor?: any, speed?: number}} o
 */
export const photoCounting = (pace, { params, spacingM, sensor = null, speed = 0 }) => {
  if (sensor?.pointCloud) {
    const photos = pointCloudPhotos({
      altitudeM: params.altitude,
      speed,
      frontOverlapPct: params.frontOverlap,
    })
    return photos && { everyS: photos.intervalS, speed, imu: sensor.pointCloud.imuCalibration }
  }
  return (
    pace && {
      // com a oblíqua inteligente, uma de cada direcção em cada passo (na orla são menos)
      stepM: pace.stepM / (params.obliqueViews ?? 1),
      share: pace.share,
      byPoint: params.triggerMode === 'waypoint',
      spacingM,
      overshootM: Math.max(0, params.overshoot || 0),
    }
  )
}

/**
 * A inclinação que decide o GSD: com a passagem nadir extra (R2.10) o produto
 * orto é governado pelo GSD nadir.
 * @param {{crosshatch: boolean, includeNadir: boolean, gimbalPitch: number}} params
 * @returns {number}
 */
export const areaGsdPitch = ({ crosshatch, includeNadir, gimbalPitch }) =>
  crosshatch && includeNadir ? -90 : gimbalPitch

/**
 * As opções de planArea que saem dos parâmetros (sem as células nem as zonas).
 * @typedef {{spacingM: number, angleDeg: number, bufferPct: number, photoIntervalM: number,
 *   speed: number, crosshatch: boolean, includeNadir: boolean, overshootM: number,
 *   tieLine: boolean, tieEveryM: number|null, tieCorners?: boolean, bufferM?: number,
 *   reachM?: number,
 *   photoMode: string, waypointStops: string, lineChangeS: number|null,
 *   coreMarks?: boolean, coreBreakM?: number|null, minPhotoStepM: number}} PlanOptions
 */

/**
 * O que a divisão em células lê dos parâmetros (cellDivision).
 * @typedef {{passes: number, stopEveryM: number, fixedS: number, lineSurvey: boolean,
 *   planOpts: PlanOptions}} DivisionOptions
 */

/**
 * O voo de um quadrado, para o lado que cabe numa bateria (squareSideWithBaseTransit).
 * @typedef {{speed: number, spacingM: number, passes: number, stopEveryM: number,
 *   overshootM: number, tieLine: boolean, bufferPct: number, bufferM?: number,
 *   tieEveryM: number|null, lineChangeS: number|null, fixedS: number}} SquareOptions
 */

/**
 * O voo de calibração do magnetómetro (calibrationFor).
 * @typedef {{magCalibration: boolean, magCalPlaced: boolean, magCalLon: number,
 *   magCalLat: number, magCalFromPoint: boolean, magCalSideM: number, magCalHeightM: number, altitude: number,
 *   angle: number}} CalibrationOptions
 */

/**
 * O que a exportação escreve dos parâmetros (buildAreaExport).
 * @typedef {{spacingM: number, photoMode: string, sensorType: string, altitude: number,
 *   speed: number, photoIntervalM: number|null, photoStepM: number|null, triggerMode: string, gimbalPitch: number,
 *   crosshatch: boolean, includeNadir: boolean, tieLine: boolean, waypointStops: string,
 *   fixedHeadingDeg: number|null, coordinatedTurnM: number|null,
 *   smartOblique?: {pitch: number, frontPct: number, sidePct: number, direction: number},
 *   coordinatedCornerM: number|null, frontOverlapPct: number, lineChangeS: number|null}} ExportOptions
 */

/**
 * @typedef {object} AreaOptions
 * @property {PlanOptions} plan
 * @property {DivisionOptions} division
 * @property {SquareOptions} square
 * @property {CalibrationOptions} calibration
 * @property {{overlapLines: number, tiePerBlock: boolean}} repeats o que se repete
 *   entre voos (a sobreposição do magnetómetro)
 * @property {ExportOptions} export
 * @property {boolean} lineSurvey sensor voado por linhas (magnetómetro)
 * @property {boolean} reciprocal à cabeça, duas linhas também ao contrário (#147)
 * @property {number} overheadS tempo fixo de cada voo (s)
 */

/**
 * As opções de cada etapa.
 * @param {Record<string, any>} params os parâmetros do sensor (sensorParams)
 * @param {{sensor: any, spacingM: number, intervalM: number|null, speed: number,
 *   pace?: import('../photoPace.js').PhotoPace|null}} o `pace`: o passo entre fotos que se obtém
 * @returns {AreaOptions}
 */
export function areaOptions(params, { sensor, spacingM, intervalM, speed, pace = null }) {
  const lineSurvey = isLineSurvey(sensor.type)
  // modelo de tempo do sensor: com um magnetómetro, o medido (segundos por
  // mudança de linha e tempo fixo por voo); com os outros, o das inversões
  const { lineChangeS, overheadS } = timeModelFor(params, sensor.type)
  const crosshatch = Boolean(params.crosshatch)
  const includeNadir = Boolean(params.crosshatch && params.includeNadir)
  const passes = crosshatch ? (includeNadir ? 3 : 2) : 1
  const overshootM = Math.max(0, params.overshoot || 0)
  const tieLine = Boolean(params.tieLine)
  const tieEveryM = params.tieEveryM ?? null
  // B: disparo por waypoint só com câmara e intervalo válido; com LiDAR ou
  // sem óptica o plano fica no modo distância (e a opção não aparece)
  const photoMode =
    sensor.type === 'camera' && params.triggerMode === 'waypoint' && intervalM > 0
      ? 'waypoint'
      : 'distance'
  // foto por waypoint com paragem em todos: uma paragem a cada intervalo
  const stopEveryM = params.waypointStops === 'all' && photoMode === 'waypoint' ? intervalM : 0
  /** @type {PlanOptions} */
  const plan = {
    spacingM,
    angleDeg: params.angle,
    bufferPct: params.bufferPct,
    photoIntervalM: intervalM ?? 0,
    speed,
    crosshatch,
    includeNadir,
    overshootM,
    tieLine,
    tieEveryM,
    ...(params.tieCorners === false ? { tieCorners: false } : {}),
    ...(params.bufferM > 0 ? { bufferM: params.bufferM } : {}),
    ...(params.obliqueReachM > 0 ? { reachM: params.obliqueReachM } : {}),
    photoMode,
    waypointStops: params.waypointStops,
    lineChangeS,
    minPhotoStepM: photoMode === 'waypoint' ? (pace?.minStepM ?? 0) : 0,
    // a L3: os extremos úteis de cada linha, para a gravação da nuvem
    ...(params.pcCoreMarks ? { coreMarks: true, coreBreakM: params.pcBreakM ?? null } : {}),
  }
  return {
    plan,
    division: {
      passes,
      stopEveryM,
      fixedS: overheadS,
      lineSurvey,
      planOpts: plan,
    },
    square: {
      speed,
      spacingM,
      passes,
      stopEveryM,
      overshootM,
      tieLine,
      bufferPct: Math.max(0, params.bufferPct || 0),
      // a margem em metros alarga só as células do bordo, e de um lado
      ...(params.bufferM > 0 ? { bufferM: params.bufferM / 2 } : {}),
      ...(params.obliqueReachM > 0 ? { bufferM: params.obliqueReachM } : {}),
      tieEveryM,
      lineChangeS,
      fixedS: overheadS,
    },
    calibration: {
      magCalibration: params.magCalibration,
      magCalPlaced: params.magCalPlaced,
      magCalLon: params.magCalLon,
      magCalLat: params.magCalLat,
      magCalFromPoint: params.magCalFromPoint,
      magCalSideM: params.magCalSideM,
      magCalHeightM: params.magCalHeightM,
      altitude: params.altitude,
      // a figura segue o rumo das linhas
      angle: params.angle,
    },
    repeats: repeatsFor(params, sensor.type),
    export: {
      spacingM,
      photoMode,
      sensorType: sensor.type,
      altitude: params.altitude,
      speed,
      photoIntervalM: intervalM,
      // o passo que se obtém, por distância ou por tempo (seamShots)
      photoStepM: photoMode === 'waypoint' ? null : (pace?.stepM ?? null),
      triggerMode: params.triggerMode,
      gimbalPitch: params.gimbalPitch,
      crosshatch: params.crosshatch,
      includeNadir: params.includeNadir,
      tieLine: params.tieLine,
      waypointStops: params.waypointStops,
      // rumo fixo na grelha (null = segue a rota)
      fixedHeadingDeg: params.headingMode === 'fixed' ? params.headingDeg : null,
      // magnetómetro: curvas coordenadas, como no ficheiro que voou, e a
      // duração do modelo medido
      coordinatedTurnM: lineSurvey ? MAG_TURN_DAMPING_M : pointCloudTurnM(sensor),
      coordinatedCornerM: lineSurvey ? magCornerDampingM(params.overshoot) : null,
      frontOverlapPct: params.frontOverlap,
      lineChangeS,
      ...(params.smartOblique
        ? {
            smartOblique: {
              pitch: params.smartObliquePitch,
              frontPct: params.frontOverlap,
              sidePct: params.sideOverlap,
              direction: params.angle,
            },
          }
        : {}),
    },
    lineSurvey,
    reciprocal: Boolean(isMagnetometer(sensor.type) && params.magReciprocal),
    overheadS,
  }
}
