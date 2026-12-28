/**
 * Fachada, órbita, corredor e circular.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [conforme o campo] Campos da fachada. @type {Record<string, [number, number]>} */
export const FACE_LIMITS = {
  heightM: [2, 500],
  standoffM: [5, 200],
  verticalOverlapPct: [0, 95],
  horizontalOverlapPct: [0, 95],
  // o que um projecto pode trazer; o campo pára no alcance do gimbal montado
  gimbalPitch: [-120, 45],
  minClearanceM: [2, 100],
  speedMS: [1, 10],
  hoverS: [0, 60],
}

/**
 * [fracção] Fracção do afastamento abaixo da qual a linha afastada é recusada
 * (M2-E3).
 */
export const STANDOFF_MIN_FRAC = 0.95

/**
 * [m] Fachada: passo mínimo entre fotografias ao longo da linha afastada, também nas
 * que rodam o rumo num canto. É a distância que a DJI pede entre waypoints
 * (MIN_WAYPOINT_DIST_M) e mais 5 cm, que a corda de um arco é mais curta do que ele.
 */
export const CORNER_MIN_SPACING_M = 2.15

/**
 * [m] Passo mínimo da amostragem, ao longo da linha afastada e entre
 * passagens, quando a sobreposição pedida já dá um passo mais curto do que a
 * DJI aceita (o preflight bloqueia-o): uma sobreposição de 95 % a 5 m pedia
 * fotografias a 0,35 m.
 */
export const MIN_SAMPLE_STEP_M = 0.6

/**
 * [m] Distância mínima, em linha recta, entre fotografias seguidas, nessa
 * mesma situação.
 */
export const MIN_PHOTO_GAP_M = 0.55

/** [m] Fachada: passo pedido abaixo do qual a sobreposição é recusada. */
export const FACE_MIN_STEP_M = 0.1

/** [°] Fachada: passo de rumo nos cantos, no mínimo. */
export const FACE_MIN_TURN_DEG = 5

/** [m] Fachada: passo com que se procura parede por fotografar. */
export const FACE_COVER_STEP_M = 0.5

/** [pontos] Fachada: pontos em que se procura, no máximo. */
export const FACE_COVER_SAMPLES = 4000

/**
 * [×] Fachada: até quantas vezes o afastamento (ou a distância da fotografia mais próxima)
 * uma fotografia conta como cobertura.
 */
export const FACE_COVER_REACH = 1.5

/** [m] Fachada: parede por fotografar a partir da qual se avisa. */
export const FACE_UNSEEN_WARN_M = 1

/** [m] Fachada: folga ao relevo que se avisa, por omissão. */
export const FACE_CLEARANCE_M = 15

/** [m] Fachada: quanto o solo sobe acima do pé da face antes de se avisar. */
export const FACE_FOOT_RISE_M = 0.5

/** [m] Fachada: altura mínima de uma passagem. */
export const FACE_FLOOR_M = 5

/** [conforme o campo] Campos da órbita. @type {Record<string, [number, number]>} */
export const ORBIT_LIMITS = {
  radiusM: [5, 500],
  levelCount: [1, 12],
  levelStartM: [2, 300],
  levelStepM: [1, 100],
  horizontalOverlapPct: [0, 95],
  poiHeightM: [-50, 300],
  speedMS: [1, 10],
  hoverS: [0, 60],
}

/** [pontos] Órbita: pontos por volta. @type {[number, number]} */
export const ORBIT_POINTS = [8, 120]

/** [°] Órbita: inclinação do gimbal. @type {[number, number]} */
export const ORBIT_PITCH_DEG = [-90, 20]

/** [pontos] Pontos por volta sem câmara (órbita e circular). */
export const NO_CAMERA_POINTS = 24

/** [s] Travar e arrancar numa paragem, como na face. */
export const STOP_TIME_S = 2

/**
 * [°] Margem abaixo do limite de cima do gimbal para as várias inclinações
 * (35° → 30°).
 */
export const SHOT_UP_MARGIN_DEG = 5

/** [inclinações] Máximo de inclinações por ponto nas várias inclinações. */
export const MAX_SHOTS = 5

/** [s] Tempo por inclinação (rodar o gimbal e disparar), s. */
export const SHOT_TIME_S = 2

/** [conforme o campo] Campos do circular. @type {Record<string, [number, number]>} */
export const CIRCULAR_LIMITS = {
  overlapPct: [0, 90],
  gimbalPitch: [-90, -20],
  speedMS: [1, 15],
  altitude: [5, 1500],
  frontOverlap: [10, 95],
}

/** [m] Raio dos círculos: o intervalo e o passo do campo do painel. */
export const MIN_RADIUS_M = 5

/** [m] Circular: raio máximo. */
export const MAX_RADIUS_M = 500

/** [m] Circular: passo do raio. */
export const RADIUS_STEP_M = 5

/**
 * [círculos] Tecto de círculos por missão: acima disto o KMZ fica enorme e o
 * plano lento.
 */
export const MAX_CIRCLES = 400

/**
 * [pontos] Pontos por círculo: mínimo para a curva ficar redonda, máximo por
 * sanidade.
 */
export const MIN_POINTS_PER_CIRCLE = 12

/** [pontos] Circular: pontos por círculo, no máximo. */
export const MAX_POINTS_PER_CIRCLE = 120

/** [conforme o campo] Campos do corredor. @type {Record<string, [number, number]>} */
export const CORRIDOR_LIMITS = {
  bufferM: [1, 5000],
  speedMS: [0.5, 25],
  simplifyM: [0, 25],
  altitude: [5, 1500],
  frontOverlap: [10, 95],
  sideOverlap: [10, 95],
}

/**
 * [passagens] Trava contra buffers absurdos face ao espaçamento. NÃO é um
 * recorte silencioso: passOffsets devolve o número que a cobertura exige, e
 * generateCorridorPlan recusa o plano acima deste limite, porque entregar
 * menos passagens do que a largura pedida seria dizer ao operador que mapeou
 * uma faixa que na verdade não voou.
 */
export const MAX_PASSES = 200

/**
 * [passagens] Guarda de ALOCAÇÃO, distinta de MAX_PASSES: passOffsets tem de
 * continuar a devolver a contagem exacta que a largura pedida exige — é isso
 * que impede o recorte silencioso, e há uma asserção a protegê-lo — mas não
 * vale a pena construir um array que nenhum plano pode usar. Muito acima de
 * qualquer uso legítimo (MAX_PASSES é 200) e muito abaixo do que esgota a
 * memória.
 */
export const MAX_OFFSET_ALLOC = 100000

/** [amostras] Trava contra passos de amostragem minúsculos */
export const CORRIDOR_MAX_SAMPLES = 20000

/** [m] troços mais curtos do que isto não são passagens úteis */
export const MIN_RUN_M = 5

/**
 * [rad] Passo angular do arco das juntas redondas. A 5° a flecha da corda é
 * 0,08 m para um desvio de 85 m — muito abaixo da tolerância do critério de
 * validade, pelo que a corda não é confundida com uma dobra.
 */
export const ARC_STEP_RAD = (5 * Math.PI) / 180

/** [m] Corredor: espaçamento a partir do qual há plano. */
export const CORRIDOR_MIN_SPACING_M = 0.5

/** [m] Corredor: banda de validade, no mínimo. */
export const CORRIDOR_BAND_M = 0.25

/** [fracção] Corredor: banda de validade, em fracção do desvio. */
export const CORRIDOR_BAND_FRAC = 0.01

/** [m] Corredor: passo de amostragem do eixo. @type {[number, number]} */
export const CORRIDOR_STEP_M = [0.5, 10]

/**
 * [voos] Tecto de voos por corredor (acima disto o ficheiro ZIP e a revisão
 * ficam ingeríveis).
 */
export const MAX_CORRIDOR_FLIGHTS = 60

/**
 * [fracção] Fracção do tempo útil que um voo pode ocupar (margem para as
 * subidas do relevo).
 */
export const CORRIDOR_SPLIT_MARGIN = 0.95

/**
 * [cortes] Corredor com base: quantas vezes se corta ao meio um voo que não
 * cabe com a ida e a volta (2: até um quarto do troço). Um troço ainda mais
 * curto pouco ganha: o que sobra é deslocação.
 */
export const CORRIDOR_BASE_HALVINGS = 2
