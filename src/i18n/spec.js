// O que o ficheiro leva, em texto (planSpec): a linha dos parâmetros da ficha de campo,
// do relatório e da checklist, e cada valor dela.
import { fileNumber } from '../utils/units.js'
import { heightRange, tCount } from './format.js'

/** @typedef {(key: string, vars?: Record<string, any>) => string} T */

const DASH = '—'
const trim = (v, d) => String(Number(v.toFixed(d)))
const pct = (v) => (Number.isFinite(v) ? String(Math.round(v)) : DASH)

/**
 * O disparo: «a cada 5.4 m», «a cada 3.2 s» ou «em cada waypoint, a 5.5 m»; com a câmara a
 * mandar (photoPace), é o passo que ela dá, e diz-se.
 * @param {T} t
 */
export function triggerSpecText(t, trigger) {
  if (!trigger) return DASH
  const text =
    trigger.mode === 'time'
      ? t('spec.trigger.time', { s: trigger.seconds.toFixed(1) })
      : t(trigger.mode === 'waypoint' ? 'spec.trigger.waypoint' : 'spec.trigger.distance', {
          m: trigger.stepM.toFixed(1),
        })
  return trigger.limited ? `${text} (${t('stats.intervalLimited')})` : text
}

/** A altura: sobre o terreno, com a tolerância, ou acima da descolagem. @param {T} t */
export const heightSpecText = (t, spec) =>
  spec.followM != null
    ? t('spec.heightFollow', { m: fileNumber(spec.altitudeM), tol: spec.followM })
    : t('spec.height', { m: fileNumber(spec.altitudeM) })

/**
 * O que se voa num separador que não é o da Área: passagens, níveis, linhas ou círculos.
 * @param {T} t
 */
export function shapeSpecText(t, shape) {
  const vars = {
    n: shape.count,
    d: Number.isFinite(shape.standoffM) ? trim(shape.standoffM, 1) : DASH,
    r: Number.isFinite(shape.radiusM) ? trim(shape.radiusM, 1) : DASH,
    range: Number.isFinite(shape.minM) ? heightRange(t, shape.minM, shape.maxM) : DASH,
  }
  return {
    face: () => tCount(t, 'spec.shape.face', shape.count, vars),
    orbit: () => tCount(t, 'spec.shape.orbit', shape.count, vars),
    corridor: () => tCount(t, 'spec.shape.corridor', shape.count, vars),
    circular: () => tCount(t, 'spec.shape.circular', shape.count, vars),
  }[shape.mode]()
}

/** As fotos RGB da L3. @param {T} t */
export const pcPhotoText = (t, a) =>
  t('spec.pcPhoto', {
    size: t(`cp.acq.photo.${a.photoSize}`),
    s: Number.isFinite(a.photoEveryS) ? a.photoEveryS.toFixed(1) : DASH,
    pct: pct(a.photoFrontPct),
  })

/** O FOV de trabalho do LiDAR, com o do sensor ao lado: «60° de 80°». @param {T} t */
export const fovText = (t, fov) => t('spec.fovOf', { d: trim(fov.workDeg, 1), full: fov.fullDeg })

/** A calibração do IMU no ficheiro, com as que há a meio das linhas longas. @param {T} t */
export const imuText = (t, a) => {
  if (!a.imu) return t('spec.imuOff')
  const ends = t('spec.imu', { n: a.imu.times, m: a.imu.distanceM })
  return a.imuMid > 0 ? `${ends}; ${tCount(t, 'spec.imuMid', a.imuMid, { n: a.imuMid })}` : ends
}

/** O voo de calibração do magnetómetro. @param {T} t */
export const calibrationSpecText = (t, spec) =>
  spec.calibration
    ? t('spec.cal', { side: spec.calibration.sideM, h: fileNumber(spec.calibration.heightM) })
    : t(spec.calibrationOff ? 'spec.calOff' : 'spec.calNoPoint')

/** O controlo: «a cada 150 m», ou nenhum. @param {T} t */
export const controlSpecText = (t, spec) =>
  spec.controlEveryM != null
    ? t('spec.controlEvery', { m: trim(spec.controlEveryM, 1) })
    : t('spec.controlNone')

/** As linhas que cada voo repete do anterior. @param {T} t */
export const overlapSpecText = (t, spec) =>
  spec.overlapLines > 0
    ? tCount(t, 'spec.overlapLines', spec.overlapLines, { n: spec.overlapLines })
    : t('spec.overlapNone')

/**
 * Os parâmetros numa linha, os do sensor: a que o piloto confere no Pilot 2.
 * @param {T} t
 * @param {any} spec planSpec
 */
export function specLine(t, spec) {
  if (!spec) return ''
  // na face e na órbita as alturas são as das passagens, contadas do chão do alvo
  const target = spec.shape && Number.isFinite(spec.shape.minM)
  const parts = [
    spec.shape ? shapeSpecText(t, spec.shape) : null,
    target ? null : heightSpecText(t, spec),
    t('spec.speed', { v: fileNumber(spec.speedMS) }),
    spec.spacingM != null ? t('spec.spacing', { m: spec.spacingM.toFixed(1) }) : null,
  ]
  // (o controlo é das linhas da área: um corredor não o tem)
  if (spec.kind === 'lines') {
    if (spec.spacingM != null && !spec.shape)
      parts.push(t('spec.control', { x: controlSpecText(t, spec) }))
  } else if (spec.kind === 'lidar') {
    parts.push(
      t('spec.side', { p: pct(spec.sidePct) }),
      spec.fov ? t('spec.fov', { x: fovText(t, spec.fov) }) : null,
    )
    const a = spec.acquisition
    if (a)
      parts.push(
        t('spec.rate', { khz: a.rateKhz }),
        tCount(t, 'spec.returns', a.returns, { n: a.returns }),
        t('spec.scan', { mode: t(`cp.acq.scan.${a.scanMode}`).toLowerCase() }),
        pcPhotoText(t, a),
        t('spec.imuIs', { x: imuText(t, a) }),
      )
  } else
    parts.push(
      spec.shape?.video
        ? t('spec.shape.video')
        : spec.sidePct == null && spec.shape
          ? t('spec.overlapFront', { f: pct(spec.frontPct) })
          : t('spec.overlap', { f: pct(spec.frontPct), s: pct(spec.sidePct) }),
      spec.gsdCm != null ? t('spec.gsd', { v: spec.gsdCm.toFixed(2) }) : null,
      spec.trigger ? triggerSpecText(t, spec.trigger) : null,
      spec.shape?.shots > 1 ? t('spec.shots', { n: spec.shape.shots }) : null,
      spec.gimbalDeg != null ? t('spec.gimbal', { d: Math.round(spec.gimbalDeg) }) : null,
      spec.obliqueDeg != null ? t('spec.oblique', { d: spec.obliqueDeg }) : null,
      spec.crosshatch ? t(spec.nadirPass ? 'spec.crossNadir' : 'spec.cross') : null,
    )
  return parts.filter(Boolean).join(' · ')
}

/**
 * A nota do «Plano de voo carregado e validado»: o que conferir, e com fotografias o mínimo
 * habitual das sobreposições.
 * @param {T} t
 */
export const planNoteText = (t, spec) =>
  t(spec.kind === 'photo' ? 'spec.planNotePhoto' : 'spec.planNote', { x: specLine(t, spec) })

/** O nome de cada tipo de divisão, o das opções do painel. @param {T} t */
export const splitNames = (t) => ({
  none: t('cp.split.modeNone'),
  area: t('cp.split.modeArea'),
  lines: t('cp.split.modeLines'),
  blocks: t('cp.split.modeBlocks'),
  battery: t('cp.split.modeBattery'),
  tiles: t('cp.split.modeTiles'),
})
