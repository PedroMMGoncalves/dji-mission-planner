/**
 * O que o ficheiro leva, por tipo de sensor: a fonte do que o relatório, a ficha de
 * campo e a checklist dizem dos parâmetros. Uma fotografia tem sobreposições, GSD e
 * disparo; um LiDAR, o espaçamento e, na L3, a aquisição (pulsos, retornos, varrimento,
 * fotos e calibração do IMU); um levantamento por linhas, o espaçamento, o controlo, a
 * amostragem e o corte dos extremos. Os valores são os que se escrevem, e não os
 * pedidos: o intervalo cortado à décima e a sobreposição que daí sai. Lógica pura.
 */
import { sensorCaps, sensorControls } from '../data/sensorTypes.js'
import { magToleranceM } from './magHeights.js'
import { calibrationFor } from './magnetometer.js'
import { pointCloudPhotos } from './pointCloud.js'

const fin = (v) => typeof v === 'number' && Number.isFinite(v)
/** @param {any} v */
const count = (v) => Math.max(0, Math.floor(Number(v) || 0))
/** A sobreposição (%) de duas pegadas de `sizeM` a `stepM` uma da outra. */
const overlap = (stepM, sizeM) =>
  fin(stepM) && fin(sizeM) && sizeM > 0 ? Math.max(0, 100 * (1 - stepM / sizeM)) : null

/**
 * @typedef {{altitudeM: number, speedMS: number, spacingM: number|null,
 *   followM: number|null}} CommonSpec `followM`: a tolerância do seguimento de terreno,
 *   null sem ele
 */

/**
 * O disparo da câmara: o modo e o passo entre fotos (m), o do ficheiro ou, quando a
 * câmara não o acompanha, o que ela dá (photoPace).
 */
function photoTrigger(params, trigger, pace, speed) {
  const stepM = pace?.stepM ?? trigger?.writtenM
  if (!fin(stepM) || !(stepM > 0)) return null
  const mode = params.triggerMode ?? 'distance'
  const limited = Boolean(pace?.limited)
  const written = limited ? null : (trigger?.seconds ?? null)
  return { mode, stepM, seconds: mode === 'time' ? (written ?? stepM / speed) : null, limited }
}

/**
 * @param {object} o
 * @param {any} o.sensor resolveSensor
 * @param {any} [o.payload] o do catálogo (a cadência do registador, o FOV do LiDAR)
 * @param {any} [o.acquisition] lidarAcquisition, com a L3
 * @param {Record<string, any>} o.params os parâmetros que se voam (effectiveParams)
 * @param {number} o.speed velocidade efectiva (m/s)
 * @param {number|null} [o.spacingM]
 * @param {{across: number|null, along: number|null}|null} [o.footprint]
 * @param {{writtenM: number|null, seconds?: number|null}|null} [o.trigger] triggerInterval
 * @param {import('./photoPace.js').PhotoPace|null} [o.pace] o passo que a câmara dá (areaPace)
 * @param {number|null} [o.gsdCm]
 * @param {{enabled?: boolean, tolerance?: number}|null} [o.terrainFollow]
 * @param {number} [o.midCalibrations] as do IMU a meio das linhas (midLineCalibrations)
 */
export function planSpec({
  sensor,
  payload = null,
  acquisition = null,
  params,
  speed,
  spacingM = null,
  footprint = null,
  trigger = null,
  pace = null,
  gsdCm = null,
  terrainFollow = null,
  midCalibrations = 0,
}) {
  /** @type {CommonSpec} */
  const common = {
    altitudeM: params.altitude,
    speedMS: speed,
    spacingM: fin(spacingM) ? spacingM : null,
    followM: terrainFollow?.enabled ? Number(terrainFollow.tolerance) || 0 : null,
  }
  if (sensorCaps(sensor?.type).lineSurvey) {
    const cal = calibrationFor(params, sensor.type)
    const sampleHz = payload?.sampleHz ?? null
    return {
      kind: /** @type {const} */ ('lines'),
      ...common,
      // a tolerância com que a rota se fez, que a esta altura é mais apertada do que a pedida
      followM:
        common.followM == null
          ? null
          : magToleranceM(common.followM, {
              altitudeM: params.altitude,
              spacingM: common.spacingM,
            }),
      sampleHz,
      // de quantos em quantos metros há uma medida ao longo da linha
      sampleM: sampleHz > 0 && speed > 0 ? speed / sampleHz : null,
      controlEveryM: params.tieLine && fin(params.tieEveryM) ? params.tieEveryM : null,
      overlapLines: count(params.magOverlapLines),
      reciprocal: Boolean(params.magReciprocal),
      cutS: Number(params.magCutS) || 0,
      overshootM: Number(params.overshoot) || 0,
      marginM: fin(params.bufferM) && params.bufferM > 0 ? params.bufferM : null,
      calibration: cal ? { sideM: Number(params.magCalSideM) || 150, heightM: cal.heightM } : null,
      // desligada, ou por marcar no mapa: a missão sai sem ela
      calibrationOff: !params.magCalibration,
    }
  }
  // sem gimbal que o ficheiro rode (Mapper+) não há inclinação a dizer
  const gimbalDeg =
    sensorControls(sensor).hasGimbal && fin(params.gimbalPitch) ? params.gimbalPitch : null
  if (sensor?.type === 'lidar') {
    const photos =
      acquisition && sensor.pointCloud
        ? pointCloudPhotos({
            altitudeM: params.altitude,
            speed,
            frontOverlapPct: params.frontOverlap,
          })
        : null
    return {
      kind: /** @type {const} */ ('lidar'),
      ...common,
      sidePct: overlap(common.spacingM, footprint?.across) ?? params.sideOverlap ?? null,
      gimbalDeg,
      // só quando não é o do sensor: o KMZ não o leva, e sem ele a faixa não se percebe
      fov:
        fin(payload?.fov) && sensor.fov < payload.fov
          ? { workDeg: sensor.fov, fullDeg: payload.fov }
          : null,
      acquisition:
        acquisition && sensor.pointCloud
          ? {
              rateKhz: acquisition.rateKhz,
              returns: acquisition.returns,
              scanMode: acquisition.scanMode,
              photoSize: acquisition.photoSize,
              photoEveryS: photos?.intervalS ?? null,
              photoFrontPct: photos?.overlapPct ?? null,
              imu: acquisition.imuCalibration ? (sensor.pointCloud.calibration ?? null) : null,
              imuMid: acquisition.imuCalibration ? midCalibrations : 0,
            }
          : null,
    }
  }
  const shot = photoTrigger(params, trigger, pace, speed)
  return {
    kind: /** @type {const} */ ('photo'),
    ...common,
    frontPct: (shot && overlap(shot.stepM, footprint?.along)) ?? params.frontOverlap ?? null,
    sidePct: overlap(common.spacingM, footprint?.across) ?? params.sideOverlap ?? null,
    gsdCm: fin(gsdCm) ? gsdCm : null,
    trigger: shot,
    gimbalDeg,
    crosshatch: Boolean(params.crosshatch),
    nadirPass: Boolean(params.crosshatch && params.includeNadir),
  }
}
