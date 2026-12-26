/**
 * Alcance visual, bacias de visão e ligação rádio.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [m] O raio de voo mais pequeno a que se corta: duas linhas com 100 m úteis,
 * o seu prolongamento e o seu troço de controlo. Com um alcance visual mais
 * curto do que isto (mais a zona) há voos que não se vêem inteiros, e o cartão
 * da divisão e o preflight dizem-no (flightsOutOfSight).
 */
export const MIN_FLIGHT_RADIUS_M = 150

/** [m] Tolerância numérica nas comparações de distância e desnível. */
export const ZONE_EPS_M = 1e-6

/** [m] Folga numérica. */
export const SIGHT_EPS_M = 1e-3

/** [m] Um vértice a menos disto do contorno da área está nele. */
export const CONTOUR_NEAR_M = 0.5

/** [m] Uma zona de descolagem mais pequena do que isto não se propõe. */
export const MIN_ZONE_RADIUS_M = 10

/** [m] Folga antes de um voo contar como fora do alcance visual. */
export const OUT_OF_SIGHT_TOL_M = 1

/** [m] Altura dos olhos do operador acima do relevo na base. */
export const DEFAULT_EYE_HEIGHT_M = 1.7

/** [m] Altura da antena do comando acima do chão na base. */
export const DEFAULT_ANTENNA_HEIGHT_M = 1.5

/** [m] Passo da grelha de pontos do bloco. */
export const DEFAULT_GRID_STEP_M = 25

/** [m] Passo de amostragem do relevo ao longo de cada linha de vista. */
export const DEFAULT_LOS_STEP_M = 10

/** [m] Passo mínimo de amostragem, mesmo com MDS muito finos. */
export const VIEW_MIN_STEP_M = 1

/** [m] Tolerância nas comparações de distância. */
export const VIEW_EPS_M = 1e-6

/** [coeficiente] Coeficiente de refracção atmosférica normal. */
export const REFRACTION_K = 0.13

/**
 * [GHz] Frequência do rádio para a zona de Fresnel: 2,4 GHz, a banda mais
 * exigente do OcuSync.
 */
export const RADIO_FREQ_GHZ = 2.4

/**
 * [fracção] Fracção da primeira zona de Fresnel que tem de ficar livre (60 %,
 * a regra habitual).
 */
export const FRESNEL_FRACTION = 0.6

/**
 * [m] Raio à volta do olho sem vegetação somada: a clareira onde o operador
 * está.
 */
export const DEFAULT_OBSTACLE_CLEAR_M = 30

/** [m] Vegetação e obstáculos a somar ao relevo: limites. */
export const OBSTACLE_LIMITS_M = { min: 0, max: 60 }

/**
 * [anéis] Olho no melhor ponto da zona: anéis e direcções do leque de pontos.
 */
export const EYE_ZONE_RINGS = 3

/** [direcções] Procura do olho na zona: direcções por anel. */
export const EYE_ZONE_DIRS = 12

/**
 * [m] Bacias grosseiras da procura do olho: grelha e passo ao longo da linha.
 */
export const EYE_SEARCH_GRID_M = 60

/** [m] Procura do olho: passo do relevo ao longo da linha. */
export const EYE_SEARCH_STEP_M = 20

/** [m] Abaixo disto, o olho conta como no ponto da base. */
export const EYE_SHIFT_MIN_M = 5

/**
 * [fracção] Fracção de um bloco atrás do relevo, vista da base — ou à vista
 * mas com o rádio em risco (zona de Fresnel) — a partir da qual o preflight
 * avisa (abaixo dela, e acima de zero, é uma nota).
 */
export const VIEWSHED_WARN_FRAC = 0.05
