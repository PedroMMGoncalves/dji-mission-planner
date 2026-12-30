/**
 * O que um LiDAR que grava a nuvem de pontos (a Zenmuse L3 no Matrice 400)
 * impõe ao plano e ao tempo, tal como o Pilot 2 escreve a rota (#77): a
 * calibração do IMU no início da primeira linha e no fim da última, a
 * paragem nos extremos e no início e fim útil de cada linha (os vértices
 * que o seguimento de terreno acrescenta passam-se sem parar) e o
 * prolongamento recto de cada linha.
 * Lógica pura, sem React.
 */
import { LINE_CALIBRATION_M, legM, turnCostS } from '../utils/geo.js'
import { PARAM_LIMITS } from './defaults.js'
import {
  CALIBRATIONS_PER_FLIGHT,
  PC_MAX_LINE_S,
  PC_TURN_DAMPING_M,
  PC_MIN_SHOOT_S,
  PC_PHOTO_FOOTPRINT,
  PC_SHORT_TOL_PCT,
} from './limits/lidar.js'

export {
  CALIBRATIONS_PER_FLIGHT,
  PC_MAX_LINE_S,
  PC_TURN_DAMPING_M,
  PC_MIN_SHOOT_S,
} from './limits/lidar.js'

/** A calibração a meio de uma linha: uma passagem, e não as três dos extremos. */
export const PC_LINE_CALIBRATION = { times: 1, distanceM: LINE_CALIBRATION_M }

/**
 * As fotos RGB da L3 como o Pilot 2 as programa: o intervalo que dá a
 * sobreposição frontal pedida, (1 − s) × pegada / velocidade, confirmado em
 * 21 rotas (#152), e nunca menos do que PC_MIN_SHOOT_S. Quando esse mínimo
 * manda, a sobreposição fica abaixo da pedida (`short`) e `maxSpeed` é a
 * velocidade mais alta com que não fica, com a mesma folga de PC_SHORT_TOL_PCT: a
 * sobreposição que ela dá é a pedida, arredondada à unidade.
 * @param {{altitudeM: number, speed: number, frontOverlapPct: number}} o
 * @returns {{intervalS: number, overlapPct: number, maxSpeed: number, short: boolean}|null}
 */
export function pointCloudPhotos({ altitudeM, speed, frontOverlapPct }) {
  if (!(altitudeM > 0) || !(speed > 0) || !Number.isFinite(frontOverlapPct)) return null
  if (frontOverlapPct < 0 || frontOverlapPct >= 100) return null
  const footprintM = PC_PHOTO_FOOTPRINT * altitudeM
  const stepM = footprintM * (1 - frontOverlapPct / 100)
  const intervalS = Math.max(PC_MIN_SHOOT_S, stepM / speed)
  const overlapPct = Math.max(0, 100 * (1 - (intervalS * speed) / footprintM))
  return {
    intervalS,
    overlapPct,
    maxSpeed:
      (footprintM * (1 - Math.max(0, frontOverlapPct - PC_SHORT_TOL_PCT) / 100)) / PC_MIN_SHOOT_S,
    // meio ponto de folga, para o arredondamento da velocidade
    short: overlapPct < frontOverlapPct - PC_SHORT_TOL_PCT,
  }
}

/** À décima, para baixo: a sobreposição chega mesmo. */
export const photoSpeedDown = (/** @type {number} */ v) => Math.floor(v * 10) / 10

/**
 * A velocidade que dá a sobreposição pedida às fotografias da L3: a mais alta com que ela
 * ainda sai, dentro da aeronave.
 * @param {{altitude: number, frontOverlap: number}} params
 * @param {{min: number, max: number}} range
 * @returns {number|null}
 */
export function photoSpeed({ altitude, frontOverlap }, { min, max }) {
  const photos = pointCloudPhotos({
    altitudeM: altitude,
    speed: min,
    frontOverlapPct: frontOverlap,
  })
  return photos && Math.min(max, Math.max(min, photoSpeedDown(photos.maxSpeed)))
}

/**
 * A sobreposição que uma velocidade dá às fotografias da L3, com o intervalo mínimo entre
 * elas (%, inteira).
 * @param {{altitude: number, speed: number}} params
 * @returns {number|null}
 */
export function photoOverlap({ altitude, speed }) {
  // a 95 % o intervalo é sempre o mínimo, ou fica-se por esses 95
  const most = PARAM_LIMITS.frontOverlap[1]
  const photos = pointCloudPhotos({ altitudeM: altitude, speed, frontOverlapPct: most })
  return photos && Math.round(photos.overlapPct)
}

/**
 * Os parâmetros `next` com a velocidade e a sobreposição das fotografias da L3 de acordo uma
 * com a outra: escolher uma calcula a outra. Mudar a altura mantém a sobreposição e recalcula a
 * velocidade, se a de agora era a calculada ou deixou de chegar.
 * @template {{altitude: number, frontOverlap: number, speed: number}} P
 * @param {P} now os de antes
 * @param {P} next já com `patch`
 * @param {Record<string, any>} patch
 * @param {{min: number, max: number}} range as velocidades da aeronave
 * @returns {P}
 */
export function linkPhotoSpeed(now, next, patch, range) {
  const [bySpeed, byOverlap] = ['speed' in patch, 'frontOverlap' in patch]
  if (bySpeed && byOverlap) return next
  if (bySpeed) return { ...next, frontOverlap: photoOverlap(next) ?? next.frontOverlap }
  const speed = photoSpeed(next, range)
  if (speed == null) return next
  const follows =
    'altitude' in patch && (photoSpeed(now, range) === now.speed || next.speed > speed)
  return byOverlap || follows ? { ...next, speed } : next
}

/**
 * As curvas de uma rota da L3: coordenadas sem a calibração do IMU, null
 * (paragens) com ela.
 * @param {{pointCloud?: {imuCalibration?: boolean}|null}|null|undefined} sensor
 * @returns {number|null}
 */
export function pointCloudTurnM(sensor) {
  return sensor?.pointCloud?.imuCalibration === false ? PC_TURN_DAMPING_M : null
}

/**
 * Tempo de uma calibração do IMU (`aircraftCalibration`): `times`
 * passagens de ida e volta de `distanceM`, com uma inversão em cada ponta.
 * DEDUZIDO do modelo das inversões, não medido: na rota de referência do
 * Pilot 2 (6,16 m/s) dá 51 s por calibração, e o total da rota fica 2,5 %
 * abaixo do `wpml:duration` que o Pilot 2 escreveu.
 * @param {{times?: number, distanceM?: number}|null|undefined} cal
 * @param {number} speed m/s
 * @returns {number} segundos
 */
export function calibrationS(cal, speed) {
  const times = Number(cal?.times)
  const distanceM = Number(cal?.distanceM)
  if (!(speed > 0) || !(times > 0) || !(distanceM > 0)) return 0
  return times * ((2 * distanceM) / speed + 2 * turnCostS(speed))
}

/**
 * Os parâmetros de voo com um LiDAR que grava a nuvem de pontos: o
 * prolongamento nunca abaixo do da rota de referência (30 m), paragem nos
 * extremos e nos marcadores ('marks', passThroughFor), os extremos úteis de cada linha marcados para as
 * acções de gravação (`pcCoreMarks`), e o tempo das calibrações de cada
 * voo (`pcCalibrationS`, que o modelo de tempo conta como tempo fixo).
 * Sem calibração do IMU o Pilot 2 escreve outra rota (#150): dois waypoints
 * por linha, sem prolongamento, com curvas coordenadas em vez de paragens
 * (pointCloudTurnM) e a nuvem gravada de uma vez.
 * @param {Record<string, any>} params
 * @param {{imuCalibration?: boolean, calibration?: any, lineExtensionM?: number}} pc
 * @param {number} speed velocidade efectiva (m/s)
 * @returns {Record<string, any>}
 */
export function pointCloudParams(params, pc, speed) {
  if (pc?.imuCalibration === false)
    return {
      ...params,
      headingMode: 'route',
      waypointStops: 'corners',
      triggerMode: 'distance',
      pcCoreMarks: true,
      pcCalibrationS: 0,
    }
  const ext = Number(pc?.lineExtensionM) > 0 ? Number(pc.lineExtensionM) : 0
  return {
    ...params,
    // a faixa do LiDAR é a do rumo: com um rumo fixo ficava ao comprido
    headingMode: 'route',
    overshoot: Math.max(Number(params.overshoot) || 0, ext),
    waypointStops: 'marks',
    triggerMode: 'distance',
    pcCoreMarks: true,
    pcBreakM: speed > 0 ? PC_MAX_LINE_S * speed : null,
    pcCalibrationS: CALIBRATIONS_PER_FLIGHT * calibrationS(pc?.calibration, speed),
  }
}

/**
 * Quantas calibrações do IMU há a meio das linhas, na rota que se exporta: a do
 * seguimento de terreno, quando a há, e todos os voos somados (#156).
 * @param {{plan: any, blocks?: any[]|null, terrainResult?: any}} o
 * @returns {number}
 */
export function midLineCalibrations({ plan, blocks = null, terrainResult = null }) {
  const tf = terrainResult && !terrainResult.error ? terrainResult : null
  const routes = blocks?.length ? (tf?.blocks3 ?? blocks) : [tf?.perWaypoint ? tf : plan]
  return routes.flatMap((r) => r?.perWaypoint ?? []).filter((m) => m?.pointCloud === 'calibrate')
    .length
}

/**
 * Quantas fotografias RGB a L3 tira, voo a voo, com o que o ficheiro leva (startTimeLapse, em
 * exporters.js): uma a cada `everyS` segundos, do início ao fim útil de cada linha; sem a
 * calibração do IMU, do princípio ao fim das linhas de uma vez, com as curvas. As calibrações
 * a meio de uma linha não param as fotos, e contam.
 * @param {any[]} routes os voos, ou o plano inteiro: `{waypoints, perWaypoint, transit}`
 * @param {{everyS: number, speed: number, imu?: boolean}} o
 * @returns {number[]} as de cada voo
 */
export function lapsePhotoCounts(routes, { everyS, speed, imu = true }) {
  const shots = (s) => Math.floor((s + 1e-6) / everyS) + 1
  const stopS = calibrationS(PC_LINE_CALIBRATION, speed)
  return routes.map(({ waypoints, perWaypoint, transit }) => {
    const first = transit?.entry ?? 0
    const last = waypoints.length - 1 - (transit?.exit ?? 0)
    let total = 0
    /** @type {number|null} */
    let s = null
    for (let i = first; i <= last; i++) {
      const mark = perWaypoint?.[i]?.pointCloud
      if (s != null) {
        s += legM(waypoints[i - 1], waypoints[i]) / speed
        if (imu && mark === 'calibrate') s += stopS
      }
      if (s == null && (imu ? mark === 'start' : true)) s = 0
      else if (s != null && (imu ? mark === 'end' : i === last)) {
        total += shots(s)
        s = null
      }
    }
    return total
  })
}
