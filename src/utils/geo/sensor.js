// O sensor: a pegada, o GSD, o espaçamento, a densidade LiDAR e o intervalo das fotos.
import { sensorCaps } from '../../data/sensorTypes.js'
import { GSD_MIN_PITCH_DEG } from '../../mission/limits/preflight.js'

/**
 * Normalises the selected payload into a single "sensor" object:
 * { type: 'camera'|'lidar', sensorWidth, sensorHeight, focalLength, imageWidth, fov }
 * Catalog payloads carry their own optics/beam geometry; the CUSTOM payload
 * (type 'custom') reads them from the user-edited customSensor instead. A
 * lidar payload flies with its working FOV (effectiveFov) when one is set.
 */
export function resolveSensor(payload, customSensor) {
  if (payload.type === 'camera') {
    return {
      type: 'camera',
      sensorWidth: payload.sensorWidth,
      sensorHeight: payload.sensorHeight,
      focalLength: payload.focalLength,
      imageWidth: payload.imageWidth,
    }
  }
  if (payload.type === 'lidar') {
    // um LiDAR que grava a nuvem de pontos (a L3) leva a calibração do IMU,
    // que muda a forma da rota e o tempo de cada voo (sensorParams)
    return payload.pointCloud
      ? {
          type: 'lidar',
          fov: payload.effectiveFov ?? payload.fov,
          pointCloud: {
            imuCalibration: payload.imuCalibration !== false,
            calibration: payload.acquisition?.wpml?.calibration ?? null,
            lineExtensionM: payload.acquisition?.wpml?.lineExtensionM ?? 0,
          },
        }
      : { type: 'lidar', fov: payload.effectiveFov ?? payload.fov }
  }
  // sem óptica nem feixe: as linhas espaçam-se à mão
  if (sensorCaps(payload.type).noOptics) return { type: payload.type }
  if (customSensor.mode === 'lidar') {
    return { type: 'lidar', fov: customSensor.fov }
  }
  return {
    type: 'camera',
    sensorWidth: customSensor.sensorWidth,
    sensorHeight: customSensor.sensorHeight,
    focalLength: customSensor.focalLength,
    imageWidth: customSensor.imageWidth,
  }
}

/**
 * Pegada no chão (footprint) a uma dada altitude AGL.
 *
 * Câmara (modelo pin-hole):
 *   largura no chão = altitude × (dimensão do sensor / distância focal)
 *   - across = transversal à direção de voo (usa a largura do sensor)
 *   - along  = na direção de voo (usa a altura do sensor)
 *
 * LiDAR (por FOV): faixa = 2 × altitude × tan(FOV/2); não existe "along".
 */
export function computeFootprint(sensor, altitude) {
  // um sensor geofísico não tem pegada: o espaçamento é o escrito pelo operador
  if (sensorCaps(sensor.type).noOptics) return { across: null, along: null }
  if (sensor.type === 'lidar') {
    const fovRad = (sensor.fov * Math.PI) / 180
    return { across: 2 * altitude * Math.tan(fovRad / 2), along: null }
  }
  return {
    across: (altitude * sensor.sensorWidth) / sensor.focalLength,
    along: (altitude * sensor.sensorHeight) / sensor.focalLength,
  }
}

/**
 * GSD em cm/píxel (apenas câmaras). Com gimbal oblíquo o alcance ao centro
 * do quadro é o inclinado — altitude / sin(|pitch|) — pelo que a −60° o GSD
 * real é ~15% pior do que o nadir (R2.4). Abaixo de 20° de |pitch| o
 * conceito de GSD deixa de ser útil (quase-horizonte): devolve null e a
 * interface mostra n/a. O espaçamento e o intervalo de disparo continuam
 * nadir-based — decisão deliberada, documentada no cálculo do espaçamento.
 */
export function computeGSD(sensor, altitude, gimbalPitchDeg = -90) {
  if (sensor.type !== 'camera' || !sensor.imageWidth) return null
  const absPitch = Math.abs(gimbalPitchDeg)
  if (absPitch < GSD_MIN_PITCH_DEG) return null
  const slantRange = altitude / Math.sin((Math.min(90, absPitch) * Math.PI) / 180)
  return (sensor.sensorWidth * slantRange * 100) / (sensor.focalLength * sensor.imageWidth)
}

/** Distância entre faixas a partir da pegada transversal e da sobreposição lateral. */
export function lineSpacing(footprintAcross, sideOverlapPct) {
  return footprintAcross * (1 - sideOverlapPct / 100)
}

/**
 * Os impulsos por segundo que caem na faixa de trabalho. O sensor varre sempre o seu
 * ângulo todo: um FOV de trabalho mais estreito aproveita só a parte da faixa que fica
 * dentro dele, tan(trabalho/2) / tan(FOV/2), e os pontos de fora não contam. null sem taxa.
 * @param {{maxPrr?: number, fov?: number, effectiveFov?: number}|null|undefined} payload
 * @returns {number|null}
 */
export function workingPrr(payload) {
  if (!(payload?.maxPrr > 0)) return null
  const { maxPrr, fov, effectiveFov } = payload
  if (!(effectiveFov > 0) || !(effectiveFov < fov)) return maxPrr
  const tanHalf = (deg) => Math.tan((deg * Math.PI) / 360)
  return (maxPrr * tanHalf(effectiveFov)) / tanHalf(fov)
}

/**
 * LiDAR ground point density (T2.1), pts/m2:
 *   density = PRR / (speed x swath), PRR being the pulses inside the swath (workingPrr)
 * Use the single-return PRR as a conservative figure — multi-echo returns
 * raise it. In the side-overlap band two adjacent passes cover the same
 * ground, doubling the density. Returns { single, overlap } or null when
 * any input is missing/non-positive.
 *
 * `passes`: as grelhas voadas (lidarPasses): a média soma-as todas (#176), e
 * `minimum` é uma passagem de cada uma, o menos que um ponto do chão leva.
 */
export function lidarPointDensity({ prr, speed, swathM, spacingM = null, passes = 1 }) {
  if (!(prr > 0) || !(speed > 0) || !(swathM > 0)) return null
  const single = prr / (speed * swathM)
  // a média da área é PRR / (v · espaçamento): cada ponto do chão é varrido
  // por faixa/espaçamento passagens (M2-G11: a «dupla» entre parênteses só
  // coincide com a média a 50 % de sobreposição)
  const mean =
    Number.isFinite(spacingM) && spacingM > 0 ? (passes * prr) / (speed * spacingM) : null
  return { single, overlap: 2 * single, mean, minimum: passes * single }
}

/**
 * O intervalo de `minimum` sobre o relevo, [menor, maior] em pts/m², com a
 * faixa mais estreita e a mais larga medidas nele (`swathM`, lidarCoverage):
 * num vale a faixa abre e cada passagem rende menos. A média não entra: é a
 * mesma a qualquer altura. null sem faixas medidas.
 */
export function lidarMinimumRange({ prr, speed, swathM, params }) {
  if (!(swathM?.[0] > 0)) return null
  const at = (m) => lidarPointDensity({ prr, speed, swathM: m, passes: lidarPasses(params) })
  const [low, high] = [at(swathM[1]), at(swathM[0])]
  return low && high ? [low.minimum, high.minimum] : null
}

/**
 * Quantas vezes o LiDAR passa sobre a área: a dupla grelha são duas, e a
 * passagem nadir é uma terceira igual à primeira — o feixe aponta sempre a
 * pique, e o que ela dá são mais pontos.
 */
export const lidarPasses = (params) => (params?.crosshatch ? (params.includeNadir ? 3 : 2) : 1)

/** Distância entre disparos a partir da pegada longitudinal e da sobreposição frontal. */
export function photoInterval(footprintAlong, frontOverlapPct) {
  if (footprintAlong == null) return null
  return footprintAlong * (1 - frontOverlapPct / 100)
}
