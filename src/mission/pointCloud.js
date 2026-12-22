/**
 * O que um LiDAR que grava a nuvem de pontos (a Zenmuse L3 no Matrice 400)
 * impõe ao plano e ao tempo, tal como o Pilot 2 escreve a rota (#77): a
 * calibração do IMU no início da primeira linha e no fim da última, a
 * paragem nos extremos e no início e fim útil de cada linha (os vértices
 * que o seguimento de terreno acrescenta passam-se sem parar) e o
 * prolongamento recto de cada linha.
 * Lógica pura, sem React.
 */
import { LINE_CALIBRATION_M, turnCostS } from '../utils/geo.js'

/** Calibrações do IMU em cada voo: no início da primeira linha e no fim da última. */
export const CALIBRATIONS_PER_FLIGHT = 2

/**
 * O maior troço de uma linha sem calibração do IMU (s). Nos dois ficheiros do
 * Pilot 2 com linhas longas num só troço (#156), uma linha de 256 s leva uma
 * calibração a meio e as de 549 a 665 s levam duas, a passos iguais: o maior
 * troço que ficou tem 222 s, e o limite está entre 222 e 256 s. Usa-se o lado
 * que calibra mais. Nas rotas que seguem um modelo do terreno (linhas até
 * 277 s, partidas em muitos waypoints) o Pilot 2 não calibra a meio.
 */
export const PC_MAX_LINE_S = 225

/** A calibração a meio de uma linha: uma passagem, e não as três dos extremos. */
export const PC_LINE_CALIBRATION = { times: 1, distanceM: LINE_CALIBRATION_M }

/**
 * Amortecimento das curvas sem calibração do IMU (m), o dos ficheiros do
 * Pilot 2 (#150): a rota deixa de parar nos extremos das linhas.
 */
export const PC_TURN_DAMPING_M = 10

/** Intervalo mínimo entre fotos RGB da L3 (s), o mais curto visto nos ficheiros. */
export const PC_MIN_SHOOT_S = 2.00099945068359

/** Pegada de uma foto da L3 no sentido do voo, em alturas de voo. */
const PC_PHOTO_FOOTPRINT = 0.82214

/**
 * As fotos RGB da L3 como o Pilot 2 as programa: o intervalo que dá a
 * sobreposição frontal pedida, (1 − s) × pegada / velocidade, confirmado em
 * 21 rotas (#152), e nunca menos do que PC_MIN_SHOOT_S. Quando esse mínimo
 * manda, a sobreposição fica abaixo da pedida (`short`) e `maxSpeed` é a
 * velocidade que a daria.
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
    maxSpeed: stepM / PC_MIN_SHOOT_S,
    // meio ponto de folga, para o arredondamento da velocidade
    short: overlapPct < frontOverlapPct - 0.5,
  }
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
