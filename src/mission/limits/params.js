/**
 * Limites dos campos: parâmetros de voo, equipamento e modelos.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [conforme o campo] Limites dos parâmetros numéricos de voo (M3-C9): o campo
 * recorta o que se escreve e `setParam` é o guarda de fundo. A velocidade tem
 * os limites da aeronave (App).
 */
export const PARAM_LIMITS = {
  altitude: [5, 1500],
  frontOverlap: [10, 95],
  sideOverlap: [10, 95],
  angle: [0, 359],
  bufferPct: [0, 50],
  manualSpacing: [1, 2000],
  // a especificação só pede > 0 (actionTriggerParam); 0,5 m é o mínimo da
  // DJI entre waypoints seguidos, que vale para a foto por waypoint
  manualIntervalM: [0.5, 1000],
  manualIntervalS: [0.1, 60],
  overshoot: [0, 300],
  gimbalPitch: [-90, 45],
  // a DJI dá dois intervalos para a P1, −45° a −90° e −60° a −90°; as rotas do Pilot 2 no
  // M400 trazem −45°. Perto do prumo as cinco direcções seriam a mesma
  smartObliquePitch: [-75, -45],
  headingDeg: [0, 359],
  magCutS: [0, 30],
  magLineChangeS: [0, 300],
  magOverheadMin: [0, 30],
  magGroundMin: [0, 30],
  magMinSourceM: [1, 2000],
  magStrikeDeg: [0, 179],
  magControlEvery: [0, 50],
  magOverlapLines: [0, 5],
  magMarginM: [0, 1000],
  magCalSideM: [40, 1000],
  magCalHeightM: [5, 1500],
}

/** [conforme o campo] Campos da Configuração. */
export const EQUIPMENT_LIMITS = {
  vlosM: { min: 50, max: 5000 },
  usefulMin: { min: 1, max: 120 },
  count: { min: 0, max: 999 },
  recharged: { min: 0, max: 999 },
  zoneRadiusM: { min: 0, max: 500 },
  zoneMaxReliefM: { min: 1, max: 100 },
  maxFlightsPerBase: { min: 0, max: 50 },
  eyeHeightM: { min: 1, max: 5 },
  antennaHeightM: { min: 1, max: 5 },
}

/** [m] Alcance visual de uma aeronave sem valor próprio. */
export const GENERIC_VLOS_M = 500

/**
 * [fracção] Fracção da duração nominal (DJI) tomada como útil quando não há
 * dados de campo.
 */
export const GENERIC_USEFUL_FRACTION = 0.6

/** [min] Tempo útil sem duração nominal. */
export const FALLBACK_USEFUL_MIN = 15

/**
 * [conforme o campo] Os números da divisão que um modelo leva, com os limites
 * dos campos do painel.
 */
export const SPLIT_LIMITS = {
  blockLengthM: [200, 10000],
  maxAreaHa: [0.5, 100000],
  maxSide: [100, 5000],
  tileSize: [50, 5000],
}

/** [m] Tolerância do relevo guardada num modelo. @type {[number, number]} */
export const TOLERANCE_LIMITS = [1, 20]

/**
 * [°] Abertura de um sensor: corte do feixe, no mínimo, e sensor próprio, no
 * máximo.
 * @type {[number, number]}
 */
export const FOV_LIMITS_DEG = [5, 179]

/**
 * [bytes] Um modelo tem uns 2 kB: um ficheiro maior do que isto não é de
 * modelos.
 */
export const MAX_TEMPLATES_BYTES = 1024 * 1024

/** [modelos] Modelos guardados, no máximo. */
export const MAX_TEMPLATES = 200

/** [caracteres] Nome de um modelo, no máximo. */
export const MAX_NAME_LENGTH = 60
